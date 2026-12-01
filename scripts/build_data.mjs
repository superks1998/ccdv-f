import fs from 'node:fs';
import path from 'node:path';

const ENRICHED_DIR = 'd:\\Code\\ccdv-f-prep\\data\\enriched';
const OUT_DIR = 'd:\\Code\\ccdv-f-prep\\data';

// Load optional US + UK IPA overrides/enrichments generated in data/ipa-out-1..4.json
const ipaLookup = new Map();
for (let i = 1; i <= 4; i++) {
  const ipaPath = path.join(OUT_DIR, `ipa-out-${i}.json`);
  if (fs.existsSync(ipaPath)) {
    const entries = JSON.parse(fs.readFileSync(ipaPath, 'utf8'));
    for (const item of entries) {
      ipaLookup.set(item.vocabId, {
        ipaUs: (item.ipaUs || '').trim(),
        ipaUk: (item.ipaUk || '').trim()
      });
    }
  }
}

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
        const ipaPair = ipaLookup.get(vocabId);
        const ipaUs = (ipaPair && ipaPair.ipaUs) || v.ipa.trim();
        const ipaUk = (ipaPair && ipaPair.ipaUk) || v.ipaUk?.trim() || ipaUs;
        entry = {
          vocabId,
          term: v.term.trim(),
          ipa: ipaUs,
          ipaUs,
          ipaUk,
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
      v.ipa = entry.ipaUs;
      v.ipaUs = entry.ipaUs;
      v.ipaUk = entry.ipaUk;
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

console.log(`Built ${allQuestions.length} questions and ${Object.keys(vocabById).length} vocab items (with ${ipaLookup.size} dual US+UK IPA pairs).`);
