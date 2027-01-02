// LateFee rules engine. Pure functions, no DOM, no network.
// Every rupee figure shown to a user comes from this file, never from an AI model.

export const PAYMENT_TYPES = {
  upi_person:   { label: 'UPI to a person', days: 1 },
  upi_merchant: { label: 'UPI to a shop or app', days: 5 },
  atm:          { label: 'ATM: money cut, no cash', days: 5 },
  card_online:  { label: 'Card payment online', days: 5 },
  card_pos:     { label: 'Card swipe or tap at a shop', days: 5 },
  card_to_card: { label: 'Card-to-card transfer', days: 1 },
  imps:         { label: 'IMPS transfer', days: 1 },
  aeps:         { label: 'Aadhaar payment (AePS)', days: 5 },
  apbs:         { label: 'Aadhaar Payment Bridge credit', days: 1 },
  nach:         { label: 'NACH credit or reversal', days: 1 },
  wallet:       { label: 'Wallet (on-us only)', days: 1 }
};

export const RULES = {
  payment: {
    title: 'Failed payment not returned',
    short: 'Failed payment',
    rate: 100,
    source: 'Reserve Bank of India (Digital Payments – Customer Protection) Directions, 2026, effective 24 December 2026 (paragraphs 4.7–4.9 and Annexure I)'
  },
  card: {
    title: 'Credit card not closed on time',
    short: 'Card closure',
    rate: 500,
    source: 'Reserve Bank of India (Commercial Banks – Credit Cards and Debit Cards: Issuance and Conduct) Directions, 2025, paragraph 19 (updated 1 October 2026); corresponding NBFC card directions'
  },
  property: {
    title: 'Property papers not returned after loan repayment',
    short: 'Loan papers',
    rate: 5000,
    source: 'Reserve Bank of India (Commercial Banks – Responsible Business Conduct) Directions, 2025, paragraphs 358–360 (updated 1 January 2027); corresponding NBFC Directions, paragraphs 39–41'
  },
  credit: {
    title: 'Credit report complaint not resolved',
    short: 'Credit report',
    rate: 100,
    source: 'Reserve Bank of India Framework for compensation to customers for delayed updation/rectification of credit information, dated 26 October 2023'
  }
};

const DAY = 86400000;

export function toDay(iso) {
  if (typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t / DAY;
}

export function fromDay(n) {
  return new Date(n * DAY).toISOString().slice(0, 10);
}

export function formatDate(iso) {
  const n = toDay(iso);
  if (n === null) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(n * DAY));
}

