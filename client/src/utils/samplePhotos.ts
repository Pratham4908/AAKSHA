/**
 * Procedural sample photography scenes rendered on HTML5 Canvas as real JPEG data URLs
 * so users & evaluators can immediately test AI Photo Analysis, Best Shot Picker, and
 * Before & After comparisons even without uploading personal photos.
 */

export type SampleSceneId =
  | 'backlit_before'
  | 'window_after'
  | 'golden_park_portrait'
  | 'cluttered_street_take';

export function generateSampleSceneDataUrl(sceneId: SampleSceneId): string {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (sceneId === 'backlit_before') {
    // Dark interior with glaring blown-out window right behind subject's head + clutter lines
    ctx.fillStyle = '#1b1b22';
    ctx.fillRect(0, 0, 720, 540);

    // Bright window directly behind subject (strong backlighting!)
    const winGrad = ctx.createLinearGradient(170, 30, 550, 390);
    winGrad.addColorStop(0, '#ffffff');
    winGrad.addColorStop(1, '#dbeafe');
    ctx.fillStyle = winGrad;
    ctx.fillRect(190, 20, 340, 340);

    // Distracting window blind lines / pole behind head
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    for (let y = 50; y < 340; y += 28) {
      ctx.beginPath();
      ctx.moveTo(190, y);
      ctx.lineTo(530, y);
      ctx.stroke();
    }

    // Subject silhouette (underexposed, dead-center, cramped headroom)
    ctx.fillStyle = '#272429';
    ctx.beginPath();
    ctx.ellipse(360, 128, 56, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(235, 540);
    ctx.quadraticCurveTo(255, 240, 360, 232);
    ctx.quadraticCurveTo(465, 240, 485, 540);
    ctx.closePath();
    ctx.fill();
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  if (sceneId === 'window_after') {
    // Soft warm studio wall backdrop + 45-degree warm window light from left + rule-of-thirds placement
    const bg = ctx.createLinearGradient(0, 0, 720, 540);
    bg.addColorStop(0, '#473e37');
    bg.addColorStop(1, '#26211e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 720, 540);

    // Soft diffused directional glow from left
    const keyGlow = ctx.createRadialGradient(110, 190, 20, 230, 220, 380);
    keyGlow.addColorStop(0, 'rgba(253, 224, 171, 0.35)');
    keyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyGlow;
    ctx.fillRect(0, 0, 720, 540);

    // Subtle framed art on left edge (clean composition balance)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(52, 85, 110, 145);

    // Subject positioned cleanly on right vertical third line (~475) with 12% headroom
    const faceGrad = ctx.createLinearGradient(420, 140, 520, 220);
    faceGrad.addColorStop(0, '#f3c6a5');
    faceGrad.addColorStop(1, '#c99372');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(468, 154, 48, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft shoulder turn jacket
    const coatGrad = ctx.createLinearGradient(350, 260, 570, 520);
    coatGrad.addColorStop(0, '#d97706');
    coatGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(335, 540);
    ctx.quadraticCurveTo(360, 252, 468, 242);
    ctx.quadraticCurveTo(575, 252, 605, 540);
    ctx.closePath();
    ctx.fill();
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  if (sceneId === 'golden_park_portrait') {
    // Golden hour outdoor park bokeh + clean upper-third subject placement
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#fb923c');
    sky.addColorStop(0.6, '#fde68a');
    sky.addColorStop(1, '#84cc16');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 720, 540);

    // Soft bokeh circles
    const bokeh = [
      [120, 140, 44, 'rgba(255,247,205,0.35)'],
      [580, 110, 58, 'rgba(254,215,170,0.4)'],
      [620, 280, 38, 'rgba(217,249,157,0.3)'],
      [90, 340, 52, 'rgba(134,239,172,0.28)'],
    ] as const;
    for (const [x, y, r, color] of bokeh) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush soft foreground/background lawn
    const lawn = ctx.createLinearGradient(0, 300, 0, 540);
    lawn.addColorStop(0, '#3f6212');
    lawn.addColorStop(1, '#1a2e05');
    ctx.fillStyle = lawn;
    ctx.fillRect(0, 300, 720, 240);

    // Subject on left third with warm rim glow
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(255, 165, 48, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(135, 540);
    ctx.quadraticCurveTo(160, 255, 255, 248);
    ctx.quadraticCurveTo(350, 255, 378, 540);
    ctx.closePath();
    ctx.fill();
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  // cluttered_street_take: tilted horizon, pole growing from behind head, harsh contrast
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 720, 540);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 720, 180);

  // Pole directly behind subject head
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(352, 0, 16, 420);
  // Street sign
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(322, 32, 76, 36);

  // Subject dead-center with bright distracting white sign next to shoulder
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(540, 140, 140, 220);

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(360, 220, 44, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(255, 540);
  ctx.quadraticCurveTo(270, 300, 360, 294);
  ctx.quadraticCurveTo(450, 300, 465, 540);
  ctx.closePath();
  ctx.fill();
  return canvas.toDataURL('image/jpeg', 0.88);
}
