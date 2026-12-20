// Bir JS dosyasındaki ifadeyi CDP ile çalıştırır: node scripts/cdp-run-file.mjs <file.js>
import { readFileSync } from 'node:fs';

const expr = readFileSync(process.argv[2], 'utf8');
const targets = await fetch('http://127.0.0.1:9222/json').then((r) => r.json());
const page = targets.find((t) => t.type === 'page');
if (!page) {
  console.error('no page');
  process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
if (r.result?.exceptionDetails) {
  console.log(JSON.stringify({ error: r.result.exceptionDetails.text }));
} else {
  console.log(JSON.stringify(r.result?.result?.value));
}
ws.close();
