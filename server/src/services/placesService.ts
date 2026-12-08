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
  photoUrl?: string;
  directionsUrl: string;
  googleMapsUrl: string;
  photographyTip: string;
  source: 'google_places' | 'openstreetmap';
}

export interface SpotSearchResult {
  spots: PhotoSpot[];
  cached: boolean;
  provider: 'google_places' | 'openstreetmap_overpass';
  notice?: string;
}

const THEME_TYPES: Record<SpotTheme, string[]> = {
  all: ['park', 'tourist_attraction', 'botanical_garden', 'historical_landmark'],
  portraits: ['park', 'botanical_garden', 'plaza', 'cafe', 'cultural_landmark'],
  nature: ['park', 'botanical_garden', 'national_park', 'hiking_area', 'garden'],
  sunset: ['park', 'marina', 'tourist_attraction', 'observation_deck'],
  street: ['tourist_attraction', 'market', 'plaza', 'historical_landmark'],
  architecture: ['historical_landmark', 'cultural_landmark', 'museum', 'monument'],
};

const NOMINATIM_QUERIES: Record<SpotTheme, string[]> = {
  all: ['park', 'monument', 'viewpoint'],
  portraits: ['park', 'garden', 'cafe'],
  nature: ['park', 'garden', 'lake'],
  sunset: ['viewpoint', 'lake', 'park'],
  street: ['market', 'plaza', 'bazaar'],
  architecture: ['monument', 'museum', 'temple'],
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

async function searchNominatimSpots(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  const degDelta = Math.min(0.14, Math.max(0.02, params.radiusMeters / 111000));
  const viewbox = `${(params.lng - degDelta).toFixed(4)},${(params.lat + degDelta).toFixed(4)},${(params.lng + degDelta).toFixed(4)},${(params.lat - degDelta).toFixed(4)}`;
  const terms = NOMINATIM_QUERIES[params.theme] || NOMINATIM_QUERIES.all;

  const responses = await Promise.all(
    terms.slice(0, 2).map(async (term) => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term)}&format=jsonv2&limit=8&bounded=1&viewbox=${viewbox}`;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0' },
          signal: AbortSignal.timeout(5500),
        });
        if (!res.ok) return [];
        return (await res.json()) as Array<{
          place_id: number;
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          type?: string;
          category?: string;
        }>;
      } catch {
        return [];
      }
    })
  );

  const spots: PhotoSpot[] = [];
  for (const list of responses) {
    for (const item of list) {
      const pLat = Number(item.lat);
      const pLng = Number(item.lon);
      if (Number.isNaN(pLat) || Number.isNaN(pLng)) continue;

      const name = item.name?.trim() || item.display_name?.split(',')[0]?.trim();
      if (!name) continue;

      const dist = haversineMeters(params.lat, params.lng, pLat, pLng);
      if (dist > params.radiusMeters * 1.35) continue;

      const rawCat = item.type || item.category || params.theme;
      const category = rawCat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      spots.push({
        id: `osm-${item.place_id}`,
        name,
        address: item.display_name || `${pLat.toFixed(4)}, ${pLng.toFixed(4)}`,
        category,
        lat: pLat,
        lng: pLng,
        distanceMeters: dist,
        photoNames: [],
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}`,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
        photographyTip: THEME_TIPS[params.theme],
        source: 'openstreetmap',
      });
    }
  }
  return spots;
}

async function searchWikipediaLandmarks(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  try {
    const r = Math.min(Math.max(params.radiusMeters, 1000), 10000);
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch` +
      `&ggscoord=${params.lat}|${params.lng}&ggsradius=${r}&ggslimit=12` +
      `&prop=coordinates|pageimages|description&piprop=thumbnail&pithumbsize=640&format=json&origin=*`;

    const res = await fetch(url, {
      headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title: string;
            description?: string;
            coordinates?: Array<{ lat: number; lon: number }>;
            thumbnail?: { source: string };
          }
        >;
      };
    };

    const pages = Object.values(json.query?.pages || {});
    const spots: PhotoSpot[] = [];

    for (const p of pages) {
      const coord = p.coordinates?.[0];
      if (!coord) continue;
      spots.push({
        id: `wiki-${p.pageid}`,
        name: p.title,
        address: p.description || 'Scenic nearby landmark',
        category: 'Landmark & View',
        lat: coord.lat,
        lng: coord.lon,
        distanceMeters: haversineMeters(params.lat, params.lng, coord.lat, coord.lon),
        photoNames: [],
        photoUrl: p.thumbnail?.source,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${coord.lat},${coord.lon}`,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.title)}`,
        photographyTip: THEME_TIPS[params.theme],
        source: 'openstreetmap',
      });
    }
    return spots;
  } catch {
    return [];
  }
}

async function searchFreeSpots(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  const [nomSpots, wikiSpots] = await Promise.all([
    searchNominatimSpots(params),
    searchWikipediaLandmarks(params),
  ]);

  const merged = new Map<string, PhotoSpot>();
  // Include Nominatim theme-filtered spots first, plus landmark spots with thumbnails
  for (const s of [...nomSpots, ...wikiSpots]) {
    const key = s.name.toLowerCase();
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, s);
    } else if (!existing.photoUrl && s.photoUrl) {
      merged.set(key, { ...existing, photoUrl: s.photoUrl });
    }
  }

  return Array.from(merged.values())
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 14);
}

const spotsCache = new Map<string, { expiresAt: number; result: SpotSearchResult }>();

export async function searchNearbyPhotoSpots(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<SpotSearchResult> {
  const key = `${params.lat.toFixed(3)},${params.lng.toFixed(3)},${params.radiusMeters},${params.theme}`;
  const cached = spotsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result, cached: true };
  }

  let googleFallbackNotice: string | undefined;

  if (env.GOOGLE_MAPS_SERVER_KEY) {
    try {
      const includedTypes = THEME_TYPES[params.theme] || THEME_TYPES.all;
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
        signal: AbortSignal.timeout(7000),
      });

      if (response.ok) {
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
              googleMapsUrl:
                p.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
              photographyTip: THEME_TIPS[params.theme],
              source: 'google_places' as const,
            };
          })
          .sort((a, b) => a.distanceMeters - b.distanceMeters);

        const result: SpotSearchResult = { spots, cached: false, provider: 'google_places' };
        if (spots.length > 0) {
          spotsCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, result });
        }
        return result;
      }

      googleFallbackNotice =
        response.status === 403
          ? 'Google Places API (New) denied access (billing or API enablement required) — showing free OpenStreetMap & Wikimedia spots instead.'
          : `Google Places returned HTTP ${response.status} — showing free OpenStreetMap & Wikimedia spots instead.`;
    } catch {
      googleFallbackNotice =
        'Google Places temporarily unreachable — showing free OpenStreetMap & Wikimedia spots instead.';
    }
  } else {
    googleFallbackNotice =
      'Google Places key not active — showing free OpenStreetMap & Wikimedia spots.';
  }

  const freeSpots = await searchFreeSpots(params);
  const result: SpotSearchResult = {
    spots: freeSpots,
    cached: false,
    provider: 'openstreetmap_overpass',
    notice: googleFallbackNotice,
  };
  if (freeSpots.length > 0) {
    spotsCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, result });
  }
  return result;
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
