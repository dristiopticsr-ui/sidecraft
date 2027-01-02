import { PAYMENT_TYPES, RULES, compute, escalation, formatDate, rupees, todayIST } from './engine.js';
import { parseMessage, redact } from './parse.js';
import { buildLetter } from './letter.js';
import { buildICS } from './ics.js';
import { drawCard } from './card.js';
import { loadClaims, saveClaim, removeClaim, clearClaims } from './storage.js';
import { track } from './track.js';
import { CONFIG } from './config.js';

const $ = id => document.getElementById(id);
const today = todayIST();

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

const state = { rule: null, input: null, result: null, claimId: null, complaintDate: '', replyDate: '', reference: '' };

function field(id, label, control, hint) {
  return h('div', { class: 'lf-field' }, h('label', { for: id }, label), control, hint && h('p', { class: 'lf-hint' }, hint));
}
const dateInput = (id, value) => h('input', { type: 'date', id, name: id, max: today, value: value || '' });
const check = (id, label, checked, onchange) =>
  h('label', { class: 'lf-check' }, h('input', { type: 'checkbox', id, checked: !!checked, onchange }), h('span', {}, label));

function endBlock(question, dateLabel, input) {
  const wrap = h('div', { class: 'lf-end', hidden: !input.endDate }, field('lf-endDate', dateLabel, dateInput('lf-endDate', input.endDate)));
  return [check('lf-done', question, !!input.endDate, e => { wrap.hidden = !e.target.checked; }), wrap];
}

function renderForm(rule, input = {}) {
  state.rule = rule;
  document.querySelectorAll('.lf-choice').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rule === rule)));
  const f = $('lf-form');
  f.replaceChildren();
  if (rule === 'payment') {
    const select = h('select', { id: 'lf-type' }, h('option', { value: '' }, 'Choose one'),
      Object.entries(PAYMENT_TYPES).map(([k, v]) => h('option', { value: k, selected: input.type === k }, v.label)));
    f.append(
      field('lf-type', 'What kind of payment?', select, 'For payments that failed. Not for fraud, a wrong recipient or a cancelled order.'),
      field('lf-startDate', 'Date of the payment', dateInput('lf-startDate', input.startDate)),
      field('lf-principal', 'Amount (optional, used in your letter)', h('input', { type: 'number', id: 'lf-principal', min: '1', step: 'any', inputmode: 'decimal', value: input.principal || '' })),
      ...endBlock('The money has come back', 'Date it came back', input));
  } else if (rule === 'card') {
    f.append(
      field('lf-startDate', 'Date you asked to close the card', dateInput('lf-startDate', input.startDate)),
      field('lf-duesClearedDate', 'Date you cleared the dues (only if you owed money then)', dateInput('lf-duesClearedDate', input.duesClearedDate)),
      ...endBlock('The card has been closed', 'Date it was closed', input),
      field('lf-holidays', 'Extra bank holidays in that week (optional)', h('input', { type: 'number', id: 'lf-holidays', min: '0', max: '15', step: '1', inputmode: 'numeric', value: input.holidays || '' })));
  } else if (rule === 'property') {
    f.append(
      field('lf-startDate', 'Date you repaid or settled the loan in full', dateInput('lf-startDate', input.startDate)),
      ...endBlock('I have received the papers', 'Date you received them', input),
      check('lf-lost', 'The lender says the papers are lost or damaged', input.lost));
  } else {
    f.append(
      field('lf-startDate', 'Date you first complained to the lender or credit bureau', dateInput('lf-startDate', input.startDate)),
      ...endBlock('It has been fixed', 'Date it was fixed', input));
  }
  f.append(h('div', { class: 'lf-errors', id: 'lf-errors', role: 'alert' }),
    h('button', { type: 'submit', class: 'lf-btn lf-primary' }, 'Show what I’m owed'));
  $('lf-step-form').hidden = false;
}

function readForm() {
  const v = id => $(id)?.value ?? '';
  return {
    rule: state.rule, type: v('lf-type'), startDate: v('lf-startDate'), principal: v('lf-principal'),
    duesClearedDate: v('lf-duesClearedDate'), holidays: v('lf-holidays'), lost: $('lf-lost')?.checked || false,
    endDate: $('lf-done')?.checked ? v('lf-endDate') : ''
  };
}

