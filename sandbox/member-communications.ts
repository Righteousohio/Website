type Member = { id: string; display_name: string };
type Channel = { allowed: boolean; available: boolean };
type Preferences = { sms: Channel; email: Channel };

export async function memberCommunications(
  crm: Fetcher, member: Member, update?: { channel: string; allowed: boolean },
) {
  const response = await crm.fetch('https://internal.crm/member', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: member.id, name: member.display_name, ...update }),
  });
  return response.ok ? response.json<Preferences>() : null;
}

export function preferencePage(preferences: Preferences | null) {
  if (!preferences) return '<section class="content"><h1>Communication preferences</h1><p>Preferences are temporarily unavailable. Please try again.</p></section>';
  return `<section class="content"><h1>Communication preferences</h1>
<p>Choose whether Righteous Society may send community updates. These controls use fictional contact details during testing.</p>
${(['email', 'sms'] as const).map(channel => {
    const { allowed, available } = preferences[channel];
    const label = channel === 'email' ? 'Email' : 'SMS';
    return `<form method="post" class="settings" action="/auth/member/communications">
<input type="hidden" name="channel" value="${channel}">
<label>${label} updates
<select name="allowed"><option value="false"${allowed ? '' : ' selected'}>Opted out</option>
<option value="true"${allowed ? ' selected' : ''}${available ? '' : ' disabled'}>Opted in</option></select></label>
${available ? '' : '<p>No fictional contact is on file for this channel.</p>'}
<button class="button">Save ${label} preference</button></form>`;
  }).join('')}</section>`;
}
