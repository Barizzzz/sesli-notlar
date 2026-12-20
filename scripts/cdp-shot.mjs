// WebView2 sayfasının ekran görüntüsünü CDP ile alır: node scripts/cdp-shot.mjs <out.png> [bgHex]
import { writeFileSync } from 'node:fs';

const out = process.argv[2] || 'shot.png';
const bg = process.argv[3] || '#cfd8e3';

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

const rgb = bg.replace('#', '');
const color = {
  r: parseInt(rgb.slice(0, 2), 16) / 255,
  g: parseInt(rgb.slice(2, 4), 16) / 255,
  b: parseInt(rgb.slice(4, 6), 16) / 255,
  a: 1,
};
await send('Emulation.setDefaultBackgroundColorOverride', { color });
const shot = await send('Page.captureScreenshot', {
  format: 'png',
  clip: { x: 0, y: 0, width: 304, height: 800, scale: 2 },
  captureBeyondViewport: false,
});
await send('Emulation.setDefaultBackgroundColorOverride', {});

if (!shot.result?.data) {
  console.error('capture failed', JSON.stringify(shot).slice(0, 300));
  process.exit(1);
}
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('saved', out);
ws.close();
