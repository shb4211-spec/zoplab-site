(function () {
  'use strict';

  var reader = document.getElementById('reader');
  if (!reader) return;

  var scroller = document.getElementById('reader-scroll');
  var article = document.getElementById('reader-article');
  var mini = document.getElementById('reader-mini');
  var backBtn = document.getElementById('reader-back');
  var fontDown = document.getElementById('font-down');
  var fontUp = document.getElementById('font-up');
  var themeBtn = document.getElementById('theme-btn');
  var playBtn = document.getElementById('tts-play');
  var stopBtn = document.getElementById('tts-stop');
  var rateBtn = document.getElementById('tts-rate');
  var ttsMsg = document.getElementById('tts-msg');
  var pctEl = document.getElementById('read-pct');
  var progress = document.getElementById('read-progress');
  var progressBar = document.getElementById('read-progress-bar');

  var POS_KEY = 'zoplab-read-pos-';
  var FONT_KEY = 'zoplab-read-font';
  var THEME_KEY = 'zoplab-read-theme';
  var RATE_KEY = 'zoplab-read-rate';
  var THEME_LABEL = { light: '밝게', sepia: '세피아', dark: '어둡게' };
  var THEME_COLOR = { light: '#fbf8f1', sepia: '#f4ead6', dark: '#1c221e' };
  var RATES = [0.8, 1, 1.2, 1.5];
  /* Short pieces stay under Safari's roughly 15 second speech cutoff. */
  var CHUNK = 42;

  var theme = 'light';
  var fontSize = 19;
  var rate = 1;
  var openVol = 0;
  var loadToken = 0;
  var bookCache = {};
  var ready = false;
  var paraEls = [];
  var paraTexts = [];
  var state = 'idle';
  var token = 0;
  var queue = [];
  var queueIndex = 0;
  var fastStreak = 0;
  var highlighted = null;
  var lastHighlighted = -1;
  var saveTimer = 0;
  var keepAlive = 0;
  var currentUtterance = null;

  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function normalizeFont(n) {
    n = parseInt(n, 10);
    if (!n) return 19;
    if (n < 15) return 15;
    if (n > 25) return 25;
    if (n % 2 === 0) n += 1;
    if (n > 25) return 25;
    return n;
  }

  function normalizeRate(n) {
    var i, best = 1, bestDiff = 99, diff;
    n = parseFloat(n);
    if (!n) return 1;
    for (i = 0; i < RATES.length; i++) {
      diff = Math.abs(RATES[i] - n);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = RATES[i];
      }
    }
    return bestDiff < 0.11 ? best : 1;
  }

  function rateLabel(value) {
    return (Math.round(value * 10) / 10).toFixed(1) + 'x';
  }

  function setMetaTheme(color) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
  }

  function setTheme(name) {
    if (name !== 'light' && name !== 'sepia' && name !== 'dark') name = 'light';
    theme = name;
    reader.setAttribute('data-theme', theme);
    themeBtn.textContent = THEME_LABEL[theme];
    themeBtn.setAttribute('aria-label', '배경, 지금 ' + THEME_LABEL[theme]);
    storeSet(THEME_KEY, theme);
    if (!reader.hidden) setMetaTheme(THEME_COLOR[theme]);
  }

  function setFont(size) {
    var keep = null;
    size = normalizeFont(size);
    if (!reader.hidden && paraEls.length) keep = visiblePara();
    fontSize = size;
    reader.style.setProperty('--read-size', size + 'px');
    fontDown.disabled = size <= 15;
    fontUp.disabled = size >= 25;
    storeSet(FONT_KEY, String(size));
    if (keep === null) return;
    requestAnimationFrame(function () {
      var el = paraEls[keep];
      if (!el) return;
      scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
      updateProgress();
      savePos();
    });
  }

  function setRate(value) {
    rate = normalizeRate(value);
    rateBtn.textContent = rateLabel(rate);
    rateBtn.setAttribute('aria-label', '읽기 속도 ' + rateLabel(rate).replace('x', '배'));
    storeSet(RATE_KEY, String(rate));
  }

  function showMsg(text) {
    ttsMsg.hidden = false;
    ttsMsg.textContent = text;
  }
  function hideMsg() {
    ttsMsg.hidden = true;
    ttsMsg.textContent = '';
  }

  function updateButtons() {
    if (state === 'playing') playBtn.textContent = '일시정지';
    else if (state === 'paused') playBtn.textContent = '이어서';
    else playBtn.textContent = '듣기';
    playBtn.setAttribute('aria-pressed', state === 'playing' ? 'true' : 'false');
    stopBtn.hidden = state === 'idle';
  }

  function updateProgress() {
    var max = scroller.scrollHeight - scroller.clientHeight;
    var ratio = max > 0 ? scroller.scrollTop / max : 0;
    var pct;
    if (ratio < 0) ratio = 0;
    if (ratio > 1) ratio = 1;
    pct = Math.round(ratio * 100);
    progressBar.style.width = pct + '%';
    pctEl.textContent = pct + '%';
    progress.setAttribute('aria-valuenow', String(pct));
    return ratio;
  }

  function visiblePara() {
    var edge, i, rect;
    if (!paraEls.length) return 0;
    edge = scroller.getBoundingClientRect().top + 16;
    for (i = 0; i < paraEls.length; i++) {
      rect = paraEls[i].getBoundingClientRect();
      if (rect.bottom > edge) return i;
    }
    return paraEls.length - 1;
  }

  function savePos() {
    var ratio, payload;
    if (!ready || !openVol || reader.hidden) return;
    ratio = updateProgress();
    payload = JSON.stringify({
      i: paraEls.length ? visiblePara() : 0,
      ratio: ratio
    });
    storeSet(POS_KEY + openVol, payload);
  }

  function paintShelf() {
    var nodes = document.querySelectorAll('.shelf-card .pct');
    var n, vol, raw, data;
    for (n = 0; n < nodes.length; n++) {
      vol = nodes[n].getAttribute('data-pct');
      raw = storeGet(POS_KEY + vol);
      data = null;
      if (raw) {
        try { data = JSON.parse(raw); } catch (e) { data = null; }
      }
      if (!data || typeof data.ratio !== 'number' || data.ratio < 0.015) {
        nodes[n].hidden = true;
        nodes[n].textContent = '';
        continue;
      }
      nodes[n].hidden = false;
      nodes[n].textContent = data.ratio >= 0.98 ? '끝까지 읽음' : Math.round(data.ratio * 100) + '% 읽음';
    }
  }

  function restorePos(vol) {
    var raw = storeGet(POS_KEY + vol);
    var data = null;
    ready = false;
    if (raw) {
      try { data = JSON.parse(raw); } catch (e) { data = null; }
    }
    requestAnimationFrame(function () {
      var el;
      if (openVol !== vol) return;
      if (!data || typeof data.ratio !== 'number' || data.ratio < 0.015 || !paraEls.length) {
        scroller.scrollTop = 0;
      } else if (data.ratio >= 0.985) {
        scroller.scrollTop = scroller.scrollHeight;
      } else if (paraEls[data.i]) {
        el = paraEls[data.i];
        scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
      }
      ready = true;
      updateProgress();
    });
  }

  function isLine(text) {
    if (!text || text.length > 42) return false;
    if (text.indexOf('\n') !== -1) return false;
    return !/[.!?…。]/.test(text);
  }

  function setMessage(text) {
    paraEls = [];
    paraTexts = [];
    article.textContent = '';
    var p = document.createElement('p');
    p.className = 'reader-status';
    p.textContent = text;
    article.appendChild(p);
  }

  function appendEnd() {
    var wrap = document.createElement('div');
    var note = document.createElement('p');
    var actions = document.createElement('div');
    var books = document.createElement('a');
    var wadiz = document.createElement('a');
    wrap.className = 'preview-end';
    wrap.id = 'preview-end';
    note.textContent = '미리보기는 여기까지예요';
    actions.className = 'end-actions';
    books.className = 'end-btn';
    books.href = 'https://zoplab.co.kr/books/';
    books.textContent = '「잡랩」';
    wadiz.className = 'end-btn line';
    wadiz.href = 'https://www.wadiz.io/web/campaign/detail/431394';
    wadiz.target = '_blank';
    wadiz.rel = 'noopener';
    wadiz.textContent = '와디즈에서 보기';
    actions.appendChild(books);
    actions.appendChild(wadiz);
    wrap.appendChild(note);
    wrap.appendChild(actions);
    article.appendChild(wrap);
  }

  function renderBook(data, vol) {
    var sections = data && Array.isArray(data.sections) ? data.sections : [];
    var labelVol = data && data.vol ? data.vol : vol;
    var head, kicker, title, by, s, sec, paras, p, i, el;
    if (!sections.length) {
      setMessage('미리보기를 불러오지 못했어요.');
      return false;
    }
    paraEls = [];
    paraTexts = [];
    article.textContent = '';
    head = document.createElement('header');
    head.className = 'doc-head';
    kicker = document.createElement('p');
    kicker.className = 'kicker';
    kicker.textContent = '인생여권 ' + labelVol + '권';
    title = document.createElement('h2');
    title.textContent = data.title || '';
    by = document.createElement('p');
    by.className = 'doc-by';
    by.textContent = data.author || '';
    head.appendChild(kicker);
    head.appendChild(title);
    head.appendChild(by);
    article.appendChild(head);
    mini.textContent = labelVol + '권 ' + (data.title || '');

    for (s = 0; s < sections.length; s++) {
      sec = sections[s] || {};
      if (sec.heading) {
        el = document.createElement('h3');
        el.textContent = sec.heading;
        article.appendChild(el);
      }
      paras = Array.isArray(sec.paragraphs) ? sec.paragraphs : [];
      for (i = 0; i < paras.length; i++) {
        if (!paras[i]) continue;
        p = document.createElement('p');
        p.textContent = paras[i];
        p.setAttribute('data-i', String(paraEls.length));
        if (isLine(paras[i])) p.className = 'line';
        article.appendChild(p);
        paraEls.push(p);
        paraTexts.push(paras[i]);
      }
    }
    if (!paraEls.length) {
      setMessage('미리보기를 불러오지 못했어요.');
      return false;
    }
    appendEnd();
    return true;
  }

  function setBehind(inert) {
    var nodes = [
      document.querySelector('header.top'),
      document.querySelector('main'),
      document.querySelector('nav.tabbar'),
      document.getElementById('offline')
    ];
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i]) nodes[i].inert = inert;
    }
  }

  function showCached(vol) {
    if (!bookCache[vol]) return false;
    if (!renderBook(bookCache[vol], vol)) {
      delete bookCache[vol];
      ready = false;
      return false;
    }
    restorePos(vol);
    return true;
  }

  function openBook(vol) {
    vol = Number(vol);
    if (vol < 1 || vol > 6) {
      closeReader();
      if ((location.hash || '') !== '#library') location.replace('#library');
      return;
    }
    var already = openVol === vol && paraEls.length > 0;
    var my;
    reader.hidden = false;
    document.body.classList.add('reading');
    setBehind(true);
    setMetaTheme(THEME_COLOR[theme]);
    if (already) return;
    haltSpeech();
    ready = false;
    openVol = vol;
    if (showCached(vol)) {
      loadToken += 1;
      return;
    }
    my = ++loadToken;
    mini.textContent = vol + '권';
    setMessage('불러오는 중');
    scroller.scrollTop = 0;
    updateProgress();
    fetch('/app/reader/data/vol' + vol + '.json').then(function (res) {
      if (!res.ok) throw new Error('status');
      return res.json();
    }).then(function (data) {
      bookCache[vol] = data;
      if (my !== loadToken || openVol !== vol || reader.hidden) return;
      if (!renderBook(data, vol)) {
        delete bookCache[vol];
        ready = false;
        return;
      }
      restorePos(vol);
    }).catch(function () {
      if (my !== loadToken || openVol !== vol || reader.hidden) return;
      setMessage('미리보기를 불러오지 못했어요.');
      ready = false;
    });
  }

  function closeReader() {
    if (reader.hidden) return;
    savePos();
    haltSpeech();
    reader.hidden = true;
    document.body.classList.remove('reading');
    setBehind(false);
    setMetaTheme('#1f2a24');
    paintShelf();
  }

  function clearHighlight() {
    if (highlighted) highlighted.classList.remove('is-reading');
    highlighted = null;
    lastHighlighted = -1;
  }

  function highlight(index) {
    var el = paraEls[index];
    var sr, er, behavior;
    if (!el) return;
    if (highlighted && highlighted !== el) highlighted.classList.remove('is-reading');
    highlighted = el;
    el.classList.add('is-reading');
    if (index === lastHighlighted) return;
    lastHighlighted = index;
    sr = scroller.getBoundingClientRect();
    er = el.getBoundingClientRect();
    if (er.top >= sr.top + 8 && er.bottom <= sr.bottom - 8) return;
    behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    scroller.scrollTo({
      top: scroller.scrollTop + (er.top - sr.top) - 18,
      behavior: behavior
    });
  }

  function lastBreak(windowText) {
    var best = -1;
    var i, ch, space, comma;
    for (i = 0; i < windowText.length; i++) {
      ch = windowText.charAt(i);
      if (ch === '.' || ch === '!' || ch === '?' || ch === '…' || ch === '。') {
        if (i >= 7) best = i + 1;
      }
    }
    if (best >= 8) return best;
    space = windowText.lastIndexOf(' ');
    comma = Math.max(windowText.lastIndexOf(','), windowText.lastIndexOf('，'), windowText.lastIndexOf('、'));
    best = Math.max(space, comma);
    if (best >= 8) return best + 1;
    return -1;
  }

  function chunkLine(text) {
    var rest = String(text || '').replace(/[ \t]+/g, ' ').trim();
    var out = [];
    var cut, piece;
    if (!rest) return out;
    while (rest.length > CHUNK) {
      cut = lastBreak(rest.slice(0, CHUNK));
      if (cut < 8) cut = CHUNK;
      piece = rest.slice(0, cut).trim();
      if (piece) out.push(piece);
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
    return out;
  }

  function chunkText(text) {
    var lines = String(text || '').split('\n');
    var out = [];
    var i, parts, j;
    for (i = 0; i < lines.length; i++) {
      parts = chunkLine(lines[i]);
      for (j = 0; j < parts.length; j++) out.push(parts[j]);
    }
    return out;
  }

  function buildQueue(startPara) {
    var q = [];
    var i, parts, j;
    for (i = startPara; i < paraTexts.length; i++) {
      parts = chunkText(paraTexts[i]);
      for (j = 0; j < parts.length; j++) q.push({ para: i, text: parts[j] });
    }
    return q;
  }

  function pickKoreanVoice() {
    var list = [];
    var best = null;
    var bestScore = -1;
    var i, voice, lang, name, score;
    if (!window.speechSynthesis) return { voice: null, listed: 0 };
    try { list = speechSynthesis.getVoices() || []; } catch (e) { list = []; }
    for (i = 0; i < list.length; i++) {
      voice = list[i];
      lang = String(voice.lang || '').toLowerCase().replace('_', '-');
      name = String(voice.name || '');
      score = 0;
      if (lang === 'ko-kr') score = 5;
      else if (lang.indexOf('ko') === 0) score = 4;
      else if (/korean/.test(name.toLowerCase()) || name.indexOf('한국') !== -1) score = 3;
      else continue;
      if (/yuna|sora|유나/i.test(name)) score += 2;
      if (voice.localService) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = voice;
      }
    }
    return { voice: best, listed: list.length };
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function ensureKeepAlive() {
    if (keepAlive || !isIOS()) return;
    keepAlive = setInterval(function () {
      if (state !== 'playing' || !window.speechSynthesis) return;
      if (!speechSynthesis.speaking) return;
      try {
        speechSynthesis.pause();
        speechSynthesis.resume();
      } catch (e) {}
    }, 10000);
  }

  function stopKeepAlive() {
    if (!keepAlive) return;
    clearInterval(keepAlive);
    keepAlive = 0;
  }

  function canSpeak() {
    var found;
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      showMsg('이 브라우저에서는 읽어주기를 쓸 수 없어요. 글은 그대로 읽을 수 있어요.');
      return false;
    }
    found = pickKoreanVoice();
    if (found.listed && !found.voice) {
      showMsg('이 브라우저에는 한국어 목소리가 없어요. 글은 그대로 읽을 수 있어요.');
      return false;
    }
    return true;
  }

  function speakAt(index, my) {
    var item, utterance, found, settled, startedAt, watch;
    if (my !== token || state !== 'playing') return;
    if (index >= queue.length) {
      state = 'idle';
      queue = [];
      queueIndex = 0;
      stopKeepAlive();
      clearHighlight();
      updateButtons();
      scroller.scrollTop = scroller.scrollHeight;
      updateProgress();
      savePos();
      return;
    }
    queueIndex = index;
    item = queue[index];
    highlight(item.para);
    utterance = new SpeechSynthesisUtterance(item.text);
    currentUtterance = utterance;
    utterance.lang = 'ko-KR';
    found = pickKoreanVoice();
    if (found.voice) utterance.voice = found.voice;
    utterance.rate = rate;
    utterance.pitch = 1;
    settled = false;
    startedAt = Date.now();
    function finish(advance) {
      if (settled || my !== token) return;
      settled = true;
      clearTimeout(watch);
      if (!advance || state !== 'playing') return;
      if (Date.now() - startedAt < 80) {
        fastStreak += 1;
        if (fastStreak >= 2) {
          state = 'paused';
          stopKeepAlive();
          updateButtons();
          showMsg('이 브라우저에는 한국어 목소리가 없어요. 글은 그대로 읽을 수 있어요.');
          return;
        }
      } else {
        fastStreak = 0;
      }
      speakAt(index + 1, my);
    }
    utterance.onend = function () { finish(true); };
    utterance.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === 'canceled' || err === 'interrupted' || err === 'aborted') return;
      if (settled || my !== token) return;
      settled = true;
      clearTimeout(watch);
      state = 'paused';
      stopKeepAlive();
      updateButtons();
      showMsg('이 브라우저에는 한국어 목소리가 없어요. 글은 그대로 읽을 수 있어요.');
    };
    watch = setTimeout(function () {
      if (settled || my !== token || state !== 'playing') return;
      try { speechSynthesis.cancel(); } catch (e) {}
      finish(true);
    }, 18000);
    speechSynthesis.speak(utterance);
  }

  function startFrom(paraIndex) {
    queue = buildQueue(paraIndex);
    queueIndex = 0;
    if (!queue.length) return;
    hideMsg();
    state = 'playing';
    token += 1;
    fastStreak = 0;
    try { speechSynthesis.cancel(); } catch (e) {}
    updateButtons();
    ensureKeepAlive();
    speakAt(0, token);
  }

  function haltSpeech() {
    state = 'idle';
    token += 1;
    queue = [];
    queueIndex = 0;
    fastStreak = 0;
    currentUtterance = null;
    stopKeepAlive();
    if (window.speechSynthesis) {
      try { speechSynthesis.cancel(); } catch (e) {}
    }
    clearHighlight();
    updateButtons();
  }

  function route() {
    var hash = location.hash || '';
    var match = /^#read-([1-7])$/.exec(hash);
    if (match) {
      var vol = Number(match[1]);
      if (vol >= 1 && vol <= 6) openBook(vol);
      else {
        closeReader();
        if (hash !== '#library') location.replace('#library');
      }
    } else closeReader();
    paintShelf();
  }

  backBtn.addEventListener('click', function () {
    location.hash = '#library';
  });
  fontDown.addEventListener('click', function () { setFont(fontSize - 2); });
  fontUp.addEventListener('click', function () { setFont(fontSize + 2); });
  themeBtn.addEventListener('click', function () {
    var order = ['light', 'sepia', 'dark'];
    var i = order.indexOf(theme);
    setTheme(order[(i + 1) % order.length]);
  });
  rateBtn.addEventListener('click', function () {
    var i, next;
    for (i = 0; i < RATES.length; i++) {
      if (Math.abs(RATES[i] - rate) < 0.05) break;
    }
    next = RATES[(i + 1) % RATES.length];
    setRate(next);
    if (state === 'playing') {
      token += 1;
      try { speechSynthesis.cancel(); } catch (e) {}
      speakAt(queueIndex, token);
    }
  });
  playBtn.addEventListener('click', function () {
    if (!paraEls.length) return;
    if (state === 'playing') {
      state = 'paused';
      token += 1;
      if (window.speechSynthesis) {
        try { speechSynthesis.cancel(); } catch (e) {}
      }
      updateButtons();
      return;
    }
    if (!canSpeak()) return;
    hideMsg();
    if (state === 'paused' && queue.length) {
      state = 'playing';
      token += 1;
      fastStreak = 0;
      updateButtons();
      ensureKeepAlive();
      speakAt(queueIndex, token);
      return;
    }
    startFrom(visiblePara());
  });
  stopBtn.addEventListener('click', function () {
    haltSpeech();
    hideMsg();
  });

  scroller.addEventListener('scroll', function () {
    updateProgress();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(savePos, 180);
  }, { passive: true });

  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', function () {
    savePos();
    if (state !== 'idle') haltSpeech();
  });
  if (window.speechSynthesis) {
    try { speechSynthesis.getVoices(); } catch (e) {}
    speechSynthesis.addEventListener('voiceschanged', function () {});
  }

  setTheme(storeGet(THEME_KEY) || 'light');
  setFont(normalizeFont(storeGet(FONT_KEY) || 19));
  setRate(normalizeRate(storeGet(RATE_KEY) || 1));
  updateButtons();
  route();
})();
