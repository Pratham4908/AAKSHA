// Pure NOAA-based solar astronomy + Open-Meteo weather integration for Golden Hour Guide
// 100% free, zero API key required.

export interface SolarWindow {
  label: string;
  startIso: string;
  endIso: string;
  sunAzimuthDeg: number;
  sunAzimuthCompass: string;
  recommendation: string;
}

export interface HourlyLightForecast {
  timeIso: string;
  hourLabel: string;
  solarElevationDeg: number;
  solarAzimuthDeg: number;
  cloudCoverPct: number;
  precipitationProbPct: number;
  uvIndex: number;
  temperatureC: number;
  lightCondition: 'Golden Hour' | 'Blue Hour' | 'Soft Daylight' | 'Harsh Midday' | 'Night';
  shootScore: number;
}

export interface GoldenHourReport {
  location: { lat: number; lng: number; timezone: string };
  current: {
    timeIso: string;
    solarElevationDeg: number;
    solarAzimuthDeg: number;
    solarAzimuthCompass: string;
    cloudCoverPct: number;
    uvIndex: number;
    temperatureC: number;
    lightCondition: string;
    shootScore: number;
    advice: string;
  };
  sunTimes: {
    sunriseIso: string;
    sunsetIso: string;
    solarNoonIso: string;
  };
  windows: {
    morningGoldenHour: SolarWindow;
    eveningGoldenHour: SolarWindow;
    morningBlueHour: SolarWindow;
    eveningBlueHour: SolarWindow;
  };
  hourlyForecast: HourlyLightForecast[];
  provider: string;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function azimuthToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const norm = ((deg % 360) + 360) % 360;
  return dirs[Math.round(norm / 45) % 8];
}

/**
 * Computes solar elevation and azimuth (clockwise from North, 0..360)
 * using NOAA solar position equations. Accurate within ~0.5 degrees.
 */
export function computeSolarPosition(date: Date, lat: number, lng: number): {
  elevationDeg: number;
  azimuthDeg: number;
} {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const jc = (jd - 2451545.0) / 36525.0;

  const geomMeanLongSun = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const geomMeanAnomSun = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const eccentEarthOrbit = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);

  const sinAnom = Math.sin(geomMeanAnomSun * DEG2RAD);
  const sin2Anom = Math.sin(2 * geomMeanAnomSun * DEG2RAD);
  const sin3Anom = Math.sin(3 * geomMeanAnomSun * DEG2RAD);

  const sunEqOfCtr =
    sinAnom * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    sin2Anom * (0.019993 - 0.000101 * jc) +
    sin3Anom * 0.000289;

  const sunTrueLong = geomMeanLongSun + sunEqOfCtr;
  const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * jc) * DEG2RAD);

  const meanObliqEcliptic =
    23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliqEcliptic + 0.00256 * Math.cos((125.04 - 1934.136 * jc) * DEG2RAD);

  const sunDeclin = Math.asin(Math.sin(obliqCorr * DEG2RAD) * Math.sin(sunAppLong * DEG2RAD)) * RAD2DEG;

  const varY = Math.tan((obliqCorr / 2) * DEG2RAD) ** 2;
  const eqOfTime =
    4 *
    RAD2DEG *
    (varY * Math.sin(2 * geomMeanLongSun * DEG2RAD) -
      2 * eccentEarthOrbit * sinAnom +
      4 * eccentEarthOrbit * varY * sinAnom * Math.cos(2 * geomMeanLongSun * DEG2RAD) -
      0.5 * varY * varY * Math.sin(4 * geomMeanLongSun * DEG2RAD) -
      1.25 * eccentEarthOrbit * eccentEarthOrbit * sin2Anom);

  const utcMinutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const trueSolarTime = ((utcMinutes + eqOfTime + 4 * lng) % 1440 + 1440) % 1440;
  let hourAngle = trueSolarTime / 4 - 180;
  if (hourAngle < -180) hourAngle += 360;

  const latRad = lat * DEG2RAD;
  const declRad = sunDeclin * DEG2RAD;
  const haRad = hourAngle * DEG2RAD;

  const cosZenith =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  const clampedCos = Math.max(-1, Math.min(1, cosZenith));
  const zenithDeg = Math.acos(clampedCos) * RAD2DEG;
  const elevationDeg = 90 - zenithDeg;

  let azimuthDeg = 0;
  const sinZenith = Math.sin(zenithDeg * DEG2RAD);
  if (sinZenith > 1e-6) {
    const num = Math.sin(latRad) * Math.cos(zenithDeg * DEG2RAD) - Math.sin(declRad);
    const den = Math.cos(latRad) * sinZenith;
    const rawAz = Math.acos(Math.max(-1, Math.min(1, num / den))) * RAD2DEG;
    azimuthDeg = hourAngle > 0 ? (rawAz + 180) % 360 : (540 - rawAz) % 360;
  }

  return {
    elevationDeg: Number(elevationDeg.toFixed(2)),
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
  };
}

