/* Glyph-O-Tron — original PewPlay game.
   An alien blueprint inked on drafting paper: five tangled glyphs, pick
   the five real parts among decoys. Zero bars: mode top-left, score big
   top-centre, red fullscreen top-right (also in the menu). */
(function () {
  'use strict';

  var PREFIX = 'glyph-o-tron:';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) {} }
  function load(k, d) {
    try { var v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); }
    catch (e) { return d; }
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function irand(a, b) { return Math.floor(rand(a, b + 1)); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- audio (all from code) ---------- */
  var soundOn = load('sound', true);
  var AC = null;
  function tone(freq, dur, type, vol, delay, slideTo) {
    if (!soundOn) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      var t = AC.currentTime + (delay || 0);
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(AC.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function sfx(name) {
    if (name === 'good') { tone(660, 0.12, 'sine', 0.14); tone(990, 0.16, 'sine', 0.12, 0.07); }
    else if (name === 'bad') { tone(180, 0.28, 'sawtooth', 0.1, 0, 90); }
    else if (name === 'clear') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.14, i * 0.09); }); }
    else if (name === 'over') { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.24, 'triangle', 0.13, i * 0.13); }); }
    else if (name === 'scan') { tone(1200, 0.22, 'sine', 0.08, 0, 500); }
    else if (name === 'glitch') { tone(1400, 0.08, 'square', 0.05); tone(300, 0.1, 'square', 0.05, 0.08); tone(900, 0.08, 'square', 0.05, 0.18); }
    else if (name === 'click') { tone(520, 0.06, 'sine', 0.08); }
  }

  /* ---------- glyphs ---------- */
  var COLORS = ['#d94f30', '#0f766e', '#c98a12', '#7c4a21', '#2f6690', '#c2185b'];
  var COLOR_NAMES = ['coral', 'teal', 'ochre', 'brown', 'steel blue', 'magenta'];
  /* dash patterns: a second, colour-free identity for every glyph */
  var DASHES = [[], [14, 9], [2, 10], [18, 7, 4, 7], [7, 7]];
  var DASH_NAMES = ['solid', 'dashed', 'dotted', 'dash-dot', 'short-dashed'];

  /* A glyph is a walk over a 4x4 lattice (coords 0..3), sometimes closed,
     sometimes with a ring or a dot. Signature makes decoys provably different. */
  function makeGlyph(points) {
    var pts = [], x = irand(0, 3), y = irand(0, 3), guard = 0;
    pts.push([x, y]);
    while (pts.length < points && guard++ < 200) {
      var nx = Math.max(0, Math.min(3, x + irand(-2, 2)));
      var ny = Math.max(0, Math.min(3, y + irand(-2, 2)));
      if (nx === x && ny === y) continue;
      var prev = pts[pts.length - 2];
      if (prev && prev[0] === nx && prev[1] === ny) continue; /* no immediate backtrack */
      x = nx; y = ny; pts.push([x, y]);
    }
    /* reject cramped glyphs: the walk must span a decent part of the lattice */
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var span = (Math.max.apply(null, xs) - Math.min.apply(null, xs)) +
               (Math.max.apply(null, ys) - Math.min.apply(null, ys));
    if (span < 3) return makeGlyph(points);
    var closed = Math.random() < 0.3;
    var ring = Math.random() < 0.35 ? [irand(0, 3), irand(0, 3)] : null;
    var dot = !ring && Math.random() < 0.3 ? [irand(0, 3), irand(0, 3)] : null;
    var sig = pts.map(function (p) { return p[0] + ',' + p[1]; }).join('>') +
      (closed ? 'Z' : '') + (ring ? 'R' + ring : '') + (dot ? 'D' + dot : '');
    return { pts: pts, closed: closed, ring: ring, dot: dot, sig: sig };
  }

  function drawGlyph(ctx, g, cx, cy, size, color, dash, width, alpha) {
    var u = size / 3; /* lattice step */
    function px(p) { return cx + (p[0] - 1.5) * u; }
    function py(p) { return cy + (p[1] - 1.5) * u; }
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash.map(function (d) { return d * size / 220; }));
    ctx.shadowColor = 'rgba(61,47,26,.35)';
    ctx.shadowBlur = size / 60; /* ink on paper: barely a lift, no neon glow */
    ctx.beginPath();
    g.pts.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p));
    });
    if (g.closed) ctx.closePath();
    ctx.stroke();
    if (g.ring) {
      ctx.beginPath();
      ctx.arc(px(g.ring), py(g.ring), u * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (g.dot) {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(px(g.dot), py(g.dot), Math.max(3, width * 0.85), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- modes & state ---------- */
  var MODES = {
    gentle:    { label: 'Gentle',    strikes: 3, decoys: -2, scans: 5, malfunctions: false, drift: 0.55, mult: 1 },
    classic:   { label: 'Classic',   strikes: 2, decoys: 0,  scans: 3, malfunctions: true,  drift: 1,    mult: 1 },
    overdrive: { label: 'Overdrive', strikes: 2, decoys: 2,  scans: 2, malfunctions: true,  drift: 1.6,  mult: 1.5 }
  };
  var mode = load('mode', 'classic');
  if (!MODES[mode]) mode = 'classic';

  var S = {
    playing: false, paused: false, over: false,
    level: 1, score: 0, found: 0, strikes: 0, scans: 0,
    reals: [], parts: [], levelStart: 0, strikesThisLevel: 0,
    mono: false, malfunctionUntil: 0, nextMalfunction: 0, raf: 0, t0: 0
  };

  var bp = $('blueprint'), bctx = bp.getContext('2d');

  function announce(msg) { $('live').textContent = msg; }
  function banner(msg, ms) {
    var b = $('banner');
    b.textContent = msg;
    b.classList.add('show');
    clearTimeout(banner._t);
    banner._t = setTimeout(function () { b.classList.remove('show'); }, ms || 1100);
  }

  function levelParams(level) {
    var m = MODES[mode];
    return {
      points: Math.min(4 + Math.floor(level / 2), 9),
      decoys: Math.max(3, Math.min(5 + Math.floor((level - 1) / 2), 10) + m.decoys),
      mono: level >= 4 && level % 4 === 0
    };
  }

  function newLevel(level) {
    var p = levelParams(level);
    S.level = level;
    S.found = 0;
    S.strikesThisLevel = 0;
    S.mono = p.mono;
    S.levelStart = Date.now();
    S.malfunctionUntil = 0;
    S.nextMalfunction = Date.now() + rand(7000, 13000);
    bp.className = '';
    $('malfunction').classList.add('hidden');

    var used = {}, reals = [], guard = 0;
    var colorOrder = shuffle(COLORS.map(function (_, i) { return i; }));
    var monoColor = irand(0, COLORS.length - 1);
    while (reals.length < 5 && guard++ < 500) {
      var g = makeGlyph(p.points + (Math.random() < 0.4 ? 1 : 0));
      if (used[g.sig]) continue;
      used[g.sig] = true;
      var i = reals.length;
      reals.push({
        glyph: g, found: false, fade: 1,
        color: p.mono ? monoColor : colorOrder[i],
        dash: i,
        ox: rand(-0.16, 0.16), oy: rand(-0.14, 0.14),
        phase: rand(0, Math.PI * 2), speed: rand(0.5, 0.9),
        rot: rand(-0.1, 0.1)
      });
    }
    S.reals = reals;

    var parts = reals.map(function (r, i) {
      return { glyph: r.glyph, color: r.color, dash: r.dash, real: i, state: 'open' };
    });
    guard = 0;
    while (parts.length < 5 + p.decoys && guard++ < 800) {
      var d = makeGlyph(p.points + (Math.random() < 0.4 ? 1 : 0));
      if (used[d.sig]) continue;
      used[d.sig] = true;
      /* decoys often borrow a real colour/pattern so they stay convincing */
      var donor = reals[irand(0, 4)];
      parts.push({
        glyph: d,
        color: p.mono ? monoColor : (Math.random() < 0.75 ? donor.color : irand(0, COLORS.length - 1)),
        dash: Math.random() < 0.6 ? donor.dash : irand(0, DASHES.length - 1),
        real: -1, state: 'open'
      });
    }
    S.parts = shuffle(parts);
    renderParts();
    updateStats();
    announce('Level ' + level + (p.mono ? ', single-colour blueprint' : '') +
      '. Find the five real glyphs among ' + S.parts.length + ' parts.');
  }

  var KEYS = '1234567890qwert';
  function renderParts() {
    var tray = $('parts');
    tray.innerHTML = '';
    var cols = S.parts.length <= 10 ? 5 : (S.parts.length <= 12 ? 6 : 5);
    tray.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    S.parts.forEach(function (part, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part';
      btn.dataset.index = i;
      btn.setAttribute('aria-label', 'Part ' + (i + 1) + ', ' + COLOR_NAMES[part.color] +
        ' ' + DASH_NAMES[part.dash] + ' glyph. Press ' + KEYS[i].toUpperCase() + ' to pick it.');
      var key = document.createElement('span');
      key.className = 'key';
      key.textContent = KEYS[i].toUpperCase();
      var cv = document.createElement('canvas');
      cv.width = 176; cv.height = 176;
      cv.setAttribute('aria-hidden', 'true');
      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.setAttribute('aria-hidden', 'true');
      btn.appendChild(key); btn.appendChild(cv); btn.appendChild(mark);
      btn.addEventListener('click', function () { pick(i); });
      tray.appendChild(btn);
      drawGlyph(cv.getContext('2d'), part.glyph, 88, 88, 118, COLORS[part.color], DASHES[part.dash], 8);
      part.el = btn;
    });
  }

  function updateStats() {
    $('stat-level').textContent = S.level;
    $('stat-score').textContent = S.score;
    $('stat-found').textContent = S.found + '/5';
    var max = MODES[mode].strikes;
    var st = $('stat-strikes');
    st.textContent = S.strikes ? new Array(S.strikes + 1).join('✕') : '—';
    st.setAttribute('aria-label', S.strikes + ' of ' + max + ' strikes');
    $('scan-count').textContent = '×' + S.scans;
    $('btn-scan').disabled = S.scans <= 0 || !S.playing || S.over;
  }

  /* ---------- blueprint rendering ---------- */
  function drawBlueprint(now) {
    var W = bp.width, H = bp.height;
    bctx.clearRect(0, 0, W, H);
    /* dotted grid */
    bctx.fillStyle = 'rgba(138,109,59,.32)';
    for (var gx = 44; gx < W; gx += 44)
      for (var gy = 40; gy < H; gy += 44) {
        bctx.beginPath(); bctx.arc(gx, gy, 2.2, 0, Math.PI * 2); bctx.fill();
      }
    /* corner ticks */
    bctx.strokeStyle = 'rgba(122,90,43,.75)';
    bctx.lineWidth = 3;
    [[18, 18, 1, 1], [W - 18, 18, -1, 1], [18, H - 18, 1, -1], [W - 18, H - 18, -1, -1]].forEach(function (c) {
      bctx.beginPath();
      bctx.moveTo(c[0] + 26 * c[2], c[1]);
      bctx.lineTo(c[0], c[1]);
      bctx.lineTo(c[0], c[1] + 26 * c[3]);
      bctx.stroke();
    });

    var t = (now - S.t0) / 1000;
    var driftAmp = reduced ? 0 : 26 * MODES[mode].drift;
    S.reals.forEach(function (r) {
      if (r.found && r.fade <= 0) return;
      if (r.found) r.fade = Math.max(0, r.fade - 0.02);
      var dx = Math.sin(t * r.speed + r.phase) * driftAmp;
      var dy = Math.cos(t * r.speed * 0.83 + r.phase * 1.7) * driftAmp * 0.7;
      var cx = W / 2 + r.ox * W + dx;
      var cy = H / 2 + r.oy * H + dy;
      bctx.save();
      bctx.translate(cx, cy);
      bctx.rotate(reduced ? 0 : r.rot * Math.sin(t * 0.4 + r.phase));
      bctx.translate(-cx, -cy);
      drawGlyph(bctx, r.glyph, cx, cy, 335, COLORS[r.color], DASHES[r.dash], 9, 0.92 * r.fade);
      bctx.restore();
    });
  }

  function loop(now) {
    if (!S.playing) return;
    if (!S.paused) {
      drawBlueprint(now);
      maybeMalfunction();
    }
    S.raf = requestAnimationFrame(loop);
  }

  function maybeMalfunction() {
    if (!MODES[mode].malfunctions || S.level < 3 || S.over) return;
    var now = Date.now();
    if (S.malfunctionUntil && now > S.malfunctionUntil) {
      S.malfunctionUntil = 0;
      bp.className = '';
      $('malfunction').classList.add('hidden');
      S.nextMalfunction = now + rand(8000, 15000) / (mode === 'overdrive' ? 1.6 : 1);
      announce('Scanner back to normal.');
    } else if (!S.malfunctionUntil && now > S.nextMalfunction) {
      var kinds = reduced ? ['mf-gray'] : ['mf-blur', 'mf-invert', 'mf-gray'];
      bp.className = kinds[irand(0, kinds.length - 1)];
      $('malfunction').classList.remove('hidden');
      S.malfunctionUntil = now + rand(2600, 4200);
      sfx('glitch');
      announce('Scanner malfunction for a few seconds. You can wait it out.');
    }
  }

  /* ---------- play ---------- */
  function pick(i) {
    if (!S.playing || S.paused || S.over) return;
    var part = S.parts[i];
    if (!part || part.state !== 'open') return;
    if (part.real >= 0) {
      part.state = 'found';
      part.el.classList.add('found');
      part.el.querySelector('.mark').textContent = '✓';
      part.el.disabled = true;
      S.reals[part.real].found = true;
      S.found++;
      var pts = Math.round(50 * MODES[mode].mult);
      S.score += pts;
      sfx('good');
      announce('Correct, +' + pts + '. ' + S.found + ' of 5 found.');
      updateStats();
      if (S.found === 5) levelClear();
    } else {
      part.state = 'wrong';
      part.el.classList.add('wrong', 'shake');
      part.el.querySelector('.mark').textContent = '✕';
      part.el.disabled = true;
      S.strikes++;
      S.strikesThisLevel++;
      sfx('bad');
      var left = MODES[mode].strikes - S.strikes;
      announce('Decoy! Strike ' + S.strikes + ' of ' + MODES[mode].strikes + '.');
      updateStats();
      if (left <= 0) gameOver();
      else banner('✕ Decoy! ' + left + (left === 1 ? ' strike' : ' strikes') + ' left', 900);
    }
  }

  function levelClear() {
    var secs = (Date.now() - S.levelStart) / 1000;
    var timeBonus = Math.max(0, Math.round(120 - secs * 2));
    var cleanBonus = S.strikesThisLevel === 0 ? 100 : 0;
    var bonus = Math.round((timeBonus + cleanBonus) * MODES[mode].mult);
    S.score += bonus;
    if (S.level % 3 === 0) { S.scans++; }
    sfx('clear');
    banner('Blueprint untangled! +' + bonus + ' bonus', 1400);
    announce('Level ' + S.level + ' clear. Bonus ' + bonus + ' points.');
    updateStats();
    var next = S.level + 1;
    setTimeout(function () { if (S.playing && !S.over) newLevel(next); }, reduced ? 500 : 1500);
  }

  function gameOver() {
    S.over = true;
    sfx('over');
    var best = load('best-' + mode, null);
    var isBest = !best || S.score > best.score;
    if (isBest) store('best-' + mode, { score: S.score, level: S.level });
    showPanel('Run over', 'The knot wins this time',
      'You reached level ' + S.level + ' with ' + S.score + ' points in ' + MODES[mode].label +
      ' mode.' + (isBest ? ' That is a new best!' :
        ' Best so far: ' + best.score + ' points (level ' + best.level + ').'),
      'Play again');
    updateStats();
    refreshRecord();
  }

  function scan() {
    if (!S.playing || S.paused || S.over || S.scans <= 0) return;
    var decoys = S.parts.filter(function (p) { return p.real < 0 && p.state === 'open'; });
    if (!decoys.length) { announce('No decoys left to cross out.'); return; }
    S.scans--;
    shuffle(decoys).slice(0, 2).forEach(function (p) {
      p.state = 'crossed';
      p.el.classList.add('crossed');
      p.el.querySelector('.mark').textContent = '✕';
      p.el.disabled = true;
    });
    sfx('scan');
    announce('Scan crossed out ' + Math.min(2, decoys.length) + ' decoys. ' + S.scans + ' scans left.');
    updateStats();
  }

  function startRun() {
    S.playing = true; S.paused = false; S.over = false;
    S.score = 0; S.strikes = 0; S.scans = MODES[mode].scans;
    S.t0 = performance.now();
    $('start').classList.add('hidden');
    $('overlay').classList.add('hidden');
    $('play').classList.remove('hidden');
    $('hud-mode').classList.remove('hidden');
    $('scoreboard').classList.remove('hidden');
    syncHudMode();
    newLevel(1);
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(loop);
  }

  function toMenu() {
    S.playing = false;
    cancelAnimationFrame(S.raf);
    $('play').classList.add('hidden');
    $('overlay').classList.add('hidden');
    $('hud-mode').classList.add('hidden');
    $('scoreboard').classList.add('hidden');
    $('start').classList.remove('hidden');
    refreshRecord();
  }

  function showPanel(eyebrow, title, text, primary) {
    $('ov-title').textContent = eyebrow;
    $('ov-name').textContent = title;
    $('ov-text').textContent = text;
    $('ov-primary').textContent = primary;
    $('overlay').classList.remove('hidden');
    $('ov-primary').focus();
  }

  function pauseToggle() {
    if (!S.playing || S.over) return;
    if (S.paused) {
      S.paused = false;
      $('overlay').classList.add('hidden');
      announce('Resumed.');
    } else {
      S.paused = true;
      showPanel('Paused', 'Scanner on hold',
        'Level ' + S.level + ', ' + S.score + ' points, ' + S.found + ' of 5 glyphs found.',
        'Resume');
    }
  }

  function refreshRecord() {
    var best = load('best-' + mode, null);
    $('record').textContent = best
      ? 'Best in ' + MODES[mode].label + ': ' + best.score + ' points, reached level ' + best.level + '.'
      : 'No ' + MODES[mode].label + ' run yet — the blueprint awaits.';
  }

  /* ---------- wiring ---------- */
  var MODE_SUB = {
    gentle: 'Three strikes · five scans',
    classic: 'Two strikes end the run · three scans',
    overdrive: 'Faster drift · two scans · 1.5×'
  };
  function syncHudMode() {
    $('hud-mode-name').textContent = MODES[mode].label + (mode === 'overdrive' ? ' ×1.5' : '');
    $('hud-mode-sub').textContent = MODE_SUB[mode];
  }
  function syncModeSeg() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === mode);
      b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
    });
    refreshRecord();
  }
  document.querySelectorAll('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.dataset.mode;
      store('mode', mode);
      sfx('click');
      syncModeSeg();
    });
  });
  $('btn-play').addEventListener('click', startRun);
  $('btn-restart').addEventListener('click', function () { sfx('click'); startRun(); });
  $('btn-scan').addEventListener('click', scan);
  $('btn-pause').addEventListener('click', pauseToggle);
  $('ov-primary').addEventListener('click', function () {
    if (S.paused) pauseToggle(); else startRun();
  });
  $('ov-secondary').addEventListener('click', toMenu);

  function syncSound() {
    $('btn-sound').setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    $('btn-sound').setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
  }
  $('btn-sound').addEventListener('click', function () {
    soundOn = !soundOn;
    store('sound', soundOn);
    syncSound();
    if (soundOn) sfx('click');
  });

  document.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'm') { $('btn-sound').click(); return; }
    if (!S.playing) {
      if ((k === 'enter' || k === ' ') && !$('start').classList.contains('hidden') &&
          document.activeElement === document.body) { e.preventDefault(); startRun(); }
      return;
    }
    if (k === 'escape' && fsElement()) return; /* Esc leaves fullscreen, no pause */
    if (k === 'escape' || k === 'p') { pauseToggle(); return; }
    if (S.paused || S.over) return;
    if (k === 's') { scan(); return; }
    var idx = KEYS.indexOf(k);
    if (idx >= 0 && idx < S.parts.length) pick(idx);
  });


  /* ---------- fullscreen: red button in-game, also in the menu ----------
     iPhone Safari has no element fullscreen: button hidden. If the
     request is refused (iframe without allowfullscreen) it hides too. */
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  var btnFs = $('btn-fullscreen');
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function () {
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
      btnFs.blur();
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  syncModeSeg();
  syncSound();

  /* hooks for screenshots and headless tests */
  window.GlyphOT = {
    arrange: function (scene) {
      mode = 'classic';
      startRun();
      if (scene === 'mono') { newLevel(4); }
      else if (scene === 'malfunction') {
        newLevel(3);
        bp.className = 'mf-invert';
        $('malfunction').classList.remove('hidden');
        S.malfunctionUntil = Date.now() + 60000;
        S.nextMalfunction = Date.now() + 60000;
      } else {
        newLevel(3);
        /* show progress: two glyphs already found */
        var reals = S.parts.map(function (p, i) { return p.real >= 0 ? i : -1; })
          .filter(function (i) { return i >= 0; });
        pick(reals[0]); pick(reals[1]);
        S.reals.forEach(function (r) { if (r.found) r.fade = 0; });
      }
      drawBlueprint(performance.now());
    },
    state: function () {
      return {
        playing: S.playing, paused: S.paused, over: S.over, mode: mode,
        level: S.level, score: S.score, found: S.found, strikes: S.strikes,
        scans: S.scans, mono: S.mono,
        parts: S.parts.map(function (p) { return { real: p.real, state: p.state }; }),
        malfunction: !!S.malfunctionUntil
      };
    },
    pick: pick,
    scan: scan,
    start: startRun
  };
})();
