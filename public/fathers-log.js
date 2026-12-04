const search = document.getElementById('log-search');
const category = document.getElementById('log-category');
const start = document.getElementById('log-start');
const end = document.getElementById('log-end');
const count = document.getElementById('log-count');
const printButton = document.getElementById('log-print');
const exportButton = document.getElementById('log-export');
const printRecords = document.getElementById('log-print-records');
const breakdown = document.getElementById('expense-breakdown');
const rows = [...document.querySelectorAll('[data-entry]')].map((element) => ({
  element, entry: JSON.parse(element.dataset.entry),
}));
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const currency = (cents) => money.format(cents / 100);
const timestamp = (date) => date + 'T20:00:00Z';
const headers = [
  'Record ID', 'Date', 'Category', 'Title', 'Scheduled hours', 'Actual hours',
  'Scheduled overnights', 'Actual overnights', 'Miles', 'Amount USD', 'Supporting reference',
  'Created UTC', 'Modified UTC', 'Source', 'Independently verified',
];
let reportEntries = [];

function reportRow(entry) {
  return [
    entry.id, entry.date, entry.category, entry.title, entry.scheduled, entry.actual,
    entry.scheduledNight, entry.overnight, entry.miles, entry.cents === undefined ? '' : (entry.cents / 100).toFixed(2),
    entry.reference, timestamp(entry.date), timestamp(entry.modified ?? entry.date),
    'Fictional member-entered record', 'No',
  ];
}

function update() {
  const invalidRange = Boolean(start.value && end.value && start.value > end.value);
  end.setAttribute('aria-invalid', String(invalidRange));
  const query = search.value.trim().toLowerCase();
  const matching = [];
  for (const { element, entry } of rows) {
    const text = [entry.id, entry.title, entry.note, entry.reference].filter(Boolean).join(' ').toLowerCase();
    const match = !invalidRange && (!category.value || entry.category === category.value)
      && (!start.value || entry.date >= start.value) && (!end.value || entry.date <= end.value) && text.includes(query);
    element.hidden = !match;
    if (match) matching.push(entry);
  }
  count.textContent = invalidRange ? 'Choose an end date on or after the start date.'
    : matching.length ? matching.length + ' sample ' + (matching.length === 1 ? 'record' : 'records')
    : 'No sample records match.';
  reportEntries = matching.filter((entry) => entry.category !== 'Journal');
  printButton.disabled = exportButton.disabled = reportEntries.length === 0;
  document.getElementById('report-scope').textContent = invalidRange ? 'Invalid date range'
    : (start.value || 'Any start date') + ' through ' + (end.value || 'Any end date')
      + (category.value ? ' · ' + category.value : '') + ' · ' + reportEntries.length + ' report records';
  const sum = (key) => reportEntries.reduce((total, entry) => total + (entry[key] ?? 0), 0);
  const scheduled = sum('scheduledNight');
  const actual = sum('overnight');
  document.getElementById('total-hours').textContent = sum('actual') + 'h actual / ' + sum('scheduled') + 'h scheduled';
  document.getElementById('total-nights').textContent = actual + ' actual / ' + scheduled + ' scheduled'
    + (scheduled ? ' (' + Math.round(actual / scheduled * 100) + '%)' : '');
  document.getElementById('total-miles').textContent = sum('miles').toFixed(1) + ' mi';
  const expenses = new Map();
  let support = 0;
  for (const entry of reportEntries) {
    if (entry.cents === undefined) continue;
    if (entry.category === 'Child support') support += entry.cents;
    else expenses.set(entry.category, (expenses.get(entry.category) ?? 0) + entry.cents);
  }
  document.getElementById('total-expenses').textContent = currency([...expenses.values()].reduce((sum, cents) => sum + cents, 0));
  document.getElementById('total-support').textContent = currency(support);
  breakdown.replaceChildren();
  for (const [name, cents] of expenses) {
    const item = document.createElement('li');
    item.textContent = name + ': ' + currency(cents);
    breakdown.append(item);
  }
}

function quoted(value) {
  const text = String(value ?? '');
  const safe = /^[\t\r\n ]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
for (const filter of [search, category, start, end]) filter.addEventListener('input', update);
for (const button of document.querySelectorAll('[data-period]')) {
  button.addEventListener('click', () => {
    const year = button.dataset.period === 'year';
    start.value = year ? '2026-01-01' : '2026-11-01';
    end.value = year ? '2026-12-31' : '2026-11-30';
    update();
  });
}
document.getElementById('log-reset').addEventListener('click', () => {
  search.value = category.value = '';
  start.value = '2026-11-01';
  end.value = '2026-11-30';
  update();
});
exportButton.addEventListener('click', () => {
  const csv = [headers, ...reportEntries.map(reportRow)].map((row) => row.map(quoted).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'fathers-log-fictional-report.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
printButton.addEventListener('click', () => {
  printRecords.replaceChildren();
  for (const entry of reportEntries) {
    const record = document.createElement('p');
    record.textContent = entry.id + ' · ' + entry.date + ' · ' + entry.category + ' · ' + entry.title
      + (entry.reference ? ' · Ref. ' + entry.reference : '')
      + ' · Created ' + timestamp(entry.date) + ' · Updated ' + timestamp(entry.modified ?? entry.date);
    printRecords.append(record);
  }
  window.print();
});
update();
