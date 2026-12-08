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
