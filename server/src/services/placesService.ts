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

const WIKI_THEME_QUERY: Record<SpotTheme, string> = {
  all: 'park OR garden OR monument OR fort OR lake OR viewpoint',
  portraits: 'garden OR park OR monument OR heritage OR plaza',
  nature: 'park OR garden OR botanical OR lake OR sanctuary OR lake',
  sunset: 'lake OR viewpoint OR fort OR waterfront OR ridge OR park',
  street: 'market OR bazaar OR square OR chowk OR heritage',
  architecture: 'tomb OR fort OR temple OR palace OR museum OR monument',
};

const THEME_TIPS: Record<SpotTheme, string> = {
  all: 'Scout open shade edges and clean leading lines away from parked traffic.',
  portraits: 'Use leafy archways or soft shaded facades for clean bokeh and even skin lighting.',
  nature: 'Shoot during early morning or late afternoon when foliage glows without harsh top shadows.',
  sunset: 'Arrive 25 minutes before sunset; angle the horizon along the lower third line.',
  street: 'Look for pools of directional light, textured walls, and framed doorways.',
  architecture: 'Step back and align verticals straight; try a low upward angle for dramatic symmetry.',
};

const NON_PHOTOGENIC_RE =
  /\b(attack|bombing|murder|riot|massacre|election|constituency|ministry|department of|legislative|parliament|rajya sabha|lok sabha|supreme court|high court|metro station|railway station|bus stand|hospital|clinic|capital city|airport|secretariat)\b/i;

function isPhotogenicCandidate(title: string, desc = ''): boolean {
  const combined = `${title} ${desc}`;
  return !NON_PHOTOGENIC_RE.test(combined);
}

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

