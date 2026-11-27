import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildDist } from './build_dist.mjs';

const ROOT = 'd:\\Code\\ccdv-f-prep';
const ZIP_PATH = path.join(ROOT, 'ccdv-f-prep.zip');

const { distDir, usCount, ukCount } = buildDist();
fs.rmSync(ZIP_PATH, { force: true });
execFileSync('tar', ['-a', '-cf', ZIP_PATH, '-C', distDir, '.'], { stdio: 'inherit' });

const zipStat = fs.statSync(ZIP_PATH);
console.log(`Created ${ZIP_PATH} (${(zipStat.size / 1024 / 1024).toFixed(2)} MB, includes ${usCount} US + ${ukCount} UK MP3 audio files).`);
