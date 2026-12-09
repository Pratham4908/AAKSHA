import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { apiClient } from './services/apiClient';
import type { ServiceStatusReport } from './types';
import type { PoseTemplate } from './utils/poseLibrary';
import { getRouteTitle, normalizePathname, type AppRoute } from './utils/router';
import { generateSampleSceneDataUrl, type SampleSceneId } from './utils/samplePhotos';
import { ApiStatusBanner } from './components/common/ApiStatusBanner';
import { HelpDrawer } from './components/common/HelpDrawer';
import { PermissionModal, type PermissionKind } from './components/common/PermissionModal';
import { SignInPage } from './components/layout/SignInPage';
import { TopStudioNav } from './components/layout/TopStudioNav';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { SplashScreen } from './components/onboarding/SplashScreen';
import { HomeStudio } from './components/home/HomeStudio';
import { LiveCameraCoach } from './components/camera/LiveCameraCoach';
import { PhotoAnalysisStudio } from './components/studio/PhotoAnalysisStudio';
import { PhotoEditorStudio } from './components/studio/PhotoEditorStudio';
import { SmartPoseExplorer } from './components/studio/SmartPoseExplorer';
import { BestShotSelector } from './components/studio/BestShotSelector';
import { BeforeAfterStudio } from './components/studio/BeforeAfterStudio';
import { AIDashboard } from './components/dashboard/AIDashboard';
import { GoldenHourGuide } from './components/explore/GoldenHourGuide';
import { PhotographySpotFinder } from './components/explore/PhotographySpotFinder';
import { LearningMode } from './components/learn/LearningMode';
import { PersonalCoachPrefs } from './components/profile/PersonalCoachPrefs';

