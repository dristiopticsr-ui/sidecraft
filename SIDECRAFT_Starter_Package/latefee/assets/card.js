// Draws the shareable invoice. Deliberately carries no name, bank, account or transaction details.
import { RULES, formatDate, rupees } from './engine.js';

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "DejaVu Serif", serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "DejaVu Sans", sans-serif';

export function drawCard(canvas, result, { story = false, host = '' } = {}) {
  const W = 1080, H = story ? 1920 : 1350;
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const top = story ? 285 : 0;
  c.fillStyle = '#faf7f1'; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#17150f'; c.lineWidth = 3; c.strokeRect(48, 48, W - 96, H - 96);

  const text = (s, x, y, font, color = '#17150f', align = 'left') => {
    c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
  };
  const rule = y => { c.beginPath(); c.moveTo(108, y); c.lineTo(W - 108, y); c.lineWidth = 2; c.strokeStyle = '#d8d0c0'; c.stroke(); };

  text('LATE FEE', 108, top + 180, `700 92px ${SERIF}`);
  text('INVOICE', W - 108, top + 180, `500 34px ${SANS}`, '#6b655a', 'right');
  rule(top + 225);
  text('Billed to', 108, top + 300, `400 32px ${SANS}`, '#6b655a');
  text('My bank', 108, top + 355, `600 46px ${SERIF}`);
  text('Date', W - 108, top + 300, `400 32px ${SANS}`, '#6b655a', 'right');
  text(formatDate(result.asOf), W - 108, top + 355, `600 46px ${SERIF}`, '#17150f', 'right');
  rule(top + 410);
  text(RULES[result.rule].short, 108, top + 490, `600 44px ${SANS}`);
  text(`${result.lateDays.toLocaleString('en-IN')} ${result.lateDays === 1 ? 'day' : 'days'} late × ${rupees(result.rate)} a day`, 108, top + 550, `400 36px ${SANS}`, '#6b655a');
  rule(top + 610);
  text('Amount due to me', 108, top + 700, `400 34px ${SANS}`, '#6b655a');

  const amount = rupees(result.amount);
  let size = 220;
  do { c.font = `700 ${size}px ${SERIF}`; size -= 6; } while (c.measureText(amount).width > W - 216 && size > 60);
  text(amount, 108, top + 920, c.font, '#a8321c');
  if (result.ongoing) text('and still counting', 108, top + 990, `italic 400 40px ${SERIF}`, '#a8321c');

  c.save();
  c.translate(W - 265, top + 1042); c.rotate(-0.15);
  c.strokeStyle = '#a8321c'; c.lineWidth = 7; c.strokeRect(-150, -52, 300, 104);
  text(result.ongoing ? 'OVERDUE' : 'OWED', 0, 19, `800 54px ${SANS}`, '#a8321c', 'center');
  c.restore();

  text('Is your bank late too?', 108, H - (story ? 340 : 170), `600 44px ${SERIF}`);
  text(host ? `${host}/latefee` : 'LateFee by BREVIMO', 108, H - (story ? 285 : 118), `500 34px ${SANS}`);
  text('My own estimate under RBI rules. Not verified by any bank.', 108, H - 72, `400 24px ${SANS}`, '#6b655a');
}
