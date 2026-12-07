const sessionStatus = document.getElementById('sandbox-session');
const result = document.getElementById('sandbox-result');
const historyList = document.getElementById('sandbox-history-list');
const buttons = [...document.querySelectorAll('[data-account], [id^="sandbox-"][type="button"]')];

async function api(path, method = 'GET', payload) {
  const options = payload === undefined
    ? { method }
    : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
  const response = await fetch('/api/member-sandbox' + path, options);
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Open this page through the local sandbox server.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function clearHistory() {
  historyList.replaceChildren();
  historyList.hidden = true;
}

async function updateSession() {
  try {
    const session = await api('/session');
    sessionStatus.textContent = session.displayName + (session.premium ? ' · Guide access active' : ' · Guide access unavailable');
  } catch (error) {
    sessionStatus.textContent = error.message;
  }
}

async function run(action) {
  for (const button of buttons) button.disabled = true;
  clearHistory();
  try {
    await action();
  } catch (error) {
    result.textContent = error.message;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}

for (const button of document.querySelectorAll('[data-account]')) {
  button.addEventListener('click', () => run(async () => {
    await api('/session', 'POST', { account: button.dataset.account });
    await updateSession();
    result.textContent = 'Sample account selected.';
  }));
}

document.getElementById('sandbox-logout').addEventListener('click', () => run(async () => {
  await api('/session', 'DELETE');
  await updateSession();
  result.textContent = 'Signed out.';
}));

document.getElementById('sandbox-reply').addEventListener('click', () => run(async () => {
  const reply = await api('/reply', 'POST', {
    topic: document.getElementById('sandbox-topic').value,
    save: document.getElementById('sandbox-save').checked,
  });
  result.textContent = reply.reply + (reply.saved ? ' Saved to the sample account.' : '');
}));

document.getElementById('sandbox-history').addEventListener('click', () => run(async () => {
  const { conversations } = await api('/conversations');
  result.textContent = conversations.length ? 'Saved sample replies' : 'No saved replies.';
  for (const { reply } of conversations) {
    const item = document.createElement('li');
    item.textContent = reply;
    historyList.append(item);
  }
  historyList.hidden = !conversations.length;
}));

updateSession();