export function classifyLightCondition(
  elevationDeg: number,
  cloudCoverPct: number
): HourlyLightForecast['lightCondition'] {
  if (elevationDeg < -6) return 'Night';
  if (elevationDeg < -1) return 'Blue Hour';
  if (elevationDeg <= 8) return 'Golden Hour';
  if (elevationDeg > 42 && cloudCoverPct < 40) return 'Harsh Midday';
  return 'Soft Daylight';
}

export function scoreShootingLight(
  elevationDeg: number,
  cloudCoverPct: number,
  precipProbPct: number
): number {
  let score = 50;
  if (elevationDeg >= -1 && elevationDeg <= 8) {
    // Golden hour peak
    score = 94;
    if (cloudCoverPct >= 15 && cloudCoverPct <= 55) score += 5; // dramatic warm clouds
    else if (cloudCoverPct > 85) score -= 18;
  } else if (elevationDeg >= -6 && elevationDeg < -1) {
    score = 82; // Blue hour
    if (cloudCoverPct > 80) score -= 12;
  } else if (elevationDeg > 8 && elevationDeg <= 32) {
    score = 78;
    if (cloudCoverPct >= 30 && cloudCoverPct <= 70) score += 8; // natural softbox
  } else if (elevationDeg > 32) {
    // High sun
    if (cloudCoverPct >= 55 && cloudCoverPct <= 85) {
      score = 76; // clouds act as giant diffuser!
    } else if (cloudCoverPct < 25) {
      score = 42; // harsh overhead shadows
    } else {
      score = 62;
    }
  } else {
    score = 30; // night / low ambient
  }

  if (precipProbPct >= 60) score -= 25;
  else if (precipProbPct >= 35) score -= 10;

  return Math.max(10, Math.min(99, Math.round(score)));
}

function findWindowAroundSunEvent(
  baseDate: Date,
  lat: number,
  lng: number,
  targetLow: number,
  targetHigh: number,
  isMorning: boolean
): { start: Date; end: Date; midAzimuth: number } {
  const startOfDay = new Date(baseDate);
  startOfDay.setUTCHours(0, 0, 0, 0);

  // Sample in 10-minute increments across a 36h window around target day in UTC
  const stepMs = 5 * 60 * 1000;
  const matches: Date[] = [];

  for (let offset = -6 * 60 * 60 * 1000; offset <= 30 * 60 * 60 * 1000; offset += stepMs) {
    const t = new Date(startOfDay.getTime() + offset);
    const { elevationDeg } = computeSolarPosition(t, lat, lng);
    const nextT = new Date(t.getTime() + stepMs);
    const { elevationDeg: nextElev } = computeSolarPosition(nextT, lat, lng);
    const rising = nextElev > elevationDeg;

    if (elevationDeg >= targetLow && elevationDeg <= targetHigh && rising === isMorning) {
      // keep the first cluster near baseDate local day
      if (Math.abs(t.getTime() - baseDate.getTime()) < 18 * 60 * 60 * 1000) {
        matches.push(t);
      }
    }
  }

  if (matches.length === 0) {
    const fallback = new Date(baseDate);
    return { start: fallback, end: new Date(fallback.getTime() + 45 * 60 * 1000), midAzimuth: isMorning ? 90 : 270 };
  }

  // Pick contiguous cluster closest to baseDate
  const start = matches[0];
  let end = matches[0];
  for (let i = 1; i < matches.length; i++) {
    if (matches[i].getTime() - end.getTime() <= stepMs * 2) {
      end = matches[i];
    } else {
      break;
    }
  }
  const mid = new Date((start.getTime() + end.getTime()) / 2);
  const { azimuthDeg } = computeSolarPosition(mid, lat, lng);
  return { start, end, midAzimuth: azimuthDeg };
}

