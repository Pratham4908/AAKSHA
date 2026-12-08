import { env } from '../config/env.js';

export type SpotTheme = 'all' | 'portraits' | 'nature' | 'sunset' | 'street' | 'architecture';

export interface PhotoSpot {
  id: string;
  name: string;
  address: string;
  category: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  photoNames: string[];
  directionsUrl: string;
  googleMapsUrl: string;
  photographyTip: string;
}

const THEME_TYPES: Record<SpotTheme, string[]> = {
  all: ['park', 'tourist_attraction', 'botanical_garden', 'historical_landmark'],
  portraits: ['park', 'botanical_garden', 'plaza', 'cafe', 'cultural_landmark'],
  nature: ['park', 'botanical_garden', 'national_park', 'hiking_area', 'garden'],
  sunset: ['park', 'marina', 'tourist_attraction', 'observation_deck'],
  street: ['tourist_attraction', 'market', 'plaza', 'historical_landmark'],
  architecture: ['historical_landmark', 'cultural_landmark', 'museum', 'monument'],
};

const THEME_TIPS: Record<SpotTheme, string> = {
  all: 'Scout open shade edges and clean leading lines away from parked traffic.',
  portraits: 'Use leafy archways or soft shaded facades for clean bokeh and even skin lighting.',
  nature: 'Shoot during early morning or late afternoon when foliage glows without harsh top shadows.',
  sunset: 'Arrive 25 minutes before sunset; angle the horizon along the lower third line.',
  street: 'Look for pools of directional light, textured walls, and framed doorways.',
  architecture: 'Step back and align verticals straight; try a low upward angle for dramatic symmetry.',
};

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const spotsCache = new Map<string, { expiresAt: number; spots: PhotoSpot[] }>();

export async function searchNearbyPhotoSpots(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<{ spots: PhotoSpot[]; cached: boolean }> {
  if (!env.GOOGLE_MAPS_SERVER_KEY) {
    throw new Error('GOOGLE_MAPS_SERVER_KEY is not configured on the server.');
  }

  const key = `${params.lat.toFixed(3)},${params.lng.toFixed(3)},${params.radiusMeters},${params.theme}`;
  const cached = spotsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { spots: cached.spots, cached: true };
  }

  const includedTypes = THEME_TYPES[params.theme] || THEME_TYPES.all;

  // Strict FieldMask: requests ONLY needed fields (avoids Enterprise SKUs like hours/phone/reviews)
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.primaryTypeDisplayName',
    'places.googleMapsUri',
    'places.photos',
  ].join(',');

  const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_MAPS_SERVER_KEY,
      'X-Goog-FieldMask': fieldMask,
    },
    body: JSON.stringify({
      includedTypes,
      maxResultCount: 12,
      rankPreference: 'POPULARITY',
      locationRestriction: {
        circle: {
          center: { latitude: params.lat, longitude: params.lng },
          radius: Math.min(Math.max(params.radiusMeters, 500), 15000),
        },
      },
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Places API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      primaryTypeDisplayName?: { text?: string };
      googleMapsUri?: string;
      photos?: Array<{ name?: string }>;
    }>;
  };

  const spots: PhotoSpot[] = (data.places || [])
    .filter((p) => p.location?.latitude !== undefined && p.location?.longitude !== undefined)
    .map((p) => {
      const pLat = p.location!.latitude!;
      const pLng = p.location!.longitude!;
      return {
        id: p.id || `${pLat},${pLng}`,
        name: p.displayName?.text || 'Scenic Spot',
        address: p.formattedAddress || 'Nearby location',
        category: p.primaryTypeDisplayName?.text || 'Photography Spot',
        lat: pLat,
        lng: pLng,
        distanceMeters: haversineMeters(params.lat, params.lng, pLat, pLng),
        photoNames: (p.photos || [])
          .slice(0, 2)
          .map((ph) => ph.name)
          .filter((n): n is string => Boolean(n)),
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}`,
        googleMapsUrl: p.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
        photographyTip: THEME_TIPS[params.theme],
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  spotsCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, spots });
  return { spots, cached: false };
}

export async function fetchPlacePhotoStream(
  photoName: string,
  maxWidthPx = 640
): Promise<{ contentType: string; buffer: ArrayBuffer }> {
  if (!env.GOOGLE_MAPS_SERVER_KEY) {
    throw new Error('GOOGLE_MAPS_SERVER_KEY is not configured.');
  }
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photoName)) {
    throw new Error('Invalid place photo resource name.');
  }

  const width = Math.min(Math.max(maxWidthPx, 200), 1000);
  const url = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${width}&key=${encodeURIComponent(env.GOOGLE_MAPS_SERVER_KEY)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new Error(`Failed to load place photo (${res.status})`);
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const buffer = await res.arrayBuffer();
  return { contentType, buffer };
}
