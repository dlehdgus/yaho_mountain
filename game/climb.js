/* game/climb.js — 등반 장면 (2026-11-04)
 * climb3d.html 시연품의 장면을 옮기고, 플레이어 = 마네킹(나중에 슈갤 모델). 앞에서 끄는 슈갤 인형은 뺐다
 * 키캡(F·J, 터치)을 누르는 빠르기(최근 1초)를 속도로 바꾼다. 서서히 가속·감속, 최대 속도 있음
 * 땅: assets/terrain/<id>.png + .json(실제 지형, docs/3d-game-plan.md "지형 자료")이 있으면 그걸로, 없으면 만든 산 생성기
 */
(function () {
  'use strict';
  if (!window.YAHO) return;

  /* ===== 바꾸기 쉬운 숫자 (기획서 2-3 처음 값) ===== */
  var WALK_RATE = 3;              /* 1초에 3번 이하로 누르면 걷기 (3번에서 걷기 속도) */
  var RUN_RATE = 6;               /* 1초에 6번 이상이면 달리기 모션 */
  var MAX_RATE = 8;               /* 1초에 8번부터는 달리기 최고 속도 */
  var DASH_RATE = 10;             /* 1초에 10번 이상을 */
  var DASH_HOLD = 1.2;            /*   달리는 중에 1.2초 이어 가면 대시 (들어가기 어렵게) */
  var DASH_EXIT_RATE = 8.5;       /* 대시 중에 1초에 8.5번 아래로 내려오면 달리기로 돌아옴 */
  var WALK_SPEED = 1.6;           /* 걷기 속도 (m/초, 게임 속 1단위 = 1m, 캐릭터 키 1.6) */
  var RUN_SPEED = WALK_SPEED * 2; /* 달리기 최고 속도 (걷기의 2배) */
  var DASH_SPEED = WALK_SPEED * 4;/* 대시 속도 (걷기의 4배) */
  var MAX_SPEED = DASH_SPEED;     /* 이보다 빨라지지 않음 */
  var ACCEL = 1.5;                /* 멈춤 → 달리기 최고 속도까지 걸리는 초 */
  var DASH_ACCEL = .6;            /* 달리기 → 대시 속도까지 걸리는 초 (확 붙는 느낌) */
  var DASH_EASE = 1.0;            /* 대시가 풀릴 때 → 달리기 속도로 부드럽게 줄어드는 초 */
  var DECEL = 1.0;                /* 달리기 최고 속도 → 멈춤까지 걸리는 초 (손을 떼면) */
  var DASH_FOV = 13;              /* 대시 때 카메라 시야각을 몇 도 넓힐지 */
  var DASH_SHAKE = .045;          /* 대시 때 카메라 흔들림 크기(m). 0이면 안 흔들림 */
  var DASH_LINES = 40;            /* 대시 속도선 개수 (느린 폰은 절반) */
  var RATE_WINDOW = 1.0;          /* 누르는 빠르기를 재는 시간(초) */
  var SAME_FOOT = .5;             /* 같은 키를 연달아 누르면 반 번으로 셈 (F·J 번갈아 누르기 유도) */
  var SEC_PER_100M = 17;          /* 걷기만 했을 때 높이 100m 오르는 데 걸리는 초 (15~20) */
  var HEIGHT_EXAG = 1.5;          /* 실제 지형 높이를 몇 배로 보여 줄지 (가로를 줄인 뒤 산이 너무 납작해 보이지 않게) */
  var TO_SUMMIT_MS = 1800;        /* 정상 도착 → 전망데크로 넘어가기까지 */
  /* 키캡 소리 (2026-11-24, 진동은 하지 않기로 함)
   * 실제 청축 녹음(assets/sound/keycap.js, 6개, docs/sound-credits.md)이 있으면 그걸 쓰고, 없거나 못 읽으면 아래 합성 "찰칵"을 쓴다 */
  var KEY_REC_VOL = .85;          /* 녹음 크기 (녹음은 최고 -1dB로 맞춰 둠 → 합성 찰칵과 비슷한 크기) */
  var KEY_REC_RATE = .04;         /* 녹음 재생 속도를 ±4% 흔들기 (같은 소리 반복 티 안 나게) */
  var KEY_REC_RATE_R = .96;       /* J(오른발)는 조금 느리게(살짝 낮게) */
  var KEY_REC_VOL_R = .9;         /*   크기도 조금 작게 */
  var KEY_REC_UP_VOL = .22;       /* 손 뗄 때: 녹음 앞부분 "틱"만 작게 다시 (0이면 없음) */
  var KEY_REC_UP_LEN = .014;      /*   그 "틱" 길이(초) */
  /* 합성 "찰칵" (녹음이 없을 때 예비) */
  var KEY_VOL = .28;              /* 키캡 소리 크기 (정상 바람 0.35, 외치기 1 기준) */
  var KEY_CLICK_HZ = 6200;        /* ① 앞에 서는 고음 "찰칵"(클릭 판) 필터 주파수(Hz), 5~7kHz */
  var KEY_CLICK_LEN = .005;       /*    "찰칵" 길이(초), 3~6ms. 어택 즉시 */
  var KEY_CLICK_VOL = 1.1;        /*    "찰칵" 크기 배수 (KEY_VOL 기준, 가장 크게) */
  var KEY_THOCK_HZ = 2600;        /* ② 단단한 바닥 "탁" 필터 주파수(Hz), 2~3kHz */
  var KEY_THOCK_LEN = .02;        /*    "탁" 길이(초), 15~25ms */
  var KEY_THOCK_Q = 2.2;          /*    "탁" 필터 Q (높을수록 또렷, 둔한 저음은 덜 남음) */
  var KEY_THOCK_VOL = .7;         /*    "탁" 크기 배수 */
  var KEY_THOCK_GAP = .004;       /*    "찰칵" 뒤 몇 초 만에 "탁" (2~8ms) */
  var KEY_PING_HZ = 4100;         /* ③ 금속 판·스프링 울림 "핑" 높이(Hz). 높이가 고정이라 미끄러지지 않음 */
  var KEY_PING_LEN = .04;         /*    "핑" 길이(초), 30~50ms */
  var KEY_PING_VOL = .12;         /*    "핑" 크기 배수 (아주 작게) */
  var KEY_UP_VOL = .45;           /* ④ 손 뗄 때 "틱" 크기 (누르는 소리 대비, 0이면 없음) */
  var KEY_HZ_R = .92;             /* J(오른발)는 F보다 필터를 살짝 낮게 */
  var KEY_VOL_R = .9;             /*   크기도 살짝 작게 → 두 키가 조금 다르게 들림 */
  var KEY_JITTER = .05;           /* 누를 때마다 주파수·크기·간격을 ±5% 흔들기 (기계 소리처럼) */
  var KEY_RUN_LEN = .75;          /* 달리기·대시 때 길이 배수 (높이는 그대로, 조금 짧게) */
  var KEY_RUN_VOL = .85;          /* 달리기·대시 때 크기 배수 (조금 가볍게) */
  var KEY_VOICES = 4;             /* 동시에 나는 딸깍 최대 개수 (넘으면 가장 오래된 것을 바로 줄임) */
  var DASH_VOL = .2;              /* 대시 들어갈 때 "휘융~" 크기 */
  var DASH_SWEEP = .38;           /* 휘융~ 길이(초) */

  var THREE = window.THREE, ctx, Y = window.YAHO, C = Y.C, PAL = Y.PAL, mix = Y.mix, toon = Y.toon, smooth = Y.smooth, mulberry = Y.mulberry, fmt = Y.fmt;
  var reduce = Y.reduce, low = Y.low;
  var scene, sky, sun, world, npcs, styleEl, els, timers, onKey, player;
  var SUN_DIR;

  /* ---------- 지형 자료 불러오기 ----------
   * 1) window.YAHO_TERRAIN[id] = { json, heightmap: 'data:image/png;base64,…' } 가 미리 있으면 (파일로 열 때 assets/terrain/<id>.js)
   * 2) 아니면 assets/terrain/<id>.json + <id>.png  (서버로 열 때)
   * 하나도 없으면 null → 만든 산 생성기 */
  function loadTerrain(id) {
    var pre = window.YAHO_TERRAIN && window.YAHO_TERRAIN[id];
    var getPre = pre ? Promise.resolve(pre) : location.protocol === 'file:' ? loadScript('assets/terrain/' + id + '.js').then(function () { return window.YAHO_TERRAIN && window.YAHO_TERRAIN[id]; }) : null;
    var p = getPre ? getPre.then(function (d) { if (!d) return null; return decodeHeight(d.heightmap).then(function (hm) { return { json: d.json, hm: hm }; }); })
      : fetch('assets/terrain/' + id + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (json) { return decodeHeight('assets/terrain/' + id + '.png').then(function (hm) { return { json: json, hm: hm }; }); });
    return p.then(function (d) { return d && checkTerrain(d) ? d : null; }).catch(function () { return null; });
  }
  function loadScript(src) {
    return new Promise(function (ok) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); ok(); }; document.head.appendChild(s); });
  }
  /* Terrarium 방식: 높이(m) = R×256 + G + B÷256 − 32768 */
  function decodeHeight(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (blob) {
      return window.createImageBitmap ? createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) : new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = URL.createObjectURL(blob); });
    }).then(function (img) {
      var w = img.width, h = img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      var px = g.getImageData(0, 0, w, h).data, out = new Float32Array(w * h);
      if (img.close) img.close(); else if (img.src) URL.revokeObjectURL(img.src);
      for (var i = 0; i < w * h; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;
      return { w: w, h: h, d: out };
    });
  }
  function checkTerrain(d) {
    var j = d.json;
    return j && j.size_m > 0 && Array.isArray(j.trail) && j.trail.length > 3 && d.hm && d.hm.w > 8 && d.hm.w === d.hm.h;
  }

  /* ---------- 높이 격자 ---------- */
  function Grid(S, N, H) { this.S = S; this.N = N; this.DX = S / (N - 1); this.H = H; }
  Grid.prototype.at = function (x, z) {
    var N = this.N, H = this.H, fx = (x + this.S / 2) / this.DX, fz = (z + this.S / 2) / this.DX;
    var i = Math.max(0, Math.min(N - 2, Math.floor(fx))), j = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    var u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
    var h00 = H[j * N + i], h10 = H[j * N + i + 1], h01 = H[(j + 1) * N + i], h11 = H[(j + 1) * N + i + 1];
    /* 땅 메시 삼각형과 똑같이 나눠서 보간 */
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  };
  function pathLen(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; }
  function smoothArr(ys, rad, passes) {
    var n = ys.length;
    for (var pass = 0; pass < passes; pass++) {
      var ny = ys.slice();
      for (var q = 0; q < n; q++) { var s = 0, c = 0; for (var d = -rad; d <= rad; d++) { var qq = q + d; if (qq >= 0 && qq < n) { s += ys[qq]; c++; } } ny[q] = s / c; }
      ys = ny;
    }
    return ys;
  }

  /* 실제 지형: 가로를 줄이고 높이 모양은 유지. 걷기로 SEC_PER_100M초에 100m 오르게 크기(k)를 정한다 */
  function fromData(m, d) {
    var J = d.json, hm = d.hm, tr = J.trail, base = J.min_h != null ? J.min_h : 0, E = HEIGHT_EXAG;
    var rise = Math.max(30, tr[tr.length - 1][2] - tr[0][2]);
    var L1 = 0;
    for (var i = 1; i < tr.length; i++) L1 += Math.hypot(tr[i][0] - tr[i - 1][0], (tr[i][2] - tr[i - 1][2]) * E, tr[i][1] - tr[i - 1][1]);
    var k = (rise / 100 * SEC_PER_100M * WALK_SPEED) / Math.max(1, L1);
    var N = Math.min(hm.w, low ? 128 : 256), S = J.size_m * k, H = new Float32Array(N * N);
    for (var j = 0; j < N; j++) for (i = 0; i < N; i++) {
      var u = i / (N - 1) * (hm.w - 1), v = j / (N - 1) * (hm.h - 1), i0 = Math.min(hm.w - 2, Math.floor(u)), j0 = Math.min(hm.h - 2, Math.floor(v)), fu = u - i0, fv = v - j0, D = hm.d, w = hm.w;
      var hh = D[j0 * w + i0] * (1 - fu) * (1 - fv) + D[j0 * w + i0 + 1] * fu * (1 - fv) + D[(j0 + 1) * w + i0] * (1 - fu) * fv + D[(j0 + 1) * w + i0 + 1] * fu * fv;
      H[j * N + i] = (hh - base) * k * E;
    }
    var grid = new Grid(S, N, H);
    /* 등산로: 약 0.25 간격으로 다시 찍고 부드럽게 */
    var raw = tr.map(function (p) { return new THREE.Vector3(p[0] * k, 0, p[1] * k); });
    var pts = resample(raw, .25);
    var xs = smoothArr(pts.map(function (p) { return p.x; }), 5, 2), zs = smoothArr(pts.map(function (p) { return p.z; }), 5, 2);
    pts.forEach(function (p, n) { p.x = xs[n]; p.z = zs[n]; });
    var ys = smoothArr(pts.map(function (p) { return grid.at(p.x, p.z); }), 10, 4);
    pts.forEach(function (p, n) { p.y = ys[n]; });
    var kE = k * E;
    return {
      grid: grid, pts: pts, real: true, credit: J.credit || '', topR: [3, 6],
      alt: function (y) { return y / kE + base; },
      far: S * .5 + 40
    };
  }
  function resample(raw, step) {
    var out = [raw[0].clone()], acc = 0;
    for (var i = 1; i < raw.length; i++) {
      var a = raw[i - 1], b = raw[i], seg = a.distanceTo(b), t = step - acc;
      while (t <= seg) { out.push(a.clone().lerp(b, t / seg)); t += step; }
      acc = seg - (t - step);
    }
    if (out[out.length - 1].distanceTo(raw[raw.length - 1]) > .05) out.push(raw[raw.length - 1].clone());
    return out;
  }

  /* 자료가 없는 산: 시연품의 만든 산 생성기 (나선 등산로). 바퀴 수로 길 길이를 맞춘다 */
  function baseHeight(x, z, peakH, R, type, rnd) {
    var r = Math.sqrt(x * x + z * z), f = Math.min(1, r / R);
    var cone = type === 'dome' ? Math.pow(Math.cos(f * Math.PI / 2), 1.6) : Math.pow(.5 + .5 * Math.cos(f * Math.PI), type === 'jagged' ? 1.05 : 1.25);
    var rough = type === 'jagged' ? 2.6 : type === 'rocky' ? 1.9 : 1.2;
    var n = Math.sin(x * .09 + rnd[0]) * Math.cos(z * .08 + rnd[1]) * 1.6 + Math.sin(x * .21 + z * .17 + rnd[2]) * .7 + Math.sin(x * .043 - z * .051 + rnd[3]) * 2.2;
    var edge = smooth(R * .9, R * 1.6, r);
    return peakH * cone + n * rough * (.35 + .65 * (1 - f)) * (1 - edge * .6) + edge * (Math.sin(x * .02 + rnd[1]) * 4 + 2);
  }
  function generated(id, m) {
    var S = 380, N = low ? 160 : 231, H = new Float32Array(N * N), DX = S / (N - 1);
    var rnd0 = mulberry(id.length * 97 + m.h), rnd = [rnd0() * 6, rnd0() * 6, rnd0() * 6, rnd0() * 6];
    var peakH = 12 + m.h / 1947 * 34, R = 60 + m.h / 1947 * 35;
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) H[j * N + i] = baseHeight(-S / 2 + i * DX, -S / 2 + j * DX, peakH, R, m.type, rnd);
    var grid = new Grid(S, N, H);
    var r0 = R * .95, a0 = rnd0() * Math.PI * 2, want = m.h / 100 * SEC_PER_100M * WALK_SPEED;
    function spiral(turns) {
      var ctrl = [];
      for (var k = 0; k <= 120; k++) {
        var t = k / 120, rr = 1.2 + (r0 - 1.2) * Math.pow(1 - t, 1.08) + Math.sin(t * 23 + rnd[0]) * 2.4 * (1 - t);
        var ang = a0 + turns * Math.PI * 2 * t + Math.sin(t * 9 + rnd[1]) * .08, px = Math.cos(ang) * rr, pz = Math.sin(ang) * rr;
        ctrl.push(new THREE.Vector3(px, grid.at(px, pz), pz));
      }
      var dir0 = new THREE.Vector3(ctrl[0].x, 0, ctrl[0].z).normalize();   /* 시작 전 평지 몇 걸음 */
      var s0 = new THREE.Vector3(ctrl[0].x + dir0.x * 10, 0, ctrl[0].z + dir0.z * 10); s0.y = grid.at(s0.x, s0.z);
      ctrl.unshift(s0);
      return new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    }
    /* 원하는 길이(걷기 시간)에 맞게 바퀴 수를 세 번 고쳐 잡는다 */
    var turns = 1.2, curve;
    for (var it = 0; it < 4; it++) { curve = spiral(turns); turns = Math.max(.35, Math.min(4, turns * want / curve.getLength())); }
    curve = spiral(turns);
    var NP = Math.max(400, Math.min(4000, Math.round(curve.getLength() / .22))), pts = curve.getSpacedPoints(NP - 1);
    var ys = smoothArr(pts.map(function (p) { return grid.at(p.x, p.z); }), 14, 6);
    var summitY = Math.max(ys[NP - 1], peakH), y0 = ys[0];
    for (var q = 0; q < NP; q++) {     /* 끝으로 갈수록 반드시 올라가게 */
      var lin = y0 + (summitY - y0) * Math.pow(q / (NP - 1), 1.05);
      ys[q] = ys[q] * .35 + lin * .65;
      if (q > 0 && ys[q] < ys[q - 1]) ys[q] = ys[q - 1] + .0005;
      pts[q].y = ys[q];
    }
    return {
      grid: grid, pts: pts, real: false, credit: '', topR: [4, 9],
      alt: function (y) { return Math.max(0, (y - y0) / (ys[NP - 1] - y0) * m.h); },
      far: 300
    };
  }

  /* ---------- 산 만들기 (땅 · 길 · 나무 · 풀 · 바위 · 돌탑 · 표지판 · 정상석) ---------- */
  function buildWorld(id, m, T) {
    var grp = new THREE.Group(); scene.add(grp);
    var grid = T.grid, H = grid.H, N = grid.N, S = grid.S, DX = grid.DX, pts = T.pts, NP = pts.length;
    var top = pts[NP - 1], minY = Infinity, maxY = -Infinity;
    for (var n = 0; n < H.length; n++) { if (H[n] < minY) minY = H[n]; if (H[n] > maxY) maxY = H[n]; }
    var summitY = Math.max(top.y, minY + 1);

    /* 길 주변 땅을 길 높이로 평평하게 깎는다 (공간 해시로 가까운 길 점 찾기) */
    var CELL = 6, hash = {};   /* 깎는 반경(W+3.5)보다 커야 3×3 칸에서 다 찾는다 */
    function key(cx, cz) { return cx + ',' + cz; }
    pts.forEach(function (p, idx) { var kk = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)); (hash[kk] = hash[kk] || []).push(idx); });
    function nearestPath(x, z) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), best = 1e9, bi = -1;
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
        var list = hash[key(cx + a, cz + b)]; if (!list) continue;
        for (var l = 0; l < list.length; l++) { var p = pts[list[l]], dd = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (dd < best) { best = dd; bi = list[l]; } }
      }
      return { d: Math.sqrt(best), i: bi };
    }
    var W = 1.35, nearD = new Float32Array(N * N), i, j, idx, X, Z;
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      X = -S / 2 + i * DX; Z = -S / 2 + j * DX; idx = j * N + i;
      var np = nearestPath(X, Z); nearD[idx] = np.d;
      if (np.i >= 0 && np.d < W + 3.5) H[idx] += (pts[np.i].y - .05 - H[idx]) * (1 - smooth(W + .6, W + 3.5, np.d));
    }
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {     /* 정상 둘레는 넓게 평평하게 */
      X = -S / 2 + i * DX; Z = -S / 2 + j * DX;
      var dTop = Math.hypot(X - top.x, Z - top.z);
      if (dTop < T.topR[1]) { idx = j * N + i; H[idx] += (top.y - .05 - H[idx]) * (1 - smooth(T.topR[0], T.topR[1], dTop)); }
    }

    /* 땅 메시 (꼭짓점 색) */
    var pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), cr = mulberry(m.h), tmp = new THREE.Color();
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      idx = j * N + i; X = -S / 2 + i * DX; Z = -S / 2 + j * DX;
      pos[idx * 3] = X; pos[idx * 3 + 1] = H[idx]; pos[idx * 3 + 2] = Z;
      var hn = (H[idx] - minY) / (summitY - minY);
      tmp.copy(PAL.grass).lerp(PAL.grassDark, cr() * .35);
      if (hn > .55) tmp.lerp(PAL.grassLight, Math.min(1, (hn - .55) * .8));
      if (m.type !== 'round' && hn > .78) tmp.lerp(PAL.rock, smooth(.78, .95, hn) * .7);
      var pd = nearD[idx];
      if (pd < W + .4) tmp.copy(PAL.dirt).lerp(PAL.trunk, cr() * .12);
      else if (pd < W + 1.6) tmp.lerp(PAL.dirt, .45);
      col[idx * 3] = tmp.r; col[idx * 3 + 1] = tmp.g; col[idx * 3 + 2] = tmp.b;
    }
    var indices = new (N * N > 65535 ? Uint32Array : Uint16Array)((N - 1) * (N - 1) * 6), ii = 0;
    for (j = 0; j < N - 1; j++) for (i = 0; i < N - 1; i++) {
      var a = j * N + i, b = (j + 1) * N + i, c2 = j * N + i + 1, d2 = (j + 1) * N + i + 1;
      indices[ii++] = a; indices[ii++] = b; indices[ii++] = c2; indices[ii++] = c2; indices[ii++] = b; indices[ii++] = d2;
    }
    var tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tg.setIndex(new THREE.BufferAttribute(indices, 1)); tg.computeVertexNormals();
    var terrain = new THREE.Mesh(tg, Y.ANIME ? toon(C.white, { vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
    terrain.receiveShadow = true; grp.add(terrain);

    /* 먼 산 (안개 속 실루엣) */
    var rnd0 = mulberry(id.length * 31 + m.h), farM = Y.ANIME ? toon(PAL.far) : new THREE.MeshLambertMaterial({ color: PAL.far, flatShading: true }), k;
    var farBase = Math.max(T.far, S * .55), farGeo = new THREE.ConeGeometry(1, 1, Y.ANIME ? 16 : 7, 1);
    /* 먼 산은 등산로에서 가장 먼 점보다 바깥에만 둔다(2026-11-24). 지리산처럼 길이 지형 끝까지 가면
       먼 산 원뿔이 길을 덮어 카메라가 그 속에 들어가 화면이 보라색으로 막혔다 */
    var pathR = 0; for (k = 0; k < NP; k++) pathR = Math.max(pathR, Math.hypot(pts[k].x, pts[k].z));
    for (k = 0; k < 18; k++) {
      var ang2 = k / 18 * Math.PI * 2 + rnd0() * .3, dist = farBase + rnd0() * 130, hh = 50 + rnd0() * 80, rad = 60 + rnd0() * 60;
      dist = Math.max(dist, pathR + rad + 25);
      var fm = new THREE.Mesh(farGeo, farM); fm.scale.set(rad, hh, rad);
      fm.position.set(Math.cos(ang2) * dist, minY + hh / 2 - 6, Math.sin(ang2) * dist); fm.rotation.y = rnd0() * 3; grp.add(fm);
    }

    /* 카메라가 지나갈 자리(길 점 - 진행 방향 × 약 6m) 둘레에는 나무를 심지 않는다.
     * 굽은 길에서는 카메라가 길에서 몇 m 벗어나 나무 속에 들어가 화면이 외곽선 검정으로 덮였다 */
    var camHash = {}, camPts = [];
    for (n = 0; n < NP; n += 3) {
      var ca = pts[Math.max(0, n - 6)], cb = pts[Math.min(NP - 1, n + 7)], tdx = cb.x - ca.x, tdz = cb.z - ca.z, tl = Math.hypot(tdx, tdz) || 1;
      [5.6, 6.5, 7.4].forEach(function (bk) {   /* 7.4: 대시 때 카메라가 조금 더 뒤로 빠지는 자리 */
        var cx = pts[n].x - tdx / tl * bk, cz = pts[n].z - tdz / tl * bk, kk = key(Math.floor(cx / CELL), Math.floor(cz / CELL));
        camPts.push([cx, cz]); (camHash[kk] = camHash[kk] || []).push(camPts.length - 1);
      });
    }
    function nearCam(x, z) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), best = 1e9;
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
        var list = camHash[key(cx + a, cz + b)]; if (!list) continue;
        for (var l = 0; l < list.length; l++) { var q2 = camPts[list[l]], dd = (q2[0] - x) * (q2[0] - x) + (q2[1] - z) * (q2[1] - z); if (dd < best) best = dd; }
      }
      return Math.sqrt(best);
    }

    /* 나무 (인스턴스로 한꺼번에) */
    var pr = mulberry(m.h * 3 + 11), trees = [], treeLine = m.h > 1400 ? .82 : 1.1, tries = 0, maxTrees = low ? 700 : 1400, spread = Math.min(170, S * .46);
    while (trees.length < maxTrees && tries < maxTrees * 6.5) {
      tries++;
      var x2, z2;
      if (trees.length < maxTrees / 2) { var pp = pts[Math.floor(pr() * NP)], an = pr() * Math.PI * 2, dd2 = 5.5 + pr() * 14; x2 = pp.x + Math.cos(an) * dd2; z2 = pp.z + Math.sin(an) * dd2; }
      else { var ra = Math.sqrt(pr()) * spread, an2 = pr() * Math.PI * 2; x2 = top.x * .3 + Math.cos(an2) * ra; z2 = top.z * .3 + Math.sin(an2) * ra; }
      if (Math.abs(x2) > S / 2 - 4 || Math.abs(z2) > S / 2 - 4) continue;
      var y2 = grid.at(x2, z2);
      if ((y2 - minY) / (summitY - minY) > treeLine * (.85 + pr() * .2)) continue;
      var pd2 = nearestPath(x2, z2).d;
      if (pd2 < 5 || Math.hypot(x2 - top.x, z2 - top.z) < 10 || nearCam(x2, z2) < 3.2) continue;
      trees.push([x2, y2, z2, (pd2 < 9 ? .55 : .8) + pr() * .7, pr() * 6, pr()]);
    }
    var SEG = Y.ANIME ? 16 : 7;
    var treeParts = [
      { geo: new THREE.CylinderGeometry(.12, .18, 1.2, 6), mat: toon(PAL.trunk), y: .6 },
      { geo: new THREE.ConeGeometry(1.1, 2.0, SEG, 1, true), mat: toon(PAL.pine), y: 1.7, out: true },
      { geo: new THREE.ConeGeometry(.82, 1.7, SEG, 1, true), mat: toon(PAL.pine2), y: 2.7, out: true },
      { geo: new THREE.ConeGeometry(.55, 1.3, SEG, 1, true), mat: toon(PAL.pine), y: 3.5, out: true }
    ];
    /* 애니: 나무 절반은 동글동글 구름 같은 활엽수 (잎 덩어리 구 여러 개 + 외곽선) */
    var puffy = [];
    if (Y.ANIME) { puffy = trees.filter(function (tr) { return tr[5] >= .5; }); trees = trees.filter(function (tr) { return tr[5] < .5; }); }
    var mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
    treeParts.forEach(function (part) {
      var im = new THREE.InstancedMesh(part.geo, part.mat, trees.length);
      im.castShadow = true;
      trees.forEach(function (tr, n) {
        qt.setFromAxisAngle(yAxis, tr[4]); sc.set(tr[3], tr[3] * (.9 + tr[5] * .35), tr[3]);
        ps.set(tr[0], tr[1] + part.y * sc.y - .1, tr[2]);
        mtx.compose(ps, qt, sc); im.setMatrixAt(n, mtx);
      });
      im.computeBoundingSphere(); grp.add(im);
      if (part.out) Y.outline(im, .05);
    });
    if (puffy.length) {
      var ptrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .2, 1, 8), toon(PAL.trunk), puffy.length);
      var BL = [[0, 2.3, 0, 1.15, 0], [.8, 1.85, .3, .72, 1], [-.7, 1.9, .4, .7, 2], [.1, 1.8, -.8, .72, 1], [-.2, 3.05, .1, .62, 3]];
      var blobs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), toon(C.white), puffy.length * BL.length);
      var BC = [PAL.leaf, PAL.leafDeep, PAL.leaf, PAL.lime], ib = 0;
      puffy.forEach(function (tr, n) {
        var s = tr[3] * 1.05; qt.setFromAxisAngle(yAxis, tr[4]);
        mtx.compose(ps.set(tr[0], tr[1] + .9 * s - .1, tr[2]), qt, sc.set(s, 1.8 * s, s)); ptrunk.setMatrixAt(n, mtx);
        BL.forEach(function (b) {
          var v = new THREE.Vector3(b[0], 0, b[2]).applyQuaternion(qt);
          mtx.compose(ps.set(tr[0] + v.x * s, tr[1] + b[1] * s, tr[2] + v.z * s), qt, sc.set(b[3] * s, b[3] * s * .9, b[3] * s));
          blobs.setMatrixAt(ib, mtx); blobs.setColorAt(ib, BC[b[4]]); ib++;
        });
      });
      ptrunk.castShadow = blobs.castShadow = true; ptrunk.computeBoundingSphere(); blobs.computeBoundingSphere();
      grp.add(ptrunk); grp.add(blobs); Y.outline(blobs, .045);
    }

    /* 풀잎: 길 가까이에 많이 */
    var blades = [], gr = mulberry(m.h + 5), bladeN = low ? 2000 : 4200;
    for (k = 0; k < bladeN; k++) {
      var p3 = pts[Math.floor(gr() * NP)], an3 = gr() * Math.PI * 2, d3 = 1.7 + Math.pow(gr(), 1.6) * 16;
      var x3 = p3.x + Math.cos(an3) * d3, z3 = p3.z + Math.sin(an3) * d3;
      if (nearestPath(x3, z3).d < 1.7) continue;
      var y3 = grid.at(x3, z3);
      if ((y3 - minY) / (summitY - minY) > .93) continue;
      blades.push([x3, y3, z3, .3 + gr() * .55, gr() * 6, gr() * .4 - .2, gr()]);
    }
    var bladeGeo = new THREE.ConeGeometry(.07, .7, 3, 1); bladeGeo.translate(0, .35, 0);
    var bladeIM = new THREE.InstancedMesh(bladeGeo, Y.ANIME ? toon(C.white) : new THREE.MeshLambertMaterial({ color: 0xffffff }), blades.length), ccol = new THREE.Color();
    blades.forEach(function (bd, n) {
      e.set(bd[5], bd[4], bd[5] * .6); qt.setFromEuler(e); sc.set(1, bd[3], 1); ps.set(bd[0], bd[1] - .05, bd[2]);
      mtx.compose(ps, qt, sc); bladeIM.setMatrixAt(n, mtx);
      bladeIM.setColorAt(n, ccol.copy(PAL.grassLight).lerp(PAL.grass, bd[6] * .8));
    });
    bladeIM.computeBoundingSphere(); grp.add(bladeIM);

    /* 바위 */
    var rocks = [], rr2 = mulberry(m.h + 77), rockCount = (m.type === 'round' ? 70 : 160) * (low ? .5 : 1);
    for (k = 0; k < rockCount * 3 && rocks.length < rockCount; k++) {
      var p4 = pts[Math.floor(rr2() * NP)], an4 = rr2() * Math.PI * 2, d4 = 2.6 + rr2() * 22;
      var x4 = p4.x + Math.cos(an4) * d4, z4 = p4.z + Math.sin(an4) * d4;
      if (nearestPath(x4, z4).d < 2.4) continue;
      rocks.push([x4, grid.at(x4, z4), z4, .35 + Math.pow(rr2(), 2) * 1.6, rr2() * 6]);
    }
    var rockIM = new THREE.InstancedMesh(Y.ANIME ? new THREE.IcosahedronGeometry(1, 2) : new THREE.DodecahedronGeometry(1, 0), Y.ANIME ? toon(PAL.rock) : new THREE.MeshLambertMaterial({ color: PAL.rock, flatShading: true }), rocks.length);
    rocks.forEach(function (rk, n) {
      qt.setFromEuler(e.set(rk[4], rk[4] * 2, 0)); sc.set(rk[3] * 1.3, rk[3] * .8, rk[3]); ps.set(rk[0], rk[1] + rk[3] * .2, rk[2]);
      mtx.compose(ps, qt, sc); rockIM.setMatrixAt(n, mtx);
    });
    rockIM.castShadow = true; rockIM.receiveShadow = true; rockIM.computeBoundingSphere(); grp.add(rockIM); Y.outline(rockIM, .05);

    /* 돌탑: 길 옆에 띄엄띄엄 */
    var cairnMat = toon(mix(PAL.rock, C.warning, .12)), stoneG = new THREE.SphereGeometry(.5, 10, 7), cairnCount = Math.round(6 + m.h / 120);
    for (k = 1; k <= cairnCount; k++) {
      var qi = Math.floor(k / (cairnCount + 1) * NP), p5 = pts[qi], side = (k % 2 ? 1 : -1);
      var tn = pts[Math.min(NP - 1, qi + 1)].clone().sub(pts[Math.max(0, qi - 1)]).setY(0).normalize();
      var cx2 = p5.x - tn.z * side * (W + 1.1), cz2 = p5.z + tn.x * side * (W + 1.1);
      var cairn = new THREE.Group(); cairn.position.set(cx2, grid.at(cx2, cz2), cz2); grp.add(cairn);
      for (var L = 0, layers = 3 + (k % 3), yy = 0; L < layers; L++) {
        var s5 = (1 - L / (layers + 1)) * .55, st = new THREE.Mesh(stoneG, cairnMat);
        st.position.set((pr() - .5) * .06, yy + s5 * .3, (pr() - .5) * .06); st.scale.set(s5 * 1.2, s5 * .62, s5); st.rotation.y = pr() * 3; st.castShadow = true;
        cairn.add(st); Y.outline(st, .05); yy += s5 * .58;
      }
    }

    /* 길 위 실제 해발 */
    var alts = new Float32Array(NP);
    for (k = 0; k < NP; k++) alts[k] = T.alt(pts[k].y);
    /* 위성 높이 자료(약 30m 칸)와 길 다듬기 때문에 길 끝이 최고봉보다 수십 m 낮게 나온다(인왕 304 → 338에서 숫자가 튐).
     * 들머리 높이는 그대로 두고, 길 끝이 최고봉 높이(m.h)가 되게 고르게 늘린다 */
    if (T.real && alts[NP - 1] > alts[0] + 1) {
      var a0 = alts[0], aK = (m.h - a0) / (alts[NP - 1] - a0);
      for (k = 0; k < NP; k++) alts[k] = a0 + (alts[k] - a0) * aK;
    }

    /* 높이 표지판 (100m · 큰 산은 250m마다): 그 높이를 처음 넘는 곳에 */
    var every = m.h > 1000 ? 250 : 100, startAlt = alts[0], qs = 0;
    for (var mm = Math.ceil((startAlt + 1) / every) * every; mm < m.h; mm += every) {
      while (qs < NP - 1 && alts[qs] < mm) qs++;
      if (qs >= NP - 2) break;
      var p6 = pts[qs], tn2 = pts[Math.min(NP - 1, qs + 1)].clone().sub(pts[Math.max(0, qs - 1)]).setY(0).normalize();
      var sx = p6.x - tn2.z * (W + .7), sz = p6.z + tn2.x * (W + .7);
      grp.add(makeSign(fmt(mm) + 'm', sx, grid.at(sx, sz), sz, Math.atan2(tn2.x, tn2.z) + Math.PI));
    }

    /* 정상석 (산 이름 · 높이) */
    var stone = new THREE.Group(); stone.position.set(top.x + 1.8, top.y, top.z - .6); grp.add(stone);
    var sg = Y.roundBox(new THREE.BoxGeometry(.9, 1.7, .5, 2, 2, 2), .14), rockM = toon(PAL.rock);
    var face = new THREE.Mesh(sg, [rockM, rockM, rockM, rockM, new THREE.MeshToonMaterial({ map: Y.textTexture([m.name, (m.peak === '정상' ? '' : m.peak + ' ') + fmt(m.h) + 'm'], 256, 512, true), gradientMap: Y.toonRamp }), rockM]);
    face.position.y = .85; face.castShadow = true; stone.add(face); Y.outline(face, .05);
    var sBase = new THREE.Mesh(new THREE.CylinderGeometry(.75, .85, .25, 8), toon(PAL.rockDark)); sBase.position.y = .12; stone.add(sBase); Y.outline(sBase, .05);
    var back = pts[Math.max(0, NP - 40)];
    stone.lookAt(back.x, stone.position.y, back.z);

    return { group: grp, grid: grid, pts: pts, NP: NP, len: pathLen(pts), alts: alts, top: top, real: T.real, credit: T.credit, S: S, trees: trees };
  }

  function makeSign(text, x, y, z, rotY) {
    var g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
    var woodM = toon(PAL.trunk);
    var post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, 1.3, 6), woodM); post.position.y = .65; post.castShadow = true; g.add(post); Y.outline(post, .05);
    var bw = new THREE.MeshToonMaterial({ map: Y.textTexture([text], 256, 96), gradientMap: Y.toonRamp });
    var board = new THREE.Mesh(new THREE.BoxGeometry(1.1, .4, .06), [woodM, woodM, woodM, woodM, bw, woodM]); board.position.y = 1.2; board.castShadow = true; g.add(board); Y.outline(board, .05);
    return g;
  }

  /* 길 위 위치: 거리(d) → 위치 · 진행 방향 */
  var _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
  function pathAt(d, out, tan) {
    var pts = world.pts, NP = world.NP;
    var f = Math.max(0, Math.min(1, d / world.len)) * (NP - 1), i = Math.min(NP - 2, Math.floor(f)), t = f - i;
    out.copy(pts[i]).lerp(pts[i + 1], t);
    if (tan) { _pa.copy(pts[Math.max(0, i - 6)]); _pb.copy(pts[Math.min(NP - 1, i + 7)]); tan.copy(_pb).sub(_pa).setY(0).normalize(); }
    return out;
  }
  function altAt(d) {
    var f = Math.max(0, Math.min(1, d / world.len)) * (world.NP - 1), i = Math.min(world.NP - 2, Math.floor(f));
    return world.alts[i] + (world.alts[i + 1] - world.alts[i]) * (f - i);
  }
  var _o = new THREE.Vector3(), _t = new THREE.Vector3();
  function placeOnPath(obj, d, lat) {
    pathAt(d, _o, _t);
    var x = _o.x + _t.z * lat, z = _o.z - _t.x * lat;    /* lat +: 진행 방향 오른쪽 */
    obj.position.set(x, world.grid.at(x, z), z);
    obj.rotation.y = Math.atan2(_t.x, _t.z);
  }

  /* ---------- 문구 (brand.md 말투 · 금지어 확인함) ---------- */
  function line(p) {
    if (p >= 100) return '정상이에요~! 스고이~ 야호~✌🏻';
    if (p >= 80) return '거의 다 왔어요~ 쵸 조금만 더!';
    if (p >= 50) return '오~ 절반 넘었어요! 쭉쭉 가볼까요~';
    if (p >= 20) return '쭉쭉 올라가는 중이에요~ 그 말 마지 쌓였었죠?';
    if (p > 0) return '좋아요~ 한 걸음씩 같이 올라가요✨';
    return 'F·J 키캡을 누르면 출발이에요~ 같이 올라갈까요?✨';
  }
  var RUN_LINE = '오~ 달린다! 완전 정상각이에요✨';
  var DASH_LINE = '야바이~ 바람 뚫고 슝 가는 중이에요✨';
  var DASH_WORD = '슝~';
  var REST_LINES = ['잠깐 숨 돌릴까요~ 경치 완전 예쁘죠?✨', '물 한 모금 마시고 갈까요~', '천천히 가도 다 정상각이에요✨'];
  var WORDS = ['한 걸음~', '쭉쭉', '영차~', '슝', '야호각~'];
  var NPC_NAMES = ['퇴근길산책러', '알바끝야호', '도서관출석왕', '과제탈출각', '지하철출근러', '원룸탈출중'];
  /* 등산객 포인트 색: 상태 색(시맨틱)은 쓰지 않고 primary · text · muted에서 파생 */
  var NPC_ACC = [mix(C.primary, C.text, .45), mix(C.primary, C.white, .45), mix(C.muted, C.text, .5), mix(C.primary, C.muted, .6), mix(C.text, C.muted, .2), mix(C.primary, C.bg, .7)];

  var CSS = [
    '.cl-route { border-radius: 24px; padding: 6px 14px 6px 12px; display: grid; min-width: 0; }',
    '.cl-route strong { font: 400 var(--fs-md)/1.3 var(--font-display); white-space: nowrap; }',
    '.cl-route small { font-size: var(--fs-xs); color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.cl-crowd { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding-inline: 10px 14px; border-radius: var(--radius); font-weight: 600; font-variant-numeric: tabular-nums; flex: none; }',
    '.cl-crowd svg { width: 18px; height: 18px; }',
    '.cl-bottom { position: absolute; left: var(--sp-2); right: var(--sp-2); bottom: calc(env(safe-area-inset-bottom, 0px) + var(--sp-2)); display: grid; gap: var(--sp-1); }',
    /* 정보 카드: 한 줄(상태 · 산 이름 · 해발) + 얇은 진행 막대. 같이 오르는 인원은 오른쪽 위 알약에만 */
    '.cl-panel { border-radius: 20px; padding: 7px 14px 8px; display: grid; gap: 5px; }',
    '.cl-head { display: flex; align-items: baseline; gap: var(--sp-1); }',
    '.cl-pill { display: inline-flex; align-items: center; height: 22px; padding-inline: 10px; border-radius: var(--radius); background: var(--tint-primary); color: var(--primary-dark); font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; }',
    '.cl-head strong { font: 400 var(--fs-md)/1.2 var(--font-display); white-space: nowrap; }',
    '.cl-num { margin-left: auto; color: var(--color-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; white-space: nowrap; }',
    '.cl-num b { color: var(--color-text); }',
    '.cl-bar { height: 6px; border-radius: var(--radius); background: var(--color-line); overflow: hidden; }',
    '.cl-bar i { display: block; height: 100%; width: 0; border-radius: var(--radius); background: var(--color-primary); }',
    '.cl-keys { display: flex; justify-content: center; gap: var(--sp-3); }',
    /* 키캡 안내: 처음에만 카드 위에 작게 떴다가 사라짐 (자리를 차지하지 않음) */
    '.cl-hint { position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%); margin: 0 0 var(--sp-1); padding: 4px 12px; border-radius: var(--radius); background: color-mix(in srgb, var(--color-text) 62%, transparent); color: #fff; font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; pointer-events: none; transition: opacity .4s; }',
    '.cl-hint.off { opacity: 0; }',
    '.keycap { position: relative; width: 72px; aspect-ratio: 438 / 607; padding: 0; border: 0; background: none; cursor: pointer; touch-action: manipulation; -webkit-user-select: none; user-select: none; }',
    '.keycap img { position: absolute; display: block; height: auto; pointer-events: none; user-select: none; -webkit-user-drag: none; }',
    '.keycap .base { left: 3.65%; top: 72.65%; width: 92.69%; }',
    '.keycap .cap { left: 0; top: 0; width: 100%; z-index: 1; transition: transform .06s; }',
    '.keycap.down .cap { transform: translateY(5px); }',
    '.keycap.next::before { content: "✦"; position: absolute; left: 50%; top: -18px; transform: translateX(-50%); font-size: var(--fs-lg); color: var(--color-primary); -webkit-text-stroke: 1.5px var(--color-text); z-index: 2; animation: cl-twinkle 1.2s ease-in-out infinite; }',
    '.keycap.next .cap { filter: drop-shadow(0 0 2px #fff) drop-shadow(0 0 6px var(--color-primary)); }',
    '.keycap:disabled { cursor: default; filter: grayscale(.6); opacity: .55; }',
    '@keyframes cl-twinkle { 50% { opacity: .45; scale: .85; } }',
    '.tag { position: absolute; left: 0; top: 0; white-space: nowrap; font-size: var(--fs-xs); font-weight: 600; line-height: 1; padding: 6px 10px; border-radius: var(--radius); background: color-mix(in srgb, var(--color-text) 62%, transparent); color: #fff; will-change: transform; }',
    '.tag.me { background: var(--color-primary); }',
    '.tag.me b { display: inline-grid; place-items: center; width: 16px; height: 16px; margin-right: 4px; border-radius: var(--radius); background: #fff; color: var(--color-primary); font-size: var(--fs-xs); }',
    '.bubble { position: absolute; left: 0; top: 0; max-width: min(260px, 70%); padding: 8px 14px; border-radius: 18px; background: #fff; border: 2px solid var(--color-text); font: 400 var(--fs-sm)/1.35 var(--font-display); text-align: center; transition: opacity .25s; }',
    '.bubble::after { content: ""; position: absolute; left: 50%; bottom: -8px; width: 12px; height: 12px; background: #fff; border: 2px solid var(--color-text); border-top: 0; border-left: 0; transform: translateX(-50%) rotate(45deg); }',
    '.bubble.off { opacity: 0; }',
    '.float-word { position: absolute; transform: translate(-50%, -50%); font: 400 var(--fs-md)/1 var(--font-display); color: #fff; -webkit-text-stroke: 5px var(--color-text); paint-order: stroke fill; white-space: nowrap; animation: cl-float 1.1s ease-out forwards; }',
    '.float-word.pink { color: var(--light-primary); }',
    '@keyframes cl-float { from { opacity: 0; translate: 0 6px; } 15% { opacity: 1; } to { opacity: 0; translate: 0 -46px; } }',
    /* 대시: "슝~" 글자 · 화면 가장자리 핑크 빛 · 속도선 캔버스 */
    '.float-word.dash { font-size: var(--fs-lg); color: var(--light-primary); animation: cl-dash-word .9s ease-out forwards; }',
    '@keyframes cl-dash-word { from { opacity: 0; scale: .6; } 20% { opacity: 1; scale: 1.15; } 40% { scale: 1; } to { opacity: 0; translate: 0 -30px; } }',
    '.cl-glow { position: absolute; inset: 0; pointer-events: none; opacity: 0; box-shadow: inset 0 0 56px 8px color-mix(in srgb, var(--light-primary) 75%, transparent); }',
    '.cl-speed { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }',
    '@media (prefers-reduced-motion: reduce) { .keycap.next::before { animation: none; } }'
  ].join('\n');

  var KEYCAPS = '<button class="keycap next" type="button" data-foot="l" aria-label="왼발로 한 걸음 (키보드 F)"><img class="base" src="assets/keycap/base-l.webp" alt=""><img class="cap" src="assets/keycap/cap-l.webp" alt=""></button>' +
    '<button class="keycap" type="button" data-foot="r" aria-label="오른발로 한 걸음 (키보드 J)"><img class="base" src="assets/keycap/base-r.webp" alt=""><img class="cap" src="assets/keycap/cap-r.webp" alt=""></button>';

  /* ---------- 상태 ---------- */
  var st, crowd;
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }

  function makeUi(m) {
    var ui = ctx.ui;
    styleEl = document.createElement('style'); styleEl.textContent = CSS; document.head.appendChild(styleEl);
    ui.top.appendChild(el('<div class="cl-route glass"><strong>' + m.name + '</strong><small>' + m.loc + ' · ' + (m.peak === '정상' ? '' : m.peak + ' ') + fmt(m.h) + 'm</small></div>'));
    ui.top.appendChild(el('<div class="cl-crowd glass" title="지금 같이 오르는 회원 수"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.4c1.9.8 3 2.9 3 5.6"/></svg><span data-k="crowd">0</span></div>'));
    var bottom = el('<section class="cl-bottom" aria-label="등반 진행">' +
      '<div class="cl-panel glass">' +
      '<div class="cl-head"><span class="cl-pill" data-k="pill">출발 전</span><strong>' + m.name + '</strong><span class="cl-num">해발 <b data-k="alt">0</b> / ' + fmt(m.h) + 'm</span></div>' +
      '<div class="cl-bar" role="progressbar" aria-label="정상까지" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-k="bar"><i data-k="fill"></i></div>' +
      '</div><div class="cl-keys">' + KEYCAPS + '</div><p class="cl-hint" data-k="hint">F·J를 번갈아 누를수록 쭉쭉 달려요~</p></section>');
    ui.layer.appendChild(bottom);
    els = { bottom: bottom, keyL: bottom.querySelector('[data-foot=l]'), keyR: bottom.querySelector('[data-foot=r]') };
    [ui.top, bottom].forEach(function (root) { root.querySelectorAll('[data-k]').forEach(function (n) { els[n.getAttribute('data-k')] = n; }); });
    [els.keyL, els.keyR].forEach(function (b) {
      var foot = b.getAttribute('data-foot');
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); step(foot); });
      b.addEventListener('click', function (e) { if (e.detail === 0) step(foot); });   /* 키보드로 누른 버튼 */
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    /* 대시 효과 칸 (이름표보다 아래에 깔림) */
    els.glow = document.createElement('div'); els.glow.className = 'cl-glow'; ui.labels.appendChild(els.glow);
    if (!reduce) { els.speed = document.createElement('canvas'); els.speed.className = 'cl-speed'; ui.labels.appendChild(els.speed); }
    /* 이름표 · 말풍선 */
    els.meTag = tag('me', '<b>나</b>갸루미 회장');
    els.bubble = document.createElement('div'); els.bubble.className = 'bubble off'; ui.labels.appendChild(els.bubble);
    npcs.forEach(function (n) { n.tag = tag('', n.name); });
  }
  function tag(cls, html) { var d = document.createElement('div'); d.className = 'tag ' + cls; d.innerHTML = html; ctx.ui.labels.appendChild(d); return d; }

  var _v = new THREE.Vector3();
  function placeEl(node, obj, yOff, maxDist) {
    _v.copy(obj.position); _v.y += yOff;
    var p = ctx.ui.project(_v), vis = p.vis && p.dist < maxDist;
    node.style.display = vis ? '' : 'none';
    if (!vis) return;
    node.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) translate(-50%,-100%)';
    node.style.opacity = p.dist > maxDist * .7 ? String(Math.max(0, (maxDist - p.dist) / (maxDist * .3))) : '';
  }
  function say(text, ms) {
    els.bubble.textContent = text; els.bubble.classList.remove('off');
    st.sayUntil = performance.now() + (ms || 2600); st.lastSay = text;
  }
  function floatWord(text, big) {
    if (reduce) return;
    _v.copy(player.object.position); _v.y += 2.1;
    var p = ctx.ui.project(_v), w = document.createElement('span');
    w.className = 'float-word' + (big ? ' dash' : Math.random() < .5 ? ' pink' : '');
    w.textContent = text || WORDS[Math.floor(Math.random() * WORDS.length)];
    w.style.left = (p.x + (big ? 0 : Math.random() * 60 - 30)) + 'px'; w.style.top = p.y + 'px';
    ctx.ui.labels.appendChild(w);
    w.addEventListener('animationend', function () { w.remove(); });
  }

  /* ---------- 키캡 소리 (YAHO.sound: 끄면 음량 0) ---------- */
  /* 게이밍 청축 찰칵 = 잡음(노이즈)을 필터로 깎은 짧은 소리 여러 겹 + 높이가 고정된 아주 작은 "핑".
   * 음 높이가 미끄러지는 소리는 쓰지 않는다(레이저처럼 들려서 뺌) */
  var voices = [], noiseBuf = null;
  function noise(ac) {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    var n = Math.round(ac.sampleRate * .5), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function jitter(v) { return v * (1 + (Math.random() * 2 - 1) * KEY_JITTER); }
  /* 노이즈 한 조각: at초에 시작, 필터(type·freq·Q), 크기 vol, len초 동안 빠르게 줄어듦 → 만든 노드들을 v에 담는다 */
  function burst(ac, out, v, at, type, freq, q, vol, len, instant) {
    var src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise(ac);
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (instant) g.gain.setValueAtTime(vol, at);   /* 어택 즉시: 귀에 꽂히는 찰칵 */
    else { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .0008); }
    g.gain.exponentialRampToValueAtTime(.0003, at + len);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(at, Math.random() * .4); src.stop(at + len + .01);
    src.onended = function () { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (e) {} };
    v.parts.push({ src: src, g: g });
    v.end = Math.max(v.end, at + len + .01);
  }
  /* 금속 판·스프링 울림: 높이가 고정된 사인이 짧게 줄어듦 (높이를 바꾸지 않으니 레이저처럼 안 들림) */
  function ping(ac, out, v, at, freq, vol, len) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + .001);
    g.gain.exponentialRampToValueAtTime(.0002, at + len);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + len + .01);
    o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    v.parts.push({ src: o, g: g });
    v.end = Math.max(v.end, at + len + .01);
  }
  /* ---------- 실제 청축 녹음: base64 wav → AudioBuffer ----------
   * 소리 허락이 필요 없는 OfflineAudioContext로 미리 풀어 둔다 (AudioBuffer는 어느 AudioContext에서나 쓸 수 있음) */
  var recs = null, lastRec = -1;
  (function decodeRecs() {
    var list = window.YAHO_SOUNDS && window.YAHO_SOUNDS.keycap;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!list || !list.length || !OAC) return;
    try {
      var dec = new OAC(1, 1, 32000), got = [];
      Promise.all(list.map(function (b64) {
        var bin = atob(b64), u = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return new Promise(function (ok) { dec.decodeAudioData(u.buffer, function (buf) { got.push(buf); ok(); }, function () { ok(); }); });
      })).then(function () { if (got.length) recs = got; });
    } catch (e) {}
  })();
  /* 녹음 한 조각 재생: rate 속도, vol 크기, len이 있으면 그 길이에서 잘라 짧게 줄임 */
  function playRec(ac, out, v, at, buf, rate, vol, len) {
    var src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.playbackRate.value = rate;
    g.gain.setValueAtTime(vol, at);
    var dur = buf.duration / rate;
    if (len && len < dur) { g.gain.setValueAtTime(vol, at + len * .5); g.gain.exponentialRampToValueAtTime(.0003, at + len); dur = len; }
    src.connect(g); g.connect(out);
    src.start(at); src.stop(at + dur + .005);
    src.onended = function () { try { src.disconnect(); g.disconnect(); } catch (e) {} };
    v.parts.push({ src: src, g: g });
    v.end = Math.max(v.end, at + dur + .005);
  }
  function pickRec() {
    var i = Math.floor(Math.random() * recs.length);
    if (recs.length > 1 && i === lastRec) i = (i + 1 + Math.floor(Math.random() * (recs.length - 1))) % recs.length;   /* 바로 전과 같은 것은 피하기 */
    lastRec = i;
    return recs[i];
  }

  function clack(foot) {
    if (!Y.sound || !Y.sound.on) return;
    var ac = Y.sound.ctx(), out = Y.sound.out();
    if (!ac || !out || ac.state !== 'running') return;   /* 아직 안 깨어났으면 쌓아 두지 않고 건너뜀 */
    try {
      var t = ac.currentTime + .002, fast = st.anim === 'run' || st.anim === 'dash';
      var r = foot === 'r', vol = KEY_VOL * (r ? KEY_VOL_R : 1) * (fast ? KEY_RUN_VOL : 1), len = fast ? KEY_RUN_LEN : 1;
      /* 너무 많이 겹치면 가장 오래된 소리를 바로 줄여 끈다 */
      voices = voices.filter(function (v) { return v.end > t; });
      while (voices.length >= KEY_VOICES) {
        voices.shift().parts.forEach(function (p) {
          try { p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + .006); p.src.stop(t + .01); } catch (e) {}
        });
      }
      var v = { parts: [], end: 0 };
      if (recs) {
        /* 실제 녹음: 6개 중 무작위, 속도 ±4%, J는 조금 느리고 작게, 달리기·대시는 조금 가볍고 짧게 */
        var buf = pickRec(), rate = (r ? KEY_REC_RATE_R : 1) * (1 + (Math.random() * 2 - 1) * KEY_REC_RATE);
        var rv = KEY_REC_VOL * (r ? KEY_REC_VOL_R : 1) * (fast ? KEY_RUN_VOL : 1) * (1 + (Math.random() * 2 - 1) * KEY_JITTER);
        playRec(ac, out, v, t, buf, rate, rv, fast ? buf.duration / rate * KEY_RUN_LEN : 0);
        /* 키캡이 올라올 때(90ms 뒤): 녹음 앞부분 "틱"만 작게 다시 */
        if (KEY_REC_UP_VOL > 0) playRec(ac, out, v, t + .09, pickRec(), rate * 1.08, rv * KEY_REC_UP_VOL, KEY_REC_UP_LEN);
        voices.push(v);
        return;
      }
      var hz = r ? KEY_HZ_R : 1;
      /* ① 앞에 서는 고음 "찰칵" (클릭 판이 튕기는 소리, 어택 즉시) */
      burst(ac, out, v, t, 'bandpass', jitter(KEY_CLICK_HZ * hz), .9, jitter(vol * KEY_CLICK_VOL), KEY_CLICK_LEN * len, true);
      /* ② 바로 뒤 단단하고 짧은 바닥 "탁" */
      burst(ac, out, v, t + jitter(KEY_THOCK_GAP), 'bandpass', jitter(KEY_THOCK_HZ * hz), KEY_THOCK_Q, jitter(vol * KEY_THOCK_VOL), KEY_THOCK_LEN * len);
      /* ③ 금속 판·스프링 울림 "핑" (아주 작게) */
      if (KEY_PING_VOL > 0) ping(ac, out, v, t + .001, jitter(KEY_PING_HZ * hz), jitter(vol * KEY_PING_VOL), KEY_PING_LEN * len);
      /* ④ 키캡이 올라오며 나는 또렷한 "틱" (키캡이 올라오는 90ms 뒤) */
      if (KEY_UP_VOL > 0) burst(ac, out, v, t + .09, 'bandpass', jitter(KEY_CLICK_HZ * .85 * hz), .9, jitter(vol * KEY_UP_VOL), KEY_CLICK_LEN, true);
      voices.push(v);
    } catch (e) {}
  }
  /* 대시 들어갈 때 한 번: 아래에서 위로 올라가는 "휘융~" (사용자가 이 소리로 정함) */
  function whoosh() {
    if (!Y.sound || !Y.sound.on) return;
    var ac = Y.sound.ctx(), out = Y.sound.out();
    if (!ac || !out || ac.state !== 'running') return;
    try {
      var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      o.type = 'triangle';
      o.frequency.setValueAtTime(260, t);
      o.frequency.exponentialRampToValueAtTime(1500, t + DASH_SWEEP);
      lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(DASH_VOL, t + DASH_SWEEP * .35);
      g.gain.exponentialRampToValueAtTime(.0005, t + DASH_SWEEP);
      o.connect(lp); lp.connect(g); g.connect(out);
      o.start(t); o.stop(t + DASH_SWEEP + .02);
      o.onended = function () { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch (e) {} };
    } catch (e) {}
  }

  /* ---------- 누르기 → 빠르기 ---------- */
  function step(foot) {
    if (!world || st.done) return;
    var now = performance.now();
    clack(foot);
    if (!st.started) st.started = now;
    st.taps.push({ t: now, w: foot === st.nextFoot ? 1 : SAME_FOOT });
    st.nextFoot = foot === 'l' ? 'r' : 'l';
    st.count++; st.lastTap = now; st.restSaid = false;
    var key = foot === 'l' ? els.keyL : els.keyR;
    key.classList.add('down'); clearTimeout(key._up); key._up = setTimeout(function () { key.classList.remove('down'); }, 90);
    if (st.count % 3 === 1) floatWord();
    if (st.count === 1) say(line(1), 2600);
    setKeys();
  }
  /* 최근 RATE_WINDOW초 동안 누른 횟수 → 1초당 */
  function tapRate(now) {
    while (st.taps.length && now - st.taps[0].t > RATE_WINDOW * 1000) st.taps.shift();
    var s = 0; for (var i = 0; i < st.taps.length; i++) s += st.taps[i].w;
    return s / RATE_WINDOW;
  }
  function speedFor(rate) {
    if (rate <= 0) return 0;
    if (rate <= WALK_RATE) return WALK_SPEED * rate / WALK_RATE;
    return WALK_SPEED + (RUN_SPEED - WALK_SPEED) * Math.min(1, (rate - WALK_RATE) / (MAX_RATE - WALK_RATE));
  }
  function setKeys() {
    els.keyL.classList.toggle('next', !st.done && st.nextFoot === 'l');
    els.keyR.classList.toggle('next', !st.done && st.nextFoot === 'r');
    els.keyL.disabled = els.keyR.disabled = st.done;
  }
  /* 매 프레임 부르지만 값이 바뀐 칸만 고친다 (휴대폰에서 글자 다시 그리기 줄이기) */
  function setText(node, v) { if (node._v !== v) { node._v = v; node.textContent = v; } }
  function updateHud() {
    var p = st.prog, w = p.toFixed(1) + '%';
    if (els.fill._w !== w) { els.fill._w = w; els.fill.style.width = w; els.bar.setAttribute('aria-valuenow', Math.round(p)); }
    setText(els.alt, fmt(st.done ? world.m.h : Math.min(world.m.h, altAt(st.dist))));
    setText(els.pill, st.done ? '정상' : !st.count ? '출발 전' : st.anim === 'dash' ? '대시 중' : p >= 80 ? '정상 코앞' : st.anim === 'run' ? '달리는 중' : st.speed > .05 ? '걷는 중' : '쉬는 중');
    var tg = fmt(crowd.together);
    setText(els.crowd, tg);
    /* 키캡 안내: 몇 번 눌렀거나 처음 6초가 지나면 숨김 */
    if (!els.hint._off && (st.count >= 6 || st.done || performance.now() - st.t0 > 6000)) { els.hint._off = true; els.hint.classList.add('off'); }
  }

  function arrive() {
    st.done = true; st.doneAt = performance.now();
    st.speed = 0; st.dash = false; st.anim = 'cheer'; player.setSpeed(0); player.play('cheer');
    Y.state.climbMs = st.started ? st.doneAt - st.started : 0;
    crowd.today++;
    say(line(100), 4000);
    setKeys(); updateHud();
    timers.push(setTimeout(function () {
      els.bottom.hidden = true;
      Y.goScene('summit');
    }, reduce ? 400 : TO_SUMMIT_MS));
  }

  function onKeyDown(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    /* 한글 입력 상태에서는 e.key가 'Process'로 오니 자판 위치(e.code)를 먼저 본다 */
    var c = e.code || '', k = (e.key || '').toLowerCase();
    if (['KeyF', 'KeyD', 'KeyS', 'KeyA', 'ArrowLeft'].indexOf(c) > -1 || ['f', 'd', 's', 'a', 'arrowleft', 'ㄹ', 'ㅇ', 'ㄴ', 'ㅁ'].indexOf(k) > -1) { e.preventDefault(); step('l'); }
    else if (['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'ArrowRight'].indexOf(c) > -1 || ['j', 'k', 'l', ';', 'arrowright', 'ㅓ', 'ㅏ', 'ㅣ'].indexOf(k) > -1) { e.preventDefault(); step('r'); }
  }

  /* ---------- 대시 효과 ----------
   * fx: 0(없음) → 1(대시 중), 부드럽게 오르내림. 끄고 켜는 건 이 값 하나로
   * 바람 줄기: 캐릭터 둘레를 앞 → 뒤로 스쳐 가는 흰 선 (캐릭터 기준 좌표라 방향이 꺾여도 따라감)
   * 먼지: 발밑에서 튀어 땅에 남는 작은 덩어리 (세상 좌표)
   * 개수를 정해 두고(인스턴스 1개씩) 돌려 쓴다. 움직임 줄이기 설정이면 만들지 않는다 */
  var wind;
  function makeWind() {
    if (reduce) return null;
    var nS = low ? 10 : 20, nD = low ? 6 : 12;
    var sMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, .03, 1), new THREE.MeshBasicMaterial({ color: C.white, transparent: true, opacity: .75, depthWrite: false }), nS);
    var dMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.13, 0), new THREE.MeshBasicMaterial({ color: mix(PAL.dirt, C.white, .35), transparent: true, opacity: .8, depthWrite: false }), nD);
    var w = { s: sMesh, d: dMesh, S: [], D: [], sAcc: 0, dAcc: 0 };
    [sMesh, dMesh].forEach(function (im) { im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); });
    for (var i = 0; i < nS; i++) w.S.push({ t: 1, life: 1, lat: 0, h: 0, f: 0, v: 0, len: 1 });
    for (i = 0; i < nD; i++) w.D.push({ t: 1, life: 1, p: new THREE.Vector3(), vel: new THREE.Vector3(), s: 1 });
    return w;
  }
  var _wq = new THREE.Quaternion(), _ws = new THREE.Vector3(), _wp = new THREE.Vector3(), _wm = new THREE.Matrix4(), _wy = new THREE.Vector3(0, 1, 0), _w0 = new THREE.Vector3(0, 0, 0);
  function free(list) { for (var i = 0; i < list.length; i++) if (list[i].t >= list[i].life) return list[i]; return null; }
  function updateWind(dt, fx, pos, tan) {
    if (!wind) return;
    if (fx === 0 && !wind.alive) return;   /* 쉬는 동안은 GPU로 다시 보내지 않음 */
    var heading = Math.atan2(tan.x, tan.z), rx = tan.z, rz = -tan.x, a, i;   /* (rx, rz): 진행 방향 오른쪽 */
    _wq.setFromAxisAngle(_wy, heading);
    /* 새로 띄우기: fx만큼 (대시가 풀리면 점점 줄어듦) */
    wind.sAcc += dt * 34 * fx; wind.dAcc += dt * 16 * fx;
    while (wind.sAcc >= 1) {
      wind.sAcc--; a = free(wind.S); if (!a) break;
      var side = Math.random() < .5 ? -1 : 1;
      a.t = 0; a.life = .28 + Math.random() * .14; a.lat = side * (.35 + Math.random() * .7); a.h = .15 + Math.random() * 1.6;
      a.f = 1 + Math.random() * 1.2; a.v = 7 + Math.random() * 3; a.len = .6 + Math.random() * .6;
    }
    while (wind.dAcc >= 1) {
      wind.dAcc--; a = free(wind.D); if (!a) break;
      var sd = (Math.random() - .5) * .35;
      a.t = 0; a.life = .45 + Math.random() * .25; a.s = .5 + Math.random() * .6;
      a.p.set(pos.x + rx * sd - tan.x * .25, pos.y + .05, pos.z + rz * sd - tan.z * .25);
      a.vel.set(-tan.x * (.6 + Math.random() * .8) + rx * (Math.random() - .5), .9 + Math.random() * .8, -tan.z * (.6 + Math.random() * .8) + rz * (Math.random() - .5));
    }
    /* 움직이기 · 그리기 (살아 있지 않으면 크기 0) */
    wind.alive = 0;
    for (i = 0; i < wind.S.length; i++) {
      a = wind.S[i];
      if (a.t < a.life) {
        a.t += dt; wind.alive++; a.f -= a.v * dt;
        var k = Math.sin(Math.min(1, a.t / a.life) * Math.PI);
        _wp.set(pos.x + rx * a.lat + tan.x * a.f, pos.y + a.h, pos.z + rz * a.lat + tan.z * a.f);
        _ws.set(1, 1, a.len * k + .001);
        _wm.compose(_wp, _wq, _ws);
      } else _wm.compose(_w0, _wq, _ws.set(0, 0, 0));
      wind.s.setMatrixAt(i, _wm);
    }
    for (i = 0; i < wind.D.length; i++) {
      a = wind.D[i];
      if (a.t < a.life) {
        a.t += dt; wind.alive++; a.vel.y -= 3.2 * dt; a.p.addScaledVector(a.vel, dt);
        var u = Math.min(1, a.t / a.life), sc = a.s * (.6 + u * .8) * (1 - u * u);
        _wm.compose(a.p, _wq, _ws.set(sc, sc * .8, sc));
      } else _wm.compose(_w0, _wq, _ws.set(0, 0, 0));
      wind.d.setMatrixAt(i, _wm);
    }
    wind.s.instanceMatrix.needsUpdate = true; wind.d.instanceMatrix.needsUpdate = true;
  }

  /* 속도선: 화면 가장자리 → 가운데로 모이는 흰 쐐기. 20분의 1초마다 새로 뿌려 깜빡이는 만화 느낌 */
  var lines = { t: 0, on: false, w: 0, h: 0 };
  var LINE_PINK = '#' + mix(C.primary, C.white, .55).getHexString();
  function drawSpeedLines(dt, fx) {
    var cv = els.speed; if (!cv) return;
    if (fx < .02) { if (lines.on) { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); lines.on = false; } return; }
    lines.t -= dt; if (lines.t > 0 && lines.on) return;
    lines.t = .05; lines.on = true;
    var s = ctx.ui.size(), dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = Math.round(s.w * dpr), H = Math.round(s.h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var g = cv.getContext('2d'), cx = W / 2, cy = H * .46, n = low ? DASH_LINES >> 1 : DASH_LINES;
    g.clearRect(0, 0, W, H);
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      /* 이 방향으로 화면 가장자리까지 거리 → 거기서 안쪽으로 25~50%만 들어옴 (가운데 캐릭터는 가리지 않게) */
      var edge = Math.min(Math.abs((ca > 0 ? W - cx : cx) / (ca || 1e-6)), Math.abs((sa > 0 ? H - cy : cy) / (sa || 1e-6)));
      var R = edge * 1.1, rin = edge * (.45 + Math.random() * .25 + (1 - fx) * .2), half = (2.5 + Math.random() * 4.5) * dpr;
      g.globalAlpha = fx * (.35 + Math.random() * .45);
      g.fillStyle = i % 5 ? '#fff' : LINE_PINK;
      g.beginPath();
      g.moveTo(cx + ca * rin, cy + sa * rin);
      g.lineTo(cx + ca * R - sa * half, cy + sa * R + ca * half);
      g.lineTo(cx + ca * R + sa * half, cy + sa * R - ca * half);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /* ---------- 카메라 ---------- */
  /* 산이 시야를 막지 않게(2026-11-24): 카메라 → 캐릭터 머리 사이 땅을 몇 군데 재 보고,
     비탈이 그 선 위로 솟아 있으면 그 비탈을 넘겨 볼 수 있을 만큼 카메라를 올린다(최대 CAM_LIFT_MAX m) */
  var CAM_LIFT_MAX = 14, CAM_CLEAR = .7;
  function clearView(cp, p) {
    var headY = p.y + 1.4, need = cp.y;
    for (var i = 1; i <= 10; i++) {
      var t = i / 11, x = cp.x + (p.x - cp.x) * t, z = cp.z + (p.z - cp.z) * t;
      var h = world.grid.at(x, z) + CAM_CLEAR;
      var y = (h - headY * t) / (1 - t);   /* 이 높이 이상이어야 이 점 위로 선이 지나간다 */
      if (y > need) need = y;
    }
    cp.y = Math.min(need, cp.y + CAM_LIFT_MAX);
  }
  var camPos, camLook, wantPos, wantLook, P, T, UP, snap, _ca = new THREE.Vector3(), _cb = new THREE.Vector3();

  /* ---------- 장면 약속: enter · exit · frame ---------- */
  Y.register('climb', {
    enter: function (c) {
      ctx = c; THREE = c.THREE; player = c.player;
      var id = c.mtId, m = Y.MTS[id];
      timers = [];
      camPos = new THREE.Vector3(); camLook = new THREE.Vector3(); wantPos = new THREE.Vector3(); wantLook = new THREE.Vector3();
      P = new THREE.Vector3(); T = new THREE.Vector3(); UP = new THREE.Vector3(0, 1, 0); snap = true;
      SUN_DIR = new THREE.Vector3(-.55, 1, .35).normalize();

      scene = new THREE.Scene();
      sky = Y.makeSky(); scene.add(sky);
      var L = Y.lights(); scene.add(L[0]); sun = L[1];
      sun.castShadow = true;
      var sm = low ? 1024 : Y.mobile ? 1024 : 2048;
      sun.shadow.mapSize.set(sm, sm);
      sun.shadow.camera.left = -26; sun.shadow.camera.right = 26; sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -26;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = .04;
      scene.add(sun); scene.add(sun.target);

      player.object.position.set(0, 0, 0); player.setSpeed(0); player.play('idle');
      scene.add(player.object);
      wind = makeWind(); lines = { t: 0, on: false };
      npcs = NPC_NAMES.map(function (name, n) {
        var p = Y.createPlayer({ accent: NPC_ACC[n], scale: .94 + (n % 3) * .04 });
        p.object.traverse(function (o) { o.castShadow = false; });   /* 그림자는 나만 (휴대폰 부담 줄이기) */
        scene.add(p.object);
        return { p: p, name: name, d: 0, speed: 0, lat: 0, latGoal: 0, rest: 0, tag: null };
      });

      st = { count: 0, taps: [], rate: 0, speed: 0, dist: 0, prog: 0, nextFoot: 'l', lastTap: 0, started: 0, done: false, doneAt: 0, sayUntil: 0, lastSay: '', restSaid: false, ranSaid: false, anim: 'idle', marks: {}, dash: false, dashT: 0, dashSaid: false, fx: 0, t0: 0 };
      crowd = { together: 140 + Math.round(m.h / 9) + Math.floor(Math.random() * 40), today: Math.round(m.h / 40) + Math.floor(Math.random() * 12), next: 0 };
      makeUi(m);
      onKey = onKeyDown; document.addEventListener('keydown', onKey);

      return loadTerrain(id).then(function (data) {
        var T0 = data ? fromData(m, data) : generated(id, m);
        world = buildWorld(id, m, T0); world.m = m; world.id = id;
        scene.fog = new THREE.Fog(PAL.skyLow, 50, Math.max(300, world.S * 1.3));
        if (world.credit) c.ui.setCredit(world.credit);
        npcs.forEach(function (n, k) { n.d = 8 + k * 9 + Math.random() * 6; n.speed = .9 + Math.random() * .9; n.lat = n.latGoal = (Math.random() < .5 ? -1 : 1) * (.55 + Math.random() * .45); n.rest = 0; });
        st.t0 = performance.now();
        setKeys(); updateHud();
        say(line(0), 4000);
      });
    },

    exit: function () {
      document.removeEventListener('keydown', onKey);
      (timers || []).forEach(clearTimeout); timers = [];
      if (player && player.object.parent) player.object.parent.remove(player.object);
      if (scene) { Y.disposeObject(scene); if (sun) sun.dispose(); }
      if (styleEl) styleEl.remove();
      var cam = ctx && ctx.camera;   /* 대시로 넓힌 시야각 되돌리기 */
      if (cam && cam.userData.baseFov && cam.fov !== cam.userData.baseFov) { cam.fov = cam.userData.baseFov; cam.updateProjectionMatrix(); }
      scene = sky = sun = world = npcs = styleEl = els = wind = null;
    },

    frame: function (dt) {
      if (!world) return;
      var now = performance.now(), m = world.m;

      /* 빠르기 → 목표 속도 → 서서히 가속 · 감속 */
      if (!st.done) {
        var r = tapRate(now);
        st.rate += (r - st.rate) * Math.min(1, dt * 5);
        /* 대시: 달리는 중에 DASH_RATE 이상을 DASH_HOLD초 이어 가면 들어가고, DASH_EXIT_RATE 아래로 내려오면 풀림 */
        var running = st.anim === 'run' || st.anim === 'dash';
        st.dashT = running && st.rate >= DASH_RATE ? st.dashT + dt : 0;
        if (!st.dash && st.dashT >= DASH_HOLD) st.dash = true;
        else if (st.dash && (st.rate < DASH_EXIT_RATE || !running)) st.dash = false;
        var goal = Math.min(MAX_SPEED, st.dash ? DASH_SPEED : speedFor(st.rate));
        var up = st.speed >= RUN_SPEED - .01 ? (DASH_SPEED - RUN_SPEED) / DASH_ACCEL : RUN_SPEED / ACCEL;
        var down = goal > 0 && st.speed > RUN_SPEED ? (DASH_SPEED - RUN_SPEED) / DASH_EASE : RUN_SPEED / DECEL;
        st.speed = goal > st.speed ? Math.min(goal, st.speed + up * dt) : Math.max(goal, st.speed - down * dt);
        st.dist = Math.min(world.len, st.dist + st.speed * dt);
        st.prog = st.dist / world.len * 100;
        /* 모션: 달리기는 RUN_RATE 이상에서 들어가고 한 번 아래로 내려와야 빠짐 */
        var anim = st.speed < .06 ? 'idle' : st.dash ? 'dash' : (st.rate >= RUN_RATE || (running && st.rate >= RUN_RATE - 1)) ? 'run' : 'walk';
        if (anim !== st.anim) {
          st.anim = anim; player.play(anim);
          if (anim === 'run' && !st.ranSaid) { st.ranSaid = true; say(RUN_LINE, 2400); }
          if (anim === 'dash') { whoosh(); floatWord(DASH_WORD, true); if (!st.dashSaid) { st.dashSaid = true; say(DASH_LINE, 2400); } }
        }
        player.setSpeed(st.speed);
        [20, 50, 80].forEach(function (b) { if (st.prog >= b && !st.marks[b]) { st.marks[b] = true; say(line(b), 3000); } });
        if (st.count && now - st.lastTap > 2700 && st.speed < .05 && !st.restSaid) { st.restSaid = true; say(REST_LINES[Math.floor(Math.random() * REST_LINES.length)], 3200); }
        if (st.dist >= world.len - .01) { st.prog = 100; arrive(); }
      }
      placeOnPath(player.object, st.dist, 0);
      player.update(dt);
      pathAt(st.dist, P, T);

      /* 대시 효과 세기: 켜질 때는 0.25초, 꺼질 때는 0.5초쯤 */
      st.fx += ((st.dash ? 1 : 0) - st.fx) * Math.min(1, dt * (st.dash ? 8 : 4));
      if (st.fx < .005) st.fx = 0;
      updateWind(dt, st.fx, player.object.position, T);
      var gl = (st.fx * (reduce ? .5 : 1)).toFixed(2);   /* 움직임 줄이기면 가장자리 빛만 약하게 */
      if (els.glow._o !== gl) { els.glow._o = gl; els.glow.style.opacity = gl; }

      /* 가짜 등산객: 각자 속도로 오르고, 뒤로 처지면 앞쪽에 새로 나타남 */
      npcs.forEach(function (n, k) {
        if (n.rest > 0) n.rest -= dt; else if (Math.random() < dt * .03) n.rest = 2 + Math.random() * 4;
        var v = n.rest > 0 ? 0 : n.speed;
        n.d += v * dt;
        var rel = n.d - st.dist;
        if (rel < -3) { n.d = st.dist + 25 + Math.random() * 30; n.lat = n.latGoal = (Math.random() < .5 ? -1 : 1) * (.55 + Math.random() * .45); }
        if (rel > 70) n.d = st.dist + 70;
        n.d = Math.max(0, Math.min(world.len - 3 - k * .8, n.d));
        var g = Math.abs(rel) < 2.2 ? (n.latGoal < 0 ? -1.1 : 1.1) : n.latGoal;   /* 나와 가까우면 길 가장자리로 비켜 줌 */
        n.lat += (g - n.lat) * Math.min(1, dt * 3);
        placeOnPath(n.p.object, n.d, n.lat);
        n.p.setSpeed(v); n.p.play(v > 0 ? 'walk' : 'idle'); n.p.update(dt);
        n.p.object.visible = !st.done || n.d < world.len - 2;
      });

      /* 카메라: 뒤에서 살짝 위. 달리면 조금 물러남. 정상에서는 천천히 한 바퀴 */
      var heading = Math.atan2(T.x, T.z), run = (st.anim === 'run' || st.anim === 'dash') && !reduce ? 1 : 0, fxm = reduce ? 0 : st.fx;
      if (st.done && !reduce) {
        var a = (now - st.doneAt) / 1000 * .22 + heading + Math.PI;
        wantPos.set(P.x + Math.sin(a) * 7.5, P.y + 3.8, P.z + Math.cos(a) * 7.5);
        wantLook.set(P.x, P.y + 1.3, P.z);
      } else {
        var back = 5.6 + run * .9 + fxm * .5;
        /* 오르막·내리막에서도 앞길이 보이게: 뒤 · 앞 길 높이를 따라간다 */
        pathAt(st.dist - back, _cb); pathAt(st.dist + 4, _ca);
        wantPos.copy(P).addScaledVector(T, -back); wantPos.y = Math.max(P.y, _cb.y) + 3.1;
        /* 대시: 굽은 길에서 카메라가 길 밖(나무 속)으로 나가지 않게, 길 위 뒤쪽 점으로 당긴다 (나무는 길에서 5m 밖에만 있음) */
        /* 지그재그 길에서 길 위 점이 직선으로 너무 가까우면(옆에서 비추게 됨) 덜 당기고, 출발 직후(뒤에 길이 없음)엔 안 당김 */
        var pull = st.dist > back ? st.fx * smooth(back * .4, back * .7, Math.hypot(_cb.x - P.x, _cb.z - P.z)) : 0;
        if (pull > 0) { wantPos.x += (_cb.x - wantPos.x) * pull; wantPos.z += (_cb.z - wantPos.z) * pull; }
        wantLook.copy(P).addScaledVector(T, 3); wantLook.y = (P.y + _ca.y) / 2 + .6;
      }
      var gy = world.grid.at(wantPos.x, wantPos.z) + 1.2;
      if (wantPos.y < gy) wantPos.y = gy;
      clearView(wantPos, P);
      if (snap) { camPos.copy(wantPos); camLook.copy(wantLook); snap = false; }
      /* 빠를수록 바짝 따라감 (늦게 따라오면 굽은 길에서 모서리를 가로질러 나무 속에 들어감) */
      var k1 = Math.min(1, dt * (st.done ? 1.6 : 5 + Math.max(0, st.speed - RUN_SPEED) * 2));
      camPos.lerp(wantPos, k1); camLook.lerp(wantLook, k1);
      var gy2 = world.grid.at(camPos.x, camPos.z) + 1.2;   /* 따라가는 중간에도 땅 아래로 안 들어가게 */
      if (camPos.y < gy2) camPos.y = gy2;
      clearView(camPos, P);
      var cam = ctx.camera;
      cam.position.copy(camPos); cam.lookAt(camLook);
      /* 대시: 시야각을 살짝 넓히고 아주 약하게 흔들림 (움직임 줄이기면 안 함) */
      var baseFov = cam.userData.baseFov || cam.fov, fov = baseFov + DASH_FOV * fxm;
      if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      if (fxm > 0 && DASH_SHAKE) {
        var sh = DASH_SHAKE * fxm, ts = now / 1000;
        cam.position.x += (Math.sin(ts * 47) + Math.sin(ts * 31.7)) * .5 * sh;
        cam.position.y += (Math.sin(ts * 53.3) + Math.sin(ts * 23.1)) * .5 * sh;
      }
      sky.position.copy(cam.position);

      /* 그림자 카메라가 나를 따라감 */
      sun.target.position.copy(P);
      sun.position.copy(P).addScaledVector(SUN_DIR, 80);

      /* 같이 오르는 사람 수: 몇 초마다 조금씩 바뀜 */
      if (now > crowd.next) { crowd.next = now + 2500 + Math.random() * 3000; crowd.together = Math.max(40, crowd.together + Math.round(Math.random() * 6 - 3)); }
      updateHud();

      ctx.renderer.render(scene, cam);
      drawSpeedLines(dt, st.fx);

      /* 이름표 · 말풍선 */
      placeEl(els.meTag, player.object, 2.0, 40);
      if (!els.bubble.classList.contains('off')) els.meTag.style.display = 'none';
      npcs.forEach(function (n) { placeEl(n.tag, n.p.object, 1.95, 34); if (!n.p.object.visible) n.tag.style.display = 'none'; });
      if (now > st.sayUntil) els.bubble.classList.add('off');
      placeEl(els.bubble, player.object, 2.2, 60);
    }
  });

  /* 시험용으로 숫자 보기 (콘솔에서 YAHO.climbDebug()) */
  /* 카메라에서 가장 가까운 나무 줄기까지 거리(m, 땅 위 가로). 대시 시험용: 1.5보다 작으면 나무 속에 들어갈 수 있음 */
  function camTree() {
    var c = ctx.camera.position, best = 1e9;
    world.trees.forEach(function (t) { var d = Math.hypot(t[0] - c.x, t[2] - c.z) - t[3] * 1.1; if (d < best) best = d; });
    return +best.toFixed(2);
  }
  function camInfo() { var c = ctx.camera.position; return { cam: [c.x, c.y, c.z].map(function (v) { return +v.toFixed(1); }), ground: +world.grid.at(c.x, c.z).toFixed(1), player: P ? [P.x, P.y, P.z].map(function (v) { return +v.toFixed(1); }) : null }; }
  Y.climbDebug = function () { return world && st ? { camTree: camTree(), rate: +st.rate.toFixed(2), speed: +st.speed.toFixed(2), anim: st.anim, dash: st.dash, fx: +st.fx.toFixed(2), dist: +st.dist.toFixed(1), len: +world.len.toFixed(1), prog: +st.prog.toFixed(1), alt: Math.round(altAt(st.dist)), real: world.real, done: st.done, walkSec: Math.round(world.len / WALK_SPEED), cam: camInfo() } : null; };
})();
