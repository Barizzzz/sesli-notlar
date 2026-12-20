// Hava koşulu varyantlarını önbelleğe yazıp ekran görüntüsü alır.
// Kullanım: node scripts/weather-variants.mjs
import { writeFileSync } from 'node:fs';

const variants = [
  { kind: 'sunny', isNight: false, label: 'Güneşli', tempC: 24 },
  { kind: 'partly', isNight: false, label: 'Parçalı bulutlu', tempC: 13 },
  { kind: 'cloudy', isNight: false, label: 'Bulutlu', tempC: 13 },
  { kind: 'overcast', isNight: false, label: 'Kapalı', tempC: 10 },
  { kind: 'rain', isNight: false, label: 'Yağmurlu', tempC: 9 },
  { kind: 'shower', isNight: false, label: 'Sağanak yağışlı', tempC: 8 },
  { kind: 'snow', isNight: false, label: 'Kar yağışlı', tempC: -2 },
  { kind: 'sleet', isNight: false, label: 'Karla karışık yağmur', tempC: 1 },
  { kind: 'storm', isNight: false, label: 'Gök gürültülü sağanak', tempC: 7 },
  { kind: 'fog', isNight: false, label: 'Sisli', tempC: 5 },
  { kind: 'sunny', isNight: true, label: 'Açık', tempC: 3 },
  { kind: 'partly', isNight: true, label: 'Parçalı bulutlu', tempC: 3 },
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

const only = process.argv[2] ? process.argv[2].split(',') : null;

for (const v of variants) {
  const key = `${v.kind}${v.isNight ? '-night' : ''}`;
  if (only && !only.includes(key)) continue;
  const snapshot = {
    kind: v.kind,
    isNight: v.isNight,
    label: v.label,
    tempC: v.tempC,
    city: 'Bigadiç Osmanca',
    fetchedAt: Date.now(),
    observedAt: Date.now(),
  };
  await evaluate(
    `localStorage.setItem('weather-cache-v1', ${JSON.stringify(
      JSON.stringify({ city: 'Bigadiç Osmanca', snapshot })
    )}); location.reload(); 'ok'`
  );
  await sleep(2600);
  // Sahnenin gerçekten geldiğini doğrula
  const info = await evaluate(
    `(() => { const el = document.querySelector('.analog-clock'); return JSON.stringify({ scene: el?.querySelector('.weather-scene')?.getAttribute('class') ?? null, label: el?.querySelector('.clock-weather-label')?.textContent ?? null }); })()`
  );
  console.log(key, info);

  await send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0.078, g: 0.067, b: 0.05, a: 1 },
  });
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: 304, height: 304, scale: 2 },
    captureBeyondViewport: false,
  });
  await send('Emulation.setDefaultBackgroundColorOverride', {});
  if (shot.result?.data) {
    writeFileSync(`hava-${key}.png`, Buffer.from(shot.result.data, 'base64'));
  } else {
    console.error('capture failed', key);
  }
}

// Test sonrası gerçek veriyi geri yükle
await evaluate(`localStorage.removeItem('weather-cache-v1'); location.reload(); 'ok'`);
await sleep(1500);
ws.close();
