(function () {
  'use strict';

  const JP = window.JP;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------------------------------------------------------------------
  // Saved settings & progress
  // ---------------------------------------------------------------------------

  const DEFAULT_SETTINGS = {
    types: ['number'],
    numMin: 0, numMax: 10000,
    ctrMin: 1, ctrMax: 10,
    voice: '', rate: 1,
    autoNext: true, showType: false, replayOnWrong: true,
  };

  function load(key, defaults) {
    try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(key) || '{}')); }
    catch (e) { return Object.assign({}, defaults); }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  const settings = load('jpnum.settings', DEFAULT_SETTINGS);
  settings.types = (settings.types || []).filter((id) => JP.TYPE_BY_ID[id]);
  if (!settings.types.length) settings.types = ['number'];
  let progress = load('jpnum.progress', { best: 0, types: {} });
  const saveSettings = () => save('jpnum.settings', settings);
  const saveProgress = () => save('jpnum.progress', progress);

  // ---------------------------------------------------------------------------
  // Speech (the browser's built-in text-to-speech)
  // ---------------------------------------------------------------------------

  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  let jaVoices = [];
  let voicesChecked = false;
  let currentUtterance = null; // keep a reference so Chrome doesn't garbage-collect it mid-sentence
  let speakTimer = null;
  let speakingSafety = null;

  function voiceScore(v) {
    let s = 0;
    if (/google/i.test(v.name)) s += 4;
    if (/natural|online|neural|premium|enhanced/i.test(v.name)) s += 2;
    if (/espeak/i.test(v.name)) s -= 5;
    return s;
  }

  function loadVoices() {
    if (!synth) return;
    jaVoices = synth.getVoices().filter((v) => /^ja([-_]|$)/i.test(v.lang));
    jaVoices.sort((a, b) => voiceScore(b) - voiceScore(a));
    renderVoiceSelect();
    updateVoiceNotice();
  }

  // settings.voice: '' = a random voice for each question, otherwise a voiceURI.
  function chosenVoice() {
    return settings.voice ? jaVoices.find((v) => v.voiceURI === settings.voice) || null : null;
  }

  // Voices used for random mode: skip robotic eSpeak unless it's all there is.
  function randomPool() {
    const good = jaVoices.filter((v) => !/espeak/i.test(v.name));
    return good.length ? good : jaVoices;
  }

  let lastRandomURI = '';
  function pickVoice() {
    const chosen = chosenVoice();
    if (chosen) return chosen;
    const pool = randomPool();
    if (!pool.length) return null;
    const choices = pool.length > 1 ? pool.filter((v) => v.voiceURI !== lastRandomURI) : pool;
    const v = choices[Math.floor(Math.random() * choices.length)];
    lastRandomURI = v.voiceURI;
    return v;
  }

  const voiceByURI = (uri) => jaVoices.find((v) => v.voiceURI === uri) || null;

  function renderVoiceSelect() {
    const sel = $('voiceSelect');
    sel.innerHTML = '';
    if (!jaVoices.length) {
      sel.append(new Option(voicesChecked ? 'No Japanese voice found' : 'Loading voices…', ''));
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    const n = randomPool().length;
    sel.append(new Option(`Random voice each question (${n} voice${n === 1 ? '' : 's'})`, ''));
    const chosen = chosenVoice();
    for (const v of jaVoices) {
      const opt = new Option(v.name + (v.localService ? '' : ' (online)'), v.voiceURI);
      opt.selected = v === chosen;
      sel.append(opt);
    }
    if (!chosen) sel.value = '';
  }

  function updateVoiceNotice() {
    let msg = '';
    if (!synth) msg = 'This browser has no text-to-speech support. Open the app in Google Chrome.';
    else if (!jaVoices.length && voicesChecked) msg = 'No Japanese voice found. In Google Chrome the “Google 日本語” voice appears automatically, but it needs an internet connection.';
    else if (jaVoices.length && jaVoices.every((v) => /espeak/i.test(v.name))) msg = 'Only the robotic eSpeak Japanese voice is available. Open the app in Google Chrome for the much better “Google 日本語” voice.';
    const box = $('voiceNotice');
    box.textContent = msg;
    box.hidden = !msg;
  }

  function setSpeaking(on) {
    $('practiceCard').classList.toggle('speaking', on);
  }

  // voice: a SpeechSynthesisVoice to use; if omitted, the chosen voice or a random one.
  function speak(text, rate, onDone, voice) {
    if (!synth) return;
    clearTimeout(speakTimer);
    clearTimeout(speakingSafety);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    const v = voice || pickVoice();
    if (v) u.voice = v;
    u.rate = rate || settings.rate;
    u.onstart = () => { if (currentUtterance === u) setSpeaking(true); };
    u.onend = u.onerror = () => {
      if (onDone) onDone();
      if (currentUtterance === u) setSpeaking(false);
    };
    currentUtterance = u;
    speakingSafety = setTimeout(() => setSpeaking(false), 15000);
    const go = () => { synth.resume(); synth.speak(u); };
    // Chrome sometimes drops an utterance queued right after cancel(), so give it a beat.
    if (synth.speaking || synth.pending) { synth.cancel(); speakTimer = setTimeout(go, 80); }
    else go();
  }

  const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const slowRate = () => Math.max(0.4, settings.rate * 0.65);

  // ---------------------------------------------------------------------------
  // Practice
  // ---------------------------------------------------------------------------

  const card = $('practiceCard');
  const input = $('answerInput');
  const feedback = $('feedback');
  const session = { streak: 0, done: 0, firstTry: 0, correct: 0 };
  let q = null;
  let lastKey = '';
  let advanceTimer = null;
  let currentView = 'practice';

  function pickType() {
    return JP.TYPE_BY_ID[settings.types[Math.floor(Math.random() * settings.types.length)]];
  }

  function updatePrompt() {
    $('promptType').innerHTML = q && settings.showType
      ? `<span class="jp">${esc(q.type.jp)}</span> · ${esc(q.type.label)}`
      : '&nbsp;';
  }

  // The voice for the current question: the chosen voice, or the random one picked for it.
  function questionVoice() {
    const chosen = chosenVoice();
    if (chosen) return chosen;
    let v = voiceByURI(q.voiceURI);
    if (!v) { v = pickVoice(); q.voiceURI = v ? v.voiceURI : ''; }
    return v;
  }

  function sayQuestion(rate) {
    speak(q.speech, rate, null, questionVoice());
  }

  function nextQuestion() {
    clearTimeout(advanceTimer);
    const ranges = { numMin: settings.numMin, numMax: settings.numMax, ctrMin: settings.ctrMin, ctrMax: settings.ctrMax };
    let next, tries = 0;
    do { next = JP.makeQuestion(pickType(), ranges); } while (next.key === lastKey && ++tries < 20);
    q = next;
    q.wrong = 0;
    q.done = false;
    q.voiceURI = '';
    lastKey = q.key;

    card.classList.add('started');
    card.classList.remove('is-good', 'is-bad');
    $('playBtn').setAttribute('aria-label', 'Replay');
    $('playCaption').innerHTML = 'Replay <kbd>R</kbd>';
    updatePrompt();

    input.disabled = false;
    input.readOnly = false;
    input.value = '';
    input.placeholder = q.placeholder;
    input.inputMode = q.type.kind ? 'text' : 'numeric';
    $('answerBtn').disabled = false;
    $('answerBtn').textContent = 'Answer';
    $('slowBtn').disabled = false;
    $('revealBtn').disabled = false;
    feedback.innerHTML = '';
    input.focus();
    sayQuestion();
  }

  function replay(rate) {
    if (!q) return;
    if (q.done) clearTimeout(advanceTimer);
    sayQuestion(rate);
    input.focus();
  }

  function restartAnimation(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function submit() {
    if (!q || q.done) { nextQuestion(); return; }
    const value = input.value.trim();
    if (!value) { input.focus(); return; }
    if (q.check(value)) { complete(true); return; }

    q.wrong++;
    session.streak = 0;
    renderStats();
    card.classList.remove('is-good');
    card.classList.add('is-bad');
    restartAnimation(input, 'shake');
    feedback.innerHTML = '<div class="fb fb-bad">Not <span class="jp"></span>. Try again, or ' + (isTouch ? 'tap Reveal' : 'press <kbd>Q</kbd> to reveal') + '.</div>';
    feedback.querySelector('.jp').textContent = value;
    input.select();
    if (settings.replayOnWrong) {
      const asked = q;
      setTimeout(() => { if (q === asked && !q.done) sayQuestion(); }, 250);
    }
  }

  function reveal() {
    if (!q || q.done) return;
    complete(false);
    sayQuestion();
  }

  function complete(correct) {
    const firstTry = correct && q.wrong === 0;
    q.done = true;
    session.done++;
    if (correct) session.correct++;
    if (firstTry) {
      session.firstTry++;
      session.streak++;
      if (session.streak > progress.best) progress.best = session.streak;
    } else {
      session.streak = 0;
    }
    const t = progress.types[q.type.id] || (progress.types[q.type.id] = { seen: 0, first: 0 });
    t.seen++;
    if (firstTry) t.first++;
    saveProgress();
    renderStats(firstTry);
    renderProgress();

    card.classList.toggle('is-good', correct);
    card.classList.remove('is-bad');
    input.readOnly = true;
    $('answerBtn').textContent = 'Next';
    $('revealBtn').disabled = true;

    const autoNext = correct && settings.autoNext;
    const head = correct ? (firstTry ? '✓ Correct!' : '✓ Correct') : 'The answer was';
    feedback.innerHTML = `
      <div class="fb ${correct ? 'fb-good' : 'fb-reveal'}">
        <div class="fb-head">${esc(head)}</div>
        <div class="fb-main">
          <span class="fb-display">${esc(q.display)}</span>
          ${q.kanji && q.kanji !== q.display ? `<span class="fb-kanji">${esc(q.kanji)}</span>` : ''}
        </div>
        <div class="fb-kana">${esc(q.kana)}</div>
        <div class="fb-romaji">${esc(q.romaji)}${q.extra ? ' · ' + esc(q.extra) : ''}</div>
        <div class="fb-note"><span class="jp">${esc(q.type.jp)}</span> · ${esc(q.type.desc)}</div>
        ${questionVoice() ? `<div class="fb-voice">Voice: ${esc(questionVoice().name)}</div>` : ''}
        <div class="fb-next">${autoNext ? 'Next one coming up… (<kbd>R</kbd> to listen again and stay)' : 'Press <kbd>Enter</kbd> for the next one'}</div>
      </div>`;
    if (autoNext) advanceTimer = setTimeout(nextQuestion, 1800);
  }

  function renderStats(bumpStreak) {
    $('statStreak').textContent = session.streak;
    $('statBest').textContent = progress.best;
    $('statCorrect').textContent = session.correct;
    $('statAccuracy').textContent = session.done ? Math.round((100 * session.firstTry) / session.done) + '%' : '–';
    if (bumpStreak) restartAnimation($('statStreak').parentElement, 'bump');
  }

  function renderProgress() {
    const rows = JP.TYPES
      .filter((t) => progress.types[t.id] && progress.types[t.id].seen)
      .map((t) => { const p = progress.types[t.id]; return { t, seen: p.seen, pct: Math.round((100 * p.first) / p.seen) }; })
      .sort((a, b) => a.pct - b.pct || b.seen - a.seen);
    $('progressBody').innerHTML = rows.length
      ? `<table><thead><tr><th>Type</th><th class="num">Seen</th><th class="num">First try</th></tr></thead><tbody>${rows.map((r) => `
          <tr><td><span class="jp">${esc(r.t.jp)}</span> ${esc(r.t.label)}</td><td class="num">${r.seen}</td>
          <td class="num">${r.pct}%<span class="bar"><span style="width:${r.pct}%"></span></span></td></tr>`).join('')}</tbody></table>`
      : '<p class="hint">Nothing yet. Answer a few questions and your weakest types will show up at the top.</p>';
  }

  // ---------------------------------------------------------------------------
  // Settings panel
  // ---------------------------------------------------------------------------

  function renderTypes() {
    $('typeGroups').innerHTML = JP.GROUPS.map((g) => {
      const types = JP.TYPES.filter((t) => t.group === g.id);
      const allOn = types.every((t) => settings.types.includes(t.id));
      return `
        <div class="type-group">
          <div class="type-group-head"><span>${esc(g.label)}</span>
            <button type="button" class="link-btn" data-group="${g.id}">${allOn ? 'none' : 'all'}</button></div>
          <div class="chips">${types.map((t) => `
            <button type="button" class="chip" data-type="${t.id}" aria-pressed="${settings.types.includes(t.id)}" title="${esc(t.desc)}">
              <span class="chip-jp">${esc(t.jp)}</span><span class="chip-en">${esc(t.label)}</span>
            </button>`).join('')}
          </div>
        </div>`;
    }).join('');
  }

  $('typeGroups').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    const groupBtn = e.target.closest('[data-group]');
    if (chip) {
      const id = chip.dataset.type;
      const i = settings.types.indexOf(id);
      if (i < 0) settings.types.push(id);
      else if (settings.types.length > 1) settings.types.splice(i, 1);
    } else if (groupBtn) {
      const ids = JP.TYPES.filter((t) => t.group === groupBtn.dataset.group).map((t) => t.id);
      if (ids.every((id) => settings.types.includes(id))) {
        const rest = settings.types.filter((id) => !ids.includes(id));
        settings.types = rest.length ? rest : [ids[0]];
      } else {
        settings.types = [...new Set([...settings.types, ...ids])];
      }
    } else {
      return;
    }
    saveSettings();
    renderTypes();
  });

  function shortNumber(n) {
    if (n >= 1e12) return n / 1e12 + '兆';
    if (n >= 1e8) return n / 1e8 + '億';
    if (n >= 1e6) return n / 1e4 + '万';
    return n.toLocaleString('en-US');
  }

  function bindRange(minKey, maxKey, lo, hi, presetsId, presets) {
    const minEl = $(minKey), maxEl = $(maxKey), presetsEl = $(presetsId);
    presetsEl.innerHTML = presets.map(([a, b]) =>
      `<button type="button" class="preset" data-min="${a}" data-max="${b}">${a}–${esc(shortNumber(b))}</button>`).join('');

    const show = () => {
      minEl.value = settings[minKey].toLocaleString('en-US');
      maxEl.value = settings[maxKey].toLocaleString('en-US');
      presetsEl.querySelectorAll('.preset').forEach((b) =>
        b.classList.toggle('active', +b.dataset.min === settings[minKey] && +b.dataset.max === settings[maxKey]));
    };
    const commit = () => {
      let a = JP.parseNumber(minEl.value), b = JP.parseNumber(maxEl.value);
      if (a == null) a = settings[minKey];
      if (b == null) b = settings[maxKey];
      a = Math.min(hi, Math.max(lo, a));
      b = Math.min(hi, Math.max(lo, b));
      if (a > b) [a, b] = [b, a];
      settings[minKey] = a;
      settings[maxKey] = b;
      saveSettings();
      show();
    };
    minEl.addEventListener('change', commit);
    maxEl.addEventListener('change', commit);
    presetsEl.addEventListener('click', (e) => {
      const b = e.target.closest('.preset');
      if (!b) return;
      settings[minKey] = +b.dataset.min;
      settings[maxKey] = +b.dataset.max;
      saveSettings();
      show();
    });
    show();
  }

  function bindSettings() {
    renderTypes();
    bindRange('numMin', 'numMax', 0, JP.MAX_NUMBER, 'numPresets', [[0, 10], [0, 100], [0, 1000], [0, 10000], [0, 1e6], [0, 1e8], [0, 1e12]]);
    bindRange('ctrMin', 'ctrMax', 1, JP.COUNTER_MAX, 'ctrPresets', [[1, 10], [1, 20], [1, 100], [1, 1000]]);

    $('voiceSelect').addEventListener('change', (e) => {
      settings.voice = e.target.value;
      saveSettings();
      speak('いち、に、さん');
    });

    const rateInput = $('rateInput');
    const showRate = () => { $('rateValue').textContent = Number(settings.rate).toFixed(2) + '×'; };
    rateInput.value = settings.rate;
    showRate();
    rateInput.addEventListener('input', () => { settings.rate = +rateInput.value; showRate(); saveSettings(); });
    $('testVoiceBtn').addEventListener('click', () => speak('さんびゃくろくじゅうごえん'));

    [['optAutoNext', 'autoNext'], ['optShowType', 'showType'], ['optReplayWrong', 'replayOnWrong']].forEach(([id, key]) => {
      const el = $(id);
      el.checked = !!settings[key];
      el.addEventListener('change', () => {
        settings[key] = el.checked;
        saveSettings();
        if (key === 'showType' && q && !q.done) updatePrompt();
      });
    });

    $('resetStatsBtn').addEventListener('click', () => {
      if (!confirm('Reset your best streak and progress by type?')) return;
      progress = { best: 0, types: {} };
      Object.assign(session, { streak: 0, done: 0, firstTry: 0, correct: 0 });
      saveProgress();
      renderStats();
      renderProgress();
    });
  }

  // ---------------------------------------------------------------------------
  // Reference
  // ---------------------------------------------------------------------------

  let referenceRendered = false;

  function renderReference() {
    referenceRendered = true;
    $('refGroups').innerHTML = JP.GROUPS.map((g) => {
      const cards = JP.TYPES.filter((t) => t.group === g.id).map((t) => {
        const rows = JP.referenceItems(t).map((it) => {
          const sub = t.id === 'number' ? it.kanji : it.extra;
          return `
            <tr class="${it.irregular ? 'irregular' : ''}" data-speech="${esc(it.speech)}">
              <td>${esc(it.display)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</td>
              <td><span class="kana">${esc(it.kana)}</span>${it.note ? ` <span class="note">(${esc(it.note)})</span>` : ''}<span class="romaji">${esc(it.romaji)}</span></td>
            </tr>`;
        }).join('');
        return `
          <div class="card ref-card" id="ref-${t.id}">
            <div class="ref-head"><span class="jp">${esc(t.jp)}</span><span class="name">${esc(t.label)}</span></div>
            <p class="ref-desc">${esc(t.desc)}</p>
            <table class="ref-table"><tbody>${rows}</tbody></table>
            ${t.ask ? `<p class="ref-ask">Question word: <span class="jp">${esc(t.ask)}</span></p>` : ''}
          </div>`;
      }).join('');
      return `<section class="ref-group"><h3>${esc(g.label)}</h3><div class="ref-grid">${cards}</div></section>`;
    }).join('');
    $('refNav').innerHTML = JP.TYPES.map((t) =>
      `<button type="button" data-target="ref-${t.id}" title="${esc(t.label)}">${esc(t.jp)}</button>`).join('');
  }

  $('refNav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-target]');
    if (b) $(b.dataset.target).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('refGroups').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-speech]');
    if (!row) return;
    document.querySelectorAll('.ref-table tr.playing').forEach((r) => r.classList.remove('playing'));
    row.classList.add('playing');
    speak(row.dataset.speech, null, () => row.classList.remove('playing'));
  });

  // ---------------------------------------------------------------------------
  // Views, keyboard, startup
  // ---------------------------------------------------------------------------

  function showView() {
    currentView = location.hash === '#reference' ? 'reference' : 'practice';
    $('view-practice').hidden = currentView !== 'practice';
    $('view-reference').hidden = currentView !== 'reference';
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === currentView));
    if (currentView === 'reference' && !referenceRendered) renderReference();
    if (currentView === 'practice' && q) input.focus();
  }

  $('playBtn').addEventListener('click', () => (q ? replay() : nextQuestion()));
  $('slowBtn').addEventListener('click', () => replay(slowRate()));
  $('revealBtn').addEventListener('click', reveal);
  $('answerForm').addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  document.addEventListener('keydown', (e) => {
    if (currentView !== 'practice' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const target = e.target;
    const inAnswer = target === input;
    if (!inAnswer && target.closest && target.closest('input, select, textarea')) return; // typing in settings
    const key = e.key.toLowerCase();
    if (q && (key === 'r' || key === 's' || key === 'q')) {
      e.preventDefault();
      if (key === 'r') replay();
      else if (key === 's') replay(slowRate());
      else reveal();
    } else if (key === 'enter' && !inAnswer && !(target.closest && target.closest('button, a, summary'))) {
      e.preventDefault();
      submit();
    }
  });

  window.addEventListener('hashchange', showView);

  bindSettings();
  renderStats();
  renderProgress();
  showView();
  renderVoiceSelect();
  if (synth) {
    loadVoices();
    synth.addEventListener('voiceschanged', loadVoices);
  }
  setTimeout(() => { voicesChecked = true; renderVoiceSelect(); updateVoiceNotice(); }, 2500);
  updateVoiceNotice();
  $('playBtn').focus();

  // Offline copy + home-screen install. Service workers only run over http(s), not file://.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered:', err));
  }
})();