export function rupees(n) {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

/** Today's date in India as YYYY-MM-DD. */
export function todayIST(now = new Date()) {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

// Deliberately lenient to the bank: all weekends and three national holidays are skipped,
// so the estimate should not start counting too early.
export function isWorkingDay(n) {
  const d = new Date(n * DAY);
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const md = d.toISOString().slice(5, 10);
  return !['01-26', '08-15', '10-02'].includes(md);
}

export function addWorkingDays(start, count) {
  let n = start, left = count;
  while (left > 0) {
    n += 1;
    if (isWorkingDay(n)) left -= 1;
  }
  return n;
}

function readDate(value, label, errors, { required = false, today } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) errors.push(`Enter ${label}.`);
    return null;
  }
  const n = toDay(value);
  if (n === null) { errors.push(`${cap(label)} is not a valid date.`); return null; }
  if (n > today) { errors.push(`${cap(label)} cannot be in the future.`); return null; }
  return n;
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function compute(input, todayISO = todayIST()) {
  const errors = [];
  const today = toDay(todayISO);
  const rule = input && Object.hasOwn(RULES, input.rule) ? input.rule : null;
  if (today === null) return { ok: false, errors: ['Invalid current date.'] };
  if (!rule) return { ok: false, errors: ['Choose what happened.'] };

  let start, deadline, end, notes = [], minStart, minMessage;

  if (rule === 'payment') {
    const type = Object.hasOwn(PAYMENT_TYPES, input.type) ? PAYMENT_TYPES[input.type] : null;
    if (!type) errors.push('Choose the kind of payment.');
    start = readDate(input.startDate, 'the date of the payment', errors, { required: true, today });
    end = readDate(input.endDate, 'the date the money came back', errors, { today });
    minStart = toDay('2019-10-15');
    minMessage = 'These timelines apply to payments from 15 October 2019.';
    if (type && start !== null) deadline = start + type.days;
    notes.push('Applies to domestic payment transactions that failed for a reason not attributable to you. T is the calendar date of the transaction.');
    notes.push('Not for fraud, money sent to the wrong person, or a shop’s refund for a cancelled order.');
    notes.push('For wallets, the one-day option is only for on-us transactions. Off-us wallet payments follow the underlying UPI, card or IMPS rail; choose that payment type instead.');
    notes.push('The 2026 Directions took effect on 24 December 2026 and superseded the earlier 2019 circular; the relevant turnaround-time and compensation framework continues.');
    notes.push('The regulated entity should credit compensation automatically. You should not need to claim it.');
  }

  if (rule === 'card') {
    start = readDate(input.startDate, 'the date you asked to close the card', errors, { required: true, today });
    const cleared = readDate(input.duesClearedDate, 'the date you paid the last dues', errors, { today });
    end = readDate(input.endDate, 'the date the card was closed', errors, { today });
    const holidays = Number(input.holidays || 0);
    if (!Number.isInteger(holidays) || holidays < 0 || holidays > 15) errors.push('Bank holidays must be a whole number from 0 to 15.');
    minStart = toDay('2022-07-01');
    minMessage = 'This tool covers closure requests from 1 July 2022.';
    if (start !== null && cleared !== null) start = Math.max(start, cleared);
    if (start !== null && !errors.length) deadline = addWorkingDays(start, 7 + holidays);
    notes.push('Only applies once nothing is outstanding on the card.');
    notes.push('Working days here skip all weekends and three national holidays. Add other bank holidays so the figure is not too high.');
  }

  if (rule === 'property') {
    start = readDate(input.startDate, 'the date you fully repaid or settled the loan', errors, { required: true, today });
    end = readDate(input.endDate, 'the date you got the papers back', errors, { today });
    if (start !== null) {
      deadline = start + (input.lost ? 60 : 30);
      if (deadline < toDay('2023-12-01')) errors.push('This rule covers papers that were due back on or after 1 December 2023.');
    }
    notes.push('Payable only when the delay is the lender’s fault.');
    notes.push('Covers personal loans as the RBI defines them, including home loans. Business loans are generally outside it.');
    notes.push(input.lost
      ? 'Lost or damaged papers give the lender 30 extra days (60 in total).'
      : 'If the lender says the papers are lost or damaged, it gets 30 extra days.');
  }

  if (rule === 'credit') {
    start = readDate(input.startDate, 'the date you first complained', errors, { required: true, today });
    end = readDate(input.endDate, 'the date it was fixed', errors, { today });
    minStart = toDay('2024-04-26');
    minMessage = 'This framework covers complaints from 26 April 2024.';
    if (start !== null) deadline = start + 30;
    notes.push('Applies to a complaint about wrong or out-of-date information on your credit report.');
    notes.push('Give your bank account or UPI ID with the complaint so compensation can be paid.');
    notes.push('A reasoned rejection within 30 days may count as resolved.');
  }

  if (start !== null && minStart !== undefined && start < minStart) errors.push(minMessage);
  if (end !== null && start !== null && end < start) errors.push('The second date cannot be earlier than the first.');
  if (errors.length || deadline === undefined) return { ok: false, errors };

  const ongoing = end === null;
  const until = ongoing ? today : end;
  const lateDays = Math.max(0, until - deadline);
  const rate = RULES[rule].rate;
  let status;
  if (lateDays === 0) status = ongoing ? 'waiting' : 'on_time';
  else status = ongoing ? 'accruing' : 'owed';

  return {
    ok: true, errors: [], rule, status, ongoing,
    startDate: fromDay(start),
    deadline: fromDay(deadline),
    firstLateDay: fromDay(deadline + 1),
    endDate: ongoing ? null : fromDay(end),
    asOf: fromDay(today),
    lateDays, rate,
    amount: lateDays * rate,
    source: RULES[rule].source,
    notes
  };
}

/**
 * RBI Ombudsman window (RB-IOS 2026): complain to the bank first; go to the Ombudsman if there is
 * no reply in 30 days or the reply is unsatisfactory; file within 90 days.
 */
export function escalation(complaintDate, replyDate, todayISO = todayIST()) {
  const today = toDay(todayISO);
  const c = toDay(complaintDate);
  if (c === null || c > today) return null;
  const r = replyDate ? toDay(replyDate) : null;
  if (r !== null && (r < c || r > today)) return null;
  const opens = r !== null ? r : c + 31;
  const closes = Math.max(c + 30, r ?? 0) + 90;
  let state = 'wait';
  if (today > closes) state = 'closed';
  else if (today >= opens) state = 'open';
  return { opens: fromDay(opens), closes: fromDay(closes), state, daysToOpen: Math.max(0, opens - today), daysLeft: Math.max(0, closes - today) };
}
