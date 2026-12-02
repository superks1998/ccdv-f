import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const QuizEngine = require('../js/quiz-engine.js');
const NotesStore = require('../js/notes-store.js');

const raw95 = JSON.parse(fs.readFileSync('d:\\Code\\ccdv-f-prep\\data\\raw-95.json', 'utf8'));

test('raw-95 contains exactly 95 unique questions with clean explanations', () => {
  assert.equal(raw95.length, 95);
  const stems = new Set(raw95.map((q) => q.stem.toLowerCase()));
  assert.equal(stems.size, 95);
  const q7 = raw95.find((q) => q.origNum === 7);
  assert.ok(q7.explanation.includes('synthesize the final research output'));
  for (const q of raw95) {
    assert.ok(!q.explanation.includes('Confia Management'), `OCR typo left in Q${q.id}`);
  }
});

test('selectExamQuestions picks 70 unique questions weighted across domains', () => {
  const picked = QuizEngine.selectExamQuestions(raw95, { preset: 'exam70', weighted70: true, shuffleQuestions: true });
  assert.equal(picked.length, 70);
  const ids = new Set(picked.map((q) => q.id));
  assert.equal(ids.size, 70);
});

test('shuffleQuestionOptions remaps answer and sentence breakdown parts consistently', () => {
  const sample = {
    id: 1,
    origNum: 1,
    domain: 'Prompt and Context Engineering',
    stem: 'Test stem.',
    options: { A: 'Opt A', B: 'Opt B', C: 'Opt C', D: 'Opt D' },
    optionsVi: { A: 'Vi A', B: 'Vi B', C: 'Vi C', D: 'Vi D' },
    answer: 'C',
    sentences: [
      { part: 'stem', en: 'Test stem.' },
      { part: 'A', en: 'Opt A' },
      { part: 'B', en: 'Opt B' },
      { part: 'C', en: 'Opt C' },
      { part: 'D', en: 'Opt D' }
    ]
  };
  let seed = 0.25;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const shuffled = QuizEngine.shuffleQuestionOptions(sample, rng);
  assert.equal(shuffled.options[shuffled.answer], 'Opt C');
  assert.equal(shuffled.optionsVi[shuffled.answer], 'Vi C');
  const answerSentence = shuffled.sentences.find((s) => s.part === shuffled.answer);
  assert.equal(answerSentence.en, 'Opt C');
});

test('gradeSession computes correct, wrong, unanswered, scaledScore, and pass threshold 720', () => {
  const subset = raw95.slice(0, 10);
  const answers = {};
  subset.slice(0, 7).forEach((q) => { answers[q.id] = q.answer; });
  subset.slice(7, 9).forEach((q) => {
    answers[q.id] = q.answer === 'A' ? 'B' : 'A';
  });
  const res = QuizEngine.gradeSession(subset, answers);
  assert.equal(res.total, 10);
  assert.equal(res.correct, 7);
  assert.equal(res.wrong, 2);
  assert.equal(res.unanswered, 1);
  assert.equal(res.scaledScore, 730);
  assert.equal(res.passed, true);
});

test('formatTime formats 120 minutes and sub-hour timers accurately', () => {
  assert.equal(QuizEngine.formatTime(7200), '02:00:00');
  assert.equal(QuizEngine.formatTime(65), '01:05');
});

test('exportNotesToMarkdown exports saved vocab and question notes', () => {
  const state = {
    vocabNotes: {
      v_0001: {
        vocabId: 'v_0001',
        term: 'on the grounds that',
        ipa: '/ɑːn ðə ɡraʊndz ðæt/',
        ipaUs: '/ɑːn ðə ɡraʊndz ðæt/',
        ipaUk: '/ɒn ðə ɡraʊndz ðæt/',
        pos: 'connector',
        meaningVi: 'với lý do rằng',
        customNote: 'Hay gặp trong đáp án sai',
        questionId: 4
      }
    },
    questionNotes: { 1: 'Nhớ phân biệt prompt vs context' },
    masteredVocabIds: ['v_0001']
  };
  const md = NotesStore.exportNotesToMarkdown(state, raw95);
  assert.ok(md.includes('on the grounds that'));
  assert.ok(md.includes('US `/ɑːn ðə ɡraʊndz ðæt/`'));
  assert.ok(md.includes('UK `/ɒn ðə ɡraʊndz ðæt/`'));
  assert.ok(md.includes('[Đã thuộc]'));
  assert.ok(md.includes('Nhớ phân biệt prompt vs context'));
});

test('NotesStore default preferences include US accent and bilingual mode', () => {
  const def = NotesStore.defaultState();
  assert.equal(def.prefs.accent, 'us');
  assert.equal(def.prefs.langMode, 'bilingual');
  assert.equal(def.prefs.englishHelper, true);
});

test('selectExamQuestions with preset newonly selects only extra v1.1 questions', () => {
  const mixed = [
    ...raw95.slice(0, 5),
    { id: 101, origNum: 'M1', extra: true, domain: 'Eval, Testing, and Debugging', stem: 'Extra 1', options: { A: 'a', B: 'b', C: 'c', D: 'd' }, answer: 'A' },
    { id: 102, origNum: 'M2', extra: true, domain: 'Claude Code', stem: 'Extra 2', options: { A: 'a', B: 'b', C: 'c', D: 'd' }, answer: 'B' }
  ];
  const picked = QuizEngine.selectExamQuestions(mixed, { preset: 'newonly', shuffleQuestions: false });
  assert.equal(picked.length, 2);
  assert.deepEqual(picked.map((q) => q.id), [101, 102]);
});

