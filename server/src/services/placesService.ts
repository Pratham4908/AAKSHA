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

const THEME_BOOST_RE: Record<SpotTheme, RegExp> = {
  all: /./,
  portraits: /\b(garden|park|plaza|courtyard|bridge|palace|gate|museum|baoli|promenade|lake|gurudwara|temple|monument)\b/i,
  nature: /\b(garden|park|lake|sanctuary|reserve|forest|botanical|ridge|hill|falls|water|river|zoo|island|nature)\b/i,
  sunset: /\b(lake|point|viewpoint|fort|bridge|beach|marine|promenade|tower|ridge|hill|ghat|riverfront|gate|sunset)\b/i,
  street: /\b(bazaar|market|chowk|marg|place|square|circle|arcade|plaza|alley|lane|bridge|gate|street|hub)\b/i,
  architecture: /\b(temple|mosque|masjid|gurudwara|church|cathedral|tomb|fort|palace|mahal|museum|memorial|monument|gate|arch|observatory|minar|house|hall|parliament|court)\b/i,
};

const NON_PHOTOGENIC_RE =
  /\b(attack|bombing|murder|riot|massacre|election|constituency|ministry|department of|legislative|parliament|rajya sabha|lok sabha|supreme court|high court|district court|metro station|railway station|bus stand|hospital|clinic|medical college|capital city|airport|secretariat|communist party|bharatiya janata|indian national congress|political party|embassy|high commission|consulate|police station|headquarters|municipal corporation|commissioner|bureau)\b/i;

const NON_SCENE_FILE_RE =
  /\b(tikki|chaat|biryani|dosa|curry|recipe|logo|emblem|flag|coat of arms|signature|map of|diagram|chart|portrait of|minister|politician|protest|meeting|document|letter|stamp|coin|banknote)\b/i;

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