const weatherCache = new Map<string, { expiresAt: number; data: GoldenHourReport }>();

export async function getGoldenHourReport(lat: number, lng: number): Promise<GoldenHourReport> {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const now = new Date();
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&hourly=cloud_cover,uv_index,precipitation_probability,temperature_2m` +
    `&daily=sunrise,sunset&timezone=auto&forecast_days=2`;

  let timezone = 'UTC';
  let sunriseIso = new Date(now.setHours(6, 0, 0, 0)).toISOString();
  let sunsetIso = new Date(now.setHours(18, 15, 0, 0)).toISOString();
  const hourlyForecast: HourlyLightForecast[] = [];
  const realNow = new Date();

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = (await res.json()) as {
        timezone?: string;
        utc_offset_seconds?: number;
        daily?: { sunrise?: string[]; sunset?: string[] };
        hourly?: {
          time?: string[];
          cloud_cover?: number[];
          uv_index?: number[];
          precipitation_probability?: number[];
          temperature_2m?: number[];
        };
      };

      timezone = json.timezone || 'UTC';
      const utcOffsetSec = json.utc_offset_seconds ?? 0;
      if (json.daily?.sunrise?.[0]) sunriseIso = json.daily.sunrise[0];
      if (json.daily?.sunset?.[0]) sunsetIso = json.daily.sunset[0];

      const times = json.hourly?.time || [];
      const clouds = json.hourly?.cloud_cover || [];
      const uvs = json.hourly?.uv_index || [];
      const precips = json.hourly?.precipitation_probability || [];
      const temps = json.hourly?.temperature_2m || [];

      for (let i = 0; i < Math.min(times.length, 30); i++) {
        // Open-Meteo local time string without Z -> convert to UTC using utcOffsetSec
        const localStr = times[i];
        const parsedUtcMs = Date.parse(`${localStr}:00Z`) - utcOffsetSec * 1000;
        const dt = Number.isNaN(parsedUtcMs) ? new Date(realNow.getTime() + i * 3600000) : new Date(parsedUtcMs);
        const solar = computeSolarPosition(dt, lat, lng);
        const cloud = clouds[i] ?? 25;
        const precip = precips[i] ?? 5;
        const uv = uvs[i] ?? 2;
        const temp = temps[i] ?? 24;

        hourlyForecast.push({
          timeIso: localStr,
          hourLabel: localStr.slice(11, 16),
          solarElevationDeg: solar.elevationDeg,
          solarAzimuthDeg: solar.azimuthDeg,
          cloudCoverPct: cloud,
          precipitationProbPct: precip,
          uvIndex: uv,
          temperatureC: temp,
          lightCondition: classifyLightCondition(solar.elevationDeg, cloud),
          shootScore: scoreShootingLight(solar.elevationDeg, cloud, precip),
        });
      }
    }
  } catch {
    // Graceful fallback purely from astronomical solar math if weather API is unreachable
  }

  if (hourlyForecast.length === 0) {
    for (let i = 0; i < 24; i++) {
      const dt = new Date(realNow.getTime() + i * 3600000);
      const solar = computeSolarPosition(dt, lat, lng);
      hourlyForecast.push({
        timeIso: dt.toISOString(),
        hourLabel: dt.toISOString().slice(11, 16),
        solarElevationDeg: solar.elevationDeg,
        solarAzimuthDeg: solar.azimuthDeg,
        cloudCoverPct: 25,
        precipitationProbPct: 5,
        uvIndex: Math.max(0, Math.round(solar.elevationDeg / 9)),
        temperatureC: 24,
        lightCondition: classifyLightCondition(solar.elevationDeg, 25),
        shootScore: scoreShootingLight(solar.elevationDeg, 25, 5),
      });
    }
  }

  const currentSolar = computeSolarPosition(realNow, lat, lng);
  const currentHourSample =
    hourlyForecast.find((h) => h.hourLabel === realNow.toISOString().slice(11, 13) + ':00') ||
    hourlyForecast[0];

  const morningGold = findWindowAroundSunEvent(realNow, lat, lng, -1, 8, true);
  const eveningGold = findWindowAroundSunEvent(realNow, lat, lng, -1, 8, false);
  const morningBlue = findWindowAroundSunEvent(realNow, lat, lng, -6, -1, true);
  const eveningBlue = findWindowAroundSunEvent(realNow, lat, lng, -6, -1, false);

  const curCond = classifyLightCondition(currentSolar.elevationDeg, currentHourSample.cloudCoverPct);
  const curScore = scoreShootingLight(
    currentSolar.elevationDeg,
    currentHourSample.cloudCoverPct,
    currentHourSample.precipitationProbPct
  );

  let advice = 'Position subjects facing open sky or shaded doorways for soft, flattering light.';
  if (curCond === 'Golden Hour') {
    advice = `Prime Golden Hour right now! Sun is at ${currentSolar.azimuthDeg}° (${azimuthToCompass(currentSolar.azimuthDeg)}). Face subject toward the sun for warm glow, or place sun behind hair for rim light.`;
  } else if (curCond === 'Blue Hour') {
    advice = 'Blue Hour ambient light — great for city lights, reflections, and moody portraits. Hold camera extra steady or brace on a ledge.';
  } else if (curCond === 'Harsh Midday') {
    advice = 'Overhead harsh sunlight right now. Move under open shade (trees, building overhang) so harsh eye shadows disappear.';
  } else if (curCond === 'Night') {
    advice = 'Low ambient night light. Look for warm streetlamps, neon signage, or shop windows to light your subject evenly.';
  }

  const report: GoldenHourReport = {
    location: { lat, lng, timezone },
    current: {
      timeIso: realNow.toISOString(),
      solarElevationDeg: currentSolar.elevationDeg,
      solarAzimuthDeg: currentSolar.azimuthDeg,
      solarAzimuthCompass: azimuthToCompass(currentSolar.azimuthDeg),
      cloudCoverPct: currentHourSample.cloudCoverPct,
      uvIndex: currentHourSample.uvIndex,
      temperatureC: currentHourSample.temperatureC,
      lightCondition: curCond,
      shootScore: curScore,
      advice,
    },
    sunTimes: {
      sunriseIso,
      sunsetIso,
      solarNoonIso: new Date((morningGold.start.getTime() + eveningGold.end.getTime()) / 2).toISOString(),
    },
    windows: {
      morningGoldenHour: {
        label: 'Morning Golden Hour',
        startIso: morningGold.start.toISOString(),
        endIso: morningGold.end.toISOString(),
        sunAzimuthDeg: morningGold.midAzimuth,
        sunAzimuthCompass: azimuthToCompass(morningGold.midAzimuth),
        recommendation: `Warm soft eastern light (${azimuthToCompass(morningGold.midAzimuth)}). Ideal for calm portraits & nature.`,
      },
      eveningGoldenHour: {
        label: 'Evening Golden Hour',
        startIso: eveningGold.start.toISOString(),
        endIso: eveningGold.end.toISOString(),
        sunAzimuthDeg: eveningGold.midAzimuth,
        sunAzimuthCompass: azimuthToCompass(eveningGold.midAzimuth),
        recommendation: `Rich amber glow from ${azimuthToCompass(eveningGold.midAzimuth)}. Best for backlit silhouettes & candid shots.`,
      },
      morningBlueHour: {
        label: 'Morning Blue Hour',
        startIso: morningBlue.start.toISOString(),
        endIso: morningBlue.end.toISOString(),
        sunAzimuthDeg: morningBlue.midAzimuth,
        sunAzimuthCompass: azimuthToCompass(morningBlue.midAzimuth),
        recommendation: 'Cool serene pre-dawn tones with empty streets and crisp reflections.',
      },
      eveningBlueHour: {
        label: 'Evening Blue Hour',
        startIso: eveningBlue.start.toISOString(),
        endIso: eveningBlue.end.toISOString(),
        sunAzimuthDeg: eveningBlue.midAzimuth,
        sunAzimuthCompass: azimuthToCompass(eveningBlue.midAzimuth),
        recommendation: 'Balanced deep blue sky + warm city lights — ideal for architecture and skyline frames.',
      },
    },
    hourlyForecast,
    provider: 'Open-Meteo + AAKSHA Astronomical Solar Engine (Free)',
  };

  weatherCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: report });
  return report;
}
