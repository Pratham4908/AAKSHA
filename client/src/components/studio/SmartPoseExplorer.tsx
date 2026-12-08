import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, Sparkles, Upload, Users } from 'lucide-react';
import { POSE_TEMPLATES, type PoseTemplate } from '../../utils/poseLibrary';
import { compressImageFile } from '../../utils/imageHelpers';
import { apiClient, buildUserCoachContext } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { CustomPoseResult } from '../../types';

interface SmartPoseExplorerProps {
  onUsePoseInCamera: (pose: PoseTemplate) => void;
}

const CATEGORIES = [
  { id: 'all', label: 'All Poses' },
  { id: 'selfie', label: 'Selfies' },
  { id: 'portrait', label: 'Portraits' },
  { id: 'full_body', label: 'Full Body' },
  { id: 'professional', label: 'Professional' },
  { id: 'group', label: 'Group Mode' },
] as const;

function PoseIllustrationSvg({ ghostType }: { ghostType: PoseTemplate['ghostType'] }) {
  return (
    <svg viewBox="0 0 120 110" className="h-24 w-24 shrink-0 rounded-xl theme-bg-subtle border theme-border p-1.5">
      {ghostType === 'selfie_angle' && (
        <g fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
          <ellipse cx="60" cy="36" rx="14" ry="17" />
          <path d="M32 96 C36 72, 46 60, 60 58 C74 60, 86 74, 88 96" />
          <line x1="88" y1="22" x2="104" y2="34" stroke="var(--success)" strokeDasharray="3 3" />
        </g>
      )}
      {ghostType === 'portrait_window' && (
        <g fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
          <rect x="10" y="16" width="12" height="54" rx="3" stroke="var(--success)" />
          <ellipse cx="64" cy="34" rx="13" ry="16" />
          <path d="M40 98 L45 64 C48 54, 56 52, 65 52 C75 52, 84 58, 88 68 L92 98" />
        </g>
      )}
      {ghostType === 'full_stride' && (
        <g fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
          <circle cx="60" cy="22" r="9" />
          <path d="M49 56 L53 34 Q60 30 67 34 L71 56" />
          <path d="M54 56 L46 80 L42 98" />
          <path d="M66 56 L74 78 L80 96" />
          <line x1="24" y1="101" x2="96" y2="101" stroke="var(--border-strong)" />
        </g>
      )}
      {ghostType === 'pro_stance' && (
        <g fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
          <ellipse cx="60" cy="34" rx="13" ry="16" />
          <path d="M34 98 L39 64 C42 54, 52 52, 60 52 C68 52, 78 54, 81 64 L86 98" />
          <line x1="28" y1="16" x2="92" y2="16" stroke="var(--success)" strokeDasharray="3 3" />
        </g>
      )}
      {ghostType === 'group_triangle' && (
        <g fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="60" cy="28" r="9" />
          <path d="M46 84 L49 44 Q60 40 71 44 L74 84" />
          <circle cx="34" cy="40" r="8" />
          <path d="M22 92 L25 56 Q34 52 43 56 L45 92" />
          <circle cx="86" cy="42" r="8" />
          <path d="M75 92 L77 58 Q86 54 95 58 L98 92" />
        </g>
      )}
    </svg>
  );
}