function submit(e) {
  e.preventDefault();
  const input = readForm();
  if ($('lf-done')?.checked && !input.endDate) return showErrors(['Enter the second date, or untick the box.']);
  const result = compute(input, today);
  if (!result.ok) return showErrors(result.errors);
  showErrors([]);
  state.claimId = state.claimId || `c${Date.now().toString(36)}`;
  state.input = input;
  state.result = result;
  state.complaintDate = input.rule === 'credit' ? input.startDate : state.complaintDate;
  track('calc', input.rule);
  renderResult();
  $('lf-result').scrollIntoView({ block: 'start' });
  $('lf-result-heading').focus({ preventScroll: true });
}

function showErrors(list) {
  $('lf-errors')?.replaceChildren(...list.map(m => h('p', {}, m)));
}

const plural = (n, w) => `${n.toLocaleString('en-IN')} ${w}${n === 1 ? '' : 's'}`;

function headline(r) {
  if (r.status === 'waiting') return ['Not late yet', rupees(0), `The deadline is ${formatDate(r.deadline)}. From ${formatDate(r.firstLateDay)}, it is ${rupees(r.rate)} a day.`];
  if (r.status === 'on_time') return ['No late fee this time', rupees(0), `It was done within the deadline of ${formatDate(r.deadline)}.`];
  if (r.status === 'accruing') return ['Estimated late fee so far', rupees(r.amount), `${plural(r.lateDays, 'day')} late and still counting, at ${rupees(r.rate)} a day.`];
  return ['Estimated late fee owed', rupees(r.amount), `${plural(r.lateDays, 'day')} late at ${rupees(r.rate)} a day.`];
}

function renderResult() {
  const r = state.result;
  const [label, amount, line] = headline(r);
  const late = r.amount > 0;
  const box = $('lf-result');
  box.hidden = false;
  box.replaceChildren(
    h('p', { class: 'lf-kicker', id: 'lf-result-heading', tabindex: '-1' }, label),
    h('p', { class: `lf-amount${late ? ' lf-due' : ''}`, id: 'lf-amount' }, amount),
    h('p', { class: 'lf-lede' }, line),
    h('dl', { class: 'lf-timeline' },
      row(r.rule === 'payment' ? 'Payment' : r.rule === 'card' ? 'Clock started' : r.rule === 'property' ? 'Loan repaid' : 'Complaint filed', r.startDate),
      row('Deadline', r.deadline),
      row(r.ongoing ? 'Today' : 'Done', r.ongoing ? r.asOf : r.endDate)),
    h('details', {}, h('summary', {}, 'The rule and its limits'),
      h('p', {}, r.source + '.'), h('ul', {}, r.notes.map(n => h('li', {}, n)))),
    h('div', { class: 'lf-actions' },
      late && h('button', { type: 'button', class: 'lf-btn lf-primary', onclick: openLetter }, 'Write my complaint'),
      late && h('button', { type: 'button', class: 'lf-btn', onclick: openShare }, 'Make a share card'),
      (r.ongoing) && h('button', { type: 'button', class: 'lf-btn', onclick: downloadReminders }, 'Add reminders'),
      h('button', { type: 'button', class: 'lf-btn', id: 'lf-save', onclick: save }, 'Save on this phone')),
    r.status === 'on_time' ? null : escalationBlock(),
    tipLink());
  $('lf-letter').hidden = true;
  $('lf-share').hidden = true;
}

const row = (term, iso) => h('div', {}, h('dt', {}, term), h('dd', {}, formatDate(iso)));

