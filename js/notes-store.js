/**
 * Persistent localStorage store for Take Notes (saved vocab + question notes),
 * user preferences, flagged/wrong question history, and Markdown export.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NotesStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'ccdvf_exam_prep_state_v1';

  function defaultState() {
    return {
      prefs: {
        langMode: 'bilingual', // 'en' | 'vi' | 'bilingual'
        accent: 'us', // 'us' | 'uk'
        englishHelper: true,
        darkMode: false
      },
      vocabNotes: {}, // keyed by vocabId or term lowercase
      questionNotes: {}, // keyed by questionId
      flaggedIds: [],
      wrongIds: [],
      masteredVocabIds: []
    };
  }

  function loadState(storage) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return defaultState();
      const raw = s.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...defaultState(),
        ...parsed,
        prefs: { ...defaultState().prefs, ...(parsed.prefs || {}) }
      };
    } catch {
      return defaultState();
    }
  }

  function saveState(state, storage) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return;
      s.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }

  function exportNotesToMarkdown(state, allQuestions = []) {
    const lines = [];
    lines.push('# CCDV-F · Sổ Tay Ôn Thi & Tiếng Anh Chuyên Ngành');
    lines.push(`> Ngày xuất: ${new Date().toLocaleString('vi-VN')}`);
    lines.push('');

    const vocabItems = Object.values(state.vocabNotes || {});
    lines.push(`## 1. Từ Vựng, Cụm Từ & Ngữ Pháp Đã Lưu (${vocabItems.length} mục)`);
    lines.push('');
    if (vocabItems.length === 0) {
      lines.push('_Chưa có từ vựng nào được lưu._');
    } else {
      for (const item of vocabItems) {
        const mastered = (state.masteredVocabIds || []).includes(item.vocabId || item.term) ? ' [Đã thuộc]' : '';
        const ipaUs = item.ipaUs || item.ipa || '';
        const ipaUk = item.ipaUk || '';
        const ipaText = ipaUk && ipaUk !== ipaUs ? `US \`${ipaUs}\` • UK \`${ipaUk}\`` : `\`${ipaUs}\``;
        lines.push(`- **${item.term}** ${ipaText} *(${item.pos || 'phrase'})*${mastered}: ${item.meaningVi}`);
        if (item.noteVi) lines.push(`  - Ghi chú: ${item.noteVi}`);
        if (item.customNote) lines.push(`  - Take note cá nhân: ${item.customNote}`);
        if (item.questionId) lines.push(`  - Xuất hiện ở: Câu #${item.questionId}`);
      }
    }
    lines.push('');

    const qEntries = Object.entries(state.questionNotes || {}).filter(([, text]) => text && text.trim());
    lines.push(`## 2. Ghi Chú Theo Câu Hỏi (${qEntries.length} câu)`);
    lines.push('');
    if (qEntries.length === 0) {
      lines.push('_Chưa có ghi chú câu hỏi nào._');
    } else {
      const qMap = new Map(allQuestions.map((q) => [String(q.id), q]));
      for (const [qId, text] of qEntries) {
        const q = qMap.get(String(qId));
        lines.push(`### Câu #${qId}${q ? ` (${q.domain})` : ''}`);
        if (q) lines.push(`> ${q.stem}`);
        lines.push('');
        lines.push(text.trim());
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  return {
    STORAGE_KEY,
    defaultState,
    loadState,
    saveState,
    exportNotesToMarkdown
  };
});
