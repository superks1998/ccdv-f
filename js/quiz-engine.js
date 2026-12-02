/**
 * Pure quiz engine helpers shared between the browser UI and Node unit tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  const DOMAIN_WEIGHTS_V11 = {
    'Applications and Integration': 0.20,
    'Agents and Workflows': 0.17,
    'Prompt and Context Engineering': 0.15,
    'Model Selection and Optimization': 0.12,
    'Eval, Testing, and Debugging': 0.10,
    'Tools and MCPs': 0.10,
    'Claude Code': 0.08,
    'Security and Safety': 0.08
  };

  function shuffleArray(arr, rng = Math.random) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * Remaps option letters A-D when option shuffling is enabled,
   * keeping options, optionsVi, answer, and sentence breakdown part labels synchronized.
   */
  function shuffleQuestionOptions(question, rng = Math.random) {
    const letters = ['A', 'B', 'C', 'D'];
    const perm = shuffleArray(letters, rng);
    const oldToNew = {};
    const newOptions = {};
    const newOptionsVi = {};

    letters.forEach((newLetter, idx) => {
      const oldLetter = perm[idx];
      oldToNew[oldLetter] = newLetter;
      newOptions[newLetter] = question.options[oldLetter];
      newOptionsVi[newLetter] = question.optionsVi ? question.optionsVi[oldLetter] : '';
    });

    const newSentences = Array.isArray(question.sentences)
      ? question.sentences.map((s) => ({
          ...s,
          part: oldToNew[s.part] ? oldToNew[s.part] : s.part
        }))
      : [];

    // Reorder option sentence entries to follow A, B, C, D after stem sentences
    const partOrder = { stem: 0, A: 1, B: 2, C: 3, D: 4 };
    newSentences.sort((a, b) => (partOrder[a.part] ?? 9) - (partOrder[b.part] ?? 9));

    return {
      ...question,
      options: newOptions,
      optionsVi: newOptionsVi,
      answer: oldToNew[question.answer],
      sentences: newSentences
    };
  }

  /**
   * Selects questions according to exam preset/filter and shuffles if configured.
   */
  function selectExamQuestions(allQuestions, config = {}, rng = Math.random) {
    const {
      preset = 'exam70',
      customCount = 70,
      selectedDomains = [],
      wrongIds = [],
      flaggedIds = [],
      shuffleQuestions = true,
      shuffleOptions = false,
      weighted70 = true
    } = config;

    let pool = allQuestions.slice();

    if (preset === 'domain' && selectedDomains.length > 0) {
      const allowed = new Set(selectedDomains);
      pool = pool.filter((q) => allowed.has(q.domain));
    } else if (preset === 'newonly') {
      pool = pool.filter((q) => q.extra === true);
    } else if (preset === 'wrong') {
      const wrongSet = new Set(wrongIds);
      pool = pool.filter((q) => wrongSet.has(q.id));
    } else if (preset === 'flagged') {
      const flagSet = new Set(flaggedIds);
      pool = pool.filter((q) => flagSet.has(q.id));
    }

    let selected = [];
    if (preset === 'exam70') {
      const target = Math.min(70, pool.length);
      if (weighted70 && pool.length >= 70) {
        const chosenIds = new Set();
        const byDomain = {};
        for (const q of pool) {
          if (!byDomain[q.domain]) byDomain[q.domain] = [];
          byDomain[q.domain].push(q);
        }
        for (const [domain, weight] of Object.entries(DOMAIN_WEIGHTS_V11)) {
          const want = Math.round(target * weight);
          const candidates = shuffleArray(byDomain[domain] || [], rng);
          for (const item of candidates.slice(0, want)) {
            if (selected.length < target && !chosenIds.has(item.id)) {
              chosenIds.add(item.id);
              selected.push(item);
            }
          }
        }
        if (selected.length < target) {
          const remaining = shuffleArray(pool.filter((q) => !chosenIds.has(q.id)), rng);
          selected.push(...remaining.slice(0, target - selected.length));
        }
      } else {
        selected = shuffleArray(pool, rng).slice(0, target);
      }
    } else if (preset === 'custom') {
      const target = Math.max(1, Math.min(customCount || pool.length, pool.length));
      selected = shuffleQuestions ? shuffleArray(pool, rng).slice(0, target) : pool.slice(0, target);
    } else {
      selected = pool.slice();
    }

    if (shuffleQuestions) {
      selected = shuffleArray(selected, rng);
    }
    if (shuffleOptions) {
      selected = selected.map((q) => shuffleQuestionOptions(q, rng));
    }

    return selected;
  }

  /**
   * Computes full exam/practice grading summary including per-domain breakdown and scaled score (/1000).
   */
  function gradeSession(questions, userAnswers = {}) {
    const total = questions.length;
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    const byDomain = {};
    const details = [];

    for (const q of questions) {
      if (!byDomain[q.domain]) {
        byDomain[q.domain] = { domain: q.domain, total: 0, correct: 0, wrong: 0, unanswered: 0 };
      }
      byDomain[q.domain].total++;

      const picked = userAnswers[q.id] || null;
      let status = 'unanswered';
      if (!picked) {
        unanswered++;
        byDomain[q.domain].unanswered++;
      } else if (picked === q.answer) {
        correct++;
        status = 'correct';
        byDomain[q.domain].correct++;
      } else {
        wrong++;
        status = 'wrong';
        byDomain[q.domain].wrong++;
      }

      details.push({
        questionId: q.id,
        origNum: q.origNum,
        domain: q.domain,
        picked,
        answer: q.answer,
        status
      });
    }

    const answered = correct + wrong;
    const accuracy = total > 0 ? correct / total : 0;
    const percentage = Math.round(accuracy * 1000) / 10;
    const scaledScore = total > 0 ? 100 + Math.round(accuracy * 900) : 100;
    const passed = scaledScore >= 720;

    const domainList = Object.values(byDomain).map((d) => ({
      ...d,
      percentage: d.total > 0 ? Math.round((d.correct / d.total) * 1000) / 10 : 0
    }));

    return {
      total,
      answered,
      unanswered,
      correct,
      wrong,
      percentage,
      scaledScore,
      passed,
      byDomain: domainList,
      details
    };
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  return {
    DOMAIN_WEIGHTS_V11,
    shuffleArray,
    shuffleQuestionOptions,
    selectExamQuestions,
    gradeSession,
    formatTime
  };
});
