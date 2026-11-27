import fs from 'node:fs';
import path from 'node:path';

const batchNum = process.argv[2];
if (!batchNum) {
  console.error('Usage: node validate_batch.mjs <1..5>');
  process.exit(1);
}

const rawPath = `d:\\Code\\ccdv-f-prep\\data\\raw-batch-${batchNum}.json`;
const outPath = `d:\\Code\\ccdv-f-prep\\data\\enriched\\batch-${batchNum}.json`;

const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
const enriched = JSON.parse(fs.readFileSync(outPath, 'utf8'));

if (!Array.isArray(enriched) || enriched.length !== raw.length) {
  console.error(`Expected ${raw.length} items, got ${Array.isArray(enriched) ? enriched.length : typeof enriched}`);
  process.exit(1);
}

const errors = [];
const allowedPos = new Set([
  'noun', 'verb', 'adj', 'adv', 'prep', 'conj',
  'phrasal verb', 'collocation', 'connector', 'tech term', 'phrase', 'idiom'
]);

for (let i = 0; i < raw.length; i++) {
  const r = raw[i];
  const e = enriched[i];
  if (e.id !== r.id) errors.push(`ID mismatch at index ${i}: ${e.id} vs ${r.id}`);
  if (!e.stemVi || e.stemVi.trim().length < 10) errors.push(`Missing/short stemVi at Q${r.id}`);
  if (!e.explanationVi || e.explanationVi.trim().length < 20) errors.push(`Missing/short explanationVi at Q${r.id}`);
  for (const opt of ['A', 'B', 'C', 'D']) {
    if (!e.optionsVi?.[opt] || e.optionsVi[opt].trim().length < 5) {
      errors.push(`Missing/short optionsVi.${opt} at Q${r.id}`);
    }
  }
  if (!Array.isArray(e.sentences) || e.sentences.length < 5) {
    errors.push(`Missing/incomplete sentences at Q${r.id} (got ${e.sentences?.length})`);
    continue;
  }
  const partsPresent = new Set(e.sentences.map((s) => s.part));
  for (const reqPart of ['stem', 'A', 'B', 'C', 'D']) {
    if (!partsPresent.has(reqPart)) errors.push(`Missing sentence part '${reqPart}' at Q${r.id}`);
  }
  for (let sIdx = 0; sIdx < e.sentences.length; sIdx++) {
    const s = e.sentences[sIdx];
    if (!s.en || !s.vi) errors.push(`Missing en/vi in sentence ${sIdx} at Q${r.id}`);
    if (!Array.isArray(s.chunks) || s.chunks.length < 2) {
      errors.push(`Sentence ${sIdx} at Q${r.id} needs >=2 chunks`);
    }
    if (!Array.isArray(s.grammar) || s.grammar.length < 1) {
      errors.push(`Sentence ${sIdx} at Q${r.id} needs >=1 grammar note`);
    }
    if (!Array.isArray(s.vocab) || s.vocab.length < 1) {
      errors.push(`Sentence ${sIdx} at Q${r.id} needs >=1 vocab item`);
    } else {
      for (const v of s.vocab) {
        if (!v.term || !v.ipa || !v.meaningVi) {
          errors.push(`Incomplete vocab in sentence ${sIdx} at Q${r.id}: ${JSON.stringify(v)}`);
        }
        if (v.pos && !allowedPos.has(v.pos)) {
          errors.push(`Unexpected pos '${v.pos}' in Q${r.id} term '${v.term}'`);
        }
      }
    }
  }
}

if (errors.length) {
  console.error(`Batch ${batchNum} FAILED (${errors.length} errors):`);
  console.error(errors.slice(0, 25).join('\n'));
  process.exit(1);
}

const totalSentences = enriched.reduce((acc, q) => acc + q.sentences.length, 0);
const totalVocab = enriched.reduce((acc, q) => acc + q.sentences.reduce((a, s) => a + s.vocab.length, 0), 0);
console.log(`Batch ${batchNum} PASSED: ${enriched.length} questions, ${totalSentences} sentences, ${totalVocab} vocab entries.`);

