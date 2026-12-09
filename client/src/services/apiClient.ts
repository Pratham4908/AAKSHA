import { auth } from '../config/firebase';
import { getActiveStudioAuthToken } from '../utils/localAuthStore';
import type {
  BeforeAfterResult,
  BestShotResult,
  CustomPoseResult,
  LearningFeedbackResult,
  LiveHintResult,
  PhotoAnalysisResult,
  ServiceStatusReport,
  UserPreferences,
} from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth?.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
      return headers;
    } catch {
      // Fallback to studio token or guest mode
    }
  }
  const studioToken = getActiveStudioAuthToken();
  if (studioToken) {
    headers.Authorization = `Bearer ${studioToken}`;
  }
  return headers;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export function buildUserCoachContext(prefs: UserPreferences, photoCategory = 'auto', goal = 'general') {
  return {
    experienceLevel: prefs.experienceLevel,
    preferredStyles: prefs.preferredStyles,
    photoCategory,
    goal,
  };
}

export const apiClient = {
  getStatus: () => getJson<ServiceStatusReport>('/api/status'),

  analyzePhoto: (payload: {
    imageDataUrl: string;
    context: ReturnType<typeof buildUserCoachContext>;
    telemetry?: Record<string, unknown>;
  }) => postJson<{ analysis: PhotoAnalysisResult; modelUsed: string }>('/api/coach/analyze-photo', payload),

  getLiveHint: (payload: {
    imageDataUrl: string;
    context: ReturnType<typeof buildUserCoachContext>;
    telemetry: Record<string, unknown>;
  }) => postJson<{ hint: LiveHintResult; modelUsed: string }>('/api/coach/live-hint', payload),

  compareBestShots: (payload: {
    images: string[];
    context: ReturnType<typeof buildUserCoachContext>;
  }) => postJson<{ result: BestShotResult; modelUsed: string }>('/api/coach/compare-shots', payload),

  compareBeforeAfter: (payload: {
    beforeImage: string;
    afterImage: string;
    context: ReturnType<typeof buildUserCoachContext>;
  }) => postJson<{ result: BeforeAfterResult; modelUsed: string }>('/api/coach/before-after', payload),

  suggestCustomPoses: (payload: {
    category: string;
    locationOrSetting: string;
    groupSize: number;
    mood: string;
    sceneImageDataUrl?: string;
    context: ReturnType<typeof buildUserCoachContext>;
  }) => postJson<{ result: CustomPoseResult; modelUsed: string }>('/api/coach/poses', payload),

  evaluateLearningShot: (payload: {
    imageDataUrl: string;
    lesson: { title: string; objective: string; checklist: string[] };
    context: ReturnType<typeof buildUserCoachContext>;
  }) => postJson<{ result: LearningFeedbackResult; modelUsed: string }>('/api/coach/learn-feedback', payload),

  getGoldenHour: (lat: number, lng: number) =>
    getJson<import('./goldenHourTypes').GoldenHourReport>(`/api/golden-hour?lat=${lat}&lng=${lng}`),

  getNearbyPhotoSpots: (params: { lat: number; lng: number; radius: number; theme: string }) =>
    getJson<{
      spots: PhotoSpotItem[];
      cached: boolean;
      provider?: 'google_places' | 'openstreetmap_overpass';
      notice?: string;
    }>(
      `/api/places/nearby?lat=${params.lat}&lng=${params.lng}&radius=${params.radius}&theme=${encodeURIComponent(params.theme)}`
    ),
};

export interface PhotoSpotItem {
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
  source?: 'google_places' | 'openstreetmap';
}
