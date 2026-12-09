import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cloud, HardDrive, History, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { CoachingSessionRecord } from '../../types';
import { clearAllLocalSessions, deleteLocalSession, listLocalSessions } from '../../utils/localHistory';
import { deleteCloudSession, listCloudSessions } from '../../services/firestoreService';

export function SessionHistory() {
  const { user, firebaseEnabled } = useAuth();
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<CoachingSessionRecord[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState<CoachingSessionRecord | null>(null);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const local = await listLocalSessions();
      let merged = [...local];

      if (user?.provider === 'firebase' && firebaseEnabled) {
        try {
          const cloud = await listCloudSessions(user.uid);
          const map = new Map<string, CoachingSessionRecord>();
          for (const item of cloud) map.set(item.id, item);
          for (const item of local) {
            const existing = map.get(item.id);
            map.set(item.id, { ...existing, ...item });
          }
          merged = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
        } catch {
          // Offline / rules fallback
        }
      }
      setSessions(merged);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [user]);

  const handleDelete = async (id: string) => {
    await deleteLocalSession(id);
    if (user?.provider === 'firebase' && firebaseEnabled) {
      await deleteCloudSession(user.uid, id).catch(() => {});
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSession?.id === id) setActiveSession(null);
    showToast('Session removed.', 'info');
  };

  const handleClearLocal = async () => {
    if (!window.confirm('Clear all locally stored coaching history from this browser?')) return;
    await clearAllLocalSessions();
    await loadSessions();
    showToast('Local session history cleared.', 'info');
  };

  const visible = filter === 'all' ? sessions : sessions.filter((s) => s.mode === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <History className="h-3.5 w-3.5" />
            Photo Session History
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Saved Coaching Sessions
          </h2>
          <p className="mt-1 text-sm theme-text-secondary flex items-center gap-2">
            {user?.provider === 'firebase' && firebaseEnabled ? (
              <>
                <Cloud className="h-3.5 w-3.5 theme-text-success" />
                Private Firebase cloud notes + local thumbnails
              </>
            ) : user ? (
              <>
                <HardDrive className="h-3.5 w-3.5 theme-text-accent" />
                Isolated to your AAKSHA Studio account ({user.displayName || user.email}) on this device
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 theme-text-accent" />
                Stored privately on this device via IndexedDB (Guest Mode)
              </>
            )}
          </p>
        </div>

        {sessions.length > 0 && (
          <button
            type="button"
            onClick={handleClearLocal}
            className="theme-pill-danger inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium hover:opacity-90"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Local History
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'All' },
          { id: 'live_capture', label: 'Live Camera' },
          { id: 'photo_analysis', label: 'Photo Analysis' },
          { id: 'best_shot', label: 'Best Shot' },
          { id: 'before_after', label: 'Before & After' },
          { id: 'learning', label: 'Learning Drills' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              filter === f.id
                ? 'theme-pill-accent font-semibold'
                : 'theme-btn-secondary theme-text-muted'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="studio-card rounded-2xl p-8 text-center text-sm theme-text-muted">
          Loading saved sessions...
        </div>
      ) : visible.length === 0 ? (
        <div className="studio-card rounded-2xl p-10 text-center">
          <p className="text-sm theme-text-primary">No saved sessions in this view yet.</p>
          <p className="mt-1 text-xs theme-text-muted">
            Analyze a photo, capture from Live Camera Coach, or run a Before & After comparison to build your coaching log.
          </p>
        </div>
      ) : (
        <motion.div layout className="grid gap-4 md:grid-cols-2">
          {visible.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.04, 0.25) }}
              onClick={() => setActiveSession(item)}
              className="studio-card studio-card-interactive cursor-pointer rounded-2xl p-4 flex gap-4"
            >
              {item.thumbnailDataUrl ? (
                <img
                  src={item.thumbnailDataUrl}
                  alt={item.title}
                  className="h-24 w-24 shrink-0 rounded-xl object-cover border theme-border bg-black/50"
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border theme-border theme-bg-subtle font-mono text-lg font-bold theme-text-accent">
                  {item.technicalScore}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold theme-text-primary truncate">{item.title}</div>
                    <div className="text-[11px] theme-text-muted">
                      {new Date(item.createdAt).toLocaleString()} · Score{' '}
                      <span className="font-mono font-semibold theme-text-accent">
                        {item.technicalScore}/100
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item.id);
                    }}
                    className="rounded-lg p-1 theme-text-muted hover:theme-text-danger transition"
                    aria-label="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1.5 text-xs theme-text-secondary line-clamp-2">{item.summary}</p>
                {item.topTips.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.topTips.slice(0, 2).map((tip, i) => (
                      <span
                        key={i}
                        className="rounded-md theme-bg-subtle px-2 py-0.5 text-[10px] theme-text-muted line-clamp-1"
                      >
                        {tip}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Elegant Session Inspection Modal */}
      <AnimatePresence>
        {activeSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveSession(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="studio-card relative w-full max-w-lg rounded-3xl p-6 space-y-4"
            >
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="absolute right-4 top-4 rounded-xl p-1.5 theme-text-muted hover:theme-bg-subtle hover:theme-text-primary"
                aria-label="Close session detail"
              >
                <X className="h-4 w-4" />
              </button>

              <div>
                <span className="theme-pill-accent rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase">
                  {activeSession.mode.replace('_', ' ')} · Score {activeSession.technicalScore}/100
                </span>
                <h3 className="mt-2 text-lg font-bold theme-text-primary">{activeSession.title}</h3>
                <p className="text-[11px] theme-text-muted">
                  {new Date(activeSession.createdAt).toLocaleString()}
                </p>
              </div>

              {activeSession.thumbnailDataUrl && (
                <img
                  src={activeSession.thumbnailDataUrl}
                  alt={activeSession.title}
                  className="max-h-64 w-full rounded-2xl object-contain bg-black/60 border theme-border"
                />
              )}

              <p className="text-xs leading-relaxed theme-text-secondary">{activeSession.summary}</p>

              {activeSession.topTips.length > 0 && (
                <div className="space-y-1.5 rounded-2xl theme-bg-subtle border theme-border p-3.5 text-xs">
                  <div className="font-semibold theme-text-accent">Coach Notes</div>
                  {activeSession.topTips.map((t, idx) => (
                    <div key={idx} className="theme-text-primary">• {t}</div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
