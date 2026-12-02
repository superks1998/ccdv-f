import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORK_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(WORK_ROOT, 'dist');

export function buildDist() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST_DIR, 'data'), { recursive: true });
  fs.mkdirSync(path.join(DIST_DIR, 'styles'), { recursive: true });
  fs.mkdirSync(path.join(DIST_DIR, 'js'), { recursive: true });
  fs.mkdirSync(path.join(DIST_DIR, 'audio', 'uk'), { recursive: true });

  const copyList = [
    ['index.html', 'index.html'],
    ['README.md', 'README.md'],
    ['.nojekyll', '.nojekyll'],
    ['styles/mui-theme.css', 'styles/mui-theme.css'],
    ['js/quiz-engine.js', 'js/quiz-engine.js'],
    ['js/audio-player.js', 'js/audio-player.js'],
    ['js/notes-store.js', 'js/notes-store.js'],
    ['js/app.js', 'js/app.js'],
    ['data/questions-data.js', 'data/questions-data.js'],
    ['data/vocab-data.js', 'data/vocab-data.js'],
    ['data/extra-questions.js', 'data/extra-questions.js']
  ];

  for (const [srcRel, dstRel] of copyList) {
    const srcPath = path.join(WORK_ROOT, srcRel);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, path.join(DIST_DIR, dstRel));
    }
  }

  const usDir = path.join(WORK_ROOT, 'audio');
  const usFiles = fs.readdirSync(usDir).filter((f) => f.endsWith('.mp3'));
  for (const af of usFiles) {
    fs.copyFileSync(path.join(usDir, af), path.join(DIST_DIR, 'audio', af));
  }

  const ukDir = path.join(WORK_ROOT, 'audio', 'uk');
  const ukFiles = fs.existsSync(ukDir) ? fs.readdirSync(ukDir).filter((f) => f.endsWith('.mp3')) : [];
  for (const af of ukFiles) {
    fs.copyFileSync(path.join(ukDir, af), path.join(DIST_DIR, 'audio', 'uk', af));
  }

  return { distDir: DIST_DIR, usCount: usFiles.length, ukCount: ukFiles.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildDist();
  console.log(`Built clean static dist/ (${res.usCount} US + ${res.ukCount} UK MP3 files) at ${res.distDir}`);
}
