(function () {
  const BASE_QUESTIONS = window.CCDVF_QUESTIONS || [];
  const EXTRA_QUESTIONS = window.CCDVF_EXTRA || [];
  const LOW_PRIORITY = window.CCDVF_LOW_PRIORITY || {};
  const QUESTIONS = BASE_QUESTIONS.concat(EXTRA_QUESTIONS);
  const origLabel = (q) => (q.extra ? `Mới ${q.origNum}` : `Gốc #${q.origNum}`);
  const VOCAB_DICT = window.CCDVF_VOCAB || {};
  const VOCAB_LIST = Object.values(VOCAB_DICT);
  const { selectExamQuestions, gradeSession, formatTime, DOMAIN_WEIGHTS_V11 } = window.QuizEngine;
  const { loadState, saveState, exportNotesToMarkdown } = window.NotesStore;
  const AudioPlayer = window.AudioPlayer;

  const store = loadState();
  let view = 'setup'; // 'setup' | 'exam' | 'result'
  let timerId = null;

  const setupConfig = {
    mode: 'practice', // 'practice' | 'exam'
    preset: 'exam70', // 'exam70' | 'all95' | 'custom' | 'domain' | 'newonly' | 'wrong' | 'flagged'
    customCount: 30,
    selectedDomains: [],
    minutes: 120,
    weighted70: true,
    shuffleQuestions: true,
    shuffleOptions: false
  };

  let session = {
    mode: 'practice',
    questions: [],
    answers: {},
    currentIndex: 0,
    totalSeconds: 7200,
    remainingSeconds: 7200,
    unlimitedTime: false,
    startedAt: 0,
    elapsedSeconds: 0,
    paletteFilter: 'all',
    activeBreakdownTab: 'all', // 'all' | 'stem' | 'A' | 'B' | 'C' | 'D'
    activeExpTab: 'tech', // 'tech' | 'english'
    peekedEnglish: false,
    mobilePaletteOpen: false,
    result: null,
    reviewFilter: 'wrong'
  };

  let drawerTab = 'notes'; // 'notes' | 'library'
  let drawerSearch = '';
  let drawerPosFilter = 'all';
  let libraryLimit = 150;

  const setupEl = document.getElementById('setupView');
  const examEl = document.getElementById('examView');
  const resultEl = document.getElementById('resultView');
  const timerPill = document.getElementById('timerPill');
  const timerText = document.getElementById('timerText');
  const topSubmitBtn = document.getElementById('topSubmitBtn');
  const toggleEnglishEl = document.getElementById('toggleEnglishHelper');
  const noteCountBadge = document.getElementById('noteCountBadge');
  const drawerBackdrop = document.getElementById('notesDrawerBackdrop');
  const drawerBody = document.getElementById('drawerBody');

  function esc(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function persist() {
    saveState(store);
    updateNoteBadge();
  }

  function updateNoteBadge() {
    const vCount = Object.keys(store.vocabNotes || {}).length;
    const qCount = Object.values(store.questionNotes || {}).filter((t) => t && t.trim()).length;
    noteCountBadge.textContent = String(vCount + qCount);
  }

  function applyTheme() {
    document.body.classList.toggle('dark-mode', !!store.prefs.darkMode);
    document.getElementById('darkModeBtn').textContent = store.prefs.darkMode ? '☀️' : '🌙';
  }

  function getAccent() {
    return store.prefs.accent === 'uk' ? 'uk' : 'us';
  }

  function getVocabAudioPaths(item) {
    const key = getVocabKey(item);
    const dictEntry = VOCAB_DICT[key] || item;
    const us = item.audioFile || dictEntry.audioFile || '';
    const uk = item.audioFileUk || dictEntry.audioFileUk || (us ? us.replace(/^audio\//, 'audio/uk/') : '');
    return { us, uk };
  }

  function getVocabIpaPair(item) {
    const key = getVocabKey(item);
    const dictEntry = VOCAB_DICT[key] || item;
    const ipaUs = dictEntry.ipaUs || item.ipaUs || dictEntry.ipa || item.ipa || '';
    const ipaUk = dictEntry.ipaUk || item.ipaUk || ipaUs;
    return { ipaUs, ipaUk };
  }

  function renderVocabPronRows(item) {
    const { us, uk } = getVocabAudioPaths(item);
    const { ipaUs, ipaUk } = getVocabIpaPair(item);
    return `
      <div class="vocab-pron-list">
        <div class="vocab-pron-row">
          <button type="button" class="audio-btn" data-play-audio="${esc(us)}" data-play-text="${esc(item.term)}" data-play-accent="us" data-rate="1.0" title="Nghe giọng Anh - Mỹ (US)">
            🔊 US
          </button>
          <span class="vocab-ipa">${esc(ipaUs)}</span>
        </div>
        <div class="vocab-pron-row">
          <button type="button" class="audio-btn" data-play-audio="${esc(uk)}" data-play-text="${esc(item.term)}" data-play-accent="uk" data-rate="1.0" title="Nghe giọng Anh - Anh (UK)">
            🔊 UK
          </button>
          <span class="vocab-ipa">${esc(ipaUk)}</span>
        </div>
      </div>
    `;
  }

  function renderVocabSlowBtn(item) {
    const { us, uk } = getVocabAudioPaths(item);
    const curAccent = getAccent();
    const slowSrc = curAccent === 'uk' ? uk : us;
    const slowTag = curAccent === 'uk' ? 'UK' : 'US';
    return `
      <button type="button" class="audio-btn" data-play-audio="${esc(slowSrc)}" data-play-text="${esc(item.term)}" data-play-accent="${curAccent}" data-rate="0.75" title="Nghe chậm 0.75x (${slowTag})">
        🐢 0.75x (${slowTag})
      </button>
    `;
  }

  function syncToolbarControls() {
    document.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === store.prefs.langMode);
    });
    document.querySelectorAll('[data-accent]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.accent === getAccent());
    });
    toggleEnglishEl.checked = !!store.prefs.englishHelper;
    updateNoteBadge();
    applyTheme();
  }

  function switchView(nextView) {
    view = nextView;
    setupEl.classList.toggle('hidden', view !== 'setup');
    examEl.classList.toggle('hidden', view !== 'exam');
    resultEl.classList.toggle('hidden', view !== 'result');
    topSubmitBtn.classList.toggle('hidden', view !== 'exam');
    timerPill.classList.toggle('hidden', view !== 'exam' || session.unlimitedTime);
    if (view !== 'exam') stopTimer();
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    if (session.unlimitedTime) return;
    updateTimerDisplay();
    timerId = setInterval(() => {
      session.remainingSeconds--;
      session.elapsedSeconds++;
      updateTimerDisplay();
      if (session.remainingSeconds <= 0) {
        stopTimer();
        finishSession(true);
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    if (session.unlimitedTime) return;
    timerText.textContent = formatTime(session.remainingSeconds);
    timerPill.classList.remove('warning', 'danger');
    if (session.remainingSeconds <= 120) {
      timerPill.classList.add('danger');
    } else if (session.remainingSeconds <= 600) {
      timerPill.classList.add('warning');
    }
  }

  function startSession() {
    const selected = selectExamQuestions(QUESTIONS, {
      ...setupConfig,
      wrongIds: store.wrongIds,
      flaggedIds: store.flaggedIds
    });
    if (selected.length === 0) {
      alert('Không có câu hỏi nào phù hợp với bộ lọc đã chọn. Hãy chọn bộ đề khác.');
      return;
    }
    const mins = Number(setupConfig.minutes);
    const unlimited = !mins || mins <= 0;
    session = {
      mode: setupConfig.mode,
      questions: selected,
      answers: {},
      currentIndex: 0,
      totalSeconds: unlimited ? 0 : mins * 60,
      remainingSeconds: unlimited ? 0 : mins * 60,
      unlimitedTime: unlimited,
      startedAt: Date.now(),
      elapsedSeconds: 0,
      paletteFilter: 'all',
      activeBreakdownTab: 'all',
      activeExpTab: 'tech',
      peekedEnglish: false,
      mobilePaletteOpen: false,
      result: null,
      reviewFilter: 'wrong'
    };
    if (unlimited) {
      timerId = setInterval(() => {
        session.elapsedSeconds++;
      }, 1000);
    } else {
      startTimer();
    }
    switchView('exam');
    renderExam();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function finishSession(autoExpired = false) {
    stopTimer();
    AudioPlayer.stopAll();
    const res = gradeSession(session.questions, session.answers);
    session.result = { ...res, autoExpired, elapsedSeconds: session.elapsedSeconds };

    // Track wrong questions in history for later targeted review
    const wrongSet = new Set(store.wrongIds || []);
    for (const d of res.details) {
      if (d.status === 'wrong') wrongSet.add(d.questionId);
      else if (d.status === 'correct') wrongSet.delete(d.questionId);
    }
    store.wrongIds = Array.from(wrongSet);
    persist();

    session.reviewFilter = res.wrong > 0 ? 'wrong' : 'all';
    switchView('result');
    renderResult();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderBilingualText(enText, viText, enClass, viClass) {
    const lang = store.prefs.langMode;
    let html = '';
    if (lang === 'en' || lang === 'bilingual') {
      html += `<div class="${enClass}">${esc(enText)}</div>`;
    }
    if ((lang === 'vi' || lang === 'bilingual') && viText) {
      html += `<div class="${viClass}">${esc(viText)}</div>`;
    }
    return html;
  }

  function isVocabSaved(key) {
    return Boolean(store.vocabNotes && store.vocabNotes[key]);
  }

  function getVocabKey(v) {
    return v.vocabId || v.term.toLowerCase();
  }

  function toggleSaveVocab(vocabItem, questionId) {
    const key = getVocabKey(vocabItem);
    if (!store.vocabNotes) store.vocabNotes = {};
    if (store.vocabNotes[key]) {
      delete store.vocabNotes[key];
    } else {
      const { us, uk } = getVocabAudioPaths(vocabItem);
      const { ipaUs, ipaUk } = getVocabIpaPair(vocabItem);
      store.vocabNotes[key] = {
        vocabId: key,
        term: vocabItem.term,
        ipa: ipaUs,
        ipaUs,
        ipaUk,
        pos: vocabItem.pos,
        meaningVi: vocabItem.meaningVi,
        noteVi: vocabItem.noteVi || '',
        audioFile: us,
        audioFileUk: uk,
        questionId,
        customNote: '',
        savedAt: new Date().toISOString()
      };
    }
    persist();
  }

  function renderVocabCard(v, questionId) {
    const key = getVocabKey(v);
    const { us, uk } = getVocabAudioPaths(v);
    const { ipaUs, ipaUk } = getVocabIpaPair(v);
    const saved = isVocabSaved(key);

    return `
      <div class="vocab-card">
        <div class="vocab-card-head">
          <span class="vocab-term">${esc(v.term)}</span>
          <span class="vocab-pos">${esc(v.pos || 'phrase')}</span>
        </div>
        <div style="font-size: 13px;"><strong>${esc(v.meaningVi)}</strong></div>
        ${v.noteVi ? `<div style="font-size: 12px; color: var(--mui-text-secondary);">${esc(v.noteVi)}</div>` : ''}
        ${renderVocabPronRows(v)}
        <div class="vocab-actions" style="margin-top: 4px; flex-wrap: wrap;">
          ${renderVocabSlowBtn(v)}
          <button type="button" class="audio-btn ${saved ? 'is-playing' : ''}" data-save-vocab="${esc(key)}" data-qid="${esc(questionId)}" data-term="${esc(v.term)}" data-ipa="${esc(ipaUs)}" data-ipauk="${esc(ipaUk)}" data-pos="${esc(v.pos || 'phrase')}" data-meaning="${esc(v.meaningVi)}" data-note="${esc(v.noteVi || '')}" data-audio="${esc(us)}" data-audiouk="${esc(uk)}">
            ${saved ? '✓ Đã lưu' : '+ Take Note'}
          </button>
        </div>
      </div>
    `;
  }

  function renderSentenceBreakdown(q, activeTab = 'all', revealAnswer = true) {
    const sentences = q.sentences || [];
    const tabs = [
      { id: 'all', label: `Tất cả (${sentences.length} câu)` },
      { id: 'stem', label: 'Đề bài' },
      { id: 'A', label: 'Phương án A' },
      { id: 'B', label: 'Phương án B' },
      { id: 'C', label: 'Phương án C' },
      { id: 'D', label: 'Phương án D' }
    ];
    const filtered = activeTab === 'all' ? sentences : sentences.filter((s) => s.part === activeTab);

    const partLabel = (p) =>
      p === 'stem' ? 'Đề bài' : `Phương án ${p}${revealAnswer && p === q.answer ? ' ✓ Đáp án đúng' : ''}`;

    return `
      <div>
        <div class="mui-tabs" role="tablist">
          ${tabs
            .map(
              (t) => `<button type="button" class="mui-tab ${activeTab === t.id ? 'active' : ''}" data-bd-tab="${t.id}" data-qid="${q.id}">${esc(t.label)}</button>`
            )
            .join('')}
        </div>
        ${
          filtered.length === 0
            ? '<div class="mui-alert mui-alert-info">Không có câu nào trong mục này.</div>'
            : filtered
                .map(
                  (s) => `
          <div class="sentence-card">
            <div class="sentence-top">
              <div>
                <span class="mui-chip ${revealAnswer && s.part === q.answer ? 'mui-chip-success' : 'mui-chip-neutral'}" style="margin-bottom: 6px;">${esc(partLabel(s.part))}</span>
                <div class="sentence-en">${esc(s.en)}</div>
                <div class="sentence-vi">${esc(s.vi)}</div>
              </div>
              <div class="vocab-actions" style="flex-shrink: 0;">
                <button type="button" class="audio-btn" data-speak-text="${esc(s.en)}" data-speak-accent="us" data-rate="1.0" title="Đọc câu giọng Anh - Mỹ">🔊 US</button>
                <button type="button" class="audio-btn" data-speak-text="${esc(s.en)}" data-speak-accent="uk" data-rate="1.0" title="Đọc câu giọng Anh - Anh">🔊 UK</button>
                <button type="button" class="audio-btn" data-speak-text="${esc(s.en)}" data-rate="0.75" title="Đọc chậm theo giọng đã chọn trên thanh trên">🐢 Chậm</button>
              </div>
            </div>

            ${
              Array.isArray(s.chunks) && s.chunks.length
                ? `<div style="margin-top: 10px; font-size: 12px; font-weight: 700; color: var(--mui-text-secondary);">CÁCH NGẮT CỤM (CHUNKING):</div>
                   <div class="chunks-row">
                     ${s.chunks
                       .map(
                         (c) => `<div class="chunk-pill"><strong>${esc(c.en)}</strong><span>${esc(c.vi)}</span></div>`
                       )
                       .join('')}
                   </div>`
                : ''
            }

            ${
              Array.isArray(s.grammar) && s.grammar.length
                ? `<div style="margin-top: 8px; font-size: 12px; font-weight: 700; color: var(--mui-text-secondary);">NGỮ PHÁP TRỌNG TÂM:</div>
                   <div class="grammar-list">
                     ${s.grammar
                       .map(
                         (g) => `<div class="grammar-item"><strong>${esc(g.pattern)}:</strong> ${esc(g.explanationVi)}</div>`
                       )
                       .join('')}
                   </div>`
                : ''
            }

            ${
              Array.isArray(s.vocab) && s.vocab.length
                ? `<div style="margin-top: 10px; font-size: 12px; font-weight: 700; color: var(--mui-text-secondary);">TỪ MỚI, CỤM TỪ &amp; IPA:</div>
                   <div class="vocab-grid">
                     ${s.vocab.map((v) => renderVocabCard(v, q.id)).join('')}
                   </div>`
                : ''
            }
          </div>
        `
                )
                .join('')
        }
      </div>
    `;
  }

  function renderExplanationSection(q, picked, allowEnglishHelper) {
    const isCorrect = picked === q.answer;
    const statusBanner = picked
      ? `<div class="mui-alert ${isCorrect ? 'mui-alert-success' : 'mui-alert-error'}">
           <strong>${isCorrect ? '✓ Chính xác!' : `✕ Chưa đúng (Bạn chọn ${picked}, đáp án đúng là ${q.answer}).`}</strong>
         </div>`
      : `<div class="mui-alert mui-alert-warning">
           <strong>Chưa chọn đáp án — Đáp án đúng: ${q.answer}</strong>
         </div>`;

    const docAlert = q.docUpdate2026
      ? `<div class="mui-alert mui-alert-info">
           <div>
             <strong>📌 Đối chiếu Anthropic Docs 2026:</strong><br/>
             ${
               store.prefs.langMode === 'en'
                 ? esc(q.docUpdate2026.en)
                 : store.prefs.langMode === 'vi'
                   ? esc(q.docUpdate2026.vi)
                   : `${esc(q.docUpdate2026.vi)}<div style="margin-top:4px;font-size:12.5px;color:var(--mui-text-secondary);">${esc(q.docUpdate2026.en)}</div>`
             }
           </div>
         </div>`
      : '';

    const activeTab = allowEnglishHelper ? session.activeExpTab : 'tech';

    return `
      <div class="explanation-box">
        ${statusBanner}
        ${docAlert}
        <div class="mui-tabs">
          <button type="button" class="mui-tab ${activeTab === 'tech' ? 'active' : ''}" data-exp-tab="tech">💡 Giải thích chuyên môn</button>
          ${
            allowEnglishHelper
              ? `<button type="button" class="mui-tab ${activeTab === 'english' ? 'active' : ''}" data-exp-tab="english">📘 Ngữ pháp &amp; Từ mới từng câu (Đề + A/B/C/D)</button>`
              : ''
          }
        </div>
        ${
          activeTab === 'tech'
            ? `<div style="font-size: 14.5px; line-height: 1.65;">
                 ${renderBilingualText(q.explanation, q.explanationVi, 'tech-exp-en', 'question-stem-vi')}
               </div>`
            : renderSentenceBreakdown(q, session.activeBreakdownTab, true)
        }
      </div>
    `;
  }

  // ==================== VIEW 1: SETUP ====================
  function renderSetup() {
    const domains = Object.keys(DOMAIN_WEIGHTS_V11);
    const domainCounts = {};
    for (const q of QUESTIONS) domainCounts[q.domain] = (domainCounts[q.domain] || 0) + 1;

    const wrongCount = (store.wrongIds || []).length;
    const flagCount = (store.flaggedIds || []).length;
    const vocabSavedCount = Object.keys(store.vocabNotes || {}).length;

    setupEl.innerHTML = `
      <div class="setup-grid">
        <div class="mui-card mui-card-pad">
          <h2 style="margin: 0 0 6px;">Cấu hình phiên ôn luyện / thi thử</h2>
          <p style="margin: 0 0 18px; color: var(--mui-text-secondary); font-size: 14px;">
            Dữ liệu gồm ${BASE_QUESTIONS.length} câu dump đã chuẩn hóa (khử trùng) và ${EXTRA_QUESTIONS.length} câu bổ sung theo guide v1.1 — tổng <strong>${QUESTIONS.length} câu</strong>, đối chiếu Anthropic CCDV-F v1.1 (70 câu / 120 phút).
          </p>

          <div class="form-section">
            <span class="form-label">1. Chọn chế độ</span>
            <div class="mode-cards">
              <div class="mode-card ${setupConfig.mode === 'practice' ? 'selected' : ''}" data-set-mode="practice">
                <h3>📘 Ôn thi (Practice Mode)</h3>
                <p>Chọn đáp án xong <strong>hiển thị đáp án &amp; giải thích ngay</strong>, kèm phân tích ngữ pháp, từ mới và phát âm Audio từng câu.</p>
              </div>
              <div class="mode-card ${setupConfig.mode === 'exam' ? 'selected' : ''}" data-set-mode="exam">
                <h3>📝 Thi thật (Exam Simulation)</h3>
                <p>Ẩn toàn bộ đáp án trong khi làm bài. Hết thời gian hoặc bấm Nộp bài sẽ hiện <strong>số câu đúng / sai, điểm quy đổi (/1000)</strong> và Review chi tiết.</p>
              </div>
            </div>
          </div>

          <div class="form-section">
            <span class="form-label">2. Chọn bộ câu hỏi</span>
            <div class="pill-row">
              <button type="button" class="select-pill ${setupConfig.preset === 'exam70' ? 'active' : ''}" data-set-preset="exam70">Đề chuẩn 70 câu (v1.1)</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'all95' ? 'active' : ''}" data-set-preset="all95">Toàn bộ ${QUESTIONS.length} câu</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'domain' ? 'active' : ''}" data-set-preset="domain">Theo Domain</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'newonly' ? 'active' : ''}" data-set-preset="newonly" title="Chỉ các câu mới soạn theo guide v1.1, không gồm câu dump cũ">Đề kiểu mới (${EXTRA_QUESTIONS.length} câu, không câu cũ)</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'custom' ? 'active' : ''}" data-set-preset="custom">Tùy chọn số câu</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'wrong' ? 'active' : ''}" data-set-preset="wrong">Câu làm sai (${wrongCount})</button>
              <button type="button" class="select-pill ${setupConfig.preset === 'flagged' ? 'active' : ''}" data-set-preset="flagged">Câu gắn cờ (${flagCount})</button>
            </div>

            ${
              setupConfig.preset === 'custom'
                ? `<div style="margin-top: 10px; display: flex; align-items: center; gap: 10px;">
                     <label for="customCountInput" style="font-size: 13.5px; font-weight: 600;">Số lượng câu (1–${QUESTIONS.length}):</label>
                     <input id="customCountInput" type="number" class="mui-input" min="1" max="${QUESTIONS.length}" value="${setupConfig.customCount}" style="width: 96px;" />
                   </div>`
                : ''
            }

            ${
              setupConfig.preset === 'domain'
                ? `<div class="domain-checklist" style="margin-top: 10px;">
                     ${domains
                       .map((d) => {
                         const checked = setupConfig.selectedDomains.includes(d);
                         return `
                           <label class="domain-check-item">
                             <span>
                               <input type="checkbox" class="domain-checkbox" value="${esc(d)}" ${checked ? 'checked' : ''} />
                               ${esc(d)}
                             </span>
                             <span class="mui-chip mui-chip-neutral">${domainCounts[d] || 0}</span>
                           </label>
                         `;
                       })
                       .join('')}
                   </div>`
                : ''
            }
          </div>

          <div class="form-section">
            <span class="form-label">3. Thời gian làm bài (phút)</span>
            <div class="pill-row">
              ${[30, 60, 90, 120, 0]
                .map(
                  (m) => `<button type="button" class="select-pill ${Number(setupConfig.minutes) === m ? 'active' : ''}" data-set-mins="${m}">${m === 0 ? 'Không giới hạn' : `${m} phút`}</button>`
                )
                .join('')}
              <input id="customMinsInput" type="number" class="mui-input" min="0" max="360" value="${setupConfig.minutes}" style="width: 96px;" title="Nhập số phút tùy chỉnh (0 = không giới hạn)" />
              <span style="font-size: 13px; color: var(--mui-text-secondary);">phút</span>
            </div>
          </div>

          <div class="form-section">
            <span class="form-label">4. Tùy chọn đề thi &amp; Học tiếng Anh</span>
            <div style="display: flex; flex-direction: column; gap: 8px; font-size: 14px;">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" id="optShuffleQ" ${setupConfig.shuffleQuestions ? 'checked' : ''} />
                Xáo trộn thứ tự câu hỏi
              </label>
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" id="optShuffleA" ${setupConfig.shuffleOptions ? 'checked' : ''} />
                Xáo trộn thứ tự phương án A / B / C / D
              </label>
              ${
                setupConfig.preset === 'exam70'
                  ? `<label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                       <input type="checkbox" id="optWeighted" ${setupConfig.weighted70 ? 'checked' : ''} />
                       Bốc 70 câu theo tỷ trọng 8 Domain chuẩn CCDV-F v1.1 (07/12/2026)
                     </label>`
                  : ''
              }
            </div>
          </div>

          <button type="button" id="startExamBtn" class="mui-btn mui-btn-contained" style="width: 100%; padding: 12px; font-size: 15.5px;">
            🚀 Bắt đầu ${setupConfig.mode === 'exam' ? 'Thi thật' : 'Ôn thi'} ngay
          </button>
        </div>

        <div style="display: flex; flex-direction: column; gap: 16px;">
          <div class="mui-card mui-card-pad">
            <h3 style="margin: 0 0 10px; font-size: 16px;">📊 Thông tin chứng chỉ CCDV-F (Official 2026)</h3>
            <div style="font-size: 13.5px; color: var(--mui-text-secondary); display: flex; flex-direction: column; gap: 6px;">
              <div>• <strong>Cấu trúc v1.1 (từ 07/12/2026):</strong> 70 câu (60 tính điểm + 10 thử nghiệm) / <strong>120 phút</strong>.</div>
              <div>• <strong>Điểm đạt:</strong> <strong>720 / 1000</strong> (thang điểm Pearson VUE 100–1000).</div>
              <div>• <strong>Lưu ý định dạng:</strong> Đề thật có cả câu chọn nhiều đáp án (multiple-response), còn bộ dump 95 câu này là chọn 1 đáp án (A/B/C/D).</div>
              <div>• <strong>Làm sạch dữ liệu:</strong> Đã khử 2 câu trùng (Câu 52 ≡ 41, Câu 82 ≡ 78), khôi phục giải thích bị cụt ở Câu 7 và thêm đối chiếu Docs 2026.</div>
            </div>
          </div>

          <div class="mui-card mui-card-pad">
            <h3 style="margin: 0 0 10px; font-size: 16px;">🎧 Thống kê học tập cá nhân</h3>
            <div class="result-summary-grid" style="margin: 0; grid-template-columns: repeat(2, 1fr);">
              <div class="stat-card">
                <div class="stat-value" style="color: var(--mui-primary);">${VOCAB_LIST.length}</div>
                <div class="stat-label">Từ mới &amp; Cụm từ có IPA + Audio</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" style="color: var(--mui-success);">${vocabSavedCount}</div>
                <div class="stat-label">Mục đã lưu Take Note</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" style="color: var(--mui-error);">${wrongCount}</div>
                <div class="stat-label">Câu từng làm sai</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" style="color: var(--mui-warning);">${flagCount}</div>
                <div class="stat-label">Câu đang đánh dấu Flag</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== VIEW 2: EXAM / PRACTICE ====================
  function renderExam() {
    const q = session.questions[session.currentIndex];
    if (!q) return;
    const picked = session.answers[q.id] || null;
    const isPracticeRevealed = session.mode === 'practice' && !!picked;
    const isFlagged = (store.flaggedIds || []).includes(q.id);
    const total = session.questions.length;
    const answeredCount = Object.keys(session.answers).length;
    const progressPct = Math.round((answeredCount / total) * 100);
    const qNote = (store.questionNotes && store.questionNotes[q.id]) || '';

    const optionsHtml = ['A', 'B', 'C', 'D']
      .map((letter) => {
        const classes = ['option-card'];
        if (picked === letter) classes.push('selected');
        if (isPracticeRevealed) {
          classes.push('locked');
          if (letter === q.answer) classes.push('correct');
          else if (picked === letter && letter !== q.answer) classes.push('wrong');
        }
        return `
          <button type="button" class="${classes.join(' ')}" data-pick-opt="${letter}">
            <span class="option-letter">${letter}</span>
            <div style="flex: 1;">
              ${renderBilingualText(q.options[letter], q.optionsVi ? q.optionsVi[letter] : '', 'option-text-en', 'option-text-vi')}
            </div>
          </button>
        `;
      })
      .join('');

    const filteredIndices = session.questions
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        const ans = session.answers[item.id];
        if (session.paletteFilter === 'unanswered') return !ans;
        if (session.paletteFilter === 'flagged') return (store.flaggedIds || []).includes(item.id);
        if (session.paletteFilter === 'wrong') return session.mode === 'practice' && ans && ans !== item.answer;
        return true;
      });

    examEl.innerHTML = `
      <div class="exam-layout">
        <div class="mui-card mui-card-pad">
          <div class="question-header">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 16px;">Câu ${session.currentIndex + 1} / ${total}</strong>
              <span class="mui-chip mui-chip-neutral" title="Số thứ tự gốc trong file dump (câu 'Mới' là câu bổ sung theo guide v1.1)">${origLabel(q)}</span>
              ${LOW_PRIORITY[q.id] ? `<span class="mui-chip mui-chip-warning" title="${esc(LOW_PRIORITY[q.id])}">Ít ưu tiên v1.1</span>` : ''}
              <span class="mui-chip">${esc(q.domain)}</span>
              <span class="mui-chip ${session.mode === 'exam' ? 'mui-chip-warning' : 'mui-chip-success'}">
                ${session.mode === 'exam' ? 'Thi thật' : 'Ôn thi'}
              </span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <button type="button" class="audio-btn" data-speak-text="${esc(q.stem)}" data-rate="1.0" title="Nghe đọc toàn bộ đề bài">🔊 Nghe đề</button>
              <button type="button" class="mui-btn mui-btn-outlined mui-btn-sm" id="flagBtn" style="${isFlagged ? 'border-color: var(--mui-warning); color: var(--mui-warning); background: var(--mui-warning-bg);' : ''}">
                ${isFlagged ? '🚩 Đã đánh dấu' : '🏳️ Đánh dấu (F)'}
              </button>
              ${
                isPracticeRevealed
                  ? `<button type="button" class="mui-btn mui-btn-outlined mui-btn-sm" id="resetCurrentBtn">↺ Chọn lại</button>`
                  : ''
              }
            </div>
          </div>

          ${renderBilingualText(q.stem, q.stemVi, 'question-stem-en', 'question-stem-vi')}

          <div class="options-list">
            ${optionsHtml}
          </div>

          ${
            isPracticeRevealed
              ? renderExplanationSection(q, picked, !!store.prefs.englishHelper)
              : session.mode === 'practice' && store.prefs.englishHelper
                ? session.peekedEnglish
                  ? `<div class="explanation-box">
                       <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                         <strong style="font-size:14px;">📘 Gợi ý Ngữ pháp &amp; Từ mới từng câu</strong>
                         <button type="button" class="mui-btn mui-btn-outlined mui-btn-sm" id="hidePeekEnglishBtn">Thu gọn</button>
                       </div>
                       ${renderSentenceBreakdown(q, session.activeBreakdownTab, false)}
                     </div>`
                  : `<div style="margin-top: 14px;">
                       <button type="button" class="mui-btn mui-btn-outlined mui-btn-sm" id="peekEnglishBtn">
                         📘 Xem gợi ý Ngữ pháp &amp; Từ mới câu hỏi trước khi chọn đáp án
                       </button>
                     </div>`
                : ''
          }

          <div class="q-note-box">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <strong style="font-size: 13px;">📝 Take Note riêng cho Câu gốc #${q.origNum}</strong>
              <span style="font-size: 12px; color: var(--mui-text-secondary);">Tự động lưu</span>
            </div>
            <textarea id="questionNoteInput" class="mui-input" placeholder="Ghi chú lại bẫy đề, cấu trúc ngữ pháp, hoặc mẹo nhớ cho câu này...">${esc(qNote)}</textarea>
          </div>

          <div class="nav-footer">
            <button type="button" id="prevQBtn" class="mui-btn mui-btn-outlined" ${session.currentIndex === 0 ? 'disabled' : ''}>← Câu trước</button>
            <span class="desktop-only" style="font-size: 12.5px; color: var(--mui-text-secondary);">Phím tắt: A-D chọn • ←/→ chuyển câu • F gắn cờ</span>
            <button type="button" id="nextQBtn" class="mui-btn mui-btn-contained" ${session.currentIndex === total - 1 ? 'disabled' : ''}>Câu tiếp →</button>
          </div>
        </div>

        <div id="paletteBackdrop" class="palette-backdrop ${session.mobilePaletteOpen ? 'open' : ''}"></div>
        <aside class="mui-card mui-card-pad palette-sticky ${session.mobilePaletteOpen ? 'mobile-drawer-open' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <strong style="font-size: 15px;">Danh sách câu hỏi</strong>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13px; font-weight: 700; color: var(--mui-primary);">${answeredCount}/${total} (${progressPct}%)</span>
              <button type="button" id="closePaletteBtn" class="mui-icon-btn mobile-only" title="Đóng danh sách" style="width: 30px; height: 30px;">✕</button>
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${progressPct}%;"></div>
          </div>

          <div class="pill-row" style="margin-bottom: 10px; gap: 5px;">
            ${[
              { id: 'all', label: 'Tất cả' },
              { id: 'unanswered', label: 'Chưa làm' },
              { id: 'flagged', label: 'Flag' },
              ...(session.mode === 'practice' ? [{ id: 'wrong', label: 'Sai' }] : [])
            ]
              .map(
                (f) => `<button type="button" class="select-pill ${session.paletteFilter === f.id ? 'active' : ''}" data-pal-filter="${f.id}" style="padding: 4px 8px; font-size: 12px;">${f.label}</button>`
              )
              .join('')}
          </div>

          <div class="palette-grid">
            ${filteredIndices
              .map(({ item, idx }) => {
                const ans = session.answers[item.id];
                const flagged = (store.flaggedIds || []).includes(item.id);
                const cls = ['palette-cell'];
                if (idx === session.currentIndex) cls.push('current');
                if (flagged) cls.push('flagged');
                if (session.mode === 'practice' && ans) {
                  cls.push(ans === item.answer ? 'correct' : 'wrong');
                } else if (ans) {
                  cls.push('answered');
                }
                return `<button type="button" class="${cls.join(' ')}" data-jump-idx="${idx}">${idx + 1}</button>`;
              })
              .join('')}
          </div>

          <div style="margin-top: 14px; display: flex; flex-direction: column; gap: 8px;">
            <button type="button" id="sideSubmitBtn" class="mui-btn mui-btn-contained" style="width: 100%;">
              ${session.mode === 'exam' ? '✓ Nộp bài &amp; Chấm điểm' : '📊 Xem tổng kết ôn tập'}
            </button>
            <button type="button" id="backSetupBtn" class="mui-btn mui-btn-outlined mui-btn-sm" style="width: 100%;">
              ← Quay về cấu hình
            </button>
          </div>
        </aside>
      </div>

      <div class="mobile-bottom-bar" role="navigation" aria-label="Điều hướng nhanh câu hỏi">
        <button type="button" id="mobPrevBtn" class="mui-btn mui-btn-outlined" ${session.currentIndex === 0 ? 'disabled' : ''}>← Trước</button>
        <button type="button" id="mobOpenPaletteBtn" class="mui-btn mui-btn-outlined" style="flex: 1;">
          📋 Câu ${session.currentIndex + 1}/${total} (${answeredCount} đã làm)
        </button>
        <button type="button" id="mobNextBtn" class="mui-btn mui-btn-contained" ${session.currentIndex === total - 1 ? 'disabled' : ''}>Tiếp →</button>
      </div>
    `;
  }

  // ==================== VIEW 3: RESULT & REVIEW ====================
  function renderResult() {
    const res = session.result;
    if (!res) return;

    const reviewItems = session.questions
      .map((q, idx) => ({ q, idx, detail: res.details[idx] }))
      .filter(({ q, detail }) => {
        if (session.reviewFilter === 'wrong') return detail.status === 'wrong' || detail.status === 'unanswered';
        if (session.reviewFilter === 'correct') return detail.status === 'correct';
        if (session.reviewFilter === 'flagged') return (store.flaggedIds || []).includes(q.id);
        return true;
      });

    resultEl.innerHTML = `
      <div class="mui-card mui-card-pad" style="margin-bottom: 20px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px;">
          <div>
            <span class="mui-chip ${res.passed ? 'mui-chip-success' : 'mui-chip-error'}" style="margin-bottom: 8px; font-size: 13px;">
              ${res.passed ? '🎉 ĐẠT MỐC THAM KHẢO (≥ 720/1000)' : '📚 CHƯA ĐẠT MỐC 720/1000 — CẦN ÔN THÊM'}
            </span>
            <h2 style="margin: 0 0 4px;">Kết quả ${session.mode === 'exam' ? 'Thi Thử' : 'Ôn Tập'} CCDV-F</h2>
            <div style="font-size: 13.5px; color: var(--mui-text-secondary);">
              ${res.autoExpired ? '⏰ Hết thời gian, hệ thống đã tự động nộp bài. ' : ''}Thời gian hoàn thành: <strong>${formatTime(res.elapsedSeconds)}</strong>
            </div>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" id="retryWrongBtn" class="mui-btn mui-btn-outlined" ${res.wrong + res.unanswered === 0 ? 'disabled' : ''}>
              🔁 Ôn lại ${res.wrong + res.unanswered} câu sai/chưa làm
            </button>
            <button type="button" id="newSessionBtn" class="mui-btn mui-btn-contained">
              🏠 Về trang cấu hình
            </button>
          </div>
        </div>

        <div class="result-summary-grid">
          <div class="stat-card">
            <div class="stat-value" style="color: var(--mui-success);">${res.correct}</div>
            <div class="stat-label">Số câu Đúng</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color: var(--mui-error);">${res.wrong}</div>
            <div class="stat-label">Số câu Sai</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color: var(--mui-warning);">${res.unanswered}</div>
            <div class="stat-label">Chưa làm</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color: var(--mui-primary);">${res.percentage}%</div>
            <div class="stat-label">Tỷ lệ chính xác (${res.correct}/${res.total})</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color: ${res.passed ? 'var(--mui-success)' : 'var(--mui-error)'};">${res.scaledScore}/1000</div>
            <div class="stat-label">Điểm quy đổi tham khảo</div>
          </div>
        </div>

        <h3 style="margin: 18px 0 10px; font-size: 15.5px;">Phân tích theo 8 Domain chính thức (CCDV-F v1.1)</h3>
        <div>
          ${res.byDomain
            .map(
              (d) => `
            <div class="domain-bar-row">
              <div class="domain-bar-head">
                <span>${esc(d.domain)}</span>
                <span>${d.correct}/${d.total} (${d.percentage}%)</span>
              </div>
              <div class="progress-track" style="margin: 0; height: 9px;">
                <div class="progress-fill" style="width: ${d.percentage}%; background: ${d.percentage >= 72 ? 'var(--mui-success)' : d.percentage >= 50 ? 'var(--mui-warning)' : 'var(--mui-error)'};"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="mui-card mui-card-pad">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px;">
          <h3 style="margin: 0;">Chi tiết chữa bài (${reviewItems.length} câu)</h3>
          <div class="pill-row">
            ${[
              { id: 'wrong', label: `Sai / Chưa làm (${res.wrong + res.unanswered})` },
              { id: 'all', label: `Tất cả (${res.total})` },
              { id: 'correct', label: `Đúng (${res.correct})` },
              { id: 'flagged', label: 'Đã Flag' }
            ]
              .map(
                (f) => `<button type="button" class="select-pill ${session.reviewFilter === f.id ? 'active' : ''}" data-rev-filter="${f.id}">${f.label}</button>`
              )
              .join('')}
          </div>
        </div>

        ${
          reviewItems.length === 0
            ? '<div class="mui-alert mui-alert-success">Không có câu nào trong bộ lọc này!</div>'
            : reviewItems
                .map(({ q, idx, detail }) => {
                  const optHtml = ['A', 'B', 'C', 'D']
                    .map((l) => {
                      const cls = ['option-card', 'locked'];
                      if (l === q.answer) cls.push('correct');
                      else if (detail.picked === l) cls.push('wrong');
                      return `
                        <div class="${cls.join(' ')}" style="cursor: default;">
                          <span class="option-letter">${l}</span>
                          <div style="flex: 1;">
                            ${renderBilingualText(q.options[l], q.optionsVi ? q.optionsVi[l] : '', 'option-text-en', 'option-text-vi')}
                          </div>
                        </div>
                      `;
                    })
                    .join('');

                  return `
                    <div class="mui-card mui-card-pad" style="margin-bottom: 18px; border-width: 1.5px;">
                      <div class="question-header">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                          <strong>Câu ${idx + 1} (${origLabel(q)})</strong>
                          <span class="mui-chip">${esc(q.domain)}</span>
                          <span class="mui-chip ${detail.status === 'correct' ? 'mui-chip-success' : 'mui-chip-error'}">
                            ${detail.status === 'correct' ? 'Đúng' : detail.status === 'wrong' ? `Sai (chọn ${detail.picked})` : 'Chưa làm'}
                          </span>
                        </div>
                        <button type="button" class="audio-btn" data-speak-text="${esc(q.stem)}" data-rate="1.0">🔊 Nghe đề</button>
                      </div>
                      ${renderBilingualText(q.stem, q.stemVi, 'question-stem-en', 'question-stem-vi')}
                      <div class="options-list">${optHtml}</div>
                      ${renderExplanationSection(q, detail.picked, !!store.prefs.englishHelper)}
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;
  }

  // ==================== DRAWER: TAKE NOTE & VOCAB BANK ====================
  function renderDrawer() {
    const savedVocab = Object.values(store.vocabNotes || {});
    const qNotes = Object.entries(store.questionNotes || {}).filter(([, t]) => t && t.trim());
    const masteredSet = new Set(store.masteredVocabIds || []);
    const qLower = drawerSearch.trim().toLowerCase();

    const posCounts = {};
    for (const v of VOCAB_LIST) {
      const p = v.pos || 'phrase';
      posCounts[p] = (posCounts[p] || 0) + 1;
    }
    const posTypes = ['all', ...Object.keys(posCounts).sort((a, b) => posCounts[b] - posCounts[a])];

    const matchingLibrary = VOCAB_LIST.filter((v) => {
      if (drawerPosFilter !== 'all' && v.pos !== drawerPosFilter) return false;
      if (!qLower) return true;
      return (
        v.term.toLowerCase().includes(qLower) ||
        (v.meaningVi || '').toLowerCase().includes(qLower) ||
        (v.noteVi || '').toLowerCase().includes(qLower)
      );
    });
    const filteredLibrary = matchingLibrary.slice(0, libraryLimit);

    const filteredSaved = savedVocab.filter((v) => {
      if (!qLower) return true;
      return v.term.toLowerCase().includes(qLower) || (v.meaningVi || '').toLowerCase().includes(qLower);
    });

    drawerBody.innerHTML = `
      <div class="mui-tabs" style="margin-bottom: 12px;">
        <button type="button" class="mui-tab ${drawerTab === 'notes' ? 'active' : ''}" data-drawer-tab="notes">
          📒 Đã lưu Take Note (${savedVocab.length} từ • ${qNotes.length} câu)
        </button>
        <button type="button" class="mui-tab ${drawerTab === 'library' ? 'active' : ''}" data-drawer-tab="library">
          🎧 Kho Từ &amp; Cụm Từ (${VOCAB_LIST.length})
        </button>
      </div>

      <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
        <input id="drawerSearchInput" type="search" class="mui-input" placeholder="Tìm từ vựng, cụm từ, nghĩa tiếng Việt..." value="${esc(drawerSearch)}" style="flex: 1; min-width: 180px;" />
        <button type="button" id="exportMdBtn" class="mui-btn mui-btn-contained mui-btn-sm">⬇ Xuất Markdown (.md)</button>
      </div>

      ${
        drawerTab === 'notes'
          ? `
            <h4 style="margin: 10px 0 8px;">Từ vựng &amp; Cụm từ đã Take Note (${filteredSaved.length})</h4>
            ${
              filteredSaved.length === 0
                ? '<div class="mui-alert mui-alert-info">Chưa có từ nào được lưu. Hãy bấm nút <strong>+ Take Note</strong> bên cạnh từ mới khi ôn thi!</div>'
                : filteredSaved
                    .map((v) => {
                      const key = v.vocabId || v.term.toLowerCase();
                      const isMastered = masteredSet.has(key);
                      return `
                        <div class="vocab-card" style="margin-bottom: 8px; ${isMastered ? 'opacity: 0.72;' : ''}">
                          <div class="vocab-card-head">
                            <span class="vocab-term">${esc(v.term)}</span>
                            <span class="vocab-pos">${esc(v.pos)}</span>
                          </div>
                          <div style="font-size: 13.5px;"><strong>${esc(v.meaningVi)}</strong></div>
                          ${v.noteVi ? `<div style="font-size: 12px; color: var(--mui-text-secondary);">${esc(v.noteVi)}</div>` : ''}
                          ${renderVocabPronRows(v)}
                          <input type="text" class="mui-input" data-custom-vocab-note="${esc(key)}" placeholder="Thêm ghi chú riêng của bạn..." value="${esc(v.customNote || '')}" style="font-size: 12.5px; padding: 5px 8px; margin-top: 4px;" />
                          <div class="vocab-actions" style="margin-top: 4px; flex-wrap: wrap;">
                            ${renderVocabSlowBtn(v)}
                            <button type="button" class="audio-btn ${isMastered ? 'is-playing' : ''}" data-toggle-mastered="${esc(key)}">${isMastered ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}</button>
                            <button type="button" class="audio-btn" data-remove-vocab="${esc(key)}" style="color: var(--mui-error);">🗑 Xóa</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')
            }
            <h4 style="margin: 16px 0 8px;">Ghi chú theo từng câu hỏi (${qNotes.length})</h4>
            ${
              qNotes.length === 0
                ? '<div class="mui-alert mui-alert-info">Chưa có ghi chú câu hỏi nào.</div>'
                : qNotes
                    .map(
                      ([qId, text]) => `
                    <div class="sentence-card" style="margin-bottom: 8px;">
                      <strong>Câu #${esc(qId)}</strong>
                      <div style="font-size: 13.5px; white-space: pre-wrap; margin-top: 4px;">${esc(text)}</div>
                    </div>
                  `
                    )
                    .join('')
            }
          `
          : `
            <div class="pill-row" style="margin-bottom: 10px;">
              ${posTypes
                .map(
                  (p) => `<button type="button" class="select-pill ${drawerPosFilter === p ? 'active' : ''}" data-pos-filter="${p}" style="padding: 4px 9px; font-size: 12px;">${p === 'all' ? `Tất cả (${VOCAB_LIST.length})` : `${esc(p)} (${posCounts[p] || 0})`}</button>`
                )
                .join('')}
            </div>
            <div style="font-size: 12px; color: var(--mui-text-secondary); margin-bottom: 8px;">
              Hiển thị ${filteredLibrary.length} / ${matchingLibrary.length} mục khớp điều kiện (dùng ô tìm kiếm để lọc nhanh).
            </div>
            <div class="vocab-grid" style="grid-template-columns: 1fr;">
              ${filteredLibrary.map((v) => renderVocabCard(v, v.questionIds?.[0] || '')).join('')}
            </div>
            ${
              filteredLibrary.length < matchingLibrary.length
                ? `<div style="margin-top: 12px; text-align: center;">
                     <button type="button" id="loadMoreVocabBtn" class="mui-btn mui-btn-outlined mui-btn-sm">
                       Xem thêm (${matchingLibrary.length - filteredLibrary.length} mục còn lại)
                     </button>
                   </div>`
                : ''
            }
          `
      }
    `;
  }

  // ==================== EVENT HANDLERS ====================
  document.addEventListener('click', (e) => {
    const target = e.target;

    const langBtn = target.closest('[data-lang]');
    if (langBtn) {
      store.prefs.langMode = langBtn.dataset.lang;
      persist();
      syncToolbarControls();
      if (view === 'exam') renderExam();
      else if (view === 'result') renderResult();
      return;
    }

    const accentBtn = target.closest('[data-accent]');
    if (accentBtn) {
      store.prefs.accent = accentBtn.dataset.accent;
      persist();
      syncToolbarControls();
      if (view === 'exam') renderExam();
      else if (view === 'result') renderResult();
      if (drawerBackdrop.classList.contains('open')) renderDrawer();
      return;
    }

    const modeCard = target.closest('[data-set-mode]');
    if (modeCard) {
      setupConfig.mode = modeCard.dataset.setMode;
      renderSetup();
      return;
    }

    const presetBtn = target.closest('[data-set-preset]');
    if (presetBtn) {
      setupConfig.preset = presetBtn.dataset.setPreset;
      renderSetup();
      return;
    }

    const minsBtn = target.closest('[data-set-mins]');
    if (minsBtn) {
      setupConfig.minutes = Number(minsBtn.dataset.setMins);
      renderSetup();
      return;
    }

    if (target.id === 'startExamBtn') {
      startSession();
      return;
    }

    const optBtn = target.closest('[data-pick-opt]');
    if (optBtn && view === 'exam') {
      const q = session.questions[session.currentIndex];
      if (session.mode === 'practice' && session.answers[q.id]) return;
      session.answers[q.id] = optBtn.dataset.pickOpt;
      renderExam();
      return;
    }

    if (target.id === 'resetCurrentBtn' && view === 'exam') {
      const q = session.questions[session.currentIndex];
      delete session.answers[q.id];
      renderExam();
      return;
    }

    if (target.id === 'peekEnglishBtn' && view === 'exam') {
      session.peekedEnglish = true;
      renderExam();
      return;
    }

    if (target.id === 'hidePeekEnglishBtn' && view === 'exam') {
      session.peekedEnglish = false;
      renderExam();
      return;
    }

    if (target.id === 'flagBtn' && view === 'exam') {
      const q = session.questions[session.currentIndex];
      const set = new Set(store.flaggedIds || []);
      if (set.has(q.id)) set.delete(q.id);
      else set.add(q.id);
      store.flaggedIds = Array.from(set);
      persist();
      renderExam();
      return;
    }

    if ((target.id === 'prevQBtn' || target.id === 'mobPrevBtn') && session.currentIndex > 0) {
      session.currentIndex--;
      session.peekedEnglish = false;
      session.mobilePaletteOpen = false;
      renderExam();
      if (target.id === 'mobPrevBtn') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if ((target.id === 'nextQBtn' || target.id === 'mobNextBtn') && session.currentIndex < session.questions.length - 1) {
      session.currentIndex++;
      session.peekedEnglish = false;
      session.mobilePaletteOpen = false;
      renderExam();
      if (target.id === 'mobNextBtn') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (target.id === 'mobOpenPaletteBtn') {
      session.mobilePaletteOpen = !session.mobilePaletteOpen;
      renderExam();
      return;
    }

    if (target.id === 'closePaletteBtn' || target.id === 'paletteBackdrop') {
      session.mobilePaletteOpen = false;
      renderExam();
      return;
    }

    const jumpBtn = target.closest('[data-jump-idx]');
    if (jumpBtn) {
      session.currentIndex = Number(jumpBtn.dataset.jumpIdx);
      session.peekedEnglish = false;
      session.mobilePaletteOpen = false;
      renderExam();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const palFilter = target.closest('[data-pal-filter]');
    if (palFilter) {
      session.paletteFilter = palFilter.dataset.palFilter;
      renderExam();
      return;
    }

    const expTab = target.closest('[data-exp-tab]');
    if (expTab) {
      session.activeExpTab = expTab.dataset.expTab;
      if (view === 'exam') renderExam();
      else if (view === 'result') renderResult();
      return;
    }

    const bdTab = target.closest('[data-bd-tab]');
    if (bdTab) {
      session.activeBreakdownTab = bdTab.dataset.bdTab;
      if (view === 'exam') renderExam();
      else if (view === 'result') renderResult();
      return;
    }

    if (target.id === 'sideSubmitBtn' || target.id === 'topSubmitBtn') {
      const unanswered = session.questions.length - Object.keys(session.answers).length;
      if (unanswered > 0 && !confirm(`Bạn còn ${unanswered} câu chưa trả lời. Bạn có chắc muốn nộp bài ngay không?`)) {
        return;
      }
      finishSession(false);
      return;
    }

    if (target.id === 'backSetupBtn' || target.id === 'newSessionBtn') {
      if (view === 'exam' && Object.keys(session.answers).length > 0 && !confirm('Quay về màn hình cấu hình sẽ kết thúc phiên hiện tại?')) {
        return;
      }
      switchView('setup');
      renderSetup();
      return;
    }

    if (target.id === 'retryWrongBtn' && session.result) {
      const retryIds = new Set(
        session.result.details.filter((d) => d.status !== 'correct').map((d) => d.questionId)
      );
      const retryQs = session.questions.filter((q) => retryIds.has(q.id));
      if (!retryQs.length) return;
      session = {
        ...session,
        mode: 'practice',
        questions: retryQs,
        answers: {},
        currentIndex: 0,
        unlimitedTime: true,
        elapsedSeconds: 0,
        peekedEnglish: false,
        result: null
      };
      switchView('exam');
      renderExam();
      return;
    }

    const revFilter = target.closest('[data-rev-filter]');
    if (revFilter) {
      session.reviewFilter = revFilter.dataset.revFilter;
      renderResult();
      return;
    }

    const playAudioBtn = target.closest('[data-play-audio]');
    if (playAudioBtn) {
      AudioPlayer.playVocab(
        playAudioBtn.dataset.playAudio,
        playAudioBtn.dataset.playText,
        Number(playAudioBtn.dataset.rate || 1.0),
        playAudioBtn,
        playAudioBtn.dataset.playAccent || getAccent()
      );
      return;
    }

    const speakBtn = target.closest('[data-speak-text]');
    if (speakBtn) {
      AudioPlayer.speakText(
        speakBtn.dataset.speakText,
        Number(speakBtn.dataset.rate || 1.0),
        speakBtn,
        speakBtn.dataset.speakAccent || getAccent()
      );
      return;
    }

    const saveVocabBtn = target.closest('[data-save-vocab]');
    if (saveVocabBtn) {
      toggleSaveVocab(
        {
          vocabId: saveVocabBtn.dataset.saveVocab,
          term: saveVocabBtn.dataset.term,
          ipa: saveVocabBtn.dataset.ipa,
          ipaUs: saveVocabBtn.dataset.ipa,
          ipaUk: saveVocabBtn.dataset.ipauk,
          pos: saveVocabBtn.dataset.pos,
          meaningVi: saveVocabBtn.dataset.meaning,
          noteVi: saveVocabBtn.dataset.note,
          audioFile: saveVocabBtn.dataset.audio,
          audioFileUk: saveVocabBtn.dataset.audiouk
        },
        Number(saveVocabBtn.dataset.qid || 0)
      );
      const saved = isVocabSaved(saveVocabBtn.dataset.saveVocab);
      saveVocabBtn.classList.toggle('is-playing', saved);
      saveVocabBtn.textContent = saved ? '✓ Đã lưu' : '+ Take Note';
      if (drawerBackdrop.classList.contains('open')) renderDrawer();
      return;
    }

    const drawerTabBtn = target.closest('[data-drawer-tab]');
    if (drawerTabBtn) {
      drawerTab = drawerTabBtn.dataset.drawerTab;
      renderDrawer();
      return;
    }

    const posFilterBtn = target.closest('[data-pos-filter]');
    if (posFilterBtn) {
      drawerPosFilter = posFilterBtn.dataset.posFilter;
      libraryLimit = 150;
      renderDrawer();
      return;
    }

    if (target.id === 'loadMoreVocabBtn') {
      libraryLimit += 200;
      renderDrawer();
      return;
    }

    const masterBtn = target.closest('[data-toggle-mastered]');
    if (masterBtn) {
      const key = masterBtn.dataset.toggleMastered;
      const set = new Set(store.masteredVocabIds || []);
      if (set.has(key)) set.delete(key);
      else set.add(key);
      store.masteredVocabIds = Array.from(set);
      persist();
      renderDrawer();
      return;
    }

    const removeVocabBtn = target.closest('[data-remove-vocab]');
    if (removeVocabBtn) {
      delete store.vocabNotes[removeVocabBtn.dataset.removeVocab];
      persist();
      renderDrawer();
      if (view === 'exam') renderExam();
      else if (view === 'result') renderResult();
      return;
    }

    if (target.id === 'exportMdBtn') {
      const md = exportNotesToMarkdown(store, QUESTIONS);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ccdvf-take-notes-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'customCountInput') {
      setupConfig.customCount = Math.max(1, Math.min(QUESTIONS.length, Number(t.value) || 1));
    } else if (t.id === 'customMinsInput') {
      setupConfig.minutes = Math.max(0, Math.min(360, Number(t.value) || 0));
    } else if (t.id === 'questionNoteInput' && view === 'exam') {
      const q = session.questions[session.currentIndex];
      if (!store.questionNotes) store.questionNotes = {};
      store.questionNotes[q.id] = t.value;
      persist();
    } else if (t.id === 'drawerSearchInput') {
      drawerSearch = t.value;
      const pos = t.selectionStart;
      renderDrawer();
      const el = document.getElementById('drawerSearchInput');
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    } else if (t.dataset.customVocabNote) {
      const key = t.dataset.customVocabNote;
      if (store.vocabNotes[key]) {
        store.vocabNotes[key].customNote = t.value;
        persist();
      }
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.classList.contains('domain-checkbox')) {
      const boxes = Array.from(document.querySelectorAll('.domain-checkbox:checked'));
      setupConfig.selectedDomains = boxes.map((b) => b.value);
    } else if (t.id === 'optShuffleQ') {
      setupConfig.shuffleQuestions = t.checked;
    } else if (t.id === 'optShuffleA') {
      setupConfig.shuffleOptions = t.checked;
    } else if (t.id === 'optWeighted') {
      setupConfig.weighted70 = t.checked;
    }
  });

  toggleEnglishEl.addEventListener('change', () => {
    store.prefs.englishHelper = toggleEnglishEl.checked;
    persist();
    if (view === 'exam') renderExam();
    else if (view === 'result') renderResult();
  });

  document.getElementById('darkModeBtn').addEventListener('click', () => {
    store.prefs.darkMode = !store.prefs.darkMode;
    persist();
    applyTheme();
  });

  document.getElementById('openDrawerBtn').addEventListener('click', () => {
    drawerBackdrop.classList.add('open');
    renderDrawer();
  });

  document.getElementById('closeDrawerBtn').addEventListener('click', () => {
    drawerBackdrop.classList.remove('open');
  });

  drawerBackdrop.addEventListener('click', (e) => {
    if (e.target === drawerBackdrop) drawerBackdrop.classList.remove('open');
  });

  document.addEventListener('keydown', (e) => {
    if (view !== 'exam') return;
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (drawerBackdrop.classList.contains('open')) return;

    const k = e.key.toUpperCase();
    const mapNum = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    const letter = ['A', 'B', 'C', 'D'].includes(k) ? k : mapNum[k];
    if (letter) {
      const q = session.questions[session.currentIndex];
      if (!(session.mode === 'practice' && session.answers[q.id])) {
        session.answers[q.id] = letter;
        renderExam();
      }
    } else if (e.key === 'ArrowLeft' && session.currentIndex > 0) {
      session.currentIndex--;
      session.peekedEnglish = false;
      renderExam();
    } else if (e.key === 'ArrowRight' && session.currentIndex < session.questions.length - 1) {
      session.currentIndex++;
      session.peekedEnglish = false;
      renderExam();
    } else if (k === 'F') {
      document.getElementById('flagBtn')?.click();
    }
  });

  syncToolbarControls();
  switchView('setup');
  renderSetup();
})();

