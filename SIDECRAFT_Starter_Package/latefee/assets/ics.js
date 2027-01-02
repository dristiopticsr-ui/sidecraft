const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const compact = iso => iso.replace(/-/g, '');
const nextDay = iso => new Date(Date.parse(iso + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
export function buildICS(events, stamp = new Date()) {
 const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
 const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BREVIMO//LateFee//EN','CALSCALE:GREGORIAN'];
 events.forEach((e,i)=>lines.push('BEGIN:VEVENT',`UID:latefee-${compact(e.date)}-${i}-${dtstamp}@latefee`,`DTSTAMP:${dtstamp}`,`DTSTART;VALUE=DATE:${compact(e.date)}`,`DTEND;VALUE=DATE:${compact(nextDay(e.date))}`,`SUMMARY:${esc(e.title)}`,`DESCRIPTION:${esc(e.note||'')}`,'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${esc(e.title)}`,'TRIGGER:PT9H','END:VALARM','END:VEVENT'));
 lines.push('END:VCALENDAR'); return lines.map(fold).join('\r\n')+'\r\n';
}
function fold(line){const out=[];let rest=line;while(rest.length>70){out.push(rest.slice(0,70));rest=' '+rest.slice(70);}out.push(rest);return out.join('\r\n');}
