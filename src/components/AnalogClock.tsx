import { useEffect, useState } from 'react';
import clockFace from '../assets/clock-face.png';
import type { WeatherKind } from '../utils/weather';
import { WeatherScene } from './WeatherScene';

export interface ClockWeather {
  kind: WeatherKind;
  isNight?: boolean;
  label: string;
  tempC: number;
  city: string;
}

interface AnalogClockProps {
  className?: string;
  /** Hava durumu varsa kadranın sol iç bölgesinde canlı sahne + kısa bilgi gösterilir. */
  weather?: ClockWeather | null;
}

/**
 * Kadran üzerindeki kısa şehir adı.
 *
 * Kullanıcı "Bigadiç Osmanca" gibi mahalle/bölge adıyla şehir seçtiğinde
 * kadranda yalnızca ilk kelime (ör. "Bigadiç") gösterilir; tam ad
 * erişilebilirlik metninde ve ayarlarda korunur.
 */
function shortCityName(city: string): string {
  const first = city.trim().split(/\s+/)[0];
  return first || city;
}

/**
 * Linkteki vintage duvar saati (fotoğraf) + kendi canlı akrep/yelkovan/saniyemiz.
 *
 * Fotoğraftaki sabit kollar temizlenmiş, kadran dairesi dışı saydamdır; kollar
 * SVG olarak üzerine bindirilir ve gerçek zamana göre hareket eder.
 */
