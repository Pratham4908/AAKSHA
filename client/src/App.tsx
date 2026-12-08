import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LogIn, ShieldCheck, UserCheck } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { apiClient } from './services/apiClient';
import type { ServiceStatusReport } from './types';
import type { PoseTemplate } from './utils/poseLibrary';
import { ApiStatusBanner } from './components/common/ApiStatusBanner';
import { PermissionModal, type PermissionKind } from './components/common/PermissionModal';
import { AuthModal } from './components/layout/AuthModal';
import { SidebarNav, type NavTab } from './components/layout/SidebarNav';
import { SplashScreen } from './components/onboarding/SplashScreen';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { HomeStudio } from './components/home/HomeStudio';
import { LiveCameraCoach } from './components/camera/LiveCameraCoach';
import { PhotoAnalysisStudio } from './components/studio/PhotoAnalysisStudio';
import { SmartPoseExplorer } from './components/studio/SmartPoseExplorer';
import { BestShotSelector } from './components/studio/BestShotSelector';
import { BeforeAfterStudio } from './components/studio/BeforeAfterStudio';
import { GoldenHourGuide } from './components/explore/GoldenHourGuide';
import { PhotographySpotFinder } from './components/explore/PhotographySpotFinder';
import { LearningMode } from './components/learn/LearningMode';
import { SessionHistory } from './components/profile/SessionHistory';
import { PersonalCoachPrefs } from './components/profile/PersonalCoachPrefs';

function AakshaWorkspace() {
  const { user, localProfileName, preferences, updatePreferences } = useAuth();
  const { showToast } = useToast();

  const [showSplash, setShowSplash] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [authOpen, setAuthOpen] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatusReport | null>(null);

  const [selectedPoseId, setSelectedPoseId] = useState<string | undefined>(undefined);
  const [analysisSeedImage, setAnalysisSeedImage] = useState<string | null>(null);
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

  const handleSplashDone = () => {
    setShowSplash(false);
    const seen = localStorage.getItem('aaksha_onboarding_seen') === 'true';
    if (!seen && !preferences.onboardingCompleted) {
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
          { enableHighAccuracy: false, timeout: 8000 }
        );
      },
    });
  };

  const handleUsePoseInCamera = (pose: PoseTemplate) => {
    setSelectedPoseId(pose.id);
    setActiveTab('live');
    showToast(`Loaded "${pose.name}" ghost guide in Live Camera Coach.`, 'success');
  };

  const handleSendCaptureToAnalysis = (dataUrl: string) => {
    setAnalysisSeedImage(dataUrl);
    setActiveTab('analyze');
  };

  const handleSendTakesToBestShot = (takes: string[]) => {
    setBestShotSeedPhotos(takes);
    setActiveTab('best_shot');
    showToast(`Loaded ${takes.length} captured takes into Best Shot Picker.`, 'info');
  };

  const handleSendToBeforeAfter = (beforeDataUrl: string) => {
    setBeforeAfterSeed(beforeDataUrl);
    setActiveTab('before_after');
    showToast('Original photo loaded as BEFORE. Upload your improved retake as AFTER.', 'info');
  };

  const mapsConfigured = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());

  return (
    <div className="min-h-screen flex theme-text-primary">
      <SplashScreen visible={showSplash} onComplete={handleSplashDone} />
      <OnboardingModal open={showOnboarding} onComplete={handleFinishOnboarding} />

      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Studio Bar */}
        <header className="theme-header sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-3 lg:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 lg:hidden"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg font-display font-extrabold text-sm"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              A
            </div>
            <span className="font-display text-sm font-bold theme-text-primary">AAKSHA</span>
          </button>

          <div className="hidden lg:flex items-center gap-2 text-xs theme-text-muted">
            <ShieldCheck className="h-4 w-4 theme-text-success" />
            <span>
              Privacy-conscious coaching · Technical craft only · Zero physical appearance ratings
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1 overflow-x-auto max-w-[58vw] lg:hidden">
              {(
                [
                  { id: 'poses', label: 'Poses' },
                  { id: 'best_shot', label: 'Best' },
                  { id: 'before_after', label: 'B/A' },
                  { id: 'golden_hour', label: 'Light' },
                  { id: 'learn', label: 'Learn' },
                  { id: 'history', label: 'Saved' },
                ] as Array<{ id: NavTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    activeTab === item.id
                      ? 'theme-pill-accent font-semibold'
                      : 'theme-text-muted hover:theme-text-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="theme-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
            >
              {user ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 theme-text-success" />
                  <span className="hidden sm:inline">{user.displayName || 'Account'}</span>
                </>
              ) : localProfileName ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 theme-text-accent" />
                  <span className="hidden sm:inline">{localProfileName}</span>
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5 theme-text-accent" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10 max-w-7xl w-full mx-auto">
          <ApiStatusBanner status={serviceStatus} mapsConfigured={mapsConfigured} />

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'home' && (
                <HomeStudio
                  onNavigate={setActiveTab}
                  onReplayOnboarding={() => setShowOnboarding(true)}
                />
              )}

              {activeTab === 'live' && (
                <LiveCameraCoach
                  selectedPoseId={selectedPoseId}
                  onSendToDeepAnalysis={handleSendCaptureToAnalysis}
                  onSendTakesToBestShot={handleSendTakesToBestShot}
                  onRequestCameraPermission={requestCameraPermission}
                  onRequestMicPermission={requestMicPermission}
                />
              )}

              {activeTab === 'analyze' && (
                <PhotoAnalysisStudio
                  key={analysisSeedImage || 'default-upload'}
                  initialImageDataUrl={analysisSeedImage}
                  onSendToBeforeAfter={handleSendToBeforeAfter}
                />
              )}

              {activeTab === 'poses' && (
                <SmartPoseExplorer onUsePoseInCamera={handleUsePoseInCamera} />
              )}

              {activeTab === 'best_shot' && (
                <BestShotSelector
                  key={bestShotSeedPhotos ? bestShotSeedPhotos.join('|').slice(0, 32) : 'best-default'}
                  initialPhotos={bestShotSeedPhotos}
                />
              )}

              {activeTab === 'before_after' && (
                <BeforeAfterStudio
                  key={beforeAfterSeed || 'ba-default'}
                  initialBeforeImage={beforeAfterSeed}
                />
              )}

              {activeTab === 'golden_hour' && (
                <GoldenHourGuide onRequestLocation={requestLocationPermission} />
              )}

              {activeTab === 'spots' && (
                <PhotographySpotFinder onRequestLocation={requestLocationPermission} />
              )}

              {activeTab === 'learn' && <LearningMode />}

              {activeTab === 'history' && <SessionHistory />}

              {activeTab === 'preferences' && (
                <PersonalCoachPrefs
                  onReplaySplash={() => setShowSplash(true)}
                  onReplayOnboarding={() => setShowOnboarding(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <PermissionModal
        kind={pendingPermission?.kind || null}
        onConfirm={() => pendingPermission?.onConfirm()}
        onCancel={() => setPendingPermission(null)}
      />
    </div>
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
