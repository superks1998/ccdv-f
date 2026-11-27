import fs from 'node:fs';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const MANIFEST_PATH = 'd:\\Code\\ccdv-f-prep\\data\\vocab-manifest.json';
const ROOT_DIR = 'd:\\Code\\ccdv-f-prep';

const accentArg = process.argv.includes('--uk') ? 'uk' : 'us';
const VOICE_BY_ACCENT = {
  us: 'en-US-AriaNeural',
  uk: 'en-GB-SoniaNeural'
};
const voiceName = VOICE_BY_ACCENT[accentArg];

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const CONCURRENCY = 6;
let completed = 0;
let skipped = 0;
const failed = [];

async function synthesizeOne(item) {
  const relPath = accentArg === 'uk' ? item.audioFileUk : item.audioFile;
  const outPath = path.join(ROOT_DIR, relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 500) {
    skipped++;
    completed++;
    return;
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(item.term);
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      const buf = Buffer.concat(chunks);
      if (buf.length < 200) throw new Error('Empty audio buffer');
      fs.writeFileSync(outPath, buf);
      tts.close();
      completed++;
      if (completed % 100 === 0 || completed === manifest.length) {
        console.log(`[${accentArg.toUpperCase()} - ${voiceName}] Audio progress: ${completed}/${manifest.length} (skipped: ${skipped})`);
      }
      return;
    } catch (err) {
      try { tts.close(); } catch { }
      if (attempt === 3) {
        failed.push({ vocabId: item.vocabId, term: item.term, error: String(err) });
      } else {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
}

async function run() {
  const queue = manifest.slice();
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (item) await synthesizeOne(item);
    }
  });
  await Promise.all(workers);
  console.log(`[${accentArg.toUpperCase()}] Audio generation finished. Total: ${manifest.length}, Skipped: ${skipped}, Failed: ${failed.length}`);
  if (failed.length > 0) {
    fs.writeFileSync(`d:\\Code\\ccdv-f-prep\\data\\audio-failed-${accentArg}.json`, JSON.stringify(failed, null, 2));
    console.error('Some audio items failed:', failed.slice(0, 10));
    process.exitCode = 1;
  }
  process.exit(0);
}

run();
