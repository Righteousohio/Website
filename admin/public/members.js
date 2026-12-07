const search = document.querySelector('#member-search');
const plan = document.querySelector('#member-plan');
const statusFilter = document.querySelector('#member-status');
const counter = document.querySelector('#member-results');
const exporter = document.querySelector('#export-members');
const entries = [...document.querySelectorAll('[data-member]')].map((row) => ({
  row,
  member: JSON.parse(row.dataset.member),
}));

function filter() {
  const query = search.value.trim().toLowerCase();
  let visible = 0;
  for (const { row, member } of entries) {
    const matches = (member.name + ' ' + member.id).toLowerCase().includes(query)
      && (!plan.value || plan.value === member.plan)
      && (!statusFilter.value || statusFilter.value === member.status);
    row.hidden = !matches;
    if (matches) visible += 1;
  }
  counter.textContent = visible ? visible + (visible === 1 ? ' sample member' : ' sample members') : 'No sample members match.';
  exporter.disabled = !visible;
}

search.addEventListener('input', filter);
plan.addEventListener('change', filter);
statusFilter.addEventListener('change', filter);

function cell(value) {
  const safe = /^[\t\r\n ]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

exporter.addEventListener('click', () => {
  const rows = entries.filter(({ row }) => !row.hidden).map(({ member }) => [
    member.id, member.name, member.plan, member.status, member.joined,
  ]);
  const csv = [['ID', 'Name', 'Plan', 'Status', 'Registered'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv + '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'righteous-society-demo-members.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
