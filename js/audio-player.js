/**
 * Audio playback controller: plays local US/UK MP3 vocabulary/phrase audio files
 * and falls back cleanly to browser Web Speech API (also used for sentence playback).
 */
window.AudioPlayer = (function () {
  let currentAudio = null;
  let activeBtn = null;

  function clearActiveState() {
    if (activeBtn) {
      activeBtn.classList.remove('is-playing');
      activeBtn = null;
    }
  }

  function stopAll() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    clearActiveState();
  }

  function pickEnglishVoice(accent = 'us') {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (accent === 'uk') {
      return (
        voices.find((v) => /en[-_]GB/i.test(v.lang) && /Sonia|Libby|Ryan|George|Hazel|Susan|Natural|Google/i.test(v.name)) ||
        voices.find((v) => /^en[-_]GB/i.test(v.lang)) ||
        voices.find((v) => /^en/i.test(v.lang)) ||
        null
      );
    }
    return (
      voices.find((v) => /en[-_]US/i.test(v.lang) && /Aria|Jenny|Guy|Natural|Google|Zira|David/i.test(v.name)) ||
      voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      null
    );
  }

  function speakText(text, rate = 1.0, btnEl = null, accent = 'us') {
    stopAll();
    if (!text) return;
    if (btnEl) {
      activeBtn = btnEl;
      activeBtn.classList.add('is-playing');
    }
    if (!('speechSynthesis' in window)) {
      clearActiveState();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = accent === 'uk' ? 'en-GB' : 'en-US';
    utter.rate = rate;
    const voice = pickEnglishVoice(accent);
    if (voice) utter.voice = voice;
    utter.onend = clearActiveState;
    utter.onerror = clearActiveState;
    window.speechSynthesis.speak(utter);
  }

  function playVocab(audioSrc, fallbackText, rate = 1.0, btnEl = null, accent = 'us') {
    stopAll();
    if (btnEl) {
      activeBtn = btnEl;
      activeBtn.classList.add('is-playing');
    }
    if (!audioSrc) {
      speakText(fallbackText, rate, btnEl, accent);
      return;
    }
    const audio = new Audio(audioSrc);
    audio.playbackRate = rate;
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      clearActiveState();
    };
    audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null;
      speakText(fallbackText, rate, btnEl, accent);
    };
    audio.play().catch(() => {
      if (currentAudio === audio) currentAudio = null;
      speakText(fallbackText, rate, btnEl, accent);
    });
  }

  return {
    playVocab,
    speakText,
    stopAll
  };
})();
