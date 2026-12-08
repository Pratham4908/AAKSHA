import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Cloud, Compass, LocateFixed, Search, Sun, Sunrise, Sunset, Thermometer } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { GoldenHourReport } from '../../services/goldenHourTypes';
import { useToast } from '../../context/ToastContext';

interface GoldenHourGuideProps {
  onRequestLocation: (cb: (coords: { lat: number; lng: number }) => void) => void;
}

const CITY_PRESETS = [
  { name: 'New Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
];

function formatLocalTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(11, 16) || iso;
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function GoldenHourGuide({ onRequestLocation }: GoldenHourGuideProps) {
  const { showToast } = useToast();
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string }>({
    lat: 28.6139,
    lng: 77.209,
    label: 'New Delhi',
  });
  const [cityQuery, setCityQuery] = useState('');
  const [report, setReport] = useState<GoldenHourReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [lightSetup, setLightSetup] = useState<'front' | 'side45' | 'backlight'>('side45');

  const loadReport = async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const data = await apiClient.getGoldenHour(lat, lng);
      setReport(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch solar forecast.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport(coords.lat, coords.lng);
  }, [coords.lat, coords.lng]);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery.trim())}&count=1&language=en&format=json`
      );
      const data = (await res.json()) as {
        results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
      };
      const first = data.results?.[0];
      if (!first) {
        showToast('City not found. Try a larger nearby city.', 'info');
        return;
      }
      setCoords({
        lat: first.latitude,
        lng: first.longitude,
        label: `${first.name}${first.country ? `, ${first.country}` : ''}`,
      });
    } catch {
      showToast('City lookup failed.', 'error');
    }
  };

  const handleUseMyLocation = () => {
    onRequestLocation(({ lat, lng }) => {
      setCoords({ lat, lng, label: `My Location (${lat.toFixed(2)}, ${lng.toFixed(2)})` });
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Sun className="h-3.5 w-3.5" />
            Golden Hour & Sun Direction Planner
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Best Outdoor Light Times
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Powered by NOAA solar elevation equations + live Open-Meteo cloud cover (100% free, zero API cost).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearchCity} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 theme-text-muted" />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search any city..."
                className="theme-input w-44 rounded-xl py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="theme-btn-secondary rounded-xl px-3 py-1.5 text-xs font-medium"
            >
              Go
            </button>
          </form>

          <button
            type="button"
            onClick={handleUseMyLocation}
            className="theme-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Use GPS
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs theme-text-muted">Quick cities:</span>
        {CITY_PRESETS.map((city) => (
          <button
            key={city.name}
            type="button"
            onClick={() => setCoords({ lat: city.lat, lng: city.lng, label: city.name })}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              coords.label === city.name
                ? 'theme-pill-accent font-semibold'
                : 'theme-btn-secondary theme-text-muted'
            }`}
          >
            {city.name}
          </button>
        ))}
      </div>

      {loading && !report && (
        <div className="studio-card rounded-2xl p-8 text-center text-sm theme-text-muted">
          Calculating sun trajectory & cloud forecast...
        </div>
      )}

      {report && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="studio-card-highlight rounded-2xl p-5 lg:col-span-2 flex flex-col justify-between">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider theme-text-accent">
                    {coords.label} · {report.location.timezone}
                  </div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold theme-text-primary">
                      {report.current.lightCondition}
                    </span>
                    <span className="theme-pill-success rounded-full px-2.5 py-0.5 text-xs font-semibold">
                      Light Score: {report.current.shootScore}/100
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 text-xs theme-text-secondary">
                  <div className="rounded-xl theme-bg-subtle border theme-border px-3 py-2 flex items-center gap-1.5">
                    <Cloud className="h-4 w-4 theme-text-accent" />
                    <span>{report.current.cloudCoverPct}% Clouds</span>
                  </div>
                  <div className="rounded-xl theme-bg-subtle border theme-border px-3 py-2 flex items-center gap-1.5">
                    <Thermometer className="h-4 w-4 theme-text-accent" />
                    <span>{report.current.temperatureC}°C · UV {report.current.uvIndex}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border theme-border theme-bg-subtle p-4 text-sm theme-text-primary leading-relaxed">
                <span className="font-semibold theme-text-accent">Coach Tip right now: </span>
                {report.current.advice}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl theme-bg-subtle border theme-border p-3">
                  <div className="theme-text-muted flex items-center gap-1">
                    <Sunrise className="h-3.5 w-3.5 theme-text-accent" /> Sunrise
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold theme-text-primary">
                    {formatLocalTime(report.sunTimes.sunriseIso)}
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3">
                  <div className="theme-text-muted flex items-center gap-1">
                    <Sunset className="h-3.5 w-3.5 theme-text-accent" /> Sunset
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold theme-text-primary">
                    {formatLocalTime(report.sunTimes.sunsetIso)}
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3">
                  <div className="theme-text-muted">Sun Elevation</div>
                  <div className="mt-1 font-mono text-sm font-semibold theme-text-primary">
                    {report.current.solarElevationDeg}°
                  </div>
                </div>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3">
                  <div className="theme-text-muted">Sun Bearing</div>
                  <div className="mt-1 font-mono text-sm font-semibold theme-text-primary">
                    {report.current.solarAzimuthDeg}° ({report.current.solarAzimuthCompass})
                  </div>
                </div>
              </div>
            </div>

            {/* Sun Azimuth Compass */}
            <div className="studio-card rounded-2xl p-5 flex flex-col items-center justify-center text-center">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider theme-text-muted">
                <Compass className="h-3.5 w-3.5 theme-text-accent" />
                Sun Direction Compass
              </div>

              <svg viewBox="0 0 180 180" className="my-3 h-40 w-40">
                <circle
                  cx="90"
                  cy="90"
                  r="72"
                  fill="var(--bg-subtle)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="90"
                  cy="90"
                  r="46"
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                />
                <text x="90" y="28" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="700">
                  N
                </text>
                <text x="152" y="94" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="700">
                  E
                </text>
                <text x="90" y="160" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="700">
                  S
                </text>
                <text x="28" y="94" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="700">
                  W
                </text>

                <g transform={`rotate(${report.windows.eveningGoldenHour.sunAzimuthDeg} 90 90)`}>
                  <circle cx="90" cy="24" r="5" fill="var(--accent)" opacity="0.55" />
                </g>

                <motion.g
                  initial={{ rotate: 0 }}
                  animate={{ rotate: report.current.solarAzimuthDeg }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  style={{ originX: '90px', originY: '90px' }}
                >
                  <line
                    x1="90"
                    y1="90"
                    x2="90"
                    y2="30"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="90" cy="28" r="7" fill="var(--accent)" />
                </motion.g>
                <circle cx="90" cy="90" r="4" fill="var(--text-primary)" />
              </svg>

              <p className="text-xs theme-text-muted leading-relaxed">
                Solid marker = current sun ({report.current.solarAzimuthCompass}). Soft ring = sunset bearing (
                {report.windows.eveningGoldenHour.sunAzimuthCompass}).
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.values(report.windows).map((win) => {
              const isGold = win.label.includes('Golden');
              return (
                <div
                  key={win.label}
                  className="studio-card studio-card-interactive rounded-2xl p-4"
                  style={isGold ? { borderColor: 'var(--accent-border)' } : undefined}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold ${
                        isGold ? 'theme-text-accent' : 'theme-text-primary'
                      }`}
                    >
                      {win.label}
                    </span>
                    <span className="rounded-md theme-bg-subtle px-2 py-0.5 font-mono text-[11px] theme-text-secondary">
                      {win.sunAzimuthCompass}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-lg font-bold theme-text-primary">
                    {formatLocalTime(win.startIso)} – {formatLocalTime(win.endIso)}
                  </div>
                  <p className="mt-2 text-xs theme-text-muted leading-relaxed">{win.recommendation}</p>
                </div>
              );
            })}
          </div>

          {/* Sun-to-Camera Position Simulator */}
          <div className="studio-card rounded-2xl p-5 grid gap-5 md:grid-cols-12 items-center">
            <div className="space-y-3 md:col-span-7">
              <div className="text-xs font-semibold uppercase tracking-wider theme-text-accent">
                Interactive Sun-to-Camera Setup Guide
              </div>
              <h3 className="text-base font-bold theme-text-primary">
                Where Should You Stand Relative to the Sun ({report.windows.eveningGoldenHour.sunAzimuthCompass})?
              </h3>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'side45', label: '45° Side Sculpt (Best)' },
                    { id: 'front', label: 'Front Glow' },
                    { id: 'backlight', label: 'Backlit Hair Rim' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLightSetup(opt.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      lightSetup === opt.id
                        ? 'theme-pill-accent font-semibold'
                        : 'theme-btn-secondary theme-text-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs leading-relaxed theme-text-secondary">
                {lightSetup === 'side45'
                  ? `Place the sun at 45° to the side of your subject (${report.windows.eveningGoldenHour.sunAzimuthCompass}). This adds gentle natural depth across cheekbones without harsh squinting.`
                  : lightSetup === 'front'
                    ? `Stand with your back toward ${report.windows.eveningGoldenHour.sunAzimuthCompass} so warm golden light falls evenly across your subject’s face (keep sun below 15° so they don’t squint).`
                    : `Put the sun directly behind your subject (${report.windows.eveningGoldenHour.sunAzimuthCompass}) and tap-to-expose slightly down on their face for a dreamy glowing hair rim or dramatic silhouette.`}
              </p>
            </div>

            <div className="flex justify-center md:col-span-5">
              <svg viewBox="0 0 220 140" className="h-36 w-56 rounded-2xl theme-bg-subtle border theme-border p-2">
                {/* Sun */}
                <circle
                  cx={lightSetup === 'front' ? 182 : lightSetup === 'side45' ? 170 : 38}
                  cy={lightSetup === 'side45' ? 28 : 70}
                  r="14"
                  fill="var(--accent)"
                />
                <text
                  x={lightSetup === 'front' ? 182 : lightSetup === 'side45' ? 170 : 38}
                  y={lightSetup === 'side45' ? 32 : 74}
                  textAnchor="middle"
                  fill="var(--accent-fg)"
                  fontSize="8"
                  fontWeight="800"
                >
                  SUN
                </text>
                {/* Subject in center */}
                <circle cx="110" cy="70" r="14" fill="var(--bg-surface-elevated)" stroke="var(--success)" strokeWidth="2" />
                <text x="110" y="73" textAnchor="middle" fill="var(--text-primary)" fontSize="8" fontWeight="700">
                  SUBJ
                </text>
                {/* Camera on right */}
                <rect x="166" y="102" width="32" height="20" rx="5" fill="var(--bg-surface-elevated)" stroke="var(--accent)" strokeWidth="1.5" />
                <text x="182" y="115" textAnchor="middle" fill="var(--text-primary)" fontSize="8" fontWeight="700">
                  CAM
                </text>
                <line x1="166" y1="106" x2="122" y2="76" stroke="var(--success)" strokeDasharray="3 3" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          <div className="studio-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold theme-text-primary">Next 24 Hours Outdoor Light Quality</h3>
            <p className="text-xs theme-text-muted mb-4">
              Combines solar angle + cloud diffusion (20–55% clouds often produces the softest golden light).
            </p>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {report.hourlyForecast.slice(0, 24).map((slot, idx) => {
                const barBg =
                  slot.lightCondition === 'Golden Hour'
                    ? 'var(--accent)'
                    : slot.lightCondition === 'Soft Daylight'
                      ? 'var(--success)'
                      : slot.lightCondition === 'Harsh Midday'
                        ? 'var(--danger)'
                        : slot.lightCondition === 'Blue Hour'
                          ? '#38bdf8'
                          : 'var(--text-muted)';
                return (
                  <div
                    key={`${slot.timeIso}-${idx}`}
                    className="flex min-w-[66px] flex-col items-center rounded-xl border theme-border theme-bg-subtle p-2.5 text-center"
                  >
                    <span className="font-mono text-[11px] theme-text-muted">{slot.hourLabel}</span>
                    <div className="my-2 flex h-16 w-4 items-end rounded-full theme-bg-elevated p-0.5">
                      <div
                        className="w-full rounded-full transition-all duration-500"
                        style={{ height: `${slot.shootScore}%`, backgroundColor: barBg }}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold theme-text-primary">{slot.shootScore}</span>
                    <span className="mt-0.5 text-[9px] theme-text-muted leading-tight">
                      {slot.lightCondition}
                    </span>
                    <span className="mt-0.5 text-[9px] theme-text-accent">{slot.cloudCoverPct}% cld</span>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
