/* game/summit.js — 정상 전망데크 장면 (2026-11-04, 업무 ④)
 * docs/3d-game-plan.md 3-1 ~ 3-4. 등반 장면과 이어지지 않는 별도 장면(구름 전환으로 넘어옴)
 *   - 반원 나무 데크 + 나무 난간 + 가운데 정상석(산 이름·높이). 바깥(둥근 쪽, -Z)은 절벽 쪽 탁 트인 풍경, 안쪽(곧은 쪽, +Z)은 바위·숲
 *   - 이동: PC WASD·방향키(Shift 달리기) + 마우스 끌어 둘러보기
 *           휴대폰 떠오르는 조이스틱: 입력칸 위 왼쪽 절반 아무 데나 엄지를 대면 그 자리에 생기고 떼면 사라짐. 오른쪽 절반 끌기 = 둘러보기
 *   - 소리 지르기: 아래 말풍선 입력칸 + ↑(Enter). 캐릭터는 말하지 않는다(brand.md). 몇 번이든 외칠 수 있다
 *   - 보는 방향 판정: 캐릭터 앞으로 선을 그어 처음 닿는 게 트인 난간(가까이)이면 메아리, 아니면 글자가 툭 떨어짐
 *   - 소리: 들어오면 바람 소리 + 읽어 주기(TTS) 항상 켜짐, 나가면 꺼짐. 외치는 동안 바람을 살짝 낮춤
 *   - 하산: 오른쪽 위(왼쪽 위 "← 산 확인"과 같은 줄) 작은 알약 + 확인 한 번 (2026-11-04)
 * 약속: YAHO.register('summit', { enter(ctx), exit(), frame(dt), resize }) — game/common.js 맨 위 설명
 */
