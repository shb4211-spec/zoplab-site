(function () {
  var D = PassportData;
  var KEY = "zopPassportTravel.v1";
  var root = document.getElementById("game");
  var state = load();
  var prev = "";

  function blank() {
    return {
      screen: "start",
      q: 0,
      picks: [],
      first: null,
      tie: false,
      step: 0,
      chosen: null,
      quiz: 0,
      locked: false,
      wrong: false,
      returnTo: "start",
      fresh: false,
      arm: false,
      play: "scene"
    };
  }

  function load() {
    var b = blank();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return b;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return b;
      Object.keys(b).forEach(function (k) {
        if (s[k] !== undefined) b[k] = s[k];
      });
    } catch (e) {}
    if (b.first && (b.first < 1 || b.first > 7)) b.first = null;
    if (b.step < 0) b.step = 0;
    if (b.step > 7) b.step = 7;
    return b;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function country() {
    if (!state.first || state.step >= 7) return null;
    return D.byId(D.orderOf(state.first)[state.step]);
  }

  function got(id) {
    if (!state.first) return false;
    var o = D.orderOf(state.first);
    return o.indexOf(id) !== -1 && o.indexOf(id) < state.step;
  }

  function hasQuiz(c) {
    return !!(c && c.quiz && c.quiz.length);
  }

  function hasChoices(c) {
    return !!(c && c.choices && c.choices.length);
  }

  function stamp(id, lg) {
    var c = D.byId(id);
    var ink = c.ink;
    var word = c.mark || "—";
    var shape = "";
    if (c.shape === "oval") {
      shape = '<ellipse class="ink" cx="60" cy="60" rx="46" ry="38" stroke-width="3"/>';
    } else if (c.shape === "stairs") {
      shape = '<rect class="ink" x="16" y="16" width="88" height="88" rx="4" stroke-width="3"/>' +
        '<path class="ink" d="M28 86 h16 v-16 h16 v-16 h16 v-16 h16" stroke-width="2"/>';
    } else if (c.shape === "bowl") {
      shape = '<circle class="ink" cx="60" cy="60" r="46" stroke-width="3"/>' +
        '<path class="ink" d="M40 70 h40 M44 70 v8 h32 v-8 M60 34 v16" stroke-width="2"/>';
    } else if (c.shape === "lines") {
      shape = '<rect class="ink" x="18" y="18" width="84" height="84" rx="6" stroke-width="3"/>' +
        '<path class="ink" d="M32 48 h56 M32 60 h56 M32 72 h40" stroke-width="2"/>';
    } else if (c.shape === "wave") {
      shape = '<circle class="ink" cx="60" cy="60" r="46" stroke-width="3"/>' +
        '<path class="ink" d="M24 62 q12 -12 24 0 t24 0 M24 76 q12 -12 24 0 t24 0" stroke-width="2"/>';
    } else if (c.shape === "empty") {
      shape = '<circle class="ink" cx="60" cy="60" r="46" stroke-width="3" stroke-dasharray="4 3"/>';
      word = "빈칸";
    } else {
      shape = '<circle class="ink" cx="60" cy="60" r="46" stroke-width="3"/>' +
        '<path class="ink" d="M22 58 c10 -16 18 -16 26 0 M38 46 c8 -12 14 -12 20 0" stroke-width="2"/>';
    }
    var sub = '<text x="60" y="40" text-anchor="middle" font-size="13">' + c.vol + "</text>";
    var mainY = c.shape === "lines" ? 36 : 78;
    var mainSize = word.length > 3 ? 18 : 26;
    return '<svg class="stamp' + (lg ? " lg" : "") + '" viewBox="0 0 120 120" style="--inkc:' + ink + ';--tilt:' + c.tilt + 'deg" aria-hidden="true">' +
      shape + sub +
      '<text x="60" y="' + mainY + '" text-anchor="middle" font-size="' + mainSize + '">' + esc(word) + "</text></svg>";
  }

  function compass() {
    return '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="28" fill="none" stroke="#e7d7ad" stroke-width="2"/><path d="M40 14 L46 40 L40 66 L34 40 Z" fill="#e7d7ad"/><circle cx="40" cy="40" r="3" fill="#1c3a32"/></svg>';
  }

  function shell(inner) {
    var n = state.step;
    return '<div class="bar"><button type="button" class="brand" data-act="cover">인생여권 여행</button>' +
      '<button type="button" class="passbtn" data-act="passport">여권 <b>' + n + '/7</b></button></div>' +
      '<div class="sheet">' + inner + "</div>";
  }

  function startScreen() {
    var extra = "";
    if (state.first && state.step < 7) {
      extra = '<button type="button" class="btn main" data-act="resume">이어서 걷기</button>' +
        '<button type="button" class="btn" data-act="result">처음 나라 카드</button>';
    } else if (state.first && state.step >= 7) {
      extra = '<button type="button" class="btn main" data-act="end">여행의 끝</button>';
    } else {
      extra = '<button type="button" class="btn main" data-act="test">처음 나라 고르기</button>';
    }
    var reset = state.first
      ? '<button type="button" class="btn quiet" data-act="reset">' + (state.arm ? "한 번 더 누르면 기록이 지워집니다" : "기록 지우기") + "</button>"
      : "";
    return shell(
      '<p class="kicker">무료 · 일곱 나라의 앞부분</p>' +
      "<h1>인생여권 여행</h1>" +
      '<p class="deck">짧은 질문으로 처음 나라를 고르고, 그 나라부터 권의 순서대로 일곱 칸을 걷습니다. 1~6권 나라에는 장면 하나와 미리보기 문장으로 푸는 퀴즈가 있습니다.</p>' +
      '<div class="cover">' + compass() + "<p>여권</p><small>일곱 칸</small></div>" +
      '<div class="actions">' + extra + reset + "</div>" +
      '<p class="fine">문장은 공개된 앞부분과 책 안내에서만 가져왔습니다. 권이 끝나는 자리는 적지 않습니다. 기록은 이 기기에만 남습니다.</p>'
    );
  }

  function testScreen() {
    var item = D.questions[state.q];
    var dots = D.questions.map(function (_, i) {
      return '<i class="' + (i <= state.q ? "on" : "") + '"></i>';
    }).join("");
    var buttons = item.choices.map(function (ch, i) {
      return '<button type="button" class="choice" data-act="pick" data-i="' + i + '">' + esc(ch.t) + "</button>";
    }).join("");
    return shell(
      '<p class="kicker">질문 ' + (state.q + 1) + " / " + D.questions.length + "</p>" +
      '<div class="progress" aria-hidden="true">' + dots + "</div>" +
      "<h1>" + esc(item.ask) + "</h1>" +
      '<div class="actions">' + buttons + "</div>"
    );
  }

  function resultScreen() {
    if (!state.first) return startScreen();
    var c = D.byId(state.first);
    var tie = state.tie ? " 같은 수일 때는 나중에 고른 쪽으로 정했습니다." : "";
    return shell(
      '<p class="kicker">처음 나라</p>' +
      '<div class="cardtop"><div class="txt"><h1 class="place">' + esc(c.place) + "</h1>" +
      '<p class="vol">' + esc(c.vol) + " 「" + esc(c.book) + "」</p></div>" +
      stamp(c.id, true) + "</div>" +
      '<p class="blurb">' + esc(c.blurb) + "</p>" +
      '<p class="fine">일곱 질문 가운데 이쪽에 가장 많이 기울었습니다.' + tie + " 여행은 이 나라에서 시작해 권 순서로 이어집니다. 7권 다음에는 1권입니다.</p>" +
      '<div class="actions">' +
      '<button type="button" class="btn" data-act="save">카드 이미지 저장</button>' +
      '<button type="button" class="btn main" data-act="begin">' + (state.step > 0 ? "이어서 걷기" : "이 나라부터 걷기") + "</button>" +
      '<button type="button" class="btn quiet" data-act="retest">질문을 다시 하기</button>' +
      "</div>"
    );
  }

  function sceneScreen() {
    var c = country();
    if (!c) return state.step >= 7 ? endScreen() : startScreen();
    var choices = (c.choices || []).map(function (ch, i) {
      var on = state.chosen === i;
      return '<div class="optwrap"><button type="button" class="choice' + (on ? " on" : "") + '" data-act="choose" data-i="' + i + '"' +
        (state.chosen != null ? " disabled" : "") + ">" + esc(ch.label) + "</button>" +
        (on ? '<p class="next"><span>다음 문장</span>' + esc(ch.next) + "</p>" : "") +
        "</div>";
    }).join("");
    var next;
    if (hasChoices(c) && state.chosen == null) {
      next = '<p class="fine">하나를 고르면, 그 자리에 이어지는 문장이 다음에 나옵니다.</p>';
    } else if (hasQuiz(c)) {
      next = '<div class="actions"><button type="button" class="btn main" data-act="quiz">이 나라의 퀴즈</button></div>';
    } else {
      next = '<div class="actions"><button type="button" class="btn main" data-act="nextq">도장 찍기</button></div>';
    }
    var quote = c.quote ? '<blockquote class="line">' + esc(c.quote) + "</blockquote>" : "";
    var lead = c.lead ? '<p class="lead">' + esc(c.lead) + "</p>" : "";
    return shell(
      '<p class="kicker">나라 ' + (state.step + 1) + " / 7 · " + esc(c.vol) + "</p>" +
      "<h1>" + esc(c.place) + "</h1>" +
      '<p class="vol">「' + esc(c.book) + "」" + (c.mark ? " · 도장 " + esc(c.mark) : "") + "</p>" +
      lead + quote +
      (choices ? '<div class="actions">' + choices + "</div>" : "") + next
    );
  }

  function quizScreen() {
    var c = country();
    if (!c || !hasQuiz(c) || !c.quiz[state.quiz]) return sceneScreen();
    var item = c.quiz[state.quiz];
    var order = mix(c.id * 10 + state.quiz, item.choices.length);
    var opts = order.map(function (idx) {
      var cls = "opt";
      if (state.locked && idx === item.answer) cls += " good";
      return '<button type="button" class="' + cls + '" data-act="answer" data-i="' + idx + '"' +
        (state.locked ? " disabled" : "") + ">" + esc(item.choices[idx]) + "</button>";
    }).join("");
    var fb = "";
    if (state.locked) {
      fb = '<p class="feedback ok">맞습니다.</p><p class="src">' + esc(item.source) + "</p>" +
        '<div class="actions"><button type="button" class="btn main" data-act="nextq">' +
        (state.quiz + 1 < c.quiz.length ? "다음 문제" : "도장 찍기") + "</button></div>";
    } else if (state.wrong) {
      fb = '<p class="feedback bad">그 문장에는 그렇게 적혀 있지 않습니다.</p>';
    }
    return shell(
      '<p class="kicker">' + esc(c.place) + " · 퀴즈 " + (state.quiz + 1) + " / " + c.quiz.length + "</p>" +
      "<h1>" + esc(item.ask) + "</h1>" +
      '<p class="where">공개된 앞부분의 문장</p>' +
      '<p class="passage">' + esc(item.passage) + "</p>" +
      '<div class="actions">' + opts + "</div>" + fb
    );
  }

  function passportScreen() {
    var banner = state.fresh ? '<p class="banner">도장을 찍었습니다.' +
      (state.step === 7 ? " 일곱 칸이 모였습니다." : "") + "</p>" : "";
    var rows = D.countries.map(function (c) {
      var have = got(c.id);
      var mark = have
        ? stamp(c.id, false)
        : '<div class="empty-stamp">비어 있음</div>';
      var cap = c.mark ? c.mark : "칸은 비어 있음";
      return "<li>" + mark + "<div><span class=\"slotname\">" + esc(c.place) + "</span><small>" +
        esc(c.vol) + " · " + esc(cap) + "</small></div></li>";
    }).join("");
    var go = "";
    if (state.first && state.step >= 7) {
      go = '<button type="button" class="btn main" data-act="end">여기까지 왔습니다</button>';
    } else if (state.first && state.step < 7 && state.fresh) {
      go = '<button type="button" class="btn main" data-act="go">다음 나라</button>';
    } else if (state.returnTo && state.returnTo !== "passport" && state.returnTo !== "start") {
      go = '<button type="button" class="btn" data-act="back">돌아가기</button>';
    }
    var begun = state.first
      ? '<p class="fine">이 여행은 ' + esc(D.byId(state.first).place) + "에서 시작했습니다.</p>"
      : '<p class="fine">아직 시작한 여행이 없습니다.</p>';
    return shell(
      banner +
      '<div class="booklet"><div class="page"><p class="kicker">여권</p><h1>모아 둔 도장</h1>' +
      begun + '<ol class="slots">' + rows + "</ol></div></div>" +
      '<div class="actions">' + go +
      '<button type="button" class="btn quiet" data-act="reset">' +
      (state.arm ? "한 번 더 누르면 기록이 지워집니다" : "기록 지우기") + "</button></div>"
    );
  }

  function endScreen() {
    return shell(
      '<div class="end"><p class="kicker">일곱 칸</p><h1>여기까지 왔습니다</h1>' +
      "<p class=\"deck\">이 여행은 각 권의 공개된 앞부분만 걸었습니다. 권이 어디에서 끝나는지는 적지 않았습니다.</p>" +
      '<p class="fine">잠깐 쉬어도 됩니다. 기록은 이 기기에만 남아 있습니다.</p>' +
      '<div class="links">' +
      '<a class="btn main" href="/app/#books">앱에서 책 살펴보기</a>' +
      '<a class="btn" href="/books/">잡랩북스에서 책 정보 · 구매 안내</a>' +
      '<button type="button" class="btn quiet" data-act="passport">여권 다시 보기</button>' +
      "</div></div>"
    );
  }

  function render() {
    var html = startScreen();
    if (state.screen === "test") html = testScreen();
    else if (state.screen === "result") html = resultScreen();
    else if (state.screen === "scene") html = sceneScreen();
    else if (state.screen === "quiz") html = quizScreen();
    else if (state.screen === "passport") html = passportScreen();
    else if (state.screen === "end") html = endScreen();
    root.innerHTML = html;
    if (state.screen !== prev) {
      prev = state.screen;
      window.scrollTo(0, 0);
      var h = root.querySelector("h1");
      if (h) { h.tabIndex = -1; h.focus(); }
    }
    save();
  }

  function mix(seed, n) {
    var a = [];
    var i;
    for (i = 0; i < n; i++) a.push(i);
    for (i = n - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483647;
      var j = seed % (i + 1);
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function go(screen) {
    state.arm = false;
    if (screen === "scene" || screen === "quiz") state.play = screen;
    state.screen = screen;
    render();
  }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b || !root.contains(b)) return;
    var act = b.getAttribute("data-act");
    var i = b.getAttribute("data-i");
    if (act === "cover") return go("start");
    if (act === "test" || act === "retest") {
      state.q = 0;
      state.picks = [];
      state.step = 0;
      state.chosen = null;
      state.quiz = 0;
      state.locked = false;
      state.wrong = false;
      state.fresh = false;
      state.first = null;
      return go("test");
    }
    if (act === "pick") {
      var item = D.questions[state.q];
      state.picks[state.q] = item.choices[Number(i)].c;
      state.q++;
      if (state.q >= D.questions.length) {
        var d = D.decide(state.picks);
        state.first = d.id;
        state.tie = d.tie;
        state.step = 0;
        return go("result");
      }
      return render();
    }
    if (act === "result") return go("result");
    if (act === "begin") {
      state.fresh = false;
      if (state.step >= 7) return go("end");
      if (state.step === 0) {
        state.chosen = null;
        state.quiz = 0;
        state.locked = false;
        state.wrong = false;
      }
      return go(state.step === 0 ? "scene" : (state.play || "scene"));
    }
    if (act === "resume") {
      state.fresh = false;
      if (state.step >= 7) return go("end");
      var play = state.play || "scene";
      if (play === "quiz" && !hasQuiz(country())) play = "scene";
      return go(play);
    }
    if (act === "choose") {
      if (state.chosen != null) return;
      state.chosen = Number(i);
      return render();
    }
    if (act === "quiz") {
      var qc = country();
      if (!hasQuiz(qc)) return;
      if (hasChoices(qc) && state.chosen == null) return;
      state.quiz = 0;
      state.locked = false;
      state.wrong = false;
      return go("quiz");
    }
    if (act === "answer") {
      if (state.locked) return;
      var ctry = country();
      if (!hasQuiz(ctry) || !ctry.quiz[state.quiz]) return;
      var qz = ctry.quiz[state.quiz];
      if (Number(i) === qz.answer) {
        state.locked = true;
        state.wrong = false;
      } else {
        state.wrong = true;
      }
      return render();
    }
    if (act === "nextq") {
      var now = country();
      if (!now) return;
      if (hasQuiz(now) && !state.locked) return;
      if (hasQuiz(now) && state.quiz + 1 < now.quiz.length) {
        state.quiz++;
        state.locked = false;
        state.wrong = false;
        return render();
      }
      state.step++;
      state.chosen = null;
      state.quiz = 0;
      state.locked = false;
      state.wrong = false;
      state.fresh = true;
      state.returnTo = "scene";
      return go("passport");
    }
    if (act === "passport") {
      if (state.screen !== "passport") state.returnTo = state.screen;
      state.fresh = false;
      return go("passport");
    }
    if (act === "back") {
      var back = state.returnTo || "start";
      if (back === "passport") back = "start";
      return go(back);
    }
    if (act === "go") {
      state.fresh = false;
      state.chosen = null;
      return go("scene");
    }
    if (act === "end") {
      state.fresh = false;
      return go("end");
    }
    if (act === "reset") {
      if (!state.arm) {
        state.arm = true;
        return render();
      }
      try { localStorage.removeItem(KEY); } catch (err) {}
      state = blank();
      prev = "";
      return render();
    }
    if (act === "save") saveCard();
  });

  function wrap(ctx, text, max) {
    var lines = [];
    var line = "";
    var parts = String(text).split("\n");
    parts.forEach(function (part) {
      line = "";
      for (var i = 0; i < part.length; i++) {
        var ch = part.charAt(i);
        if (ctx.measureText(line + ch).width > max && line) {
          lines.push(line);
          line = ch;
        } else line += ch;
      }
      lines.push(line);
    });
    return lines;
  }

  function drawStamp(ctx, id, x, y, s) {
    var c = D.byId(id);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(c.tilt * Math.PI / 180);
    ctx.strokeStyle = c.ink;
    ctx.fillStyle = c.ink;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    if (c.shape === "oval") ctx.ellipse(0, 0, 78 * s, 64 * s, 0, 0, Math.PI * 2);
    else if (c.shape === "stairs" || c.shape === "lines") ctx.rect(-70 * s, -70 * s, 140 * s, 140 * s);
    else ctx.arc(0, 0, 74 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = "700 " + Math.round(36 * s) + "px Gaegu, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.mark || "빈칸", 0, 8 * s);
    ctx.restore();
  }

  function saveCard() {
    if (!state.first) return;
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () { paintCard(); });
  }

  function paintCard() {
    var c = D.byId(state.first);
    var canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e7dcc8";
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = "#f7f2e6";
    ctx.fillRect(54, 54, 792, 1092);
    ctx.strokeStyle = "#1f2a24";
    ctx.lineWidth = 6;
    ctx.strokeRect(54, 54, 792, 1092);
    ctx.fillStyle = "#1c3a32";
    ctx.fillRect(90, 96, 720, 220);
    ctx.fillStyle = "#e7d7ad";
    ctx.font = "700 28px Gaegu, serif";
    ctx.textAlign = "center";
    ctx.fillText("인생여권 여행", 450, 160);
    ctx.font = "700 22px sans-serif";
    ctx.fillText("처음 도착한 나라", 450, 210);
    var size = 64;
    ctx.font = "700 " + size + "px Gaegu, serif";
    while (size > 36 && ctx.measureText(c.place).width > 660) {
      size -= 4;
      ctx.font = "700 " + size + "px Gaegu, serif";
    }
    ctx.fillText(c.place, 450, 280);
    ctx.fillStyle = "#1f2a24";
    ctx.font = "700 28px Gaegu, serif";
    ctx.fillText(c.vol + "  「" + c.book + "」", 450, 390);
    ctx.font = "400 30px sans-serif";
    ctx.textAlign = "left";
    var lines = wrap(ctx, c.blurb, 640);
    lines.forEach(function (ln, n) {
      ctx.fillText(ln, 130, 470 + n * 46);
    });
    drawStamp(ctx, c.id, 450, 860, 1.15);
    ctx.textAlign = "center";
    ctx.fillStyle = "#5c645e";
    ctx.font = "400 24px sans-serif";
    ctx.fillText("zoplab.co.kr/lab/passport", 450, 1060);
    var a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "인생여권-여행.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  render();
})();
