// Refresh the fallback in the single-file download from the same data used by the browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const filename = path.resolve(__dirname, '../demo/index.html');
const source = fs.readFileSync(filename, 'utf8');
const data = source.match(/<script id="portal-data">([\s\S]+?)<\/script>/)[1];
const { translations, schedule, classes, subjects, events } = vm.runInNewContext(
  data + '\n({translations, schedule, classes, subjects, events})', {}, { timeout: 2000 }
);
const both = (es, en) => {
  if (!es || !en) throw new Error('Missing translation: ' + (es || en));
  return es === en ? es : `<x-es class="es">${es}</x-es><x-en class="en" lang="en">${en}</x-en>`;
};
const t = key => both(translations.es[key], translations.en[key]);
const days = translations.es.days.map((name, i) => both(name, translations.en.days[i]));
const rules = [];

function picker(name, title, items, style) {
  const options = items.map(([value, label, excluded], i) => {
    const id = name + '-' + value;
    if (excluded) rules.push(`#paper:has(#${id}:checked) ${excluded}{display:none}`);
    return `<label><input type="radio" name="${name}" id="${id}" value="${value}"${i ? '' : ' checked'}><b>${label}</b></label>`;
  });
  return `<fieldset><legend>${t(title)}</legend><div class="paper-options ${style}">${options.join('')}</div></fieldset>`;
}

function timetable(group, shift) {
  const rows = schedule.filter(r => r.group === group && r.shift === shift);
  const week = days.map((day, i) => {
    const entries = rows.filter(r => r.day === i).map(r => {
      if (!r.subject) return `<p class="pause"><b>${r.time}</b>${t('break')}</p>`;
      const room = r.room ? t('thRoom') + ' ' + r.room : t('yard');
      return `<p><b>${r.time}</b>${both(...subjects[r.subject])}<small>${t('teacher')} · ${room}</small></p>`;
    });
    return `<div class="paper-day d${i}"><h3>${day}</h3>${entries.join('') || `<p>${t('empty')}</p>`}</div>`;
  });
  return `<section class="paper-group g${group} shift${shift}">
<h2 class="sched-info">${group} · ${t('turn'+shift)}</h2>
<div class="paper-week">${week.join('\n')}</div></section>`;
}

const form = `<form id="paper" class="preview-only" autocomplete="off">
<div class="paper-filters">
${picker('view','view',[['week',t('week')],['detail',t('detail')]],'pair')}
${picker('group','group',classes.map(g => [g,g,`.paper-group:not(.g${g})`]),'groups')}
${picker('shift','shift',['M','T'].map(s => [s,t('turn'+s),`.paper-group:not(.shift${s})`]),'pair')}
${picker('day','thDay',[['all',both('Todos','All')],...days.map((d,i) => [i,d,`.paper-day:not(.d${i})`])],'days')}
<button type="reset" class="btn secondary">${t('reset')}</button>
</div>
${classes.map(g => timetable(g,'M') + '\n' + timetable(g,'T')).join('\n')}
</form>`;
const calendar = translations.es.shortDays.map((day,i) =>
  `<div class="cal-day head">${both(day,translations.en.shortDays[i])}</div>`
);
for (let day = 1; day <= 31; day++) {
  const event = events.find(e => e.day === day);
  calendar.push(event
    ? `<a class="cal-day" href="#date-${day}"><b>${day}</b><span class="sr-only"> ${t("march")} · ${t(event.title)}</span></a>`
    : `<div class="cal-day"><b>${day}</b></div>`);
}
const agenda = events.map(e => {
  const weekday = (e.day - 1) % 7; // March 2027 starts on Monday.
  const dayName = days[weekday] || both(translations.es.shortDays[weekday], translations.en.shortDays[weekday]);
  return `<article class="calendar-entry" id="date-${e.day}" tabindex="-1" aria-labelledby="when-${e.day} title-${e.day}" aria-describedby="detail-${e.day}">
  <time id="when-${e.day}" datetime="2027-03-${String(e.day).padStart(2,'0')}"><b>${e.day}</b>Mar</time>
  <div class="entry-copy"><small>${dayName} · ${t('example')}</small><h3 id="title-${e.day}">${t(e.title)}</h3><p id="detail-${e.day}">${t(e.title+'Detail')}</p></div>
</article>`;
});

// Both interactive and static readers use the same calendar and event links.
const eventLinks = events.map(e => `<a class="event" href="#date-${e.day}">
  <div class="datebox"><b>${e.day}</b><small>Mar</small></div>
  <div><strong>${t(e.title)}</strong><p>${t(e.title+'s')}</p></div>
  <svg class="icon chevron" aria-hidden="true"><use href="#i-right"/></svg>
</a>`);
const monday = classes.map(group => {
  const lessons = schedule.filter(r => r.group === group && r.shift === 'M' && r.day === 0 && r.subject);
  rules.push(`.planner:has(#paperClass option[value="${group}"]:checked) .preview-set:not(.g${group}){display:none}`);
  return `<div class="preview-set g${group}">${lessons.map(r =>
    `<div class="lesson"><b>${r.time}</b><span>${both(...subjects[r.subject])}</span><small>${r.room ? t('thRoom') + ' ' + r.room : t('yard')}</small></div>`
  ).join('')}</div>`;
});

let output = source.replace(/<([a-z0-9]+)([^<>]* data-i18n="(\w+)"[^<>]*)>.*?<\/\1>/g,
  (_, tag, attrs, key) => `<${tag}${attrs}>${t(key)}</${tag}>`);
function fill(name, rendered) {
  const start = name === 'filters' ? '/* START generated filters */' : `<!-- START generated ${name} -->`;
  const end = start.replace('START', 'END');
  const a = output.indexOf(start);
  const b = output.indexOf(end);
  if (a < 0 || b < a) throw new Error('Missing markers for ' + name);
  output = output.slice(0, a + start.length) + '\n' + rendered + '\n' + output.slice(b);
}
fill('groups', classes.map(g => `<option value="${g}">${g}</option>`).join(''));
fill('monday', monday.join('\n'));
fill('agenda', eventLinks.join('\n'));
fill('filters', rules.join('\n'));
fill('schedule', form);
const weeks = [];
for (let i = 0; i < calendar.length; i += 7) {
  weeks.push(`<div class="cal-week">${calendar.slice(i, i + 7).join('')}</div>`);
}
fill('calendar', weeks.join('\n'));
fill('events', agenda.join('\n'));
if (process.argv.includes('--check')) {
  if (output !== source) throw new Error('Refresh with node scripts/preview.cjs');
} else {
  fs.writeFileSync(filename, output);
}
