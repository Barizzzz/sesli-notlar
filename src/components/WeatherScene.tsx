import { useId } from 'react';
import type { WeatherKind } from '../utils/weather';

interface WeatherSceneProps {
  kind: WeatherKind;
  /** Gece ise güneş yerine ay ve yıldızlar çizilir. */
  isNight?: boolean;
  /** Sahnenin yerleşeceği SVG koordinatları (800x800 kadran uzayı). */
  cx: number;
  cy: number;
  /** Sahne ölçeği. */
  scale?: number;
}

/**
 * HTC hava durumu widget'ından esinlenen canlı hava sahnesi.
 *
 * Kadran üzerine şeffaf bir katman olarak çizilir. Her animasyonlu öğe, sabit
 * konumunu taşıyan bir sarmalayıcı `<g transform="...">` içinde durur; CSS
 * animasyonu yalnızca iç grupta çalışır. Böylece SVG `transform` niteliği ile
 * CSS `transform` çakışmaz (aksi halde bulutlar merkeze sıçrar ve hareket
 * görünmez olur).
 *
 * Hareketler bilinçli olarak belirgindir: güneş ışınları düzensiz uzunlukta
 * olduğundan dönüş açıkça görülür, bulutlar güneşin önünden geçer, yağmur
 * damlaları eğik düşer, kar taneleri salınır, şimşek çakar, sis katmanları
 * sürüklenir. Tamamı CSS animasyonudur.
 */