function AakshaWorkspace() {
  const { preferences, updatePreferences } = useAuth();
  const { effectiveReducedMotion } = useTheme();
  const { showToast } = useToast();

  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() =>
    normalizePathname(typeof window !== 'undefined' ? window.location.pathname : '/'),
  );

  // Only show auto-splash on initial Showcase '/' visit when not yet seen in this tab
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const isRoot = normalizePathname(window.location.pathname) === '/';
    const alreadyPlayed = sessionStorage.getItem('aaksha_splash_played') === 'true';
    return isRoot && !alreadyPlayed;
  });

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatusReport | null>(null);

  const [selectedPoseId, setSelectedPoseId] = useState<string | undefined>(undefined);
  const [analysisSeedImage, setAnalysisSeedImage] = useState<string | null>(null);
  const [editorSeedImage, setEditorSeedImage] = useState<string | null>(null);
  const [bestShotSeedPhotos, setBestShotSeedPhotos] = useState<string[] | undefined>(undefined);
  const [beforeAfterSeed, setBeforeAfterSeed] = useState<string | null>(null);

  const [pendingPermission, setPendingPermission] = useState<{
    kind: PermissionKind;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    apiClient
      .getStatus()
      .then(setServiceStatus)
      .catch(() => {});
  }, []);

  // Sync browser back/forward navigation with History API
  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Update document title whenever route changes
  useEffect(() => {
    document.title = getRouteTitle(currentRoute);
  }, [currentRoute]);

  const navigate = useCallback((route: AppRoute) => {
    const normalized = normalizePathname(route);
    if (typeof window !== 'undefined' && window.location.pathname !== normalized) {
      window.history.pushState({ route: normalized }, '', normalized);
    }
    setCurrentRoute(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSplashDone = () => {
    setShowSplash(false);
    sessionStorage.setItem('aaksha_splash_played', 'true');
    const seen = localStorage.getItem('aaksha_onboarding_seen') === 'true';
    if (!seen && !preferences.onboardingCompleted && currentRoute === '/') {
      setShowOnboarding(true);
    }
  };

  const handleFinishOnboarding = () => {
    setShowOnboarding(false);
    localStorage.setItem('aaksha_onboarding_seen', 'true');
    updatePreferences({ onboardingCompleted: true }).catch(() => {});
  };

  const requestCameraPermission = (cb: () => void) => {
    setPendingPermission({
      kind: 'camera',
      onConfirm: () => {
        setPendingPermission(null);
        cb();
      },
    });
  };

  const requestMicPermission = (cb: () => void) => {
    setPendingPermission({
      kind: 'microphone',
      onConfirm: () => {
        setPendingPermission(null);
        cb();
      },
    });
  };

  const requestLocationPermission = (cb: (coords: { lat: number; lng: number }) => void) => {
    setPendingPermission({
      kind: 'location',
      onConfirm: () => {
        setPendingPermission(null);
        if (!navigator.geolocation) {
          showToast('Geolocation is unavailable in this browser.', 'error');
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => cb({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => showToast('Location permission denied. You can search any city manually.', 'info'),
          { enableHighAccuracy: false, timeout: 8000 },
        );
      },
    });
  };

  const handleUsePoseInCamera = (pose: PoseTemplate) => {
    setSelectedPoseId(pose.id);
    navigate('/studio');
    showToast(`Loaded "${pose.name}" ghost guide in Camera Studio.`, 'success');
  };

  const handleInspectSample = (sampleId: SampleSceneId) => {
    const dataUrl = generateSampleSceneDataUrl(sampleId);
    setAnalysisSeedImage(dataUrl);
    navigate('/analysis');
    showToast('Loaded curated sample into Analysis Lab.', 'info');
  };

  const handleSendCaptureToAnalysis = (dataUrl: string) => {
    setAnalysisSeedImage(dataUrl);
    navigate('/analysis');
  };

  const handleSendToEditor = (dataUrl: string) => {
    setEditorSeedImage(dataUrl);
    navigate('/editor');
    showToast('Opened photo inside Enhancer & Color.', 'info');
  };

  const handleSendTakesToBestShot = (takes: string[]) => {
    setBestShotSeedPhotos(takes);
    navigate('/best-shot');
    showToast(`Loaded ${takes.length} captured takes into Best Shot Picker.`, 'info');
  };

  const handleSendToBeforeAfter = (beforeDataUrl: string) => {
    setBeforeAfterSeed(beforeDataUrl);
    navigate('/before-after');
    showToast('Original photo loaded as BEFORE. Upload your improved retake as AFTER.', 'info');
  };

  const mapsConfigured = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
  const showBanner =
    currentRoute === '/studio' ||
    currentRoute === '/analysis' ||
    currentRoute === '/spots' ||
    currentRoute === '/dashboard';

  return (
    <MotionConfig reducedMotion={effectiveReducedMotion ? 'always' : 'user'}>
      <div className="min-h-screen flex flex-col theme-text-primary">
        <SplashScreen visible={showSplash} onComplete={handleSplashDone} />
        <OnboardingModal open={showOnboarding} onComplete={handleFinishOnboarding} />

        <TopStudioNav
          currentRoute={currentRoute}
          onNavigate={navigate}
          onOpenHelp={() => setHelpOpen(true)}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          {showBanner && <ApiStatusBanner status={serviceStatus} mapsConfigured={mapsConfigured} />}

          <AnimatePresence mode="wait">
            <motion.div
              key={currentRoute}
              initial={{ opacity: 0, y: effectiveReducedMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: effectiveReducedMotion ? 0 : -6 }}
              transition={{ duration: effectiveReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {currentRoute === '/' && (
                <HomeStudio
                  onNavigate={navigate}
                  onInspectSample={handleInspectSample}
                  onReplayOnboarding={() => setShowOnboarding(true)}
                />
              )}

              {currentRoute === '/studio' && (
                <LiveCameraCoach
                  selectedPoseId={selectedPoseId}
                  onSendToDeepAnalysis={handleSendCaptureToAnalysis}
                  onSendTakesToBestShot={handleSendTakesToBestShot}
                  onRequestCameraPermission={requestCameraPermission}
                  onRequestMicPermission={requestMicPermission}
                />
              )}

              {currentRoute === '/editor' && (
                <PhotoEditorStudio initialImageDataUrl={editorSeedImage} />
              )}

              {currentRoute === '/dashboard' && <AIDashboard onNavigate={navigate} />}

              {currentRoute === '/analysis' && (
                <PhotoAnalysisStudio
                  initialImageDataUrl={analysisSeedImage}
                  onSendToBeforeAfter={handleSendToBeforeAfter}
                  onSendToEditor={handleSendToEditor}
                />
              )}

              {currentRoute === '/signin' && <SignInPage onNavigate={navigate} />}

              {currentRoute === '/poses' && (
                <SmartPoseExplorer onUsePoseInCamera={handleUsePoseInCamera} />
              )}

              {currentRoute === '/best-shot' && (
                <BestShotSelector
                  key={bestShotSeedPhotos ? bestShotSeedPhotos.join('|').slice(0, 32) : 'best-default'}
                  initialPhotos={bestShotSeedPhotos}
                />
              )}

              {currentRoute === '/before-after' && (
                <BeforeAfterStudio
                  key={beforeAfterSeed || 'ba-default'}
                  initialBeforeImage={beforeAfterSeed}
                />
              )}

              {currentRoute === '/golden-hour' && (
                <GoldenHourGuide onRequestLocation={requestLocationPermission} />
              )}

              {currentRoute === '/spots' && (
                <PhotographySpotFinder onRequestLocation={requestLocationPermission} />
              )}

              {currentRoute === '/learn' && <LearningMode />}

              {currentRoute === '/settings' && (
                <PersonalCoachPrefs
                  onReplaySplash={() => setShowSplash(true)}
                  onReplayOnboarding={() => setShowOnboarding(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Studio Footer */}
        <footer className="border-t theme-border px-4 py-5 sm:px-6 lg:px-8 mt-auto">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs theme-text-muted">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold theme-text-primary">AAKSHA</span>
              <span>·</span>
              <span>On-device preview CV · Explicit cloud coaching · Photography craft only</span>
            </div>
            <nav aria-label="Footer studio routes" className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => navigate('/')} className="hover:theme-text-primary">
                Showcase
              </button>
              <button type="button" onClick={() => navigate('/studio')} className="hover:theme-text-primary">
                Camera Studio
              </button>
              <button type="button" onClick={() => navigate('/editor')} className="hover:theme-text-primary">
                Enhancer &amp; Color
              </button>
              <button type="button" onClick={() => navigate('/dashboard')} className="hover:theme-text-primary">
                AI Dashboard
              </button>
              <button type="button" onClick={() => navigate('/analysis')} className="hover:theme-text-primary">
                Analysis Lab
              </button>
              <button type="button" onClick={() => setHelpOpen(true)} className="hover:theme-text-primary">
                Help &amp; Privacy
              </button>
            </nav>
          </div>
        </footer>

        <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} onNavigate={navigate} />

        <PermissionModal
          kind={pendingPermission?.kind || null}
          onConfirm={() => pendingPermission?.onConfirm()}
          onCancel={() => setPendingPermission(null)}
        />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider>
          <AakshaWorkspace />
        </ThemeProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
