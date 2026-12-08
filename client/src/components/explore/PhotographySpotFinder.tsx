import React, { useEffect, useRef, useState } from 'react';
import { APIProvider, AdvancedMarker, Map as GoogleMap, Pin, useMap } from '@vis.gl/react-google-maps';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bookmark,
  Compass,
  ExternalLink,
  Info,
  LocateFixed,
  Navigation,
  Search,
  Sparkles,
} from 'lucide-react';
import { apiClient, buildUserCoachContext, type PhotoSpotItem } from '../../services/apiClient';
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

const THEMES = [
  { id: 'all', label: 'All Spots' },
  { id: 'portraits', label: 'Portraits' },
  { id: 'nature', label: 'Nature & Parks' },
  { id: 'sunset', label: 'Sunset Views' },
  { id: 'street', label: 'Street & Markets' },
  { id: 'architecture', label: 'Architecture' },
] as const;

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
}: {
  center: { lat: number; lng: number };
  spots: PhotoSpotItem[];
  selectedSpot: PhotoSpotItem | null;
  isDarkTheme: boolean;
  onSelectSpot: (spot: PhotoSpotItem) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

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
    for (const spot of spots) {
      const isSelected = selectedSpot?.id === spot.id;
      const marker = L.circleMarker([spot.lat, spot.lng], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? '#ffffff' : '#f59e0b',
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? '#f59e0b' : '#18181b',
        fillOpacity: 0.92,
      });

      marker.bindTooltip(`${spot.name} (${formatDistance(spot.distanceMeters)})`, {
        direction: 'top',
      });
      marker.on('click', () => onSelectSpot(spot));
      marker.addTo(group);
    }

    if (selectedSpot) {
      map.panTo([selectedSpot.lat, selectedSpot.lng], { animate: true });
    }
  }, [spots, selectedSpot, onSelectSpot]);

  return (
    <div
      ref={containerRef}
      className={`h-[440px] w-full z-0 ${isDarkTheme ? 'leaflet-dark-tiles' : ''}`}
    />
  );
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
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
  const [cityQuery, setCityQuery] = useState('');
  const [theme, setTheme] = useState<string>('portraits');
  const [radius, setRadius] = useState<number>(4000);
  const [spots, setSpots] = useState<PhotoSpotItem[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<PhotoSpotItem | null>(null);
  const [provider, setProvider] = useState<'google_places' | 'openstreetmap_overpass'>('openstreetmap_overpass');
  const [notice, setNotice] = useState<string>('');
  const [googleMapFailed, setGoogleMapFailed] = useState(false);
  const [loading, setLoading] = useState(false);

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

  useEffect(() => {
    const win = window as unknown as { gm_authFailure?: () => void };
    const prev = win.gm_authFailure;
    win.gm_authFailure = () => {
      setGoogleMapFailed(true);
    };
    return () => {
      win.gm_authFailure = prev;
    };
  }, []);

  const fetchSpots = async (lat: number, lng: number, activeTheme: string, r: number) => {
    setLoading(true);
    try {
      const res = await apiClient.getNearbyPhotoSpots({
        lat,
        lng,
        radius: r,
        theme: activeTheme,
      });
      setSpots(res.spots);
      setSelectedSpot(res.spots[0] || null);
      setProvider(res.provider || 'openstreetmap_overpass');
      setNotice(res.notice || '');
      setSpotPlan(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch nearby photography spots.', 'error');
      setSpots([]);
      setSelectedSpot(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSpots(center.lat, center.lng, theme, radius);
  }, [center.lat, center.lng, theme, radius]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery.trim())}&count=1&language=en&format=json`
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
      showToast(err instanceof Error ? err.message : 'Could not build AI spot shoot plan.', 'error');
    } finally {
      setSpotPlanLoading(false);
    }
  };

  const visibleSpots = showSavedOnly ? savedSpots : spots;
  const isSelectedSaved = selectedSpot ? savedSpots.some((s) => s.id === selectedSpot.id) : false;
  const useGoogleMapWidget =
    Boolean(MAPS_BROWSER_KEY) && provider === 'google_places' && !googleMapFailed;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Compass className="h-3.5 w-3.5" />
            {useGoogleMapWidget
              ? 'Google Maps & Places API (New)'
              : 'OpenStreetMap + Wikimedia (Free Spot Discovery)'}
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Photography Spot Finder
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Discover nearby parks, gardens, viewpoints, streets, and landmarks tailored to your shoot style, save favorites, and generate AI pose ideas for each location.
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
            className="theme-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Near Me
          </button>
        </div>
      </div>

      {notice && (
        <div className="studio-card flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs theme-text-secondary">
          <Info className="h-4 w-4 theme-text-accent shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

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

        <select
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

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="studio-card overflow-hidden rounded-2xl lg:col-span-7">
          {useGoogleMapWidget ? (
            <div className="h-[440px] w-full">
              <APIProvider apiKey={MAPS_BROWSER_KEY}>
                <GoogleMap
                  defaultCenter={{ lat: center.lat, lng: center.lng }}
                  defaultZoom={13}
                  mapId={MAPS_MAP_ID}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCenterSync center={{ lat: center.lat, lng: center.lng }} />
                  {visibleSpots.map((spot) => {
                    const isSel = selectedSpot?.id === spot.id;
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
                        <Pin
                          background={isSel ? '#f59e0b' : '#27272a'}
                          glyphColor={isSel ? '#09090b' : '#fbbf24'}
                          borderColor="#fbbf24"
                        />
                      </AdvancedMarker>
                    );
                  })}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <LeafletSpotMap
              center={{ lat: center.lat, lng: center.lng }}
              spots={visibleSpots}
              selectedSpot={selectedSpot}
              isDarkTheme={activeTheme.mode === 'dark'}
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
              {(selectedSpot.photoUrl || selectedSpot.photoNames[0]) && (
                <img
                  src={
                    selectedSpot.photoUrl ||
                    `/api/places/photo?name=${encodeURIComponent(selectedSpot.photoNames[0])}&maxWidthPx=720`
                  }
                  alt={selectedSpot.name}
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

                <p className="text-xs theme-text-muted">{selectedSpot.address}</p>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3 text-xs theme-text-secondary">
                  <strong className="theme-text-accent">Shoot Tip:</strong> {selectedSpot.photographyTip}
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
                    Map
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
                      AI Pose & Angle Plan for {selectedSpot.name}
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

          <div className="studio-card rounded-2xl p-3 max-h-[300px] overflow-y-auto space-y-2">
            <div className="px-1 text-xs font-semibold theme-text-secondary">
              {showSavedOnly
                ? `${visibleSpots.length} Saved Favorite Spot(s)`
                : loading
                  ? `Searching ${center.label}...`
                  : `${visibleSpots.length} Spots around ${center.label}`}
            </div>
            {visibleSpots.map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => {
                  setSelectedSpot(spot);
                  setSpotPlan(null);
                }}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  selectedSpot?.id === spot.id
                    ? 'theme-pill-accent'
                    : 'theme-border theme-bg-subtle hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold theme-text-primary truncate">{spot.name}</span>
                  <span className="font-mono text-[11px] theme-text-accent shrink-0">
                    {formatDistance(spot.distanceMeters)}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] theme-text-muted truncate">
                  {spot.category} · {spot.address}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