export function WeatherScene({ kind, isNight = false, cx, cy, scale = 1 }: WeatherSceneProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `${name}-${uid}`;

  const sunny = kind === 'sunny' || kind === 'partly' || kind === 'fog';
  const darkCloud =
    kind === 'overcast' ||
    kind === 'rain' ||
    kind === 'shower' ||
    kind === 'storm' ||
    kind === 'snow' ||
    kind === 'sleet';
  const showRain = kind === 'rain' || kind === 'shower' || kind === 'storm' || kind === 'sleet';
  const showSnow = kind === 'snow' || kind === 'sleet';

  return (
    <g
      className={`weather-scene weather-scene-${kind}`}
      transform={`translate(${cx} ${cy}) scale(${scale})`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id('sunGlow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff3b0" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffd35c" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('cloud')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#f4f6fa" />
          <stop offset="100%" stopColor="#cfd8e6" />
        </linearGradient>
        <linearGradient id={id('cloudDark')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c9d1de" />
          <stop offset="60%" stopColor="#9faabd" />
          <stop offset="100%" stopColor="#7b879c" />
        </linearGradient>
        <linearGradient id={id('rain')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a9d4ff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#4a9bee" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id={id('fog')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sıcak hafif hale */}
      {sunny && !isNight && (
        <g className="wx-glow-wrap">
          <circle className="wx-glow" r="66" fill={`url(#${id('sunGlow')})`} />
        </g>
      )}

      {/* ---------------- Güneş ---------------- */}
      {sunny && !isNight && (
        <g className="wx-sun">
          {/* Düzensiz uzunluk/açılar: dönüş net görülür. */}
          <g className="wx-sun-rays" stroke="#ffcf4d" strokeLinecap="round">
            {[
              [0, 52, 6.4],
              [26, 64, 5.2],
              [55, 48, 6.2],
              [88, 66, 5.0],
              [118, 50, 6.4],
              [152, 62, 5.2],
              [182, 47, 6.0],
              [210, 65, 5.4],
              [240, 51, 6.2],
              [270, 66, 5.0],
              [300, 48, 6.4],
              [330, 62, 5.2],
            ].map(([deg, len, w], i) => {
              const a = (deg * Math.PI) / 180;
              const r1 = 32;
              return (
                <line
                  key={i}
                  x1={Math.cos(a) * r1}
                  y1={Math.sin(a) * r1}
                  x2={Math.cos(a) * len}
                  y2={Math.sin(a) * len}
                  strokeWidth={w}
                />
              );
            })}
          </g>
          <circle r="27" fill="#ffd75e" />
          <circle r="27" fill="none" stroke="#fff6c9" strokeWidth="2.5" />
          <circle r="15" fill="#ffe68a" opacity="0.55" />
          {/* Yörüngede dönen kıvılcımlar */}
          <g className="wx-sparkles">
            <circle className="wx-sparkle" cx="48" cy="0" r="3.4" fill="#fff2b0" />
            <circle
              className="wx-sparkle"
              cx={Math.cos((120 * Math.PI) / 180) * 48}
              cy={Math.sin((120 * Math.PI) / 180) * 48}
              r="2.4"
              fill="#fff2b0"
              style={{ animationDelay: '0.5s' }}
            />
            <circle
              className="wx-sparkle"
              cx={Math.cos((240 * Math.PI) / 180) * 48}
              cy={Math.sin((240 * Math.PI) / 180) * 48}
              r="2.8"
              fill="#fff2b0"
              style={{ animationDelay: '1s' }}
            />
          </g>
        </g>
      )}

      {/* ---------------- Ay ---------------- */}
      {sunny && isNight && (
        <g className="wx-moon">
          <g className="wx-glow-wrap">
            <circle className="wx-glow" r="54" fill="#c9d6ff" opacity="0.22" />
          </g>
          <g className="wx-moon-sway">
            <path
              d="M10 -30 A32 32 0 1 0 10 30 A25 25 0 1 1 10 -30 Z"
              fill="#f6f1cf"
              stroke="#fff9dd"
              strokeWidth="1.5"
            />
          </g>
          <g className="wx-stars" fill="#fff6c9">
            {[
              [-48, -24, 2.8],
              [44, -34, 2.2],
              [40, 24, 2.4],
              [-38, 32, 2],
              [4, -40, 1.8],
            ].map(([x, y, r], i) => (
              <circle
                key={i}
                className="wx-star"
                cx={x}
                cy={y}
                r={r}
                style={{ animationDelay: `${i * 0.45}s` }}
              />
            ))}
          </g>
        </g>
      )}

      {/* ---------------- Bulutlar ---------------- */}
      {kind !== 'sunny' && (
        <g className={`wx-clouds wx-clouds-${kind}`}>
          {kind === 'partly' && (
            <>
              <g transform="translate(-30 -32) scale(0.72)">
                <g className="wx-cloud wx-cloud-back">
                  <CloudBody fill={`url(#${id('cloud')})`} />
                </g>
              </g>
              <g transform="translate(16 -6) scale(0.92)">
                <g className="wx-cloud wx-cloud-front">
                  <CloudBody fill={`url(#${id('cloud')})`} />
                </g>
              </g>
            </>
          )}
          {(kind === 'cloudy' || kind === 'fog') && (
            <>
              <g transform="translate(-26 -34) scale(0.76)">
                <g className="wx-cloud wx-cloud-back">
                  <CloudBody fill={`url(#${id('cloud')})`} />
                </g>
              </g>
              <g transform="translate(20 -4) scale(0.92)">
                <g className="wx-cloud wx-cloud-front">
                  <CloudBody fill={`url(#${id('cloud')})`} />
                </g>
              </g>
            </>
          )}
          {darkCloud && (
            <>
              <g transform="translate(-28 -32) scale(0.86)">
                <g className="wx-cloud wx-cloud-back">
                  <CloudBody fill={`url(#${id('cloudDark')})`} />
                </g>
              </g>
              <g transform="translate(14 -6) scale(1)">
                <g className="wx-cloud wx-cloud-front">
                  <CloudBody fill={`url(#${id('cloudDark')})`} />
                </g>
              </g>
            </>
          )}
        </g>
      )}

      {/* Açık havada ince bulutlar güneşin önünden süzülür */}
      {kind === 'sunny' && (
        <g className="wx-clouds wx-clouds-sunny">
          <g transform="translate(-38 -34) scale(0.5)">
            <g className="wx-cloud wx-cloud-back">
              <CloudBody fill={`url(#${id('cloud')})`} />
            </g>
          </g>
          <g transform="translate(36 -14) scale(0.42)">
            <g className="wx-cloud wx-cloud-front">
              <CloudBody fill={`url(#${id('cloud')})`} />
            </g>
          </g>
        </g>
      )}

      {/* ---------------- Yağmur ---------------- */}
      {showRain && (
        <g
          className={`wx-rain wx-rain-${kind}`}
          stroke={`url(#${id('rain')})`}
          strokeWidth={kind === 'shower' || kind === 'storm' ? 6 : 5}
          strokeLinecap="round"
        >
          {Array.from({ length: kind === 'rain' ? 9 : 12 }).map((_, i) => {
            const x = -46 + (i % 9) * 11.5 + (i > 8 ? 6 : 0);
            const row = i > 8 ? 12 : 0;
            return (
              <line
                key={i}
                className="wx-drop"
                style={{
                  animationDelay: `${((i * 0.11) % 0.7).toFixed(2)}s`,
                  animationDuration: `${kind === 'rain' ? 0.72 : 0.55}s`,
                }}
                x1={x}
                y1={16 + row}
                x2={x - 13}
                y2={40 + row}
              />
            );
          })}
        </g>
      )}

      {/* ---------------- Kar ---------------- */}
      {showSnow && (
        <g className="wx-snow" fill="#ffffff">
          {Array.from({ length: kind === 'snow' ? 12 : 6 }).map((_, i) => (
            <circle
              key={i}
              className="wx-flake"
              style={{
                animationDelay: `${((i * 0.26) % 2.2).toFixed(2)}s`,
                animationDuration: `${2 + (i % 4) * 0.45}s`,
              }}
              cx={-48 + (i % 6) * 19 + (i > 5 ? 9 : 0)}
              cy={16 + (i > 5 ? 8 : 0)}
              r={i % 3 === 0 ? 4 : 3}
            />
          ))}
        </g>
      )}

      {/* ---------------- Şimşek ---------------- */}
      {kind === 'storm' && (
        <g
          className="wx-lightning"
          stroke="#ffe36e"
          strokeWidth="6.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        >
          <polyline className="wx-bolt" points="-20,6 -6,6 -22,32 0,32 -12,62" />
          <polyline
            className="wx-bolt wx-bolt-2"
            points="22,10 34,10 24,28 40,28 30,52"
            style={{ animationDelay: '0.5s', animationDuration: '3.2s' }}
          />
        </g>
      )}

      {/* ---------------- Sis ---------------- */}
      {kind === 'fog' && (
        <g className="wx-fog">
          {[0, 1, 2, 3].map((i) => (
            <ellipse
              key={i}
              className="wx-fog-band"
              style={{ animationDelay: `${i * 0.7}s`, animationDuration: `${6 + i * 1.2}s` }}
              cx={-8 + (i % 2) * 10}
              cy={-6 + i * 14}
              rx={72}
              ry={10}
              fill={`url(#${id('fog')})`}
            />
          ))}
        </g>
      )}
    </g>
  );
}

/** Yumuşak, yuvarlak bulut gövdesi (merkez 0,0). */
function CloudBody({ fill }: { fill: string }) {
  return (
    <g>
      <ellipse cx="0" cy="0" rx="46" ry="24" fill={fill} />
      <circle cx="-26" cy="-14" r="20" fill={fill} />
      <circle cx="2" cy="-22" r="27" fill={fill} />
      <circle cx="30" cy="-10" r="19" fill={fill} />
      <ellipse cx="0" cy="10" rx="46" ry="16" fill={fill} />
    </g>
  );
}
