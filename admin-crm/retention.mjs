const keepDays = 90;
const day = 86_400_000;

export function redactExpired(state, now) {
  const cutoff = new Date(Date.parse(now) - keepDays * day).toISOString();
  let count = 0;
  for (const row of state.messages) {
    if (['scheduled', 'retry'].includes(row.status) || row.redactedAt || (row.processedAt ?? row.due) >= cutoff) continue;
    row.body = '';
    row.subject = '';
    row.redactedAt = now;
    count++;
  }
  return count;
}