(function () {
  'use strict';
  if (!window.YAHO) return;

  /* ===== 바꾸기 쉬운 숫자 ===== */
  var WALK_SPEED = 2.0;       /* 걷기 (m/초) */
  var RUN_SPEED = 3.8;        /* 달리기 (PC Shift · 조이스틱 끝까지 밀기) */
  var ACCEL = 8;              /* 속도가 붙는 빠르기 (클수록 바로 붙음) */
  var TURN = 10;              /* 몸 돌리는 빠르기 */
  var ECHO_DIST = 2.2;        /* 트인 난간이 이 거리(m) 안에 있어야 메아리 */
  var ECHO_COUNT = 2;         /* 메아리 횟수 (글자·읽어 주기 둘 다, 첫 외침 빼고) */
  var ECHO_GAP = 1.2;         /* 메아리 사이 간격 (초) */
  var ECHO_FADE = [.5, .25];  /* 메아리마다 글자 진하기 */
  var ECHO_VOL = [.4, .16];   /* 메아리마다 읽어 주기 소리 크기 */
  var FLY_SPEED = 9;          /* 메아리 글자가 날아가는 첫 속도 (m/초). 약 20m 날아감 */
  var SHOUT_FACE_CAMERA = true; /* 외칠 때 캐릭터가 화면이 보는 쪽으로 돌아섬 */
  var DECK_R = 7.5;           /* 데크 반지름 (m) */
  var BODY_R = .45;           /* 캐릭터가 난간·물건에 다가갈 수 있는 거리 */
  var TTS_VOL = 1;            /* 외치기(읽어 주기) 소리 크기. 메아리는 ECHO_VOL */
  var WIND_VOL = .35;         /* 바람 소리 크기. 외치기 10 : 바람 3.5 (2026-11-04 사용자 결정) */
  var WIND_DUCK = .15;        /* 외치는 동안 바람 소리 (살짝 낮췄다가 돌아옴) */
  var JOY_R = 56;             /* 떠오르는 조이스틱 반지름 (px, 휴대폰) */
  var SHOW_PC_JOY = true;     /* PC(마우스)에서도 입력칸 위 왼쪽에 작은 조이스틱을 늘 보이게 (2026-11-04 "일단" 넣음, 끄려면 false) */
  var PC_JOY_R = 44;          /* PC 조이스틱 반지름 (px) */
  var GUIDE_MS = 4500;        /* 처음 안내가 떠 있는 시간 */
  var EXAMPLE = '과제 마감 세 개가 한 주에 몰렸어!';   /* 입력칸 기본값 (design.md: 기본값은 미리 채움) */

  var THREE = window.THREE, Y = window.YAHO, C = Y.C, PAL = Y.PAL, mix = Y.mix, toon = Y.toon, smooth = Y.smooth, mulberry = Y.mulberry, fmt = Y.fmt;
  var reduce = Y.reduce, low = Y.low;
  var ctx, scene, sky, sun, player, styleEl, els, m, id;
  var segs, blocks;        /* 판정·충돌: 난간 선분 { a, b, open } · 둥근 물건 { x, z, r } */
  var st, chars, timers, offs, floatClouds;
  var cam = { yaw: 0, pitch: .26, dist: 4.6 };
  var _v = new THREE.Vector3(), _t = new THREE.Vector3();

  /* ---------- 땅 높이: 데크 자리는 평평, 둥근 쪽 바깥은 절벽으로 뚝, 곧은 쪽 안쪽은 숲 언덕 ---------- */
  function groundH(x, z) {
    var R = DECK_R, r = Math.hypot(x, z);
    var inner = smooth(.6, 4, Math.max(z, r - R));
    var rise = smooth(2, 45, z) * 7 + smooth(R + 2, R + 20, Math.abs(x)) * smooth(-6, 6, z) * 2;
    var n = (Math.sin(x * .37 + 1.3) * Math.cos(z * .29) + Math.sin(x * .11 - z * .17) * 1.6) * .35;
    var h = -.3 + inner * (rise + n);
    h -= smooth(2, -4, z) * Math.pow(Math.max(0, r - R - .7), 1.45) * 2.4;
    return Math.max(-95, h);
  }

  /* ---------- 장면 만들기 ---------- */
  function build() {
    var R = DECK_R, rnd = mulberry(id.length * 131 + m.h);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(PAL.skyLow, 70, 520);
    sky = Y.makeSky(); scene.add(sky);
    var L = Y.lights ? Y.lights() : [new THREE.HemisphereLight(mix(C.white, C.info, .25), mix(C.success, C.white, .3), 1.15), new THREE.DirectionalLight(mix(C.white, C.warning, .12), 2.1)];
    scene.add(L[0]); sun = L[1];
    sun.position.set(-30, 50, 22); sun.castShadow = true;
    var sm = low ? 512 : 1024;
    sun.shadow.mapSize.set(sm, sm);
    var sc = sun.shadow.camera; sc.left = sc.bottom = -13; sc.right = sc.top = 13; sc.near = 1; sc.far = 140;
    sun.shadow.bias = -.0008; sun.shadow.normalBias = .04;
    scene.add(sun); scene.add(sun.target);

    /* 땅 */
    var W = 170, S = low ? 80 : 120, g = new THREE.PlaneGeometry(W, W, S, S);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, 10);
    var p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), h = groundH(x, z);
      p.setY(i, h);
      var k = Math.sin(x * .7) * Math.cos(z * .6);
      if (h < -1.2) c.copy(k > 0 ? PAL.rock : PAL.rockDark);
      else c.copy(k > .3 ? PAL.grassLight : PAL.grass);
      if (Math.hypot(x, z) < R + 1.5 && z < .8) c.copy(PAL.rockDark);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    var ground = new THREE.Mesh(g, toon(C.white, { vertexColors: true }));
    ground.receiveShadow = true; scene.add(ground);

    buildDeck(R);
    buildStone();
    buildBenches();
    buildTrees(rnd);
    buildRocks(rnd, R);
    buildFar(rnd);
    buildClouds(rnd);
    /* ▼ 실제 풍경(실제 지형 능선) 붙일 자리 — 이번에는 만들지 않음 (docs/3d-game-plan.md 3-3)
     *   assets/terrain/<id>.json + <id>.png (Terrarium: 높이 = R×256 + G + B÷256 − 32768, 북쪽이 위, 가운데가 정상)
     *   1) 그림을 읽어 정상(json.summit)에서 사방으로 선을 뻗어, 방향마다 "눈높이에서 보이는 가장 높은 각도"를 구한다
     *   2) buildFar()의 고리(ring) 꼭대기 높이를 그 값으로 바꾼다 → 진짜 주변 산 능선. json.credit은 ctx.ui.setCredit()으로 화면 밖에
     *   3) 파일로 열 때는 assets/terrain/<id>.js(window.YAHO_TERRAIN[id]) — climb.js loadTerrain()을 YAHO로 옮겨 같이 쓰면 된다 */
  }

  function buildDeck(R) {
    var wood = mix(C.warning, C.text, .45), wood2 = mix(C.warning, C.text, .52), dark = PAL.trunk;
    /* 받침 (반원 두께) */
    var base = new THREE.Mesh(new THREE.CylinderGeometry(R + .12, R + .12, .3, 48, 1, false, Math.PI / 2, Math.PI), toon(dark));
    base.position.y = -.17; base.receiveShadow = true; scene.add(base); Y.outline(base, .03);
    /* 판자: 곧은 쪽과 나란히, 사이 틈으로 받침 색이 보인다 */
    var mA = toon(wood), mB = toon(wood2), PW = .32, GAP = .04;
    for (var z = -PW / 2 - .02, n = 0; z > -R; z -= PW + GAP, n++) {
      var len = 2 * Math.sqrt(Math.max(0, R * R - (Math.abs(z) + PW / 2) * (Math.abs(z) + PW / 2))) + .1;
      if (len < .4) break;
      var pl = new THREE.Mesh(new THREE.BoxGeometry(len, .07, PW), n % 3 ? mA : mB);
      pl.position.set(0, -.035, z); pl.receiveShadow = true; scene.add(pl);
    }
    /* 난간: 둥근 쪽 18칸 + 곧은 쪽 12칸. 기둥·위 가로대·가운데 가로대를 한꺼번에 그림(인스턴스) */
    var pts = [], arcN = 18, strN = 12, i;
    for (i = 0; i <= arcN; i++) { var f = i / arcN * Math.PI; pts.push(new THREE.Vector2(R * Math.cos(f), -R * Math.sin(f))); }
    var arcPts = pts.slice(), strPts = [];
    for (i = 0; i <= strN; i++) strPts.push(new THREE.Vector2(-R + i / strN * 2 * R, 0));
    segs = [];
    function addSegs(list, isArc) {
      for (var k = 1; k < list.length; k++) {
        var a = list[k - 1], b = list[k], mz = (a.y + b.y) / 2;
        segs.push({ a: a, b: b, open: isArc && mz < -1.2 });
      }
    }
    addSegs(arcPts, true); addSegs(strPts, false);
    var posts = arcPts.concat(strPts.slice(1, -1));
    var mWood = toon(mix(C.warning, C.text, .5));
    var postM = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, 1.08, .13), mWood, posts.length);
    var o = new THREE.Object3D();
    posts.forEach(function (q, k) { o.position.set(q.x, .54, q.y); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); postM.setMatrixAt(k, o.matrix); });
    postM.castShadow = true; scene.add(postM); Y.outline(postM, .02);
    [1.02, .56].forEach(function (y, n) {
      var rail = new THREE.InstancedMesh(new THREE.BoxGeometry(1, n ? .07 : .1, n ? .06 : .12), mWood, segs.length);
      segs.forEach(function (s, k) {
        var dx = s.b.x - s.a.x, dz = s.b.y - s.a.y;
        o.position.set((s.a.x + s.b.x) / 2, y, (s.a.y + s.b.y) / 2);
        o.rotation.set(0, -Math.atan2(dz, dx), 0); o.scale.set(Math.hypot(dx, dz) + .06, 1, 1); o.updateMatrix();
        rail.setMatrixAt(k, o.matrix);
      });
      rail.castShadow = true; scene.add(rail); Y.outline(rail, .02);
    });
  }

  /* 정상석: 앞뒤 두 면에 산 이름(세로) + 최고봉·높이 */
  var STONE = { x: 0, z: -2.2 };
  function buildStone() {
    var grp = new THREE.Group(); grp.position.set(STONE.x, 0, STONE.z);
    var geo = new THREE.BoxGeometry(1.05, 1.75, .6, 4, 6, 3);
    if (Y.roundBox) Y.roundBox(geo, .22);
    var rock = new THREE.Mesh(geo, toon(PAL.rock));
    rock.position.y = .9; rock.castShadow = true; rock.receiveShadow = true; grp.add(rock); Y.outline(rock, .03);
    var baseR = new THREE.Mesh(new THREE.DodecahedronGeometry(.75, 0), toon(PAL.rockDark));
    baseR.scale.set(1.15, .32, .8); baseR.position.y = .1; baseR.castShadow = true; grp.add(baseR); Y.outline(baseR, .03);
    var sub = (m.peak && m.peak !== '정상' ? m.peak + ' ' : '') + fmt(m.h) + 'm';
    var tex = Y.textTexture([m.name, sub], 256, 512, true);
    var plateM = toon(C.white, { map: tex });
    [1, -1].forEach(function (sd) {
      var pl = new THREE.Mesh(new THREE.PlaneGeometry(.66, 1.32), plateM);
      pl.position.set(0, .98, sd * .312); if (sd < 0) pl.rotation.y = Math.PI;
      grp.add(pl);
    });
    scene.add(grp);
    blocks = [{ x: STONE.x, z: STONE.z, r: .62 }];
  }

  /* 벤치 2개: 곧은 난간 앞, 절벽 쪽을 보고 */
  function buildBenches() {
    var mW = toon(mix(C.warning, C.text, .4)), mL = toon(PAL.trunk);
    [-4.3, 4.3].forEach(function (bx) {
      var b = new THREE.Group(); b.position.set(bx, 0, -1.05);
      var seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, .08, .46), mW); seat.position.y = .46; seat.castShadow = true; b.add(seat); Y.outline(seat, .02);
      var back = new THREE.Mesh(new THREE.BoxGeometry(1.7, .3, .06), mW); back.position.set(0, .78, .22); back.castShadow = true; b.add(back); Y.outline(back, .02);
      [-.7, .7].forEach(function (lx) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(.08, .46, .4), mL); leg.position.set(lx, .23, 0); b.add(leg); Y.outline(leg, .02);
      });
      scene.add(b);
      blocks.push({ x: bx - .5, z: -1.05, r: .42 }, { x: bx + .5, z: -1.05, r: .42 });
    });
  }

  function placeInstances(mesh, list, fn) {
    var o = new THREE.Object3D();
    list.forEach(function (it, k) { fn(o, it); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /* 숲: 안쪽(곧은 쪽 뒤)과 양옆 */
  function buildTrees(rnd) {
    var want = low ? 40 : 75, list = [], tries = 0;
    while (list.length < want && tries++ < 2000) {
      var x = (rnd() - .5) * 80, z = -4 + rnd() * 48;
      var r = Math.hypot(x, z);
      if (r < DECK_R + 2.5 || (z < 5 && Math.abs(x) < DECK_R + 3)) continue;
      var h = groundH(x, z);
      if (h < -1.2) continue;
      list.push({ x: x, z: z, y: h, s: .8 + rnd() * .7, a: rnd() * 6 });
    }
    var trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .17, 1, 6), toon(PAL.trunk), list.length);
    var c1 = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.9, Y.ANIME ? 16 : 7), toon(PAL.pine), list.length);
    var c2 = new THREE.InstancedMesh(new THREE.ConeGeometry(.74, 1.5, Y.ANIME ? 16 : 7), toon(PAL.pine2), list.length);
    placeInstances(trunk, list, function (o, t) { o.position.set(t.x, t.y + .5 * t.s, t.z); o.rotation.set(0, t.a, 0); o.scale.setScalar(t.s); });
    placeInstances(c1, list, function (o, t) { o.position.set(t.x, t.y + 1.75 * t.s, t.z); o.rotation.set(0, t.a, 0); o.scale.setScalar(t.s); });
    placeInstances(c2, list, function (o, t) { o.position.set(t.x, t.y + 2.75 * t.s, t.z); o.rotation.set(0, t.a, 0); o.scale.setScalar(t.s); });
    [trunk, c1, c2].forEach(function (mm) { mm.castShadow = !low; scene.add(mm); });
    Y.outline(c1, .04); Y.outline(c2, .04);
  }

  /* 바위: 안쪽 난간 뒤 + 절벽 가장자리 */
  function buildRocks(rnd, R) {
    var list = [], i;
    for (i = 0; i < 14; i++) { var x = (rnd() - .5) * 22, z = 2.4 + rnd() * 6; list.push({ x: x, z: z, y: groundH(x, z), s: .5 + rnd() * .9 }); }
    for (i = 0; i < 12; i++) {
      var f = .05 * Math.PI + rnd() * .9 * Math.PI, rr = R + .9 + rnd() * 1.4;
      var px = rr * Math.cos(f), pz = -rr * Math.sin(f);
      list.push({ x: px, z: pz, y: groundH(px, pz) - .2, s: .4 + rnd() * .5 });
    }
    var rocks = new THREE.InstancedMesh(Y.ANIME ? new THREE.IcosahedronGeometry(1, 2) : new THREE.DodecahedronGeometry(1, 0), toon(PAL.rock), list.length);
    placeInstances(rocks, list, function (o, t) { o.position.set(t.x, t.y + t.s * .3, t.z); o.rotation.set(t.s * 3, t.x, t.z); o.scale.set(t.s * 1.2, t.s * .8, t.s); });
    rocks.castShadow = true; rocks.receiveShadow = true; scene.add(rocks); Y.outline(rocks, .035);
  }

  /* 먼 산 실루엣: 고리 두 겹. 아래는 구름 바다에 잠긴다 */
  function ring(R, base, hMin, hMax, color, rnd, jag) {
    var N = low ? 96 : 160, pos = [], idx = [], ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2;
      var t = .5 + .22 * Math.sin(a * 3 + ph[0]) + .16 * Math.sin(a * 7 + ph[1]) + .08 * Math.sin(a * 17 + ph[2]) + jag * Math.abs(Math.sin(a * 29 + ph[3]));
      var top = base + hMin + (hMax - hMin) * Math.max(0, Math.min(1.2, t));
      var x = Math.sin(a) * R, z = Math.cos(a) * R;
      pos.push(x, -140, z, x, top, z);
      if (i < N) { var k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    var mesh = new THREE.Mesh(g, toon(color, { side: THREE.DoubleSide })); mesh.frustumCulled = false;
    return mesh;
  }
  function buildFar(rnd) {
    var jag = m.type === 'jagged' ? .14 : m.type === 'rocky' ? .09 : .04;
    scene.add(ring(170, -26, 4, 34, mix(PAL.far, PAL.grassDark, .35), rnd, jag));
    scene.add(ring(360, -26, 14, 70, PAL.far, rnd, jag * .7));
  }

  /* 구름 바다(아래 깔린 판 + 몽글몽글) + 떠다니는 구름 */
  function buildClouds(rnd) {
    var cm = toon(mix(C.white, C.bg, .5));
    var sea = new THREE.Mesh(new THREE.CircleGeometry(620, 48), cm);
    sea.rotation.x = -Math.PI / 2; sea.position.y = -26; scene.add(sea);
    var n = low ? 50 : 100, list = [];
    for (var i = 0; i < n; i++) {
      var a = Math.PI / 2 + (rnd() - .5) * Math.PI * 1.5, r = 22 + Math.pow(rnd(), .8) * 200;
      list.push({ x: Math.sin(a) * r * -1, z: Math.cos(a) * r * -1, s: 5 + rnd() * 10, y: -25 + rnd() * 3 });
    }
    var puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), cm, n);
    placeInstances(puffs, list, function (o, t) { o.position.set(t.x, t.y, t.z); o.rotation.set(0, 0, 0); o.scale.set(t.s, t.s * .28, t.s * .8); });
    scene.add(puffs);
    floatClouds = new THREE.Group();
    var sg = new THREE.SphereGeometry(1, 14, 10);
    for (i = 0; i < 7; i++) {
      var cl = new THREE.Group(), a2 = rnd() * Math.PI * 2, r2 = 140 + rnd() * 160;
      for (var k = 0; k < 3; k++) { var b = new THREE.Mesh(sg, cm); b.position.set((k - 1) * 7, (k === 1 ? 2.5 : 0), 0); b.scale.set(8 - Math.abs(k - 1) * 2.5, 5 - Math.abs(k - 1) * 1.5, 5); cl.add(b); }
      cl.position.set(Math.sin(a2) * r2, 8 + rnd() * 30, Math.cos(a2) * r2); cl.lookAt(0, cl.position.y, 0);
      floatClouds.add(cl);
    }
    scene.add(floatClouds);
  }

  /* ---------- 화면 위 UI ---------- */
  var CSS = [
    '.sm-look{position:absolute;inset:0;touch-action:none;cursor:grab}',
    '.sm-look.drag{cursor:grabbing}',
    '.sm-hint{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + var(--sp-2) + 40px + var(--lip) + var(--sp-1));transform:translateX(-50%);width:max-content;max-width:calc(100% - var(--sp-4));margin:0;padding:8px 14px;border-radius:var(--radius);font-size:var(--fs-xs);font-weight:600;line-height:1.4;text-align:center;word-break:keep-all;transition:opacity .4s;pointer-events:none!important;z-index:2}',
    '.sm-hint.off{opacity:0}',
    '.sm-form{position:absolute;left:var(--sp-2);right:var(--sp-2);bottom:calc(env(safe-area-inset-bottom,0px) + var(--sp-2) + var(--sm-kb,0px));margin:0;display:grid;grid-template-columns:minmax(0,1fr);gap:var(--sp-1);z-index:2}',
    '.sm-bubble{position:relative;box-sizing:border-box;min-width:0;width:100%;display:flex;align-items:center;gap:var(--sp-1);height:56px;padding:0 6px 0 var(--sp-2);border-radius:var(--radius);background:#fff;border:3px solid var(--color-text);box-shadow:0 var(--lip) 0 color-mix(in srgb,var(--color-text) 30%,transparent)}',
    '.sm-bubble::after{content:"";position:absolute;left:50%;top:-11px;width:16px;height:16px;margin-left:-8px;background:#fff;border-left:3px solid var(--color-text);border-top:3px solid var(--color-text);transform:rotate(45deg)}',
    '.sm-bubble:focus-within{outline:4px solid color-mix(in srgb,var(--color-primary) 45%,transparent);outline-offset:2px}',
    '.sm-bubble input{flex:1;min-width:0;height:100%;border:0;background:transparent;font:600 var(--fs-md)/1 var(--font-body);color:var(--color-text)}',
    '.sm-bubble input:focus{outline:none}',
    '.sm-bubble input::placeholder{color:var(--color-muted);font-weight:400}',
    '.sm-form.bad .sm-bubble{border-color:var(--color-danger)}',
    '.sm-send{flex:none;display:grid;place-items:center;width:42px;height:42px;padding:0;border-radius:var(--radius);background:var(--color-primary);color:#fff;border:2.5px solid var(--color-text);box-shadow:0 3px 0 var(--color-text);cursor:pointer}',
    '.sm-send:active{transform:translateY(3px);box-shadow:none}',
    '.sm-send svg{width:22px;height:22px}',
    '.sm-err{display:flex;gap:6px;align-items:flex-start;margin:0;padding:8px 14px;border-radius:var(--radius);font-size:var(--fs-xs);font-weight:600;color:var(--color-danger);background:color-mix(in srgb,var(--color-danger) 10%,#fff);border:2px solid color-mix(in srgb,var(--color-danger) 35%,#fff)}',
    '.sm-err svg{flex:none;width:16px;height:16px;margin-top:1px}',
    /* 떠오르는 조이스틱: 엄지를 댄 자리에 생기고 떼면 사라짐. 손가락 이벤트는 .sm-look이 받는다 */
    '.sm-joy{position:absolute;left:0;top:0;width:' + JOY_R * 2 + 'px;height:' + JOY_R * 2 + 'px;margin:-' + JOY_R + 'px;border-radius:50%;background:color-mix(in srgb,var(--color-bg) 35%,transparent);border:2px solid color-mix(in srgb,#fff 75%,transparent);box-shadow:0 0 0 2px color-mix(in srgb,var(--color-text) 20%,transparent);opacity:0;transition:opacity .15s;pointer-events:none!important;z-index:1}',
    '.sm-joy.on{opacity:1}',
    /* PC 고정 조이스틱: 입력칸 위 왼쪽, 늘 보임. 마우스로 끈다 */
    '.sm-joy.pc{left:var(--sp-2);top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + var(--sp-2) + var(--sm-form-h,60px) + 11px + var(--sp-1));width:' + PC_JOY_R * 2 + 'px;height:' + PC_JOY_R * 2 + 'px;margin:0;opacity:.8;pointer-events:auto!important;touch-action:none;cursor:grab}',
    '.sm-joy.pc.on{opacity:1;cursor:grabbing}',
    '.sm-joy.pc .sm-knob{width:38px;height:38px;margin:-19px}',
    '.sm-knob{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px;border-radius:50%;background:color-mix(in srgb,#fff 85%,transparent);border:3px solid var(--color-text);box-shadow:0 3px 0 var(--color-text)}',
    /* 처음 안내: 왼쪽 절반 = 걷기, 오른쪽 절반 = 둘러보기 */
    '.sm-guide{position:absolute;left:0;right:0;top:46%;display:grid;grid-template-columns:1fr 1fr;pointer-events:none!important;transition:opacity .4s;z-index:1}',
    '.sm-guide.off{opacity:0}',
    '.sm-guide span{justify-self:center;display:grid;justify-items:center;gap:6px;padding:10px 14px;border-radius:var(--radius);font-size:var(--fs-xs);font-weight:600;line-height:1.3;text-align:center;word-break:keep-all}',
    '.sm-guide span::before{content:"";width:28px;height:28px;border-radius:50%;border:2px dashed var(--color-text);opacity:.55}',
    '.sm-guide span:first-child{justify-self:start;margin-left:var(--sp-2)}',
    '.sm-guide span:last-child{justify-self:end;margin-right:var(--sp-2)}',
    '.sm-guide span+span::before{border-style:solid;border-radius:var(--radius);width:28px;height:14px;margin-block:7px}',
    '.sm-down{display:inline-flex;align-items:center;gap:2px;height:40px;margin-left:auto;padding-inline:14px 8px;border-radius:var(--radius);border:2px solid var(--color-line);box-shadow:0 var(--lip) 0 var(--line-dark);background:#fff;color:var(--color-primary);font:600 var(--fs-xs)/1 var(--font-body);white-space:nowrap;flex:none;cursor:pointer}',
    '.sm-down svg{width:16px;height:16px}',
    '.sm-cam{display:inline-flex;align-items:center;gap:4px;height:40px;margin-left:auto;margin-right:var(--sp-1);padding-inline:10px 12px;border-radius:var(--radius);border:2px solid var(--color-line);box-shadow:0 var(--lip) 0 var(--line-dark);background:#fff;color:var(--color-text);font:600 var(--fs-xs)/1 var(--font-body);white-space:nowrap;flex:none;cursor:pointer}',
    '.sm-cam svg{width:18px;height:18px;color:var(--color-primary)}',
    '.sm-cam:active{transform:translateY(var(--lip));box-shadow:none}',
    '.sm-cam+.sm-down{margin-left:0}',
    '.sm-shot{position:absolute;inset:0;z-index:6;width:100%;height:100%;border:0;background:var(--color-bg)}',
    '.sm-down:active{transform:translateY(var(--lip));box-shadow:none}',
    '.sm-typing .sm-joy:not(.pc),.sm-typing .sm-guide{visibility:hidden}',
    '.sm-sheet-on .top{z-index:2}',
    '.sm-sheet-wrap{position:absolute;inset:0;z-index:5;display:grid;align-items:end;background:color-mix(in srgb,var(--color-text) 40%,transparent)}',
    '.sm-sheet{background:var(--color-bg);border-radius:28px 28px 0 0;padding:var(--sp-3) var(--sp-2) calc(var(--sp-3) + env(safe-area-inset-bottom,0px));display:grid;gap:var(--sp-1)}',
    '.sm-sheet .grab{justify-self:center;width:44px;height:5px;border-radius:var(--radius);background:var(--color-line);margin-bottom:var(--sp-1)}',
    '.sm-sheet h3{justify-self:center;margin-bottom:var(--sp-1)}',
    '.sm-btn{display:flex;align-items:center;justify-content:center;width:100%;height:var(--btn-h);border-radius:var(--radius);font:600 var(--fs-md)/1 var(--font-body);cursor:pointer}',
    '.sm-btn:active{transform:translateY(var(--lip));box-shadow:none}',
    '.sm-btn.primary{background:var(--color-primary);color:#fff;border:2px solid var(--primary-dark);box-shadow:0 var(--lip) 0 var(--primary-dark)}',
    '.sm-btn.secondary{background:#fff;color:var(--color-primary);border:2px solid var(--color-line);box-shadow:0 var(--lip) 0 var(--line-dark)}',
    '.sm-ch{position:absolute;left:0;top:0;font:400 var(--fs-xl)/1 var(--font-display);color:#fff;-webkit-text-stroke:6px var(--color-text);paint-order:stroke fill;white-space:pre;will-change:transform,opacity;pointer-events:none}',
    '.sm-ch.pink{color:var(--light-primary)}',
    '.sm-sheet{animation:sm-rise .2s ease-out}',
    '@keyframes sm-rise{from{transform:translateY(24px);opacity:0}}',
    '@media (prefers-reduced-motion:reduce){.sm-sheet{animation:none}.sm-joy,.sm-guide,.sm-hint{transition:none}}'
  ].join('\n');
  var SVG_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  var SVG_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var SVG_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var SVG_WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.01"/></svg>';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function on(target, type, fn, opt) { target.addEventListener(type, fn, opt); offs.push(function () { target.removeEventListener(type, fn, opt); }); }

  function makeUi() {
    styleEl = document.createElement('style'); styleEl.textContent = CSS; document.head.appendChild(styleEl);
    var ui = ctx.ui, L = ui.layer;
    els = {};
    els.look = el('div', 'sm-look'); L.appendChild(els.look);

    var touch = Y.mobile || (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /[?&]joy=1/.test(location.search);
    st.touch = touch;
    els.hint = el('p', 'sm-hint glass');
    els.hint.textContent = (touch ? '' : SHOW_PC_JOY ? 'WASD나 왼쪽 아래 동그라미로 걷고, 끌어서 둘러봐요. ' : 'WASD로 걷고, 끌어서 둘러봐요. ') + '절벽 쪽 난간에서 바깥 보고 외쳐볼까요?✨';
    L.appendChild(els.hint);

    var pcJoy = !touch && SHOW_PC_JOY;
    if (touch || pcJoy) {
      els.joy = el('div', 'sm-joy' + (pcJoy ? ' pc' : '')); els.joy.setAttribute('aria-hidden', 'true');
      els.knob = el('i', 'sm-knob'); els.joy.appendChild(els.knob);
      L.appendChild(els.joy);
    }
    if (touch) {
      els.guide = el('div', 'sm-guide', '<span class="glass">왼쪽을 끌면<br>걸어요</span><span class="glass">오른쪽을 끌면<br>둘러봐요</span>');
      els.guide.setAttribute('aria-hidden', 'true');
      L.appendChild(els.guide);
      timers.push(setTimeout(hideGuide, GUIDE_MS));
    }

    /* 하산: 오른쪽 위, 왼쪽 위 "← 산 확인"과 같은 줄 */
    els.down = el('button', 'sm-down', '하산하기' + SVG_NEXT); els.down.type = 'button';
    /* 정상 인증샷: 하산 왼쪽 작은 알약 → filter.html(갸루미 필터 + 산 이름·높이·특징)을 장면 위에 띄움 (2026-12-01) */
    els.cam = el('button', 'sm-cam', SVG_CAM + '인증샷'); els.cam.type = 'button';
    els.cam.setAttribute('aria-label', '정상 인증샷 찍기');
    ui.top.appendChild(els.cam); ui.top.appendChild(els.down);

    els.form = el('form', 'sm-form'); els.form.noValidate = true;
    els.form.innerHTML =
      '<p class="sm-err" id="sm-err" hidden>' + SVG_WARN + '<span>아직 쌓인 말이 없어요~ 오늘 쌓인 말을 먼저 적어볼까요?</span></p>' +
      '<label class="sr-only" for="sm-input" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">오늘 쌓인 말 (예시가 들어 있어요)</label>' +
      '<div class="sm-bubble"><input id="sm-input" type="text" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="쌓인 말을 적어볼까요?" aria-describedby="sm-err">' +
      '<button class="sm-send" type="submit" aria-label="외치기">' + SVG_UP + '</button></div>';
    L.appendChild(els.form);
    els.input = els.form.querySelector('input'); els.err = els.form.querySelector('.sm-err');
    els.input.value = EXAMPLE;

    els.sheet = el('div', 'sm-sheet-wrap');
    els.sheet.hidden = true;
    els.sheet.innerHTML =
      '<div class="sm-sheet" role="dialog" aria-modal="true" aria-labelledby="sm-down-title"><span class="grab" aria-hidden="true"></span>' +
      '<h3 class="fx" id="sm-down-title" data-text="하산할까요?"><span>하산할까요?</span></h3>' +
      '<button class="sm-btn primary" type="button" data-act="yes">하산하기</button>' +
      '<button class="sm-btn secondary" type="button" data-act="no">조금 더 있을래요</button></div>';
    L.appendChild(els.sheet);

    /* 입력칸 */
    on(els.form, 'submit', function (ev) { ev.preventDefault(); submit(); });
    on(els.input, 'input', function () { if (els.input.value.trim()) setErr(false); });
    on(els.input, 'focus', function () { ui.stage.classList.add('sm-typing'); clearMove(); });
    on(els.input, 'blur', function () { ui.stage.classList.remove('sm-typing'); });
    on(els.input, 'keydown', function (e) { if (e.key === 'Escape') els.input.blur(); });

    /* 하산 */
    on(els.down, 'click', function () { openSheet(true); });
    on(els.cam, 'click', function () { openShot(true); });
    on(window, 'message', function (e) {
      if (e.origin === location.origin && e.data === 'yaho-filter-close') openShot(false);
    });
    on(els.sheet, 'click', function (e) {
      var act = e.target.closest && e.target.closest('[data-act]');
      if (e.target === els.sheet || (act && act.dataset.act === 'no')) { openSheet(false); return; }
      if (act && act.dataset.act === 'yes') goDown();
    });

    /* 화면 끌기: (휴대폰) 왼쪽 절반 = 떠오르는 조이스틱, 오른쪽 절반 = 둘러보기 / (PC) 어디든 둘러보기
     * 두 손가락을 같이 써도 된다 (왼손 걷기 + 오른손 둘러보기) */
    var drag = null, joy = null;
    var mouseJoy = /[?&]joy=1/.test(location.search);   /* PC에서 마우스로 조이스틱 시험 */
    function startJoy(e) {
      var r = L.getBoundingClientRect(), fr = els.form.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top, pad = 8;
      /* 동그라미가 화면 가장자리·위쪽 버튼 줄·입력칸과 겹치지 않게 가운데를 옮긴다 */
      var cx = Math.max(JOY_R + pad, Math.min(r.width / 2 - pad, x));
      var topEl = els.hint && !els.hint.classList.contains('off') ? els.hint : ctx.ui.top;
      var cy = Math.max(topEl.getBoundingClientRect().bottom - r.top + pad + JOY_R, Math.min(fr.top - r.top - 16 - JOY_R, y));
      /* 손가락을 댄 자리를 0으로 친다 (동그라미를 옮겨도 누르자마자 달리지 않게) */
      joy = { id: e.pointerId, sx: e.clientX, sy: e.clientY, R: JOY_R };
      els.joy.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
      els.joy.classList.add('on');
      setJoy(e);
    }
    function setJoy(e) {
      var dx = e.clientX - joy.sx, dy = e.clientY - joy.sy, d = Math.hypot(dx, dy), max = joy.R - (pcJoy ? 19 : 12);
      if (d > max) { dx *= max / d; dy *= max / d; }
      st.joy.x = dx / max; st.joy.y = dy / max;
      els.knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }
    function endJoy() { joy = null; st.joy.x = st.joy.y = 0; els.joy.classList.remove('on'); els.knob.style.transform = ''; }
    function endDrag() { drag = null; els.look.classList.remove('drag'); }
    st.endJoy = function () { if (joy) endJoy(); if (drag) endDrag(); };
    on(els.look, 'pointerdown', function (e) {
      if (document.activeElement === els.input) els.input.blur();
      resumeAudio();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var r = L.getBoundingClientRect();
      var useJoy = els.joy && !pcJoy && !joy && e.clientX - r.left < r.width / 2 && (e.pointerType !== 'mouse' || mouseJoy);
      if (useJoy) { hideGuide(); startJoy(e); }
      else if (!drag) { if (e.pointerType !== 'mouse') hideGuide(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; els.look.classList.add('drag'); }
      else return;
      try { els.look.setPointerCapture(e.pointerId); } catch (er) {}
      e.preventDefault();
    });
    on(els.look, 'pointermove', function (e) {
      if (joy && e.pointerId === joy.id) { setJoy(e); return; }
      if (!drag || e.pointerId !== drag.id) return;
      var sp = reduce ? .6 : 1;
      cam.yaw -= (e.clientX - drag.x) * .006 * sp;
      cam.pitch = Math.max(-.12, Math.min(1.05, cam.pitch + (e.clientY - drag.y) * .004 * sp));
      drag.x = e.clientX; drag.y = e.clientY;
    });
    function endPointer(e) {
      if (joy && e.pointerId === joy.id) endJoy();
      if (drag && e.pointerId === drag.id) endDrag();
    }
    on(els.look, 'pointerup', endPointer); on(els.look, 'pointercancel', endPointer);

    /* PC 고정 조이스틱: 동그라미 가운데를 0으로 치고, 끄는 만큼 걷는다 (끝까지 밀면 달리기) */
    if (pcJoy) {
      on(els.joy, 'pointerdown', function (e) {
        if (joy || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (document.activeElement === els.input) els.input.blur();
        resumeAudio();
        var jr = els.joy.getBoundingClientRect();
        joy = { id: e.pointerId, sx: jr.left + jr.width / 2, sy: jr.top + jr.height / 2, R: PC_JOY_R };
        els.joy.classList.add('on'); setJoy(e);
        try { els.joy.setPointerCapture(e.pointerId); } catch (er) {}
        e.preventDefault();
      });
      on(els.joy, 'pointermove', function (e) { if (joy && e.pointerId === joy.id) setJoy(e); });
      on(els.joy, 'pointerup', endPointer); on(els.joy, 'pointercancel', endPointer); on(els.joy, 'lostpointercapture', endPointer);
      /* 입력칸 높이(안내 문구가 붙으면 커짐)를 재서 조이스틱을 그 위에 둔다 */
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { if (els) L.style.setProperty('--sm-form-h', els.form.offsetHeight + 'px'); });
        ro.observe(els.form); offs.push(function () { ro.disconnect(); L.style.removeProperty('--sm-form-h'); });
      }
    }

    /* 휴대폰 키보드가 올라오면 입력칸을 키보드 바로 위로 */
    var vv = window.visualViewport;
    if (vv) {
      var fit = function () {
        var r = ui.stage.getBoundingClientRect();
        var kb = Math.max(0, r.bottom - (vv.offsetTop + vv.height));
        els.form.style.setProperty('--sm-kb', (kb > 40 ? kb : 0) + 'px');
      };
      on(vv, 'resize', fit); on(vv, 'scroll', fit);
    }

    on(document, 'keydown', onKeyDown); on(document, 'keyup', onKeyUp);
    on(window, 'blur', clearMove);
    on(document, 'pointerdown', resumeAudio, true);
  }

  function setErr(bad) {
    els.err.hidden = !bad; els.form.classList.toggle('bad', bad);
    if (bad) els.input.setAttribute('aria-invalid', 'true'); else els.input.removeAttribute('aria-invalid');
  }
  /* 정상 인증샷 화면 열고 닫기: 같은 사이트의 filter.html을 장면 위에 띄운다(카메라 허용은 그 안에서). 닫으면 지움 */
  function openShot(open) {
    if (open) {
      if (els.shot) return;
      clearMove();
      els.shot = el('iframe', 'sm-shot');
      els.shot.title = '정상 인증샷';
      els.shot.setAttribute('allow', 'camera; microphone; web-share');
      els.shot.src = 'filter.html?embed=1&mt=' + encodeURIComponent(id);
      ctx.ui.stage.appendChild(els.shot);
      els.shot.focus();
    } else if (els.shot) {
      els.shot.remove(); els.shot = null;
      els.cam.focus();
    }
  }

  function openSheet(open) {
    els.sheet.hidden = !open; clearMove();
    ctx.ui.stage.classList.toggle('sm-sheet-on', open);   /* 확인 시트가 위쪽 줄(← 산 확인 · 하산하기)까지 덮게 */
    if (open) { if (document.activeElement === els.input) els.input.blur(); els.sheet.querySelector('[data-act="no"]').focus(); }
    else els.down.focus();
  }
  function goDown() {
    stopSound();
    location.href = 'index.html#mt=' + id;
  }
  function hideHint(ms) {
    if (!els.hint || st.hintTimer) return;
    st.hintTimer = setTimeout(function () { if (els && els.hint) els.hint.classList.add('off'); }, ms);
    timers.push(st.hintTimer);
  }
  function hideGuide() { if (els && els.guide) els.guide.classList.add('off'); }

  /* ---------- 키보드 ---------- */
  var KEYMAP = {
    KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r'
  };
  var KEYMAP_KO = { 'ㅈ': 'f', 'ㄴ': 'b', 'ㅁ': 'l', 'ㅇ': 'r' };
  function typing() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!els.sheet.hidden) { if (e.key === 'Escape') openSheet(false); return; }
    if (typing()) return;
    /* 버튼·링크에 초점이 있을 때 Enter는 그 버튼 몫. 아니면 입력칸으로 */
    var a = document.activeElement;
    if (e.key === 'Enter' && !(a && (a.tagName === 'BUTTON' || a.tagName === 'A' || a.tagName === 'SELECT'))) { e.preventDefault(); els.input.focus(); return; }
    var k = KEYMAP[e.code] || KEYMAP_KO[e.key];
    if (k) { e.preventDefault(); st.keys[k] = true; resumeAudio(); }
    if (e.key === 'Shift') st.keys.run = true;
  }
  function onKeyUp(e) {
    var k = KEYMAP[e.code] || KEYMAP_KO[e.key];
    if (k) st.keys[k] = false;
    if (e.key === 'Shift') st.keys.run = false;
  }
  function clearMove() { if (!st) return; st.keys = {}; st.joy.x = st.joy.y = 0; if (st.endJoy) st.endJoy(); }

  /* ---------- 소리: 바람 + 읽어 주기 (index.html 옛 소리 지르기 화면에서 옮김) ---------- */
  var audio = null, wind = null;
  /* AudioContext는 YAHO.sound와 같이 쓴다(등반 키캡에서 이미 깨어 있음). 바람은 sound.out()으로 가서 소리 끄기를 따른다 */
  function startWind() {
    if (wind || !Y.sound) return;
    var out = Y.sound.out();
    if (!out) return;
    try {
      audio = Y.sound.ctx();
      var n = audio.sampleRate * 4, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < n; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      var src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      var lfo = audio.createOscillator(); lfo.frequency.value = .15;
      var lg = audio.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      var gain = audio.createGain(); gain.gain.value = .0001;
      src.connect(lp); lp.connect(gain); gain.connect(out);
      wind = { src: src, lfo: lfo, gain: gain };
      gain.gain.exponentialRampToValueAtTime(WIND_VOL, audio.currentTime + 1);
      src.start();
    } catch (e) {
      /* 중간에 막히면 켜 둔 것을 끄고 비운다 (다음 터치에서 바람이 겹쳐 켜지지 않게) */
      try { if (src) src.stop(); } catch (e2) {}
      try { if (lfo) lfo.stop(); } catch (e2) {}
      wind = null;
    }
  }
  /* 브라우저가 "누른 뒤에만 소리"를 막으면 첫 터치·키에서 다시 켠다 */
  function resumeAudio() { if (Y.sound) Y.sound.ctx(); if (!wind && scene) startWind(); }
  function stopSound() {
    if (wind) {
      var w = wind; wind = null;
      try { w.gain.gain.cancelScheduledValues(audio.currentTime); w.gain.gain.setValueAtTime(Math.max(.0001, w.gain.gain.value), audio.currentTime); w.gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .3); } catch (e) {}
      setTimeout(function () { try { w.src.stop(); w.lfo.stop(); w.src.disconnect(); w.gain.disconnect(); } catch (e) {} }, 350);
    }
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
  }
  var koVoice = null;
  function pickVoice() {
    try { var vs = speechSynthesis.getVoices(); for (var i = 0; i < vs.length; i++) if (/^ko/i.test(vs[i].lang)) { koVoice = vs[i]; return; } } catch (e) {}
  }
  function speak(text, echo) {
    if (!('speechSynthesis' in window) || (Y.sound && !Y.sound.on)) return;
    try {
      speechSynthesis.cancel();
      if (!koVoice) pickVoice();
      var vols = [TTS_VOL].concat(echo ? ECHO_VOL.slice(0, ECHO_COUNT) : []);
      duckWind(true);
      vols.forEach(function (vol, i) {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'ko-KR'; if (koVoice) u.voice = koVoice;
        u.volume = vol; u.rate = i ? .95 : 1.05; u.pitch = i ? 1.1 : 1.2;
        /* 마지막 소리가 끝나면 바람을 되돌린다. cancel()로 끊겨도 error가 온다 */
        if (i === vols.length - 1) u.onend = u.onerror = function () { if (u === st.lastUtter) duckWind(false); };
        if (i === vols.length - 1) st.lastUtter = u;
        speechSynthesis.speak(u);
      });
      /* 끝 알림이 안 오는 브라우저도 있어서, 글자 수만큼 기다렸다가 되돌리기도 한다 */
      clearTimeout(st.duckTimer);
      st.duckTimer = setTimeout(function () { duckWind(false); }, 1500 + Array.from(text).length * 180 * vols.length);
    } catch (e) {}
  }
  /* 외치는 동안 바람을 살짝 낮췄다가 돌아오게 */
  function duckWind(down) {
    if (!wind || !audio) return;
    try {
      var g = wind.gain.gain, t = audio.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(Math.max(.0001, g.value), t);
      g.linearRampToValueAtTime(down ? WIND_DUCK : WIND_VOL, t + (down ? .25 : 1.2));
    } catch (e) {}
  }

  /* ---------- 보는 방향 판정 ----------
   * 캐릭터 앞쪽으로 선을 그어 처음 닿는 것: 난간 선분(open 표시) · 정상석·벤치(둥근 물건)
   * 트인 난간이고 ECHO_DIST 안이면 'echo', 아니면 'drop' */
  function cross(ax, az, bx, bz) { return ax * bz - az * bx; }
  function judge(x, z, yaw) {
    var dx = Math.sin(yaw), dz = Math.cos(yaw), best = Infinity, hit = null;
    segs.forEach(function (s) {
      var ex = s.b.x - s.a.x, ez = s.b.y - s.a.y, den = cross(dx, dz, ex, ez);
      if (Math.abs(den) < 1e-9) return;
      var ax = s.a.x - x, az = s.a.y - z, t = cross(ax, az, ex, ez) / den, u = cross(ax, az, dx, dz) / den;
      if (t >= 0 && u >= 0 && u <= 1 && t < best) { best = t; hit = s.open ? 'open' : 'rail'; }
    });
    blocks.forEach(function (b) {
      var fx = x - b.x, fz = z - b.z, bb = fx * dx + fz * dz, cc = fx * fx + fz * fz - b.r * b.r, disc = bb * bb - cc;
      if (disc < 0) return;
      var t = -bb - Math.sqrt(disc); if (t < 0) t = -bb + Math.sqrt(disc);
      if (t >= 0 && t < best) { best = t; hit = 'thing'; }
    });
    return { mode: hit === 'open' && best <= ECHO_DIST ? 'echo' : 'drop', hit: hit, dist: best };
  }

  /* ---------- 외치기 ---------- */
  function submit() {
    var v = els.input.value.trim();
    if (!v) { setErr(true); els.input.focus(); return; }
    setErr(false);
    resumeAudio();
    var o = player.object;
    if (SHOUT_FACE_CAMERA) { st.yawGoal = cam.yaw + Math.PI; st.yaw = turnToward(st.yaw, st.yawGoal, .6); }
    var j = judge(o.position.x, o.position.z, st.yawGoal);
    st.last = j;
    player.play('shout'); st.anim = 'shout'; st.shoutUntil = performance.now() + 1700;
    st.speed = 0; player.setSpeed(0);
    speak(v, j.mode === 'echo');
    try { if (window.gtag) gtag('event', 'shout', { mode: j.mode }); } catch (e) {}
    launch(v, j.mode);
    /* 한글 조합 중 Enter면 마지막 글자가 다시 남는 일이 있어 한 박자 뒤에 비운다 */
    setTimeout(function () { if (els) els.input.value = ''; }, 0);
    hideHint(reduce ? 1500 : 4000);
  }

  /* 글자 하나 = 3D 점 + 화면 위 글자(span). 매 프레임 화면 좌표로 옮긴다 */
  var REF_DIST = 4.6;   /* 카메라에서 이 거리일 때 글자 크기 28px */
  function launch(text, mode) {
    var o = player.object, yaw = st.yawGoal;
    var f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new THREE.Vector3(f.z, 0, -f.x);
    var mouth = o.position.clone().add(new THREE.Vector3(0, 1.22, 0)).addScaledVector(f, .38);
    var letters = Array.from(text), n = letters.length;
    var waves = mode === 'echo' ? 1 + ECHO_COUNT : 1;
    for (var w = 0; w < waves; w++) {
      for (var i = 0; i < n; i++) {
        if (!letters[i].trim()) continue;
        var lat = (i - (n - 1) / 2) / Math.max(1, n - 1);   /* -0.5 ~ 0.5: 줄의 왼쪽 → 오른쪽 */
        var c = {
          mode: mode, wave: w, t: -(.28 + w * ECHO_GAP + i * (mode === 'echo' ? .055 : .045)),
          alpha: w ? ECHO_FADE[w - 1] : 1, pink: i % 3 === 1,
          p: mouth.clone(), v: new THREE.Vector3(), rot: 0, spin: 0, landed: -1, el: null
        };
        if (mode === 'echo') {
          var sp = (reduce ? .45 : 1) * FLY_SPEED * (w ? .8 : 1);
          if (w) c.p.addScaledVector(f, 3 + w * 3);   /* 메아리는 앞쪽 허공에서 다시 */
          c.v.copy(f).multiplyScalar(sp).addScaledVector(side, lat * sp * .9 + (Math.random() - .5) * 1.5);
          c.v.y = .6 + Math.random() * 1.6 + (w ? 1 : 0);
          c.life = reduce ? 1.1 : 2.6;
        } else {
          c.v.copy(f).multiplyScalar(.9 + Math.random() * .6).addScaledVector(side, lat * 1.6 + (Math.random() - .5) * .6);
          c.v.y = reduce ? 0 : 1.2 + Math.random() * 1.2;
          c.spin = (Math.random() - .5) * 6;
          c.life = reduce ? .8 : 3.4;
        }
        var e = el('span', 'sm-ch' + (c.pink ? ' pink' : '')); e.textContent = letters[i]; e.style.opacity = '0';
        ctx.ui.labels.appendChild(e); c.el = e;
        chars.push(c);
      }
    }
    while (chars.length > 320) { var old = chars.shift(); old.el.remove(); }
  }

  var FLOOR_Y = .12;
  function updateChars(dt) {
    for (var i = chars.length - 1; i >= 0; i--) {
      var c = chars[i];
      c.t += dt;
      if (c.t < 0) continue;
      var a = 1, pop = Math.min(1, c.t / .16), s = pop < 1 ? pop * 1.35 : 1 + .35 * Math.max(0, 1 - (c.t - .16) / .2);
      if (c.mode === 'echo') {
        c.v.multiplyScalar(Math.exp(-dt * .45));
        c.v.y -= dt * .6;
        c.p.addScaledVector(c.v, dt);
        a = 1 - smooth(c.life * .45, c.life, c.t);
      } else if (reduce) {
        a = 1 - smooth(c.life * .3, c.life, c.t);
      } else {
        if (c.landed < 0) {
          c.v.y -= 9.8 * dt;
          c.p.addScaledVector(c.v, dt);
          c.rot += c.spin * dt * 30;
          if (c.p.y <= FLOOR_Y) {
            c.p.y = FLOOR_Y;
            if (c.v.y < -1.4) { c.v.y *= -.32; c.v.x *= .7; c.v.z *= .7; }
            else { c.v.y = 0; c.landed = c.t; }
          }
        } else {
          /* 바닥에서 굴러가다 멈추며 사라짐 */
          var k = Math.exp(-dt * 1.6); c.v.x *= k; c.v.z *= k;
          c.p.x += c.v.x * dt; c.p.z += c.v.z * dt;
          c.rot += Math.hypot(c.v.x, c.v.z) * dt * 260 * (c.spin < 0 ? -1 : 1);
          a = 1 - smooth(.7, 1.5, c.t - c.landed);
          if (c.t - c.landed > 1.5) c.t = c.life + 1;
        }
        /* 데크 밖으로 굴러 나가지 않게 */
        var r = Math.hypot(c.p.x, c.p.z), lim = DECK_R - .2;
        if (r > lim) { c.p.x *= lim / r; c.p.z *= lim / r; c.v.x *= -.3; c.v.z *= -.3; }
        if (c.p.z > -.2) { c.p.z = -.2; c.v.z *= -.3; }
      }
      a *= c.alpha;
      if (c.t > c.life || a <= .01) { c.el.remove(); chars.splice(i, 1); continue; }
      var pr = ctx.ui.project(c.p);
      if (!pr.vis) { c.el.style.opacity = '0'; continue; }
      var sc = Math.max(.12, Math.min(2.4, REF_DIST / pr.dist)) * s * (c.wave ? .85 : 1);
      c.el.style.opacity = a.toFixed(3);
      c.el.style.transform = 'translate(' + pr.x.toFixed(1) + 'px,' + pr.y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + sc.toFixed(3) + ') rotate(' + c.rot.toFixed(1) + 'deg)';
    }
  }

  /* ---------- 움직이기 ---------- */
  function turnToward(a, b, k) { var d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; }
  function collide(p) {
    /* 물건(정상석·벤치)에서 밀어낸 뒤, 마지막에 난간 안으로 */
    blocks.forEach(function (b) {
      var dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), min = b.r + BODY_R * .8;
      if (d < min && d > 1e-6) { p.x = b.x + dx / d * min; p.z = b.z + dz / d * min; }
    });
    var R = DECK_R - BODY_R;
    if (p.z > -BODY_R) p.z = -BODY_R;
    var r = Math.hypot(p.x, p.z);
    if (r > R) { p.x *= R / r; p.z *= R / r; }
  }
  function move(dt, now) {
    var ix = 0, iz = 0, run = false;
    var blocked = typing() || !els.sheet.hidden || now < st.shoutUntil;
    if (!blocked) {
      var K = st.keys;
      ix = (K.r ? 1 : 0) - (K.l ? 1 : 0); iz = (K.f ? 1 : 0) - (K.b ? 1 : 0);
      run = !!K.run;
      if (st.joy.x || st.joy.y) { ix = st.joy.x; iz = -st.joy.y; run = Math.hypot(ix, iz) > .85; }
    }
    var mag = Math.min(1, Math.hypot(ix, iz));
    var goal = mag < .12 ? 0 : (run ? RUN_SPEED : WALK_SPEED * Math.min(1, mag / .7));
    st.speed += (goal - st.speed) * Math.min(1, dt * ACCEL);
    if (st.speed < .03 && goal === 0) st.speed = 0;
    var p = player.object.position;
    if (mag > .12) {
      /* 화면 기준: 앞 = 카메라가 보는 쪽 */
      var fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
      var mx = fx * iz + rx * ix, mz = fz * iz + rz * ix, ml = Math.hypot(mx, mz);
      st.dir.set(mx / ml, 0, mz / ml);
      st.yawGoal = Math.atan2(st.dir.x, st.dir.z);
    }
    if (st.speed > 0) { p.x += st.dir.x * st.speed * dt; p.z += st.dir.z * st.speed * dt; }
    collide(p);
    st.yaw = turnToward(st.yaw, st.yawGoal, Math.min(1, dt * TURN));
    player.object.rotation.set(0, st.yaw, 0);
    player.setSpeed(st.speed);
    if (now >= st.shoutUntil) {
      var anim = st.speed < .08 ? 'idle' : st.speed > (WALK_SPEED + RUN_SPEED) / 2 ? 'run' : 'walk';
      if (anim !== st.anim) { st.anim = anim; player.play(anim); }
    }
  }

  function placeCamera(dt, snap) {
    var o = player.object.position;
    _t.set(o.x, 1.35, o.z);
    var cp = Math.cos(cam.pitch);
    _v.set(_t.x + Math.sin(cam.yaw) * cp * cam.dist, _t.y + Math.sin(cam.pitch) * cam.dist, _t.z + Math.cos(cam.yaw) * cp * cam.dist);
    var gy = groundH(_v.x, _v.z) + .5;
    if (_v.y < gy) _v.y = gy;
    var c = ctx.camera;
    if (snap) c.position.copy(_v); else c.position.lerp(_v, Math.min(1, dt * 10));
    c.lookAt(_t);
    sky.position.copy(c.position);
  }

  /* ---------- 장면 약속 ---------- */
  Y.register('summit', {
    enter: function (c) {
      ctx = c; THREE = c.THREE; player = c.player;
      id = c.mtId; m = Y.MTS[id] || Y.MTS.inwang;
      timers = []; offs = []; chars = [];
      st = { keys: {}, joy: { x: 0, y: 0 }, speed: 0, dir: new THREE.Vector3(0, 0, -1), yaw: Math.PI, yawGoal: Math.PI, anim: 'idle', shoutUntil: 0, last: null, hintTimer: 0 };
      cam.yaw = 0; cam.pitch = .26;
      build();
      player.object.position.set(1.8, 0, -4.6);
      player.object.rotation.set(0, Math.PI, 0);
      player.setSpeed(0); player.play('idle');
      player.object.traverse(function (o) { if (o.isMesh && !(o.userData && o.userData.isOutline)) o.castShadow = true; });
      scene.add(player.object);
      makeUi();
      placeCamera(0, true);
      startWind();
      timers.push(setTimeout(function () { hideHint(0); }, 12000));
    },

    exit: function () {
      (offs || []).forEach(function (f) { f(); }); offs = [];
      (timers || []).forEach(clearTimeout); timers = [];
      if (st) clearTimeout(st.duckTimer);
      stopSound();
      (chars || []).forEach(function (c) { c.el.remove(); }); chars = [];
      if (ctx && ctx.ui && ctx.ui.stage) ctx.ui.stage.classList.remove('sm-typing');
      if (player && player.object.parent) player.object.parent.remove(player.object);
      if (scene) { Y.disposeObject(scene); if (sun) sun.dispose(); }
      if (styleEl) styleEl.remove();
      if (els) ['look', 'hint', 'joy', 'guide', 'cam', 'down', 'form', 'sheet', 'shot'].forEach(function (k) { if (els[k]) els[k].remove(); });
      scene = sky = sun = styleEl = els = floatClouds = null; segs = blocks = null;
    },

    frame: function (dt) {
      if (!scene) return;
      var now = performance.now();
      move(dt, now);
      player.update(dt);
      placeCamera(dt, false);
      if (floatClouds && !reduce) floatClouds.rotation.y += dt * .004;
      ctx.renderer.render(scene, ctx.camera);
      updateChars(dt);
    }
  });

  /* 시험용 (콘솔·미리보기): 상태 보기 · 자리 옮기기 */
  Y.summitDebug = function () {
    if (!scene) return null;
    var p = player.object.position;
    return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +st.yaw.toFixed(2), camYaw: +cam.yaw.toFixed(2), speed: +st.speed.toFixed(2), anim: st.anim, chars: chars.length, last: st.last, look: judge(p.x, p.z, cam.yaw + Math.PI) };
  };
  Y.summitPlace = function (x, z, camYaw) {
    if (!scene) return;
    player.object.position.set(x, 0, z); collide(player.object.position);
    if (camYaw != null) { cam.yaw = camYaw; st.yaw = st.yawGoal = camYaw + Math.PI; }
    placeCamera(0, true);
  };
})();
