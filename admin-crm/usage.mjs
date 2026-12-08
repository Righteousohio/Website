export const defaultBudget = { limit: 10_000_000, smsRate: 15_000 };
const gsm = new Set(Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"));
const extension = new Set(Array.from('^{}\\[~]|€\f'));

export function smsSegments(body) {
  let units = 0;
  for (const ch of body) {
    if (gsm.has(ch)) units++;
    else if (extension.has(ch)) units += 2;
    else return body.length <= 70 ? 1 : Math.ceil(body.length / 66);
  }
  return units <= 160 ? 1 : Math.ceil(units / 152);
}

export function estimate(medium, body, recipients, budget = defaultBudget) {
  const segments = medium === 'sms' ? smsSegments(body) : 0;
  return { recipients, segments, total: segments * recipients * budget.smsRate };
}

export function usage(state, now, budget = defaultBudget) {
  const month = now.slice(0, 7);
  const result = { month, limit: budget.limit, smsRate: budget.smsRate, spent: 0, delivered: 0, blocked: 0, pending: 0, inbound: 0 };
  for (const message of state.messages) {
    if (['scheduled', 'retry'].includes(message.status)) result.pending++;
    if ((message.processedAt ?? message.due).slice(0, 7) !== month) continue;
    if (message.status === 'simulated delivery') {
      result.delivered++;
      result.spent += message.cost ?? 0;
    }
    if (['suppressed', 'budget blocked', 'failed'].includes(message.status)) result.blocked++;
    if (message.status === 'simulated inbound') result.inbound++;
  }
  return result;
}