export function AnalogClock({ className, weather }: AnalogClockProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secondAngle = seconds * 6;
  const minuteAngle = minutes * 6;
  const hourAngle = hours * 30;

  const timeLabel = now.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day = now.getDate();
  const dateLabel = now.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
  });
  const displayCity = weather ? shortCityName(weather.city) : '';

  return (
    <div
      className={`analog-clock ${className ?? ''}`}
      role="img"
      aria-label={
        weather
          ? `Saat ${timeLabel}, ${dateLabel}. Hava durumu: ${weather.city}, ${weather.tempC} derece, ${weather.label}`
          : `Saat ${timeLabel}, ${dateLabel}`
      }
      title={
        weather
          ? `${timeLabel} · ${dateLabel} · ${weather.city} ${weather.tempC}° ${weather.label}`
          : `${timeLabel} · ${dateLabel}`
      }
    >
      <svg viewBox="0 0 800 800" aria-hidden="true">
        <defs>
          <filter id="clockHandShadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#1f1709" floodOpacity="0.5" />
          </filter>
          <filter id="dateBoxShadow" x="-30%" y="-30%" width="160%" height="180%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#1a1409" floodOpacity="0.55" />
          </filter>
          <linearGradient id="dateFrame" x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0%" stopColor="#807052" />
            <stop offset="35%" stopColor="#4a4030" />
            <stop offset="72%" stopColor="#241f17" />
            <stop offset="100%" stopColor="#120f0b" />
          </linearGradient>
          <linearGradient id="dateFace" x1="0" y1="0" x2="0.15" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#fbf8f0" />
            <stop offset="100%" stopColor="#eee8d8" />
          </linearGradient>
          <linearGradient id="dateGlass" x1="0" y1="0" x2="0.75" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
            <stop offset="22%" stopColor="#ffffff" stopOpacity="0.26" />
            <stop offset="46%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="78%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="dateTopShade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b2418" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2b2418" stopOpacity="0" />
          </linearGradient>
        </defs>

        <image href={clockFace} x="0" y="0" width="800" height="800" />

        {/* Eski saatlerdeki gibi cam kutulu gün penceresi; 3 yönünden
            kendi genişliği kadar (128 birim) sola, III'ün solundaki
            küçük dairenin üzerine kaydırıldı ve merkezi sabit tutularak
            %75 ölçeklendi. */}
        <g
          filter="url(#dateBoxShadow)"
          transform="translate(-128 0) translate(700 400) scale(0.75) translate(-700 -400)"
        >
          {/* Metal çerçeve */}
          <rect
            x="636"
            y="361"
            width="128"
            height="78"
            rx="15"
            fill="url(#dateFrame)"
            stroke="#0b0906"
            strokeWidth="2.2"
          />
          <rect
            x="637.8"
            y="362.8"
            width="124.4"
            height="74.4"
            rx="13.4"
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1.1"
          />

          {/* Cam arkasındaki krem zemin */}
          <rect x="644" y="369" width="112" height="62" rx="9" fill="url(#dateFace)" />

          {/* Gün sayısı */}
          <text
            x="700"
            y="400"
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="Georgia, 'Times New Roman', Times, serif"
            fontSize="44"
            fontWeight="700"
            fill="#2b251c"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="0.5"
          >
            {day}
          </text>

          {/* Cam yansıması */}
          <rect x="644" y="369" width="112" height="62" rx="9" fill="url(#dateGlass)" />
          <rect x="644" y="369" width="112" height="13" rx="9" fill="url(#dateTopShade)" />
          <path
            d="M654 431 L712 369 L730 369 L672 431 Z"
            fill="rgba(255, 255, 255, 0.14)"
          />

          {/* İç gölge / cam kenarı */}
          <rect
            x="644"
            y="369"
            width="112"
            height="62"
            rx="9"
            fill="none"
            stroke="rgba(43, 37, 28, 0.42)"
            strokeWidth="2"
          />
          <rect
            x="646"
            y="371"
            width="108"
            height="58"
            rx="7"
            fill="none"
            stroke="rgba(255, 255, 255, 0.4)"
            strokeWidth="0.9"
          />
        </g>

        {/* Hava durumu sahnesi: HTC hava widget'ından esinlenen canlı animasyon.
            Sahne merkezin hemen altına (x=400, y=428) yerleşir ve 1.64 ölçekle
            eski halinin iki katı büyüklüktedir; kısa bilgi (tek kelime şehir
            + derece, 2 kat font) sağ-alt boşlukta (x=416, y≈528–605) durur.
            Kollar sahnenin üzerinden geçer. */}
        {weather && (
          <g className="clock-weather">
            <WeatherScene
              kind={weather.kind}
              isNight={weather.isNight}
              cx={400}
              cy={428}
              scale={1.64}
            />
            <g className="clock-weather-label">
              <text
                x="416"
                y="564"
                textAnchor="middle"
                fontFamily="Georgia, 'Times New Roman', Times, serif"
                fontSize="38"
                fontWeight="700"
                fill="#4a3b28"
              >
                {displayCity} {weather.tempC}°
              </text>
              <text
                x="416"
                y="598"
                textAnchor="middle"
                fontFamily="Georgia, 'Times New Roman', Times, serif"
                fontSize="27"
                fontStyle="italic"
                fill="#6b5840"
              >
                {weather.label}
              </text>
            </g>
          </g>
        )}

        {/* Kollar (merkez 400,400) */}
        <g filter="url(#clockHandShadow)">
          <line
            x1="400"
            y1="428"
            x2="400"
            y2="148"
            stroke="#2b251c"
            strokeWidth="22"
            strokeLinecap="round"
            transform={`rotate(${hourAngle} 400 400)`}
          />
          <line
            x1="400"
            y1="444"
            x2="400"
            y2="58"
            stroke="#2b251c"
            strokeWidth="15"
            strokeLinecap="round"
            transform={`rotate(${minuteAngle} 400 400)`}
          />
          <line
            x1="400"
            y1="455"
            x2="400"
            y2="30"
            stroke="#9c3b2a"
            strokeWidth="5.5"
            strokeLinecap="round"
            transform={`rotate(${secondAngle} 400 400)`}
          />
        </g>

        {/* Merkez göbeği */}
        <circle cx="400" cy="400" r="28" fill="#2b251c" />
        <circle cx="400" cy="400" r="12" fill="#c9a86a" />
        <circle cx="400" cy="400" r="5.5" fill="#9c3b2a" />
      </svg>
    </div>
  );
}