function toWikimediaThumb(rawUrl: string): string {
  const httpsUrl = rawUrl.replace(/^http:\/\//i, 'https://');
  if (httpsUrl.includes('Special:FilePath/') && !httpsUrl.includes('?')) {
    return `${httpsUrl}?width=640`;
  }
  return httpsUrl;
}

async function searchWikidataLandmarks(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  try {
    const radiusKm = Math.min(18, Math.max(3, Math.round(params.radiusMeters / 1000) + 2));
    const sparql = `SELECT ?place ?placeLabel ?placeDescription ?coord ?img WHERE {
      SERVICE wikibase:around {
        ?place wdt:P625 ?coord .
        bd:serviceParam wikibase:center "Point(${params.lng} ${params.lat})"^^geo:wktLiteral .
        bd:serviceParam wikibase:radius "${radiusKm}" .
      }
      ?place wdt:P18 ?img .
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } LIMIT 30`;

    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        headers: {
          'User-Agent': 'AAKSHA-PhotographyCoach/1.0 (https://github.com/Pratham4908/AAKSHA)',
          Accept: 'application/sparql-results+json',
        },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) return [];

    const json = (await res.json()) as {
      results?: {
        bindings?: Array<{
          place?: { value?: string };
          placeLabel?: { value?: string };
          placeDescription?: { value?: string };
          coord?: { value?: string };
          img?: { value?: string };
        }>;
      };
    };

    const spots: PhotoSpot[] = [];
    for (const row of json.results?.bindings || []) {
      const name = row.placeLabel?.value?.trim();
      const desc = row.placeDescription?.value?.trim() || '';
      const coordStr = row.coord?.value || '';
      const imgRaw = row.img?.value;
      if (!name || /^Q\d+$/.test(name) || !imgRaw) continue;
      if (!isPhotogenicCandidate(name, desc)) continue;

      const match = /Point\(([-\d.]+)\s+([-\d.]+)\)/.exec(coordStr);
      if (!match) continue;
      const pLng = Number(match[1]);
      const pLat = Number(match[2]);
      if (Number.isNaN(pLat) || Number.isNaN(pLng)) continue;

      const qid = row.place?.value?.split('/').pop() || `${pLat},${pLng}`;
      spots.push({
        id: `wd-${qid}`,
        name,
        address: desc || 'Verified landmark & photo spot',
        category: `${params.theme === 'all' ? 'Scenic' : params.theme.replace(/^\w/, (c) => c.toUpperCase())} Landmark`,
        lat: pLat,
        lng: pLng,
        distanceMeters: haversineMeters(params.lat, params.lng, pLat, pLng),
        photoNames: [],
        photoUrl: toWikimediaThumb(imgRaw),
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}`,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
        photographyTip: THEME_TIPS[params.theme],
        source: 'openstreetmap',
      });
    }
    return spots;
  } catch {
    return [];
  }
}

async function searchWikimediaCommonsGeoPhotos(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  theme: SpotTheme;
}): Promise<PhotoSpot[]> {
  try {
    const r = Math.min(Math.max(params.radiusMeters, 3000), 10000);
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch` +
      `&ggscoord=${params.lat}|${params.lng}&ggsradius=${Math.round(r)}&ggsnamespace=6&ggslimit=24` +
      `&prop=coordinates|imageinfo&iiprop=url|mime&iiurlwidth=640&format=json&origin=*`;

    const res = await fetch(url, {
      headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title: string;
            coordinates?: Array<{ lat: number; lon: number }>;
            imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
          }
        >;
      };
    };

    const spots: PhotoSpot[] = [];
    for (const p of Object.values(json.query?.pages || {})) {
      const coord = p.coordinates?.[0];
      const info = p.imageinfo?.[0];
      const thumb = info?.thumburl || info?.url;
      if (!coord || !thumb) continue;
      if (info?.mime && !info.mime.startsWith('image/jpeg') && !info.mime.startsWith('image/png')) continue;

      const cleanTitle = p.title
        .replace(/^File:/i, '')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/\s*\(Unsplash[^)]*\)/gi, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      if (
        cleanTitle.length < 4 ||
        /^(new delhi|mumbai|delhi|india)[,\s]*india?$/i.test(cleanTitle) ||
        !isPhotogenicCandidate(cleanTitle) ||
        NON_SCENE_FILE_RE.test(cleanTitle)
      ) {
        continue;
      }

      spots.push({
        id: `commons-${p.pageid}`,
        name: cleanTitle.slice(0, 64),
        address: 'Real photo captured nearby',
        category: 'Photo Location',
        lat: coord.lat,
        lng: coord.lon,
        distanceMeters: haversineMeters(params.lat, params.lng, coord.lat, coord.lon),
        photoNames: [],
        photoUrl: thumb.replace(/^http:\/\//i, 'https://'),
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${coord.lat},${coord.lon}`,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${coord.lat},${coord.lon}`,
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
  const degDelta = Math.min(0.18, Math.max(0.03, params.radiusMeters / 111000));
  const viewbox = `${(params.lng - degDelta).toFixed(4)},${(params.lat + degDelta).toFixed(4)},${(params.lng + degDelta).toFixed(4)},${(params.lat - degDelta).toFixed(4)}`;
  const primaryTerm = (NOMINATIM_QUERIES[params.theme] || NOMINATIM_QUERIES.all)[0];

  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(primaryTerm)}&format=jsonv2&limit=10&bounded=1&viewbox=${viewbox}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'AAKSHA-PhotographyCoach/1.0 (https://github.com/Pratham4908/AAKSHA)' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const list = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name?: string;
      lat: string;
      lon: string;
      type?: string;
      category?: string;
    }>;

    const rawSpots: PhotoSpot[] = [];
    for (const item of list) {
      const pLat = Number(item.lat);
      const pLng = Number(item.lon);
      if (Number.isNaN(pLat) || Number.isNaN(pLng)) continue;

      const name = item.name?.trim() || item.display_name?.split(',')[0]?.trim();
      if (!name || !isPhotogenicCandidate(name)) continue;

      const dist = haversineMeters(params.lat, params.lng, pLat, pLng);
      if (dist > params.radiusMeters * 1.5) continue;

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
    return rawSpots;
  } catch {
    return [];
  }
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
  const [wikidataSpots, commonsSpots, nomSpots, overpassSpots] = await Promise.all([
    searchWikidataLandmarks(params),
    searchWikimediaCommonsGeoPhotos(params),
    searchNominatimSpots(params),
    searchOverpassSpots(params),
  ]);

  const merged = new Map<string, PhotoSpot>();
  for (const s of [...wikidataSpots, ...commonsSpots, ...nomSpots, ...overpassSpots]) {
    const key = s.name.toLowerCase();
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, s);
    } else if (!existing.photoUrl && s.photoUrl) {
      merged.set(key, { ...existing, photoUrl: s.photoUrl });
    }
  }

  const themeRegex = THEME_BOOST_RE[params.theme] || THEME_BOOST_RE.all;
  return Array.from(merged.values())
    .sort((a, b) => {
      const scoreSpot = (s: PhotoSpot) => {
        const photoScore = s.photoUrl ? 30 : 0;
        const themeMatch =
          params.theme !== 'all' && themeRegex.test(`${s.name} ${s.address} ${s.category}`) ? 20 : 0;
        const sourceScore = s.id.startsWith('wd-') ? 12 : s.id.startsWith('commons-') ? 6 : 4;
        return photoScore + themeMatch + sourceScore;
      };
      const diff = scoreSpot(b) - scoreSpot(a);
      return diff !== 0 ? diff : a.distanceMeters - b.distanceMeters;
    })
    .slice(0, 14);
}

const spotsCache = new Map<string, { expiresAt: number; result: SpotSearchResult }>();
let googlePlacesDeniedUntil = 0;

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

  if (env.GOOGLE_MAPS_SERVER_KEY && Date.now() >= googlePlacesDeniedUntil) {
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

      if (response.status === 403 || response.status === 401) {
        googlePlacesDeniedUntil = Date.now() + 15 * 60 * 1000;
      }

      googleFallbackNotice =
        'Showing OpenStreetMap & Wikimedia photography spots with real location photos.';
    } catch {
      googleFallbackNotice =
        'Showing OpenStreetMap & Wikimedia photography spots nearby.';
    }
  } else {
    googleFallbackNotice =
      'Showing OpenStreetMap & Wikimedia photography spots with real location photos.';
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
    throw new Error('Location photo service is currently unavailable.');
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