function escalationBlock() {
  const wrap = h('div', { class: 'lf-escalate' },
    h('h3', {}, 'If they don’t pay'),
    h('ol', {},
      h('li', {}, 'Complain to the bank or lender in writing. Keep the complaint number.'),
      h('li', {}, 'Wait for the applicable grievance timeline. It is usually 30 days, but a specific RBI, NPCI or card-network timeline can be longer.'),
      h('li', {}, 'If there is no reply within that timeline, or the reply does not resolve it, check the RBI Integrated Ombudsman Scheme, 2026. Filing through CMS is free; the 90-day window and covered-entity rules apply.')),
    field('lf-complaintDate', 'Already complained? Date of your written complaint', dateInput('lf-complaintDate', state.complaintDate)),
    field('lf-replyDate', 'Date of their reply, if it didn’t solve it (optional)', dateInput('lf-replyDate', state.replyDate)),
    h('p', { class: 'lf-window', id: 'lf-window', role: 'status' }));
  const update = () => {
    state.complaintDate = wrap.querySelector('#lf-complaintDate').value;
    state.replyDate = wrap.querySelector('#lf-replyDate').value;
    const w = escalation(state.complaintDate, state.replyDate, today);
    const p = wrap.querySelector('#lf-window');
    if (!state.complaintDate) p.textContent = '';
    else if (!w) p.textContent = 'Check those dates: they cannot be in the future, and a reply cannot come before the complaint.';
    else if (w.state === 'wait') p.textContent = `On the standard 30-day assumption, you can approach the Ombudsman from ${formatDate(w.opens)} (${plural(w.daysToOpen, 'day')} to go). Last date shown: ${formatDate(w.closes)}. A longer payment-system timeline may change these dates.`;
    else if (w.state === 'open') p.textContent = `On the standard 30-day assumption, you can file now. ${plural(w.daysLeft, 'day')} left, until ${formatDate(w.closes)}. A longer payment-system timeline may change this window.`;
    else p.textContent = `The 90-day filing window closed on ${formatDate(w.closes)}. Ask the bank again in writing, or get advice on consumer commission options.`;
  };
  wrap.addEventListener('input', update);
  queueMicrotask(update);
  return wrap;
}

function tipLink() {
  if (!CONFIG.tipUpiId || !(state.result.amount > 0)) return null;
  const href = `upi://pay?pa=${encodeURIComponent(CONFIG.tipUpiId)}&pn=${encodeURIComponent(CONFIG.tipName)}&cu=INR&tn=LateFee`;
  return h('p', { class: 'lf-hint' }, 'LateFee is free and takes no cut. ', h('a', { href, onclick: () => track('tip', state.result.rule) }, 'Chip in if it helped.'));
}

