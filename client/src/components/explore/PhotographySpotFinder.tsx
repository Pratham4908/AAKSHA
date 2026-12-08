import React, { useEffect, useState } from 'react';
import { APIProvider, AdvancedMarker, Map as GoogleMap, Pin, useMap } from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, LocateFixed, MapPin, Navigation, Search } from 'lucide-react';
import { apiClient, type PhotoSpotItem } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

interface PhotographySpotFinderProps {
  onRequestLocation: (cb: (coords: { lat: number; lng: number }) => void) => void;
}

const MAPS_BROWSER_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
const MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID';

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

function formatDistance(meters: number) {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function PhotographySpotFinder({ onRequestLocation }: PhotographySpotFinderProps) {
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
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string>('');

  const fetchSpots = async (lat: number, lng: number, activeTheme: string, r: number) => {
    setLoading(true);
    setServerError('');
    try {
      const res = await apiClient.getNearbyPhotoSpots({
        lat,
        lng,
        radius: r,
        theme: activeTheme,
      });
      setSpots(res.spots);
      setSelectedSpot(res.spots[0] || null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch nearby photography spots.';
      setServerError(msg);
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
      setCenter({ lat, lng, label: `My Location (${lat.toFixed(3)}, ${lng.toFixed(3)})` });
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <Compass className="h-3.5 w-3.5" />
            Google Maps & Places API (New)
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Photography Spot Finder
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Discover nearby parks, gardens, viewpoints, streets, and landmarks tailored to your shoot style, with cached FieldMasks to preserve monthly free quotas.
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                theme === t.id
                  ? 'theme-pill-accent font-semibold'
                  : 'theme-btn-secondary theme-text-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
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
          {MAPS_BROWSER_KEY ? (
            <div className="h-[440px] w-full">
              <APIProvider apiKey={MAPS_BROWSER_KEY}>
                <GoogleMap
                  defaultCenter={{ lat: center.lat, lng: center.lng }}
                  defaultZoom={13}
                  mapId={MAPS_MAP_ID}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCenterSync center={{ lat: center.lat, lng: center.lng }} />
                  {spots.map((spot) => {
                    const isSel = selectedSpot?.id === spot.id;
                    return (
                      <AdvancedMarker
                        key={spot.id}
                        position={{ lat: spot.lat, lng: spot.lng }}
                        title={spot.name}
                        onClick={() => setSelectedSpot(spot)}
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
            <div className="flex h-[440px] flex-col items-center justify-center p-8 text-center space-y-3 theme-bg-subtle">
              <MapPin className="h-10 w-10 theme-text-accent" />
              <h3 className="text-base font-bold theme-text-primary">
                Interactive Google Map Awaiting Browser Key
              </h3>
              <p className="max-w-md text-xs theme-text-secondary leading-relaxed">
                Add <code className="theme-text-accent">VITE_GOOGLE_MAPS_API_KEY</code> in{' '}
                <code>client/.env</code> (with Maps JavaScript API enabled) to render the interactive map here.
              </p>
              <a
                href={`https://www.google.com/maps/search/${encodeURIComponent(`${theme} photography spots`)}/@${center.lat},${center.lng},14z`}
                target="_blank"
                rel="noreferrer"
                className="theme-pill-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold hover:opacity-90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Area directly in Google Maps
              </a>
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          {selectedSpot && (
            <div className="studio-card-highlight overflow-hidden rounded-2xl">
              {selectedSpot.photoNames[0] && (
                <img
                  src={`/api/places/photo?name=${encodeURIComponent(selectedSpot.photoNames[0])}&maxWidthPx=720`}
                  alt={selectedSpot.name}
                  className="h-44 w-full object-cover bg-black/40"
                />
              )}
              <div className="p-4 space-y-2">
                <div className="text-[11px] font-semibold uppercase theme-text-accent">
                  {selectedSpot.category} · {formatDistance(selectedSpot.distanceMeters)} away
                </div>
                <h3 className="text-lg font-bold theme-text-primary">{selectedSpot.name}</h3>
                <p className="text-xs theme-text-muted">{selectedSpot.address}</p>
                <div className="rounded-xl theme-bg-subtle border theme-border p-3 text-xs theme-text-secondary">
                  <strong className="theme-text-accent">Shoot Tip:</strong> {selectedSpot.photographyTip}
                </div>
                <div className="flex gap-2 pt-1">
                  <a
                    href={selectedSpot.directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="theme-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Get Directions
                  </a>
                  <a
                    href={selectedSpot.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="theme-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Place Page
                  </a>
                </div>
              </div>
            </div>
          )}

          {serverError && (
            <div className="studio-card rounded-2xl p-4 text-xs space-y-2" style={{ borderColor: 'var(--accent-border)' }}>
              <div className="font-semibold theme-text-primary">Places API Setup Required</div>
              <p className="theme-text-secondary">{serverError}</p>
              <p className="theme-text-muted">
                To load live nearby parks, lakes, viewpoints & photos, set{' '}
                <code className="theme-text-accent">GOOGLE_MAPS_SERVER_KEY</code> in root <code>.env</code> with Places API (New) enabled.
              </p>
            </div>
          )}

          <div className="studio-card rounded-2xl p-3 max-h-[300px] overflow-y-auto space-y-2">
            <div className="px-1 text-xs font-semibold theme-text-secondary">
              {loading
                ? `Searching ${center.label}...`
                : `${spots.length} Spots around ${center.label}`}
            </div>
            {spots.map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => setSelectedSpot(spot)}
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
