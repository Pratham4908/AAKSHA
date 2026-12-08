import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcWasmDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const fallbackSrcWasmDir = path.join(rootDir, 'client', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const targetDir = path.join(rootDir, 'client', 'public', 'wasm');

const resolvedSrc = fs.existsSync(srcWasmDir)
  ? srcWasmDir
  : fs.existsSync(fallbackSrcWasmDir)
    ? fallbackSrcWasmDir
    : null;

if (!resolvedSrc) {
  console.warn('[sync-wasm] @mediapipe/tasks-vision/wasm not found locally; app will use CDN WASM fallback.');
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
for (const entry of fs.readdirSync(resolvedSrc)) {
  fs.copyFileSync(path.join(resolvedSrc, entry), path.join(targetDir, entry));
}
console.log(`[sync-wasm] Copied MediaPipe WASM files from ${resolvedSrc} to ${targetDir}`);