function download(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function toast(s) {
  const t = $('lf-toast');
  t.textContent = s; t.classList.add('lf-show');
  setTimeout(() => t.classList.remove('lf-show'), 2200);
}

async function copy(text, message) {
  try { await navigator.clipboard.writeText(text); toast(message); }
  catch { toast('Copy is unavailable here. Select the text and copy it.'); }
}

function openLetter() {
  const box = $('lf-letter');
  box.hidden = false;
  box.replaceChildren(
    h('h2', {}, 'Complaint letter'),
    h('p', { class: 'lf-hint' }, 'Review every detail. LateFee does not send it for you.'),
    field('lf-name', 'Your name', h('input', { id: 'lf-name', autocomplete: 'name' })),
    field('lf-bank', 'Bank or company', h('input', { id: 'lf-bank', autocomplete: 'organization' })),
    field('lf-last4', 'Last four digits (optional)', h('input', { id: 'lf-last4', inputmode: 'numeric', maxlength: '4' })),
    field('lf-ref', 'Transaction or complaint reference (optional)', h('input', { id: 'lf-ref' })),
    field('lf-letter-text', 'Edit your letter', h('textarea', { id: 'lf-letter-text', rows: '18' })),
    h('div', { class: 'lf-actions' },
      h('button', { type: 'button', class: 'lf-btn lf-primary', onclick: () => { copy($('lf-letter-text').value, 'Letter copied'); track('letter_copy', state.result.rule); } }, 'Copy letter'),
      h('button', { type: 'button', class: 'lf-btn', onclick: () => { download('latefee-complaint.txt', $('lf-letter-text').value, 'text/plain;charset=utf-8'); track('letter_download', state.result.rule); } }, 'Download'),
      h('button', { type: 'button', class: 'lf-btn', onclick: printLetter }, 'Print or save PDF'),
      h('a', { class: 'lf-btn', id: 'lf-mail', href: 'mailto:', onclick: mailLetter }, 'Open in email')),
    h('div', { id: 'lf-print', class: 'lf-print', 'aria-hidden': 'true' }));
  const refresh = () => {
    $('lf-letter-text').value = buildLetter(state.result, {
      name: $('lf-name').value, bank: $('lf-bank').value, last4: $('lf-last4').value.replace(/\D/g, ''),
      reference: $('lf-ref').value, amount: Number(state.input.principal) || 0, type: state.input.type
    }).body;
  };
  box.querySelectorAll('input').forEach(i => i.addEventListener('input', refresh));
  refresh();
  box.scrollIntoView({ block: 'start' });
}

function printLetter() {
  $('lf-print').textContent = $('lf-letter-text').value;
  track('letter_download', state.result.rule);
  window.print();
}

function mailLetter(e) {
  const { subject } = buildLetter(state.result, { reference: $('lf-ref').value });
  e.currentTarget.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent($('lf-letter-text').value)}`;
  track('letter_copy', state.result.rule);
}

const shareUrl = () => {
  const r = state.result;
  return `${location.origin}/latefee/r?c=${r.rule}&d=${r.lateDays}${r.ongoing ? '&o=1' : ''}`;
};

function openShare() {
  const box = $('lf-share');
  box.hidden = false;
  const canvas = h('canvas', { id: 'lf-canvas', role: 'img', 'aria-label': `Late fee invoice for ${rupees(state.result.amount)}` });
  let story = false;
  const paint = () => drawCard(canvas, state.result, { story, host: location.protocol.startsWith('http') ? location.host : '' });
  const asBlob = () => new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('no image')), 'image/png'));
  box.replaceChildren(
    h('h2', {}, 'Share card'),
    h('p', { class: 'lf-hint' }, 'No name, bank or account details appear on it.'),
    check('lf-story', 'Tall version for Stories, Reels and Shorts', false, e => { story = e.target.checked; paint(); }),
    canvas,
    h('div', { class: 'lf-actions' },
      h('button', { type: 'button', class: 'lf-btn lf-primary', onclick: async () => {
        try {
          const file = new File([await asBlob()], 'latefee-invoice.png', { type: 'image/png' });
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `My bank is ${plural(state.result.lateDays, 'day')} late. Is yours? ${shareUrl()}` }); }
          else { download(file.name, file); toast('Image downloaded'); }
          track('card_share', state.result.rule);
        } catch (err) { if (err.name !== 'AbortError') toast('Could not share. Try Download.'); }
      } }, 'Share'),
      h('button', { type: 'button', class: 'lf-btn', onclick: async () => {
        try { download('latefee-invoice.png', await asBlob()); track('card_download', state.result.rule); }
        catch { toast('Could not make the image.'); }
      } }, 'Download image'),
      h('button', { type: 'button', class: 'lf-btn', onclick: () => { copy(shareUrl(), 'Link copied'); track('link_copy', state.result.rule); } }, 'Copy link')));
  paint();
  box.scrollIntoView({ block: 'start' });
}

function downloadReminders() {
  const r = state.result;
  const events = [];
  if (r.status === 'waiting') events.push({ date: r.firstLateDay, title: 'LateFee: check if it has been sorted', note: `If not, ${rupees(r.rate)} a day starts today.` });
  const w = escalation(state.complaintDate, state.replyDate, today);
  if (w) {
    if (w.opens > today) events.push({ date: w.opens, title: 'LateFee: you can go to the RBI Ombudsman', note: 'File free at cms.rbi.org.in' });
    if (w.closes > today) events.push({ date: w.closes, title: 'LateFee: last day to file with the Ombudsman', note: 'cms.rbi.org.in' });
  }
  if (!events.length) {
    const in7 = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
    events.push({ date: in7, title: 'LateFee: follow up with the bank', note: 'Open LateFee to see the updated amount.' });
  }
  download('latefee-reminders.ics', buildICS(events), 'text/calendar;charset=utf-8');
  track('reminder', r.rule);
}

function save() {
  const { principal, ...input } = state.input;
  const ok = saveClaim({ id: state.claimId, input, complaintDate: state.complaintDate, replyDate: state.replyDate, seen: state.result.amount, savedOn: today });
  toast(ok ? 'Saved on this phone' : 'Your browser blocks saving. Kept until you close this page.');
  track('save', state.result.rule);
  renderClaims();
}

function renderClaims() {
  const list = loadClaims();
  const box = $('lf-claims');
  box.hidden = !list.length;
  if (!list.length) return box.replaceChildren();
  box.replaceChildren(h('h2', {}, 'Your saved claims'),
    h('ul', { class: 'lf-claims-list' }, list.map(c => {
      const r = compute(c.input, today);
      if (!r.ok) return null;
      const grown = r.amount - (c.seen || 0);
      return h('li', {},
        h('button', { type: 'button', class: 'lf-claim', onclick: () => openClaim(c) },
          h('span', {}, RULES[r.rule].short, h('small', {}, `since ${formatDate(r.startDate)}`)),
          h('strong', {}, rupees(r.amount), grown > 0 && h('small', {}, `+${rupees(grown)} since saved`))),
        h('button', { type: 'button', class: 'lf-remove', 'aria-label': `Remove ${RULES[r.rule].short} claim`, onclick: () => { removeClaim(c.id); renderClaims(); } }, '×'));
    })),
    h('button', { type: 'button', class: 'lf-link', onclick: () => { clearClaims(); renderClaims(); toast('All saved claims deleted'); } }, 'Delete all'));
}

function openClaim(c) {
  state.claimId = c.id; state.complaintDate = c.complaintDate || ''; state.replyDate = c.replyDate || ''; state.reference = '';
  renderForm(c.input.rule, c.input);
  $('lf-form').requestSubmit();
}

function choose(rule) {
  Object.assign(state, { claimId: null, complaintDate: '', replyDate: '', reference: '', result: null });
  for (const id of ['lf-result', 'lf-letter', 'lf-share']) $(id).hidden = true;
  renderForm(rule);
}

// ---- Reading a pasted SMS or description ----
function applyReading(found, source) {
  const note = $('lf-read-note');
  const rule = found.rule || 'payment';
  choose(rule);
  renderForm(rule, { type: found.type || '', startDate: found.startDate || '', endDate: found.endDate || '', principal: found.amount || '' });
  state.reference = found.reference || '';
  const got = [found.amount && rupees(found.amount), found.startDate && formatDate(found.startDate), found.type && PAYMENT_TYPES[found.type]?.label].filter(Boolean);
  note.textContent = `${source} found: ${got.join(', ') || 'nothing certain'}. Check every field below before you continue.` +
    (found.needsType ? ' For UPI, pick whether you paid a person or a shop: it changes the deadline.' : '');
  $('lf-step-form').scrollIntoView({ block: 'start' });
}

function readLocally() {
  const text = $('lf-sms').value.trim();
  if (!text) { $('lf-read-note').textContent = 'Paste a message or type what happened first.'; return; }
  const found = parseMessage(text, today);
  track('sms_read', 'payment');
  if (!found.startDate && !found.amount && !found.type && !found.needsType) {
    $('lf-read-note').textContent = CONFIG.aiReader ? 'Couldn’t read that on your phone. Try “Let AI read it”, or pick a box above.' : 'Couldn’t read that. Pick a box above and fill in the dates.';
    return;
  }
  applyReading(found, 'On-device reader');
}

async function readWithAI() {
  const text = redact($('lf-sms').value.trim());
  const note = $('lf-read-note'), button = $('lf-ai');
  if (text.length < 10) { note.textContent = 'Write a sentence or two about what happened first.'; return; }
  button.disabled = true; button.textContent = 'Reading…';
  note.textContent = '';
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12000);
  try {
    const res = await fetch('/api/latefee/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: stop.signal });
    if (res.status === 429) throw new Error('Too many tries. Wait a minute, or fill in the boxes yourself.');
    if (!res.ok) throw new Error('The AI reader isn’t available right now. Fill in the boxes yourself.');
    const found = await res.json();
    if (!found.rule) throw new Error('The AI couldn’t tell which kind of delay this is. Pick a box above.');
    track('ai_read', found.rule);
    applyReading({ ...found, reference: parseMessage($('lf-sms').value, today).reference }, 'AI reader');
  } catch (err) {
    note.textContent = err.name === 'AbortError' || err instanceof TypeError ? 'Couldn’t reach the AI reader. Fill in the boxes yourself.' : err.message;
  } finally {
    clearTimeout(timer);
    button.disabled = false; button.textContent = 'Let AI read it';
  }
}

function init() {
  document.querySelectorAll('.lf-choice').forEach(b => b.addEventListener('click', () => { $('lf-read-note').textContent = ''; choose(b.dataset.rule); $('lf-step-form').scrollIntoView({ block: 'nearest' }); }));
  $('lf-form').addEventListener('submit', submit);
  $('lf-read').addEventListener('click', readLocally);
  const ai = $('lf-ai');
  if (CONFIG.aiReader && location.protocol.startsWith('http')) ai.addEventListener('click', readWithAI);
  else { ai.hidden = true; $('lf-ai-hint').hidden = true; }
  const params = new URLSearchParams(location.search);
  const wanted = params.get('rule');
  if (wanted && Object.hasOwn(RULES, wanted)) choose(wanted);
  renderClaims();
  track(params.get('ref') === 'share' ? 'view_from_share' : 'view', '');
  $('lf-app').classList.add('lf-ready');
}
init();
