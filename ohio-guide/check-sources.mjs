import { sources } from './catalog.mjs';

let failed = 0;
for (const [id, item] of Object.entries(sources)) {
  try {
    const response = await fetch(item.url, { method: 'GET', redirect: 'manual',
      signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    if (item.sha256) {
      const reader = response.body.getReader();
      const chunks = [];
      let length = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > 2_000_000) {
          await reader.cancel();
          throw new Error('source exceeded review size limit');
        }
        chunks.push(Buffer.from(value));
      }
      const digest = Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.concat(chunks))).toString('hex');
      if (digest !== item.sha256) throw new Error('official form bytes changed');
    } else await response.body?.cancel();
    console.log(id + ' reachable' + (item.sha256 ? ' and hash matched' : ''));
  } catch (error) {
    failed++;
    console.error(id + ' requires review: ' + error.message);
  }
}
if (failed) process.exitCode = 1;
