import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const Q_JS = 'd:\\Code\\ccdv-f-prep\\data\\questions-data.js';
const E_JS = 'd:\\Code\\ccdv-f-prep\\data\\extra-questions.js';
const V_JS = 'd:\\Code\\ccdv-f-prep\\data\\vocab-data.js';

function loadBrowserBundle(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx.window;
}

test('merged questions-data.js has 95 unique enriched questions and full A-D breakdowns', () => {
  const win = loadBrowserBundle(Q_JS);
  const qs = win.CCDVF_QUESTIONS;
  assert.ok(Array.isArray(qs));
  assert.equal(qs.length, 95);

  const ids = new Set();
  for (const q of qs) {
    assert.ok(!ids.has(q.id), `Duplicate id ${q.id}`);
    ids.add(q.id);
    assert.ok(q.stemVi && q.stemVi.length > 10, `Missing stemVi on Q${q.id}`);
    assert.ok(q.explanationVi && q.explanationVi.length > 20, `Missing explanationVi on Q${q.id}`);
    const parts = new Set((q.sentences || []).map((s) => s.part));
    for (const p of ['stem', 'A', 'B', 'C', 'D']) {
      assert.ok(parts.has(p), `Missing part ${p} on Q${q.id}`);
    }
    for (const s of q.sentences) {
      assert.ok(s.chunks && s.chunks.length >= 2, `Short chunks on Q${q.id}`);
      assert.ok(s.grammar && s.grammar.length >= 1, `Missing grammar on Q${q.id}`);
      assert.ok(s.vocab && s.vocab.length >= 1, `Missing vocab on Q${q.id}`);
      for (const v of s.vocab) {
        assert.ok(v.vocabId && v.audioFile, `Unlinked vocabId/audioFile on Q${q.id}: ${v.term}`);
      }
    }
  }
});

test('vocab-data.js entries have valid US + UK IPA, Vietnamese meaning, and existing non-empty US + UK MP3 audio', () => {
  const win = loadBrowserBundle(V_JS);
  const vocab = Object.values(win.CCDVF_VOCAB);
  assert.ok(vocab.length > 300, `Expected >300 unique vocab items, got ${vocab.length}`);
  for (const v of vocab) {
    assert.ok(v.term && v.ipa && v.ipaUs && v.ipaUk && v.meaningVi, `Incomplete vocab/IPA on ${v.vocabId}`);
    assert.ok(v.ipaUs.startsWith('/') && v.ipaUs.endsWith('/'), `Invalid ipaUs on ${v.vocabId}: ${v.ipaUs}`);
    assert.ok(v.ipaUk.startsWith('/') && v.ipaUk.endsWith('/'), `Invalid ipaUk on ${v.vocabId}: ${v.ipaUk}`);
    for (const rel of [v.audioFile, v.audioFileUk]) {
      assert.ok(rel, `Missing audio path on ${v.vocabId}`);
      const audioPath = `d:\\Code\\ccdv-f-prep\\${rel.replace(/\//g, '\\')}`;
      assert.ok(fs.existsSync(audioPath), `Missing audio file ${audioPath}`);
      assert.ok(fs.statSync(audioPath).size > 500, `Empty audio file ${audioPath}`);
    }
  }
});

test('extra-questions.js has 10 v1.1 questions with full A-D breakdowns and low-priority map', () => {
  const win = loadBrowserBundle(E_JS);
  const extra = win.CCDVF_EXTRA;
  const low = win.CCDVF_LOW_PRIORITY;
  assert.ok(Array.isArray(extra));
  assert.equal(extra.length, 10);
  assert.ok(low && typeof low === 'object' && low[31] && low[58]);
  for (const q of extra) {
    assert.equal(q.extra, true);
    assert.ok(q.stemVi && q.explanationVi);
    const parts = new Set((q.sentences || []).map((s) => s.part));
    for (const p of ['stem', 'A', 'B', 'C', 'D']) {
      assert.ok(parts.has(p), `Missing part ${p} on extra Q${q.id}`);
    }
  }
});