async function reverseGeocodeCity(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&zoom=10&format=jsonv2`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return '';
    const json = (await res.json()) as {
      address?: { city?: string; town?: string; state_district?: string; state?: string };
      name?: string;
    };
    return (
      json.address?.city ||
      json.address?.town ||
      json.address?.state_district ||
      json.address?.state ||
      json.name ||
      ''
    );
  } catch {
    return '';
  }
}

async function searchWikipediaThemeSpots(params: {
  lat: number;
  lng: number;
  city: string;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  if (!params.city) return [];
  try {
    const q = `${params.city} (${WIKI_THEME_QUERY[params.theme]})`;
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=20&redirects=1` +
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

    const maxRange = Math.max(params.radiusMeters * 2.5, 16000);
    const spots: PhotoSpot[] = [];

    for (const p of Object.values(json.query?.pages || {})) {
      const coord = p.coordinates?.[0];
      if (!coord || !p.thumbnail?.source) continue;
      if (!isPhotogenicCandidate(p.title, p.description)) continue;

      const dist = haversineMeters(params.lat, params.lng, coord.lat, coord.lon);
      if (dist > maxRange) continue;

      spots.push({
        id: `wiki-t-${p.pageid}`,
        name: p.title,
        address: p.description || `${params.city} scenic spot`,
        category: `${params.theme === 'all' ? 'Scenic' : params.theme.replace(/^\w/, (c) => c.toUpperCase())} Spot`,
        lat: coord.lat,
        lng: coord.lon,
        distanceMeters: dist,
        photoNames: [],
        photoUrl: p.thumbnail.source,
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

async function searchWikipediaNearbyLandmarks(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  try {
    const r = Math.min(Math.max(params.radiusMeters * 1.5, 3500), 10000);
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch` +
      `&ggscoord=${params.lat}|${params.lng}&ggsradius=${Math.round(r)}&ggslimit=25&redirects=1` +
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

    const spots: PhotoSpot[] = [];
    for (const p of Object.values(json.query?.pages || {})) {
      const coord = p.coordinates?.[0];
      if (!coord || !p.thumbnail?.source) continue;
      if (!isPhotogenicCandidate(p.title, p.description)) continue;

      spots.push({
        id: `wiki-g-${p.pageid}`,
        name: p.title,
        address: p.description || 'Scenic nearby landmark',
        category: 'Landmark & Photo Spot',
        lat: coord.lat,
        lng: coord.lon,
        distanceMeters: haversineMeters(params.lat, params.lng, coord.lat, coord.lon),
        photoNames: [],
        photoUrl: p.thumbnail.source,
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

  const rawSpots: PhotoSpot[] = [];
  for (const list of responses) {
    for (const item of list) {
      const pLat = Number(item.lat);
      const pLng = Number(item.lon);
      if (Number.isNaN(pLat) || Number.isNaN(pLng)) continue;

      const name = item.name?.trim() || item.display_name?.split(',')[0]?.trim();
      if (!name || !isPhotogenicCandidate(name)) continue;

      const dist = haversineMeters(params.lat, params.lng, pLat, pLng);
      if (dist > params.radiusMeters * 1.35) continue;

      const rawCat = item.type || item.category || params.theme;
      const category = rawCat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      rawSpots.push({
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

  // Enrich Nominatim place names with Wikipedia thumbnails in a single batch call
  if (rawSpots.length > 0) {
    try {
      const titles = rawSpots.slice(0, 12).map((s) => s.name).join('|');
      const wikiUrl =
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}` +
        `&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json&origin=*`;
      const r = await fetch(wikiUrl, {
        headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const j = (await r.json()) as {
          query?: {
            normalized?: Array<{ from: string; to: string }>;
            redirects?: Array<{ from: string; to: string }>;
            pages?: Record<string, { title: string; thumbnail?: { source: string } }>;
          };
        };
        const thumbByTitle = new Map<string, string>();
        for (const p of Object.values(j.query?.pages || {})) {
          if (p.thumbnail?.source) thumbByTitle.set(p.title.toLowerCase(), p.thumbnail.source);
        }
        const redirectMap = new Map<string, string>();
        for (const rd of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) {
          redirectMap.set(rd.from.toLowerCase(), rd.to.toLowerCase());
        }
        for (const s of rawSpots) {
          const lower = s.name.toLowerCase();
          const target = redirectMap.get(lower) || lower;
          const hit = thumbByTitle.get(target) || thumbByTitle.get(lower);
          if (hit) s.photoUrl = hit;
        }
      }
    } catch {
      // Non-blocking thumbnail enrichment
    }
  }

  return rawSpots;
}

async function searchOverpassSpots(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  const radius = Math.min(Math.max(params.radiusMeters, 1000), 10000);
  const tagFilters: Record<SpotTheme, string[]> = {
    all: ['"leisure"="park"', '"tourism"="viewpoint"', '"tourism"="attraction"', '"historic"="monument"'],
    portraits: ['"leisure"="park"', '"leisure"="garden"', '"tourism"="attraction"'],
    nature: ['"leisure"="park"', '"leisure"="garden"', '"natural"="water"'],
    sunset: ['"tourism"="viewpoint"', '"leisure"="park"', '"natural"="peak"'],
    street: ['"tourism"="attraction"', '"amenity"="marketplace"', '"historic"="monument"'],
    architecture: ['"historic"="monument"', '"tourism"="museum"', '"historic"="memorial"'],
  };
  const tags = tagFilters[params.theme] || tagFilters.all;
  const clauses = tags
    .map((t) => `node(around:${radius},${params.lat},${params.lng})[${t}]["name"];way(around:${radius},${params.lat},${params.lng})[${t}]["name"];`)
    .join('');
  const ql = `[out:json][timeout:6];(${clauses});out center 18;`;

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'AAKSHA-PhotographyCoach/1.0',
      },
      body: `data=${encodeURIComponent(ql)}`,
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const spots: PhotoSpot[] = [];
    for (const el of data.elements || []) {
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      const name = el.tags?.name?.trim();
      if (pLat === undefined || pLng === undefined || !name) continue;
      if (!isPhotogenicCandidate(name)) continue;

      const rawCat =
        el.tags?.tourism || el.tags?.leisure || el.tags?.historic || el.tags?.natural || params.theme;
      spots.push({
        id: `overpass-${el.id}`,
        name,
        address: el.tags?.['addr:street'] || `${pLat.toFixed(4)}, ${pLng.toFixed(4)}`,
        category: rawCat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        lat: pLat,
        lng: pLng,
        distanceMeters: haversineMeters(params.lat, params.lng, pLat, pLng),
        photoNames: [],
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}`,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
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
  const city = await reverseGeocodeCity(params.lat, params.lng);
  const [wikiThemeSpots, wikiGeoSpots, nomSpots, overpassSpots] = await Promise.all([
    searchWikipediaThemeSpots({ ...params, city }),
    searchWikipediaNearbyLandmarks(params),
    searchNominatimSpots(params),
    searchOverpassSpots(params),
  ]);

  const merged = new Map<string, PhotoSpot>();
  for (const s of [...wikiThemeSpots, ...wikiGeoSpots, ...nomSpots, ...overpassSpots]) {
    const key = s.name.toLowerCase();
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, s);
    } else if (!existing.photoUrl && s.photoUrl) {
      merged.set(key, { ...existing, photoUrl: s.photoUrl });
    }
  }

  // Prioritize spots with verified real photographs first, then sort by distance
  return Array.from(merged.values())
    .sort((a, b) => {
      const hasA = a.photoUrl ? 1 : 0;
      const hasB = b.photoUrl ? 1 : 0;
      if (hasA !== hasB) return hasB - hasA;
      return a.distanceMeters - b.distanceMeters;
    })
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
          ? 'Google Places API (New) denied access (billing or API enablement required) — showing free OpenStreetMap & Wikimedia spots with real location photos.'
          : `Google Places returned HTTP ${response.status} — showing free OpenStreetMap & Wikimedia spots instead.`;
    } catch {
      googleFallbackNotice =
        'Google Places temporarily unreachable — showing free OpenStreetMap & Wikimedia spots instead.';
    }
  } else {
    googleFallbackNotice =
      'Google Places key not active — showing free OpenStreetMap & Wikimedia spots with real location photos.';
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