export function SmartPoseExplorer({ onUsePoseInCamera }: SmartPoseExplorerProps) {
  const { preferences } = useAuth();
  const { showToast } = useToast();

  const [category, setCategory] = useState<string>('all');
  const [scenarioText, setScenarioText] = useState('Outdoor park bench at late afternoon with soft shade');
  const [groupSize, setGroupSize] = useState(1);
  const [mood, setMood] = useState('Natural, relaxed and warm');
  const [scenePhoto, setScenePhoto] = useState<string | undefined>(undefined);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiPoses, setAiPoses] = useState<CustomPoseResult | null>(null);

  const filtered =
    category === 'all' ? POSE_TEMPLATES : POSE_TEMPLATES.filter((p) => p.category === category);

  const handleSceneUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const compressed = await compressImageFile(f, 960, 0.8);
      setScenePhoto(compressed);
    } catch {
      showToast('Failed to read scene photo.', 'error');
    }
  };

  const handleGenerateCustomPoses = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAi(true);
    try {
      const cat = category === 'all' ? (groupSize > 1 ? 'group' : 'portrait') : category;
      const { result } = await apiClient.suggestCustomPoses({
        category: cat,
        locationOrSetting: scenarioText,
        groupSize,
        mood,
        sceneImageDataUrl: scenePhoto,
        context: buildUserCoachContext(preferences, cat, mood),
      });
      setAiPoses(result);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate custom poses.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="theme-pill-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <Users className="h-3.5 w-3.5" />
          Smart Pose & Group Formation Coach
        </span>
        <h2 className="mt-2 font-display text-2xl font-bold theme-text-primary">
          Natural Pose Library & Situation AI
        </h2>
        <p className="mt-1 text-sm theme-text-secondary">
          Pick a natural pose template to overlay directly in Live Camera Coach, or ask Gemini for custom poses tailored to your location and group size.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                active ? 'theme-pill-accent font-semibold' : 'theme-btn-secondary theme-text-muted'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Curated Interactive Cards with Visual Pose Illustrations */}
      <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((pose) => (
          <motion.div
            layout
            key={pose.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -2 }}
            className="studio-card flex flex-col justify-between rounded-2xl p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="theme-pill-accent rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {pose.category.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] theme-text-muted">{pose.difficulty}</span>
                  </div>
                  <h3 className="mt-2.5 text-base font-bold theme-text-primary">{pose.name}</h3>
                  <p className="mt-1 text-xs theme-text-secondary leading-relaxed">{pose.summary}</p>
                </div>
                <PoseIllustrationSvg ghostType={pose.ghostType} />
              </div>

              <div className="mt-3 rounded-xl theme-bg-subtle border theme-border p-3 text-[11px] theme-text-secondary space-y-1.5">
                <div className="font-semibold theme-text-accent">Camera Position:</div>
                <div>{pose.targetCameraAngle}</div>
                <div className="font-semibold theme-text-primary pt-1">Steps:</div>
                {pose.steps.map((s, idx) => (
                  <div key={idx}>• {s}</div>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] theme-text-success">
                <strong>Why it works:</strong> {pose.whyItWorks}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onUsePoseInCamera(pose)}
              className="theme-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
            >
              <Camera className="h-3.5 w-3.5" />
              Try Ghost Guide in Live Camera
            </button>
          </motion.div>
        ))}
      </motion.div>

      {/* Custom Gemini Situation Pose Generator */}
      <div className="studio-card-highlight rounded-2xl p-6">
        <h3 className="text-lg font-bold theme-text-primary flex items-center gap-2">
          <Sparkles className="h-4 w-4 theme-text-accent" />
          Generate Custom Poses for Your Exact Spot
        </h3>
        <p className="mt-1 text-xs theme-text-secondary">
          Describe your surroundings (or attach a snapshot of your location/group) and Gemini will suggest comfortable poses and group formations.
        </p>

        <form onSubmit={handleGenerateCustomPoses} className="mt-4 grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs theme-text-muted">Setting / Surroundings</label>
            <input
              type="text"
              required
              value={scenarioText}
              onChange={(e) => setScenarioText(e.target.value)}
              placeholder="e.g., Sunset lakeside pier with railing, or cozy cafe window"
              className="theme-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs theme-text-muted">People Count</label>
            <input
              type="number"
              min={1}
              max={15}
              value={groupSize}
              onChange={(e) => setGroupSize(Math.max(1, Number(e.target.value)))}
              className="theme-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs theme-text-muted">Desired Mood</label>
            <input
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder="Candid, professional, playful..."
              className="theme-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="theme-btn-secondary cursor-pointer inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium">
                <Upload className="h-3.5 w-3.5 theme-text-accent" />
                {scenePhoto ? 'Scene Photo Attached' : 'Optional: Attach Spot Photo'}
                <input type="file" accept="image/*" onChange={handleSceneUpload} className="hidden" />
              </label>
              {scenePhoto && (
                <button
                  type="button"
                  onClick={() => setScenePhoto(undefined)}
                  className="text-xs theme-text-muted hover:theme-text-primary"
                >
                  Clear photo
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loadingAi}
              className="theme-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingAi ? 'Designing Poses...' : 'Suggest Custom Poses'}
            </button>
          </div>
        </form>

        {aiPoses && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 space-y-4 border-t theme-border pt-5"
          >
            <p className="text-xs theme-text-secondary">{aiPoses.settingSummary}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {aiPoses.poses.map((p, idx) => (
                <div key={idx} className="rounded-xl theme-bg-subtle border theme-border p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold theme-text-primary">{p.title}</span>
                    <span className="theme-pill-accent rounded px-2 py-0.5 text-[10px] uppercase font-semibold">
                      {p.difficulty}
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs theme-text-secondary">
                    {p.stepByStep.map((st, sIdx) => (
                      <li key={sIdx}>• {st}</li>
                    ))}
                  </ul>
                  <div className="pt-1 text-[11px] theme-text-accent">
                    <strong>Camera:</strong> {p.cameraAngleAndDistance}
                  </div>
                  <div className="text-[11px] theme-text-secondary">
                    <strong>Light:</strong> {p.lightingTip}
                  </div>
                  <div className="text-[11px] theme-text-success">
                    <strong>Why it works:</strong> {p.whyItWorks}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
