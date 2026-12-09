import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bookmark,
  Check,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { apiClient, buildUserCoachContext, type PhotoSpotItem } from '../../services/apiClient';
import type { GoldenHourReport } from '../../services/goldenHourTypes';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import type { CustomPoseResult } from '../../types';

interface PhotographySpotFinderProps {
  onRequestLocation: (cb: (coords: { lat: number; lng: number }) => void) => void;
}

const MAPS_BROWSER_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
const MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID';
const FAVORITES_KEY = 'aaksha_favorite_spots';

type GoogleMapLayer = 'roadmap' | 'hybrid' | 'terrain';

const THEMES = [
  { id: 'all', label: 'All Spots' },
  { id: 'portraits', label: 'Portraits' },
  { id: 'nature', label: 'Nature & Parks' },
  { id: 'sunset', label: 'Sunset Views' },
  { id: 'street', label: 'Street & Markets' },
  { id: 'architecture', label: 'Architecture' },
] as const;

const QUICK_CITIES = [
  { label: 'New Delhi', lat: 28.6139, lng: 77.209 },
  { label: 'Mumbai', lat: 18.922, lng: 72.8347 },
  { label: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { label: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { label: 'Goa', lat: 15.4909, lng: 73.8278 },
] as const;

function getSpotPhotoSrc(spot: PhotoSpotItem): string | null {
  if (spot.photoUrl) return spot.photoUrl;
  if (spot.photoNames?.[0]) {
    return `/api/places/photo?name=${encodeURIComponent(spot.photoNames[0])}&maxWidthPx=640`;
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(url: string): string {
  return url.replace(/"/g, '%22').replace(/</g, '%3C').replace(/>/g, '%3E');
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

function approxDistanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111000;
  const dLng = (a.lng - b.lng) * 111000 * Math.cos((a.lat * Math.PI) / 180);
  return Math.round(Math.hypot(dLat, dLng));
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

class GoogleMapErrorBoundary extends Component<
  { onFail: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onFail: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function MapCenterSync({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
    }
  }, [map, center.lat, center.lng]);
  return null;
}

function LeafletSpotMap({
  center,
  spots,
  selectedSpot,
  isDarkTheme,
  onSelectSpot,
  onPanCenterChange,
}: {
  center: { lat: number; lng: number };
  spots: PhotoSpotItem[];
  selectedSpot: PhotoSpotItem | null;
  isDarkTheme: boolean;
  onSelectSpot: (spot: PhotoSpotItem) => void;
  onPanCenterChange?: (coords: { lat: number; lng: number }) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('moveend', () => {
      const c = map.getCenter();
      onPanCenterChange?.({ lat: c.lat, lng: c.lng });
    });

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView([center.lat, center.lng], 13, { animate: true });
    }
  }, [center.lat, center.lng]);

  useEffect(() => {
    const group = layerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();
    markersByIdRef.current.clear();

    for (const spot of spots) {
      const isSelected = selectedSpot?.id === spot.id;
      const imgSrc = getSpotPhotoSrc(spot);
      const borderColor = isSelected ? '#ffffff' : '#f59e0b';
      const size = isSelected ? 48 : 38;

      const markerHtml = imgSrc
        ? `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;border:3px solid ${borderColor};overflow:hidden;background:#18181b;color:#fbbf24;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,0.45);transition:transform 0.2s;">
             <img src="${escapeAttr(imgSrc)}" alt="" loading="lazy" onerror="this.style.display='none';if(this.parentElement)this.parentElement.textContent='📷';" style="width:100%;height:100%;object-fit:cover;display:block;" />
           </div>`
        : `<div style="width:${size}px;height:${size}px;border-radius:9999px;border:3px solid ${borderColor};background:${isSelected ? '#f59e0b' : '#18181b'};color:${isSelected ? '#09090b' : '#fbbf24'};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,0.45);">📷</div>`;

      const icon = L.divIcon({
        className: 'aaksha-photo-pin',
        html: markerHtml,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
      });

      const marker = L.marker([spot.lat, spot.lng], { icon, zIndexOffset: isSelected ? 500 : 0 });

      const popupHtml = `
        <div style="width:215px;font-family:Inter,system-ui,sans-serif;color:#18181b;">
          ${
            imgSrc
              ? `<img src="${escapeAttr(imgSrc)}" alt="${escapeHtml(spot.name)}" loading="lazy" onerror="this.style.display='none';" style="width:100%;height:112px;object-fit:cover;border-radius:10px;margin-bottom:8px;display:block;background:#09090b;" />`
              : ''
          }
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#b45309;">
            ${escapeHtml(spot.category)} · ${formatDistance(spot.distanceMeters)}
          </div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;line-height:1.25;">
            ${escapeHtml(spot.name)}
          </div>
          <div style="font-size:11px;color:#52525b;margin-top:3px;line-height:1.35;">
            ${escapeHtml(spot.address)}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { maxWidth: 240, closeButton: true });
      marker.on('click', () => onSelectSpot(spot));
      marker.addTo(group);
      markersByIdRef.current.set(spot.id, marker);
    }

    if (selectedSpot) {
      map.panTo([selectedSpot.lat, selectedSpot.lng], { animate: true });
      const activeMarker = markersByIdRef.current.get(selectedSpot.id);
      if (activeMarker) {
        activeMarker.openPopup();
      }
    }
  }, [spots, selectedSpot, onSelectSpot]);

  return (
    <div
      ref={containerRef}
      className={`h-[480px] w-full z-0 ${isDarkTheme ? 'leaflet-dark-tiles' : ''}`}
    />
  );
}

export function PhotographySpotFinder({ onRequestLocation }: PhotographySpotFinderProps) {
  const { preferences } = useAuth();
  const { activeTheme } = useTheme();
  const { showToast } = useToast();

  const [center, setCenter] = useState<{ lat: number; lng: number; label: string }>({
    lat: 28.6139,
    lng: 77.209,
    label: 'New Delhi',
  });
  const [panCenter, setPanCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [cityQuery, setCityQuery] = useState('');
  const [listFilter, setListFilter] = useState('');
  const [theme, setTheme] = useState<string>('portraits');
  const [radius, setRadius] = useState<number>(4000);
  const [spots, setSpots] = useState<PhotoSpotItem[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<PhotoSpotItem | null>(null);
  const [goldenHour, setGoldenHour] = useState<GoldenHourReport | null>(null);
  const [googleMapFailed, setGoogleMapFailed] = useState(false);
  const [mapEngine, setMapEngine] = useState<'google' | 'osm'>(() => (MAPS_BROWSER_KEY ? 'google' : 'osm'));
  const [googleMapType, setGoogleMapType] = useState<GoogleMapLayer>('roadmap');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mapContainerWrapperRef = useRef<HTMLDivElement | null>(null);

  const [savedSpots, setSavedSpots] = useState<PhotoSpotItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]') as PhotoSpotItem[];
    } catch {
      return [];
    }
  });
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [spotPlan, setSpotPlan] = useState<CustomPoseResult | null>(null);
  const [spotPlanLoading, setSpotPlanLoading] = useState(false);

  // Gracefully catch Google Maps auth/billing failures so the map never breaks
  useEffect(() => {
    const win = window as unknown as { gm_authFailure?: () => void };
    const prev = win.gm_authFailure;
    win.gm_authFailure = () => {
      setGoogleMapFailed(true);
      setMapEngine('osm');
    };
    return () => {
      win.gm_authFailure = prev;
    };
  }, []);

  // Also observe DOM inside Google Maps wrapper in case Maps JS renders .gm-err-container
  useEffect(() => {
    const el = mapContainerWrapperRef.current;
    if (!el || mapEngine !== 'google' || googleMapFailed) return;
    const observer = new MutationObserver(() => {
      if (el.querySelector('.gm-err-container')) {
        setGoogleMapFailed(true);
        setMapEngine('osm');
      }
    });
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [mapEngine, googleMapFailed]);

  const fetchSpotsAndLight = useCallback(
    async (lat: number, lng: number, activeCat: string, r: number) => {
      setLoading(true);
      try {
        const [spotsRes, ghRes] = await Promise.all([
          apiClient.getNearbyPhotoSpots({
            lat,
            lng,
            radius: r,
            theme: activeCat,
          }),
          apiClient.getGoldenHour(lat, lng).catch(() => null),
        ]);
        setSpots(spotsRes.spots);
        setSelectedSpot(spotsRes.spots[0] || null);
        if (ghRes) setGoldenHour(ghRes);
        setPanCenter(null);
        setSpotPlan(null);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to fetch nearby photography spots.', 'error');
        setSpots([]);
        setSelectedSpot(null);
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void fetchSpotsAndLight(center.lat, center.lng, theme, radius);
  }, [center.lat, center.lng, theme, radius, fetchSpotsAndLight]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery.trim())}&count=1&language=en&format=json`,
      );
      const data = (await res.json()) as {
        results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
      };
      const hit = data.results?.[0];
      if (!hit) {
        showToast('Area not found. Try a nearby city or landmark.', 'info');
        return;
      }
      setShowSavedOnly(false);
      setCenter({
        lat: hit.latitude,
        lng: hit.longitude,
        label: `${hit.name}${hit.country ? `, ${hit.country}` : ''}`,
      });
    } catch {
      showToast('Location search failed.', 'error');
    }
  };

  const handleUseGps = () => {
    onRequestLocation(({ lat, lng }) => {
      setShowSavedOnly(false);
      setCenter({ lat, lng, label: `My Location (${lat.toFixed(3)}, ${lng.toFixed(3)})` });
    });
  };

  const handleSearchPanArea = () => {
    if (!panCenter) return;
    setShowSavedOnly(false);
    setCenter({
      lat: panCenter.lat,
      lng: panCenter.lng,
      label: `Map Area (${panCenter.lat.toFixed(3)}, ${panCenter.lng.toFixed(3)})`,
    });
    setPanCenter(null);
  };

  const toggleSaveSpot = (spot: PhotoSpotItem) => {
    const exists = savedSpots.some((s) => s.id === spot.id);
    const next = exists ? savedSpots.filter((s) => s.id !== spot.id) : [spot, ...savedSpots];
    setSavedSpots(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    showToast(exists ? 'Removed from saved spots.' : `Saved "${spot.name}" to favorites.`, 'success');
  };

  const handleCopyCoords = async (spot: PhotoSpotItem) => {
    const coords = `${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(coords);
      setCopiedId(spot.id);
      showToast(`Copied coordinates (${coords}).`, 'success');
      window.setTimeout(() => setCopiedId((prev) => (prev === spot.id ? null : prev)), 1800);
    } catch {
      showToast(`Coordinates: ${coords}`, 'info');
    }
  };

  const handleGenerateSpotPlan = async (spot: PhotoSpotItem) => {
    setSpotPlanLoading(true);
    try {
      const { result } = await apiClient.suggestCustomPoses({
        category: theme === 'sunset' || theme === 'architecture' ? 'portrait' : theme,
        locationOrSetting: `${spot.name} (${spot.category}) — ${spot.address}`,
        groupSize: 1,
        mood: `${theme} shoot`,
        context: buildUserCoachContext(preferences, theme, `On-location shoot at ${spot.name}`),
      });
      setSpotPlan(result);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not build AI shoot plan.', 'error');
    } finally {
      setSpotPlanLoading(false);
    }
  };

  const baseSpots = showSavedOnly ? savedSpots : spots;
  const visibleSpots = useMemo(() => {
    const q = listFilter.trim().toLowerCase();
    if (!q) return baseSpots;
    return baseSpots.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q),
    );
  }, [baseSpots, listFilter]);

  const isSelectedSaved = selectedSpot ? savedSpots.some((s) => s.id === selectedSpot.id) : false;
  const googleAvailable = Boolean(MAPS_BROWSER_KEY) && !googleMapFailed;
  const useGoogleMapWidget = googleAvailable && mapEngine === 'google';
  const selectedPhoto = selectedSpot && !brokenImages[selectedSpot.id] ? getSpotPhotoSrc(selectedSpot) : null;
  const showSearchAreaPill =
    Boolean(panCenter) && approxDistanceMeters(center, panCenter!) > 450 && !loading;

  return (
    <div className="space-y-5">
      {/* Header & City Search */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Compass className="h-3.5 w-3.5" />
            {useGoogleMapWidget ? 'Google Maps Photography Scout' : 'Interactive Photo Spot Map'}
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Photography Spot Finder
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Explore real location previews directly on the map, inspect satellite shade &amp; sun angles, or generate an AI shoot plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleCitySearch} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 theme-text-muted" />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search city or neighborhood..."
                className="theme-input w-48 rounded-xl py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="theme-btn-secondary rounded-xl px-3 py-1.5 text-xs font-medium"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={handleUseGps}
            className="studio-gradient-cta inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs shadow-sm"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Near Me
          </button>
        </div>
      </div>

      {/* Live Sun Orientation & Quick City Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl studio-card px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="theme-text-muted font-medium mr-1">Quick Cities:</span>
          {QUICK_CITIES.map((c) => {
            const active = center.label === c.label;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => {
                  setShowSavedOnly(false);
                  setCenter({ lat: c.lat, lng: c.lng, label: c.label });
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  active ? 'theme-pill-accent font-semibold' : 'theme-bg-subtle theme-text-secondary hover:theme-text-primary'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {goldenHour && (
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold theme-text-accent">
              <Sun className="h-3.5 w-3.5" />
              {goldenHour.current.lightCondition} · {goldenHour.current.shootScore}/100
            </span>
            <span className="font-mono theme-text-secondary">
              Sun {Math.round(goldenHour.current.solarAzimuthDeg)}° {goldenHour.current.solarAzimuthCompass}
            </span>
            <span className="hidden sm:inline theme-text-muted">
              Golden Hour {formatShortTime(goldenHour.windows.eveningGoldenHour.startIso)}
            </span>
          </div>
        )}
      </div>

      {/* Theme Filters + Radius */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setShowSavedOnly(false);
                setTheme(t.id);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                !showSavedOnly && theme === t.id
                  ? 'theme-pill-accent font-semibold'
                  : 'theme-btn-secondary theme-text-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const next = !showSavedOnly;
              setShowSavedOnly(next);
              if (next && savedSpots.length > 0) setSelectedSpot(savedSpots[0]);
            }}
            className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              showSavedOnly ? 'theme-pill-accent font-semibold' : 'theme-btn-secondary theme-text-muted'
            }`}
          >
            <Bookmark className="h-3 w-3" />
            Saved ({savedSpots.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Search radius"
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            className="theme-input rounded-xl px-3 py-1.5 text-xs"
          >
            <option value={2000}>Within 2 km</option>
            <option value={4000}>Within 4 km</option>
            <option value={8000}>Within 8 km</option>
            <option value={12000}>Within 12 km</option>
          </select>
        </div>
      </div>

      {/* Map + Spot Inspector */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div
          ref={mapContainerWrapperRef}
          className="studio-card relative overflow-hidden rounded-2xl lg:col-span-7"
        >
          {/* Floating Map Layer & Engine Controls */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border theme-border bg-black/75 p-1 text-[11px] text-white backdrop-blur-md shadow-lg">
              <Layers className="ml-1.5 h-3.5 w-3.5 text-amber-400" />
              {useGoogleMapWidget ? (
                <>
                  {(
                    [
                      { id: 'roadmap', label: 'Map' },
                      { id: 'hybrid', label: 'Satellite' },
                      { id: 'terrain', label: 'Terrain' },
                    ] as const
                  ).map((layer) => (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setGoogleMapType(layer.id)}
                      className={`rounded-lg px-2 py-1 font-medium transition ${
                        googleMapType === layer.id
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      {layer.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMapEngine('osm')}
                    className="rounded-lg px-2 py-1 font-medium text-zinc-300 hover:bg-white/10"
                    title="Switch to OpenStreetMap street layer"
                  >
                    Street
                  </button>
                </>
              ) : (
                <>
                  <span className="px-2 py-1 font-semibold text-amber-300">OpenStreetMap</span>
                  {googleAvailable && (
                    <button
                      type="button"
                      onClick={() => setMapEngine('google')}
                      className="rounded-lg bg-white/15 px-2 py-1 font-medium text-white hover:bg-white/25"
                    >
                      Switch to Google Maps
                    </button>
                  )}
                </>
              )}
            </div>

            {showSearchAreaPill && (
              <button
                type="button"
                onClick={handleSearchPanArea}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 shadow-xl transition hover:bg-amber-400"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Search This Area
              </button>
            )}
          </div>

          {useGoogleMapWidget ? (
            <div className="h-[480px] w-full">
              <GoogleMapErrorBoundary
                onFail={() => {
                  setGoogleMapFailed(true);
                  setMapEngine('osm');
                }}
              >
                <APIProvider
                  apiKey={MAPS_BROWSER_KEY}
                  onError={() => {
                    setGoogleMapFailed(true);
                    setMapEngine('osm');
                  }}
                >
                  <GoogleMap
                    defaultCenter={{ lat: center.lat, lng: center.lng }}
                    defaultZoom={13}
                    mapId={MAPS_MAP_ID}
                    mapTypeId={googleMapType}
                    colorScheme={activeTheme.mode === 'dark' ? 'DARK' : 'LIGHT'}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    streetViewControl={true}
                    fullscreenControl={true}
                    mapTypeControl={false}
                    onCameraChanged={(ev) => {
                      const c = ev.detail?.center;
                      if (c) setPanCenter({ lat: c.lat, lng: c.lng });
                    }}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <MapCenterSync center={{ lat: center.lat, lng: center.lng }} />
                    {visibleSpots.map((spot) => {
                      const isSel = selectedSpot?.id === spot.id;
                      const thumb = !brokenImages[spot.id] ? getSpotPhotoSrc(spot) : null;
                      return (
                        <AdvancedMarker
                          key={spot.id}
                          position={{ lat: spot.lat, lng: spot.lng }}
                          title={spot.name}
                          onClick={() => {
                            setSelectedSpot(spot);
                            setSpotPlan(null);
                          }}
                        >
                          {thumb ? (
                            <div
                              className={`h-10 w-10 overflow-hidden rounded-full border-2 shadow-lg transition-transform ${
                                isSel ? 'scale-125 border-white ring-2 ring-amber-400' : 'border-amber-400 hover:scale-110'
                              }`}
                            >
                              <img
                                src={thumb}
                                alt={spot.name}
                                loading="lazy"
                                onError={() => setBrokenImages((prev) => ({ ...prev, [spot.id]: true }))}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <Pin
                              background={isSel ? '#f59e0b' : '#27272a'}
                              glyphColor={isSel ? '#09090b' : '#fbbf24'}
                              borderColor="#fbbf24"
                            />
                          )}
                        </AdvancedMarker>
                      );
                    })}

                    {selectedSpot && (
                      <InfoWindow
                        position={{ lat: selectedSpot.lat, lng: selectedSpot.lng }}
                        onCloseClick={() => setSelectedSpot(null)}
                      >
                        <div className="w-56 text-zinc-900">
                          {selectedPhoto && (
                            <img
                              src={selectedPhoto}
                              alt={selectedSpot.name}
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [selectedSpot.id]: true }))
                              }
                              className="mb-2 h-28 w-full rounded-lg object-cover bg-zinc-200"
                            />
                          )}
                          <div className="text-[10px] font-bold uppercase text-amber-700">
                            {selectedSpot.category} · {formatDistance(selectedSpot.distanceMeters)}
                          </div>
                          <div className="text-xs font-bold mt-0.5">{selectedSpot.name}</div>
                          <div className="text-[11px] text-zinc-600 mt-1 line-clamp-2">
                            {selectedSpot.address}
                          </div>
                        </div>
                      </InfoWindow>
                    )}
                  </GoogleMap>
                </APIProvider>
              </GoogleMapErrorBoundary>
            </div>
          ) : (
            <LeafletSpotMap
              center={{ lat: center.lat, lng: center.lng }}
              spots={visibleSpots}
              selectedSpot={selectedSpot}
              isDarkTheme={activeTheme.mode === 'dark'}
              onPanCenterChange={(coords) => setPanCenter(coords)}
              onSelectSpot={(s) => {
                setSelectedSpot(s);
                setSpotPlan(null);
              }}
            />
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          {selectedSpot && (
            <div className="studio-card-highlight overflow-hidden rounded-2xl">
              {selectedPhoto && (
                <img
                  src={selectedPhoto}
                  alt={selectedSpot.name}
                  onError={() => setBrokenImages((prev) => ({ ...prev, [selectedSpot.id]: true }))}
                  className="h-44 w-full object-cover bg-black/40"
                />
              )}
              <div className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase theme-text-accent">
                      {selectedSpot.category} · {formatDistance(selectedSpot.distanceMeters)} away
                    </div>
                    <h3 className="text-lg font-bold theme-text-primary">{selectedSpot.name}</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyCoords(selectedSpot)}
                      className="theme-btn-secondary rounded-xl p-2 theme-text-muted"
                      title="Copy GPS coordinates"
                      aria-label="Copy GPS coordinates"
                    >
                      {copiedId === selectedSpot.id ? (
                        <Check className="h-4 w-4 theme-text-success" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSaveSpot(selectedSpot)}
                      className={`rounded-xl p-2 transition ${
                        isSelectedSaved ? 'theme-pill-accent' : 'theme-btn-secondary theme-text-muted'
                      }`}
                      title={isSelectedSaved ? 'Saved spot' : 'Save spot'}
                      aria-label="Toggle favorite spot"
                    >
                      <Bookmark className="h-4 w-4" fill={isSelectedSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                <p className="text-xs theme-text-muted">{selectedSpot.address}</p>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3 text-xs theme-text-secondary space-y-1">
                  <div>
                    <strong className="theme-text-accent">Shoot Tip:</strong> {selectedSpot.photographyTip}
                  </div>
                  {goldenHour && (
                    <div className="text-[11px] theme-text-muted">
                      <strong className="theme-text-primary">Live Sun Guide:</strong> Face subject 45° away from{' '}
                      {Math.round(goldenHour.current.solarAzimuthDeg)}° {goldenHour.current.solarAzimuthCompass} for clean rim/fill balance.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={selectedSpot.directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="theme-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Directions
                  </a>
                  <a
                    href={selectedSpot.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="theme-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Google Maps
                  </a>
                  <button
                    type="button"
                    disabled={spotPlanLoading}
                    onClick={() => handleGenerateSpotPlan(selectedSpot)}
                    className="theme-pill-accent inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {spotPlanLoading ? 'Planning...' : 'AI Shoot Plan'}
                  </button>
                </div>

                {spotPlan && (
                  <div className="mt-2 space-y-2 border-t theme-border pt-3 text-xs">
                    <div className="font-semibold theme-text-accent">
                      AI Pose &amp; Angle Plan for {selectedSpot.name}
                    </div>
                    {spotPlan.poses.slice(0, 2).map((p, idx) => (
                      <div key={idx} className="rounded-xl theme-bg-subtle border theme-border p-2.5 space-y-1">
                        <div className="font-semibold theme-text-primary">{p.title}</div>
                        <div className="text-[11px] theme-text-secondary">{p.cameraAngleAndDistance}</div>
                        <div className="text-[11px] theme-text-success">{p.lightingTip}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Spot List with Photo Previews & Quick Filter */}
          <div className="studio-card rounded-2xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs font-semibold theme-text-secondary flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 theme-text-accent" />
                {showSavedOnly
                  ? `${visibleSpots.length} Saved Favorite Spot(s)`
                  : loading
                    ? `Scouting ${center.label}...`
                    : `${visibleSpots.length} Spots around ${center.label}`}
              </div>
              <input
                type="search"
                value={listFilter}
                onChange={(e) => setListFilter(e.target.value)}
                placeholder="Filter list..."
                className="theme-input w-36 rounded-lg px-2.5 py-1 text-[11px]"
              />
            </div>

            <div className="max-h-[270px] overflow-y-auto space-y-2 pr-0.5">
              {visibleSpots.length === 0 && !loading ? (
                <div className="rounded-xl theme-bg-subtle border theme-border p-4 text-center text-xs theme-text-muted">
                  No matching spots in this view. Try increasing the radius or clearing the filter.
                </div>
              ) : (
                visibleSpots.map((spot) => {
                  const rowThumb = !brokenImages[spot.id] ? getSpotPhotoSrc(spot) : null;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        setSelectedSpot(spot);
                        setSpotPlan(null);
                      }}
                      className={`w-full rounded-xl border p-2.5 text-left transition flex items-center gap-3 ${
                        selectedSpot?.id === spot.id
                          ? 'theme-pill-accent'
                          : 'theme-border theme-bg-subtle hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {rowThumb ? (
                        <img
                          src={rowThumb}
                          alt={spot.name}
                          loading="lazy"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [spot.id]: true }))}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover border theme-border bg-black/40"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg theme-bg-elevated border theme-border text-sm">
                          📷
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold theme-text-primary truncate">{spot.name}</span>
                          <span className="font-mono text-[11px] theme-text-accent shrink-0">
                            {formatDistance(spot.distanceMeters)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] theme-text-muted truncate">
                          {spot.category} · {spot.address}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
