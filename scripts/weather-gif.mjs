// CDP ile ardışık kareler alıp hava sahnesinin animasyonunu GIF yapar.
// Kullanım: node scripts/weather-gif.mjs <out.gif> [frameCount] [intervalMs]
import { mkdirSync, writeFileSync } from 'node:fs';

const out = process.argv[2] || 'hava-animasyon.gif';
const count = Number(process.argv[3] || 16);
const interval = Number(process.argv[4] || 180);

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Emulation.setDefaultBackgroundColorOverride', {
  color: { r: 0.078, g: 0.067, b: 0.05, a: 1 },
});

// Sadece saatin alt-orta hava bölgesini kırp (760px ölçekli ekran görüntüsünde).
const frames = [];
for (let i = 0; i < count; i++) {
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 96, y: 130, width: 112, height: 112, scale: 3 },
    captureBeyondViewport: false,
  });
  if (shot.result?.data) {
    frames.push(Buffer.from(shot.result.data, 'base64'));
  }
  await sleep(interval);
}
await send('Emulation.setDefaultBackgroundColorOverride', {});

// Kareleri tek bir dosyaya yaz (Pillow GIF'e çevirecek).
const dir = process.argv[5] || 'gif-frames';
mkdirSync(dir, { recursive: true });
frames.forEach((buf, i) => writeFileSync(`${dir}/frame-${String(i).padStart(2, '0')}.png`, buf));
console.log(`wrote ${frames.length} frames to ${dir}/`);
ws.close();
