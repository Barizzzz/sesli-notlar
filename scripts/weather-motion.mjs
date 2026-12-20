// Her hava koşulu varyantı için iki kare alır; hareket farkı sonra Python ile ölçülür.
import { mkdirSync, writeFileSync } from 'node:fs';

const variants = [
  ['sunny', false, 'Güneşli', 24],
  ['partly', false, 'Parçalı bulutlu', 13],
  ['cloudy', false, 'Bulutlu', 13],
  ['overcast', false, 'Kapalı', 10],
  ['rain', false, 'Yağmurlu', 9],
  ['shower', false, 'Sağanak yağışlı', 8],
  ['snow', false, 'Kar yağışlı', -2],
  ['sleet', false, 'Karla karışık yağmur', 1],
  ['storm', false, 'Gök gürültülü sağanak', 7],
  ['fog', false, 'Sisli', 5],
  ['sunny', true, 'Açık', 3],
  ['partly', true, 'Parçalı bulutlu', 3],
];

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
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync('variant-frames', { recursive: true });
await send('Emulation.setDefaultBackgroundColorOverride', {
  color: { r: 0.078, g: 0.067, b: 0.05, a: 1 },
});

for (const [kind, isNight, label, tempC] of variants) {
  const key = `${kind}${isNight ? '-night' : ''}`;
  const snapshot = {
    kind,
    isNight,
    label,
    tempC,
    city: 'Bigadiç Osmanca',
    fetchedAt: Date.now(),
    observedAt: Date.now(),
  };
  await evaluate(
    `localStorage.setItem('weather-cache-v1', ${JSON.stringify(
      JSON.stringify({ city: 'Bigadiç Osmanca', snapshot })
    )}); location.reload(); 'ok'`
  );
  await sleep(2500);
  const clip = { x: 96, y: 130, width: 112, height: 112, scale: 3 };
  const shots = [];
  for (let i = 0; i < 4; i++) {
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      clip,
      captureBeyondViewport: false,
    });
    if (shot.result?.data) shots.push(shot.result.data);
    await sleep(420);
  }
  shots.forEach((b64, i) =>
    writeFileSync(`variant-frames/${key}-${i}.png`, Buffer.from(b64, 'base64'))
  );
  const cls = await evaluate(
    `document.querySelector('.analog-clock .weather-scene')?.getAttribute('class') ?? 'NONE'`
  );
  console.log(key, '=>', cls);
}

await evaluate(`localStorage.removeItem('weather-cache-v1'); location.reload(); 'ok'`);
await sleep(1500);
await send('Emulation.setDefaultBackgroundColorOverride', {});
ws.close();
