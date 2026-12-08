import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, GraduationCap, Sparkles, Upload } from 'lucide-react';
import { LEARNING_LESSONS, type LearningLesson } from '../../utils/learningModules';
import { compressImageFile } from '../../utils/imageHelpers';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { LearningFeedbackResult } from '../../types';
import { saveLocalSession } from '../../utils/localHistory';
import { saveCloudSession } from '../../services/firestoreService';

const COMPLETED_STORAGE_KEY = 'aaksha_completed_lessons';

export function LearningMode() {
  const { user, preferences } = useAuth();
  const { showToast } = useToast();

  const [selectedLesson, setSelectedLesson] = useState<LearningLesson>(LEARNING_LESSONS[0]);
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(COMPLETED_STORAGE_KEY) || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [practiceImage, setPracticeImage] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [feedback, setFeedback] = useState<LearningFeedbackResult | null>(null);

  const handleUploadPractice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1024, 0.85);
      setPracticeImage(compressed);
      setFeedback(null);
    } catch {
      showToast('Could not read selected image.', 'error');
    }
  };

  const handleEvaluatePractice = async () => {
    if (!practiceImage) return;
    setEvaluating(true);
    try {
      const { result } = await apiClient.evaluateLearningShot({
        imageDataUrl: practiceImage,
        lesson: {
          title: selectedLesson.title,
          objective: selectedLesson.concept,
          checklist: selectedLesson.actionChecklist,
        },
        context: buildUserCoachContext(preferences, 'auto', selectedLesson.title),
      });
      setFeedback(result);

      if (result.passed && !completedIds.includes(selectedLesson.id)) {
        const next = [...completedIds, selectedLesson.id];
        setCompletedIds(next);
        localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(next));
        showToast(`Lesson mastered! Score ${result.lessonScore}/100`, 'success');
      }

      const session = {
        id: `learn-${Date.now()}`,
        createdAt: Date.now(),
        mode: 'learning' as const,
        title: `Drill: ${selectedLesson.title}`,
        category: selectedLesson.level,
        technicalScore: result.lessonScore,
        summary: result.conceptRecap,
        topTips: [result.nextAttemptTip, ...result.whatYouNailed],
        thumbnailDataUrl: preferences.saveLocalThumbnails ? practiceImage : undefined,
      };
      await saveLocalSession(session);
      if (user && preferences.syncHistoryToCloud) {
        await saveCloudSession(user.uid, session, false).catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to evaluate practice shot.', 'error');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
            <GraduationCap className="h-3.5 w-3.5" />
            Interactive Beginner Photography School
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
            Photography Learning Mode
          </h2>
          <p className="mt-1 text-sm theme-text-secondary">
            Bite-sized visual lessons + AI practice check so anyone can master light, framing, and angles in minutes.
          </p>
        </div>

        <div className="studio-card rounded-xl px-4 py-2 text-xs theme-text-secondary">
          Progress:{' '}
          <span className="font-mono font-bold theme-text-accent">
            {completedIds.length} / {LEARNING_LESSONS.length}
          </span>{' '}
          drills mastered
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-4">
          {LEARNING_LESSONS.map((lesson) => {
            const active = lesson.id === selectedLesson.id;
            const done = completedIds.includes(lesson.id);
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => {
                  setSelectedLesson(lesson);
                  setFeedback(null);
                }}
                className={`studio-card studio-card-interactive w-full rounded-2xl p-4 text-left ${
                  active ? 'studio-card-highlight' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md theme-bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase theme-text-muted">
                    {lesson.level} · {lesson.durationMin}m
                  </span>
                  {done && <CheckCircle2 className="h-4 w-4 theme-text-success" />}
                </div>
                <div className="mt-2 text-sm font-semibold theme-text-primary">{lesson.title}</div>
                <div className="mt-1 text-xs theme-text-muted">{lesson.tagline}</div>
              </button>
            );
          })}
        </div>

        <div className="space-y-5 lg:col-span-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedLesson.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="studio-card rounded-2xl p-6"
            >
              <h3 className="text-xl font-bold theme-text-primary">{selectedLesson.title}</h3>
              <p className="mt-2 text-sm theme-text-secondary leading-relaxed">{selectedLesson.concept}</p>

              <div className="mt-4 rounded-xl border theme-border theme-bg-subtle p-4">
                <div className="text-xs font-semibold uppercase tracking-wider theme-text-accent">
                  Why This Mistake Happens
                </div>
                <p className="mt-1 text-xs theme-text-secondary leading-relaxed">
                  {selectedLesson.whyMistakesHappen}
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="theme-pill-danger rounded-xl p-3.5">
                  <div className="text-[11px] font-semibold uppercase">Common Mistake</div>
                  <p className="mt-1 text-xs theme-text-primary">
                    {selectedLesson.practicalExample.beforeNote}
                  </p>
                </div>
                <div className="theme-pill-success rounded-xl p-3.5">
                  <div className="text-[11px] font-semibold uppercase">Coach Fix</div>
                  <p className="mt-1 text-xs theme-text-primary">
                    {selectedLesson.practicalExample.afterNote}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wider theme-text-muted mb-2">
                  Quick Field Checklist
                </div>
                <ul className="space-y-1.5">
                  {selectedLesson.actionChecklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs theme-text-secondary">
                      <CheckCircle2 className="h-3.5 w-3.5 theme-text-accent shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="studio-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="text-base font-semibold theme-text-primary">Practice Drill Challenge</h4>
                <p className="mt-1 text-xs theme-text-muted">{selectedLesson.practicePrompt}</p>
              </div>
              <label className="theme-btn-secondary cursor-pointer inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium shrink-0">
                <Upload className="h-3.5 w-3.5 theme-text-accent" />
                Upload Practice Shot
                <input type="file" accept="image/*" onChange={handleUploadPractice} className="hidden" />
              </label>
            </div>

            {practiceImage && (
              <div className="mt-4 grid gap-4 md:grid-cols-2 items-start">
                <img
                  src={practiceImage}
                  alt="Practice submission"
                  className="max-h-64 w-full rounded-xl object-contain bg-black/50 border theme-border"
                />
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={handleEvaluatePractice}
                    className="theme-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    {evaluating ? 'Evaluating with Gemini Coach...' : 'Grade My Practice Shot'}
                  </button>

                  {feedback && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-xl p-4 text-xs space-y-2 ${
                        feedback.passed ? 'theme-pill-success' : 'theme-pill-accent'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-sm theme-text-primary">
                        <span>{feedback.passed ? 'Drill Passed!' : 'Almost There — Try One More'}</span>
                        <span className="font-mono theme-text-accent">{feedback.lessonScore}/100</span>
                      </div>
                      <ul className="space-y-1 theme-text-primary">
                        {feedback.whatYouNailed.map((n, idx) => (
                          <li key={idx}>• {n}</li>
                        ))}
                      </ul>
                      <p className="theme-text-accent font-medium">
                        <strong>Next tweak:</strong> {feedback.nextAttemptTip}
                      </p>
                      <p className="theme-text-secondary italic">{feedback.conceptRecap}</p>
                    </motion.div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
