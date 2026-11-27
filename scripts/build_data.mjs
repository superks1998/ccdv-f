import fs from 'node:fs';
import path from 'node:path';

const ENRICHED_DIR = 'd:\\Code\\ccdv-f-prep\\data\\enriched';
const OUT_DIR = 'd:\\Code\\ccdv-f-prep\\data';

const allQuestions = [];
for (let i = 1; i <= 5; i++) {
  const batchPath = path.join(ENRICHED_DIR, `batch-${i}.json`);
  if (!fs.existsSync(batchPath)) {
    console.error(`Missing enriched batch: ${batchPath}`);
    process.exit(1);
  }
  const items = JSON.parse(fs.readFileSync(batchPath, 'utf8'));
  allQuestions.push(...items);
}

allQuestions.sort((a, b) => a.id - b.id);

// Deduplicate vocabulary / collocations / phrases across all 95 questions
const vocabMap = new Map();
let vocabCounter = 1;

for (const q of allQuestions) {
  for (const s of q.sentences || []) {
    for (const v of s.vocab || []) {
      const normKey = v.term.trim().toLowerCase().replace(/\s+/g, ' ');
      let entry = vocabMap.get(normKey);
      if (!entry) {
        const vocabId = `v_${String(vocabCounter++).padStart(4, '0')}`;
        entry = {
          vocabId,
          term: v.term.trim(),
          ipa: v.ipa.trim(),
          pos: v.pos || 'phrase',
          meaningVi: v.meaningVi.trim(),
          noteVi: (v.noteVi || '').trim(),
          audioFile: `audio/${vocabId}.mp3`,
          audioFileUk: `audio/uk/${vocabId}.mp3`,
          questionIds: [q.id]
        };
        vocabMap.set(normKey, entry);
      } else {
        if (!entry.questionIds.includes(q.id)) {
          entry.questionIds.push(q.id);
        }
        if (!entry.noteVi && v.noteVi) entry.noteVi = v.noteVi.trim();
      }
      v.vocabId = entry.vocabId;
      v.audioFile = entry.audioFile;
      v.audioFileUk = entry.audioFileUk;
    }
  }
}

const vocabById = {};
for (const entry of vocabMap.values()) {
  vocabById[entry.vocabId] = entry;
}

fs.writeFileSync(
  path.join(OUT_DIR, 'questions-data.js'),
  `window.CCDVF_QUESTIONS = ${JSON.stringify(allQuestions)};\n`,
  'utf8'
);

fs.writeFileSync(
  path.join(OUT_DIR, 'vocab-data.js'),
  `window.CCDVF_VOCAB = ${JSON.stringify(vocabById)};\n`,
  'utf8'
);

fs.writeFileSync(
  path.join(OUT_DIR, 'vocab-manifest.json'),
  JSON.stringify(Object.values(vocabById), null, 2),
  'utf8'
);

console.log(`Built ${allQuestions.length} questions and ${Object.keys(vocabById).length} deduplicated vocab/phrase items (US + UK paths).`);
