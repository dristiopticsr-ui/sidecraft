import { PAYMENT_TYPES, formatDate, rupees } from './engine.js';

const clean = (v, fallback) => {
  const s = String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  return s || fallback;
};

export function buildLetter(result, details = {}) {
  const bank = clean(details.bank, '[Bank / company name]');
  const name = clean(details.name, '[Your name]');
  const last4 = clean(details.last4, '[last 4 digits]');
  const ref = clean(details.reference, '[transaction / request reference]');
  const amount = details.amount ? rupees(details.amount) : '[amount]';
  const { rule, ongoing, lateDays, amount: fee, rate } = result;
  const so = ongoing ? ` as of ${formatDate(result.asOf)}, and continuing at ${rupees(rate)} a day` : '';

  let subject, facts, ask;
  if (rule === 'payment') {
    const kind = PAYMENT_TYPES[details.type]?.label || 'Payment';
    subject = `Failed transaction: reversal and delay compensation (ref ${ref})`;
    facts = `On ${formatDate(result.startDate)}, ${amount} was debited from my account ending ${last4} (${kind}, reference ${ref}), but the transaction did not complete. The reversal was due by ${formatDate(result.deadline)}. ` +
      (ongoing ? 'I have not received the money back.' : `The money was returned only on ${formatDate(result.endDate)}.`);
    ask = [ongoing ? `Reverse ${amount} to my account immediately.` : null,
      `Credit compensation of ${rupees(fee)} for ${lateDays} day(s) of delay${so}.`];
  } else if (rule === 'card') {
    subject = `Delay in closing my credit card: penalty payable to me (ref ${ref})`;
    facts = `I asked you to close my credit card ending ${last4}, with no dues outstanding as of ${formatDate(result.startDate)} (reference ${ref}). Closure was due within seven working days, by ${formatDate(result.deadline)}. ` +
      (ongoing ? 'The card has still not been closed.' : `It was closed only on ${formatDate(result.endDate)}.`);
    ask = [ongoing ? 'Close the card account immediately and confirm in writing.' : null,
      `Pay me the penalty of ${rupees(fee)} for ${lateDays} calendar day(s) of delay${so}.`];
  } else if (rule === 'property') {
    subject = `Delay in returning property documents: compensation (loan ${ref})`;
    facts = `I fully repaid / settled my loan (account ending ${last4}, reference ${ref}) on ${formatDate(result.startDate)}. The original documents and removal of registered charges were due by ${formatDate(result.deadline)}. ` +
      (ongoing ? 'I have still not received them.' : `I received them only on ${formatDate(result.endDate)}.`);
    ask = [ongoing ? 'Release all original documents, remove all registered charges and confirm in writing.' : null,
      `Pay me compensation of ${rupees(fee)} for ${lateDays} day(s) of delay${so}.`];
  } else {
    subject = `Credit information complaint not resolved within 30 days: compensation (ref ${ref})`;
    facts = `I complained about incorrect credit information on ${formatDate(result.startDate)} (reference ${ref}). It had to be resolved by ${formatDate(result.deadline)}. ` +
      (ongoing ? 'It is still not resolved.' : `It was resolved only on ${formatDate(result.endDate)}.`);
    ask = [ongoing ? 'Correct my credit information with all credit information companies immediately.' : null,
      `Credit compensation of ${rupees(fee)} for ${lateDays} day(s) of delay${so}, to: [your bank account / UPI ID].`];
  }

  const asks = ask.filter(Boolean).map((a, i) => `${i + 1}. ${a}`).join('\n');
  const body = [
    `To: The Grievance Redressal / Nodal Officer, ${bank}`,
    `Date: ${formatDate(result.asOf)}`,
    `Subject: ${subject}`,
    '',
    'Dear Sir or Madam,',
    '',
    facts,
    '',
    `This is covered by the ${result.source}.`,
    '',
    'Please:',
    asks,
    '',
    'Kindly reply in writing with a complaint number. If I do not receive a satisfactory resolution within the applicable grievance timeline, or the reply does not resolve the matter, I may approach the RBI Ombudsman under the Reserve Bank – Integrated Ombudsman Scheme, 2026, subject to its eligibility and filing window.',
    '',
    'Yours faithfully,',
    name
  ].join('\n');
  return { subject, body };
}
