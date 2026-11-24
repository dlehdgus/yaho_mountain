/* game/map3d.js — 지도 페이지(index.html)의 3D 장면 (2026-11-17)
 * 셀 애니풍(game.html과 같은 그림체): 남한 땅이 장난감 디오라마처럼 바다 위에 떠 있고, 산 10곳만 산마다 다른 작은 3D 봉우리로 솟아 있다(흩뿌린 나무는 작은 산처럼 보여서 뺐다, 2026-11-24).
 * 화면(시작 · 전국 지도 · 지역 지도 · 산 확인)마다 카메라만 옮긴다. 슈갤은 index.html이 2D 그림(인사·포즈)으로 지도 위에 올린다.
 *
 * YAHO_MAP3D.init({ canvas, phone, data })   data = index.html의 지도 자료(KOREA_D, PROV, SEOUL_NAT_D, SEOUL_D, HAN_D, JEJU, ULLEUNG, DOKDO, REGIONS, MTS)
 * YAHO_MAP3D.show(screen, state, instant)   카메라를 그 화면 자리로 (0.7초 동안 날아감, instant면 바로)
 * YAHO_MAP3D.select(state)                  고른 지역·산 표시를 바꾼다
 * YAHO_MAP3D.fly(kind, state, done)          'region' | 'mountain' 쪽으로 확 다가간 뒤 done()
 * 칩(지역 이름·산 이름 버튼)은 index.html의 DOM 그대로 두고, 매 프레임 3D 위치를 화면 좌표로 바꿔 옮긴다.
 * 색은 design.md 색을 섞거나 game/common.js의 애니풍 색과 같은 값을 쓴다
 */
(function () {
  'use strict';
  var THREE = window.THREE;
  if (!THREE) return;
  var V3 = THREE.Vector3;
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* 오래된 폰(메모리 2GB 이하 또는 코어 4개 이하): 픽셀 비율 1.25 + 단순 그림자. game/common.js와 같은 기준 */
  var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
  var low = mobile && ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));

  function H(h, s, l) { return new THREE.Color().setHSL(h, s, l); }
  function mix(a, b, t) { return a.clone().lerp(b, t); }
  var C = { primary: new THREE.Color('#D6247F'), text: new THREE.Color('#1A1A1A'), info: new THREE.Color('#3B9AE1'), warning: new THREE.Color('#D99A1E'), white: new THREE.Color('#fff'), bg: new THREE.Color('#FFF4F9') };
  var K = {
    skyTop: H(.57, .75, .68), skyMid: H(.75, .55, .86), skyLow: H(.9, .7, .92),
    sea: H(.55, .6, .78), seaDeep: H(.58, .55, .68),
    grass: H(.25, .6, .62), leaf: H(.27, .62, .55), leafDeep: H(.33, .5, .42), lime: H(.2, .8, .66),
    cliff: H(.07, .5, .7), cliffDark: H(.06, .45, .58), trunk: H(.06, .48, .46),
    rock: H(.75, .2, .76), snow: H(.6, .5, .97), pink: mix(C.primary, C.white, .62)
  };
  var INK = mix(mix(C.primary, C.text, .72), C.info, .08);
  function css(c) { return '#' + c.getHexString(); }

  /* 재질: 2단 명암 + 자두색 외곽선 (game/common.js와 같은 방식) */
  var ramp = new THREE.DataTexture(new Uint8Array([120, 255]), 2, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  function toon(color, extra) { var o = { color: color, gradientMap: ramp }; if (extra) for (var k in extra) o[k] = extra[k]; return new THREE.MeshToonMaterial(o); }
  var lineMats = {};
  function lineMat(th) {
    var key = th.toFixed(3); if (lineMats[key]) return lineMats[key];
    return (lineMats[key] = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { thick: { value: th }, ink: { value: INK } },
      vertexShader: 'uniform float thick; void main(){ vec4 p = vec4(position + normal * thick, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: 'uniform vec3 ink; void main(){ gl_FragColor = vec4(ink, 1.0);\n#include <colorspace_fragment>\n}'
    }));
  }
  function outline(mesh, th) {
    var o = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, lineMat(th), mesh.count) : new THREE.Mesh(mesh.geometry, lineMat(th));
    if (mesh.isInstancedMesh) { o.instanceMatrix = mesh.instanceMatrix; o.frustumCulled = false; }
    mesh.add(o); return o;
  }

  /* 지도 좌표(SVG, x 오른쪽 · y 아래) → 3D (x, 0, z). 지도 가운데가 원점 */
  var OX = 75, OZ = 150, LAND_TOP = .8;   /* 땅 윗면 높이(모서리 둥글림 두께만큼 올라와 있다) */
  function W(x, y, h) { return new V3(x - OX, h || 0, y - OZ); }

  /* SVG path("M x y L x y ... Z")를 점 목록으로 (M·L·C만 쓰는 단순한 경로) */
  function pathPoints(d) {
    var nums = d.match(/-?\d+(\.\d+)?/g).map(Number), pts = [];
    if (/C/.test(d)) {   /* 곡선: 끝점만 따라간다(한강처럼 굵은 선이면 충분) */
      var toks = d.match(/[MC]|-?\d+(\.\d+)?/g), i = 0, cmd;
      while (i < toks.length) {
        if (toks[i] === 'M' || toks[i] === 'C') { cmd = toks[i++]; continue; }
        if (cmd === 'M') { pts.push([+toks[i], +toks[i + 1]]); i += 2; }
        else { pts.push([+toks[i + 4], +toks[i + 5]]); i += 6; }
      }
      return pts;
    }
    for (var k = 0; k + 1 < nums.length; k += 2) pts.push([nums[k], nums[k + 1]]);
    return pts;
  }
  function inside(pts, x, y) {
    var c = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function seededRnd(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  var M = {};   /* 바깥에서 부르는 것 */
  var R = {};   /* 안에서 쓰는 상태 */

  M.init = function (opt) {
    var D = opt.data;
    R.D = D; R.phone = opt.phone; R.canvas = opt.canvas;
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: !low }); } catch (e) { return false; }
    R.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = low ? THREE.BasicShadowMap : THREE.PCFShadowMap;

    var scene = R.scene = new THREE.Scene();
    R.camera = new THREE.PerspectiveCamera(36, 1, 1, 3000);

    /* 하늘 */
    var sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: K.skyTop }, mid: { value: K.skyMid }, low: { value: K.skyLow } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = clamp(vP.y, -0.2, 1.0); vec3 c = mix(low, mid, smoothstep(-0.05, 0.12, h)); c = mix(c, top, smoothstep(0.1, 0.5, h)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}'
    }));
    sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky); R.sky = sky;
    scene.fog = new THREE.Fog(K.skyLow, 500, 1400);

    /* 빛: 그늘이 보라빛으로 */
    scene.add(new THREE.HemisphereLight(H(.7, .55, .82), H(.8, .35, .72), 1.45));
    var sun = new THREE.DirectionalLight(mix(C.white, C.warning, .12), 1.6);
    sun.position.set(-90, 160, 70); sun.castShadow = true; sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    var sc = sun.shadow.camera; sc.left = -150; sc.right = 150; sc.top = 190; sc.bottom = -190; sc.near = 10; sc.far = 450;
    sun.shadow.bias = -.0008; sun.shadow.normalBias = .3;
    scene.add(sun, sun.target);

    /* 바다: 연한 하늘색 + 물결 무늬 */
    (function () {
      var cv = document.createElement('canvas'); cv.width = cv.height = 256; var g = cv.getContext('2d');
      g.fillStyle = css(K.sea); g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.lineCap = 'round';
      var rr = seededRnd(7);
      for (var i = 0; i < 14; i++) { var x = rr() * 256, y = rr() * 256; g.beginPath(); g.arc(x, y, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(x + 18, y, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.colorSpace = THREE.SRGBColorSpace;
      var sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), toon(C.white, { map: t }));
      sea.rotation.x = -Math.PI / 2; sea.position.y = -3.2; sea.receiveShadow = true; scene.add(sea);
    })();

    buildLand(D);
    buildMountains(D);
    buildClouds();

    /* 칩을 붙일 3D 자리: 매 프레임 새로 만들지 않게 한 번만 */
    R.chipAt = {};
    D.REGIONS.forEach(function (r) { R.chipAt['r:' + r.id] = W(r.chip[0], r.chip[1], 1.5); });
    for (var id in R.mts) { var q = R.mts[id]; R.chipAt['m:' + id] = q.g.position.clone().add(new V3(0, q.h * 1.05, 0)); }

    R.cam = { pos: new V3(0, 400, 300), look: new V3(), fromPos: new V3(), fromLook: new V3(), toPos: new V3(), toLook: new V3(), t: 1, dur: .7, done: null };
    R.state = { screen: null, region: 'seoul', mountain: 'gwanak' };
    R.last = performance.now();
    requestAnimationFrame(loop);
    return true;
  };

  /* ---------- 땅: SVG 해안선을 두께 있게 뽑아 낸 디오라마 + 위 면은 도별 색 그림 ---------- */
  var BX0 = -14, BY0 = -4, BW = 180, BH = 312, TEXW = 2048, TEXH = Math.round(2048 * BH / BW);
  /* 서울 둘레만 따로 크게 그린 그림(지역 지도에서 가까이 볼 때 선명하게) */
  var SB = [32, 50, 30, 28], STEX = 1024;
  function buildLand(D) {
    var korea = pathPoints(D.KOREA_D);
    R.korea = korea;
    var shape = new THREE.Shape(); korea.forEach(function (p, i) { shape[i ? 'lineTo' : 'moveTo'](p[0], p[1]); });
    var J = D.JEJU, jeju = new THREE.Shape();
    for (var i = 0; i < 40; i++) { var a = i / 40 * Math.PI * 2, c = Math.cos(-4 * Math.PI / 180), s = Math.sin(-4 * Math.PI / 180), ex = Math.cos(a) * J.rx, ey = Math.sin(a) * J.ry; jeju[i ? 'lineTo' : 'moveTo'](J.cx + ex * c - ey * s, J.cy + ex * s + ey * c); }
    var isl = [shape, jeju];
    [[D.ULLEUNG[0], D.ULLEUNG[1], 4.2, 3.6], [D.DOKDO[0] - 1.6, D.DOKDO[1], 1.7, 1.7], [D.DOKDO[0] + 1.8, D.DOKDO[1] + .6, 1.5, 1.5]].forEach(function (e) {
      var sh = new THREE.Shape(); for (var k = 0; k < 24; k++) { var b = k / 24 * Math.PI * 2; sh[k ? 'lineTo' : 'moveTo'](e[0] + Math.cos(b) * e[2], e[1] + Math.sin(b) * e[3]); } isl.push(sh);
    });
    var geo = new THREE.ExtrudeGeometry(isl, { depth: 5, bevelEnabled: true, bevelThickness: .8, bevelSize: .8, bevelSegments: 3, curveSegments: 6 });
    /* 위 면 그림 좌표: 지도 좌표 그대로 그림 칸으로 */
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var n = 0; n < pos.count; n++) uv.setXY(n, (pos.getX(n) - BX0) / BW, 1 - (pos.getY(n) - BY0) / BH);
    R.landCanvas = document.createElement('canvas'); R.landCanvas.width = TEXW; R.landCanvas.height = TEXH;
    R.landTex = new THREE.CanvasTexture(R.landCanvas); R.landTex.colorSpace = THREE.SRGBColorSpace; R.landTex.anisotropy = 8;
    R.seoulCanvas = document.createElement('canvas'); R.seoulCanvas.width = STEX; R.seoulCanvas.height = Math.round(STEX * SB[3] / SB[2]);
    R.seoulTex = new THREE.CanvasTexture(R.seoulCanvas); R.seoulTex.colorSpace = THREE.SRGBColorSpace; R.seoulTex.anisotropy = 8;
    drawLand(null); R.selRegion = null;
    var decal = new THREE.Mesh(new THREE.PlaneGeometry(SB[2], SB[3]), toon(C.white, { map: R.seoulTex, polygonOffset: true, polygonOffsetFactor: -4 }));
    decal.rotation.x = -Math.PI / 2; decal.position.copy(W(SB[0] + SB[2] / 2, SB[1] + SB[3] / 2, LAND_TOP + .01)); decal.receiveShadow = true; R.scene.add(decal);
    var land = new THREE.Mesh(geo, [toon(C.white, { map: R.landTex }), toon(K.cliff)]);
    land.rotation.x = Math.PI / 2; land.position.set(-OX, 0, -OZ); land.receiveShadow = true; land.castShadow = true;
    R.scene.add(land); outline(land, .25);
  }
  var PROV_COL = {
    gyeonggi: H(.24, .5, .8), gangwon: H(.3, .5, .66), chungbuk: H(.45, .45, .72), chungnam: H(.5, .45, .76),
    gyeongbuk: H(.27, .5, .7), gyeongnam: H(.9, .55, .84), jeolla: H(.13, .7, .78), jeju: H(.11, .65, .8), seoul: H(.92, .6, .82)
  };
  function drawLand(sel) {
    paintLand(R.landCanvas, [BX0, BY0, BW, BH], sel, 1);
    paintLand(R.seoulCanvas, SB, sel, .25);
    R.landTex.needsUpdate = true; R.seoulTex.needsUpdate = true;
  }
  /* 지도 좌표 범위 b = [x, y, w, h]를 캔버스 전체에 그린다. k: 선 굵기 배율(가까이 볼 그림은 가늘게) */
  function paintLand(cv, b, sel, k) {
    var D = R.D, g = cv.getContext('2d'), sx = cv.width / b[2], sy = cv.height / b[3];
    var BX0 = b[0], BY0 = b[1], BW = b[2], BH = b[3];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = css(K.grass); g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(sx, 0, 0, sy, -BX0 * sx, -BY0 * sy);
    function fillPath(d, col) { g.fillStyle = col; g.fill(new Path2D(d)); }
    var land = new Path2D(D.KOREA_D);
    g.save(); g.clip(land);
    D.PROV.forEach(function (pv) { fillPath(pv.d, css(pv.id === sel ? K.pink : PROV_COL[pv.id] || K.grass)); });
    fillPath(D.SEOUL_NAT_D, css(sel === 'seoul' ? K.pink : PROV_COL.seoul));
    /* 풀 무늬 (작은 ㅅ 모양) */
    var rr = seededRnd(3); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = .35 * k; g.lineCap = 'round';
    for (var i = 0; i < 900; i++) { var x = BX0 + rr() * BW, y = BY0 + rr() * BH; g.beginPath(); g.moveTo(x - .6 * k, y + .5 * k); g.lineTo(x, y - .4 * k); g.lineTo(x + .6 * k, y + .5 * k); g.stroke(); }
    /* 도 경계: 자두색 점선 */
    g.strokeStyle = css(mix(INK, C.white, .35)); g.lineWidth = .45 * k; g.setLineDash([1.6 * k, 1.2 * k]);
    D.PROV.forEach(function (pv) { g.stroke(new Path2D(pv.d)); });
    g.setLineDash([]); g.lineWidth = .5 * k; g.stroke(new Path2D(D.SEOUL_NAT_D));
    /* 한강 */
    g.strokeStyle = css(mix(K.sea, C.info, .25)); g.lineWidth = k < 1 ? .7 : 1.1; g.lineJoin = g.lineCap = 'round';
    g.beginPath(); seoulPts(pathPoints(D.HAN_D)).forEach(function (p, k) { g[k ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.stroke();
    g.restore();
    /* 제주: 노란빛 */
    var J = D.JEJU; g.save(); g.translate(J.cx, J.cy); g.rotate(-4 * Math.PI / 180);
    g.fillStyle = css(sel === 'jeju' ? K.pink : PROV_COL.jeju); g.beginPath(); g.ellipse(0, 0, J.rx, J.ry, 0, 0, 7); g.fill(); g.restore();
  }
  /* 서울 상세 지도 좌표(SEOUL_D) → 전국 지도 좌표 (SEOUL_NAT_D 안으로) */
  function seoulPts(list) {
    return list.map(function (p) { return [39.1 + (p[0] - 14.3) / 239.4 * 16.6, 56.7 + (p[1] - 10.8) / 194 * 14]; });
  }
  /* 3D 지도에서 산을 놓을 자리(전국 지도 좌표, 2026-11-24). 실제 위치를 그대로 쓰면 덕유산·지리산처럼 지역 끝에 붙거나
     서울 세 산이 한데 뭉쳐서, 지역 지도에서 보기 좋게 지역 가운데 쪽으로 옮겼다(지역 칩과는 조금 떨어지게). 서울은 서로 더 떨어뜨림 */
  var MAP_POS = {
    seorak: [100, 40], songni: [90, 116], gyeryong: [42, 131], deogyu: [51, 172], juwang: [128, 115], jiri: [109, 195], halla: [27.4, 290.7],
    bukhan: [48.5, 59.6], inwang: [43, 62.2], gwanak: [50, 68.2]
  };
  /* 지역 지도에서 산이 화면 폭의 약 1/4로 비슷하게 보이도록 맞춘 배율(지역마다 보이는 범위가 달라서). 재는 법: 지역 화면 카메라로 산 상자를 화면에 투영 */
  var MAP_SIZE = { seorak: 1.33, songni: 1.14, gyeryong: 1.41, deogyu: .86, jiri: .71, juwang: 1.33, halla: .89, gwanak: .96, bukhan: 1.15, inwang: 1.04 };
  function mtXY(id) {
    if (MAP_POS[id]) return MAP_POS[id];
    var m = R.D.MTS[id];
    return m.region === 'seoul' ? seoulPts([m.pos])[0] : m.pos;
  }

  /* ---------- 산 10곳: 산마다 실제 특징을 살린 다른 봉우리 (2026-11-24) ---------- */
  function cone(r, h, seg) { var g = new THREE.ConeGeometry(r, h, seg || 24, 4); g.translate(0, h / 2, 0); var p = g.attributes.position; for (var k = 0; k < p.count; k++) { var y = p.getY(k) / h, f = 1 + Math.sin((1 - y) * Math.PI) * .1; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } g.computeVertexNormals(); return g; }
  function dome(r, h) { var g = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(r, h, r); return g; }
  function rockGeo(r) { var g = new THREE.IcosahedronGeometry(r, 1); g.translate(0, r * .55, 0); return g; }
  function pillar(r, h) { var g = new THREE.CylinderGeometry(r * .82, r, h, 9, 1); g.translate(0, h / 2, 0); return g; }
  /* 산 id → 모양 만들기. 모든 산은 (Hh 높이, Rr 반지름) 안에서 그린다. top = 정상 부분 */
  var SHAPES = {
    /* 설악산: 뾰족한 화강암 바위 봉우리가 줄지어 솟은 모양 + 대청봉 눈 */
    seorak: function (A, Hh, Rr, P) {
      A(cone(Rr, Hh * .55), P.green);
      [[-.55, .1, .55, .75], [-.2, -.25, .45, .9], [.25, .05, .5, 1], [.6, -.2, .4, .8], [.05, .4, .38, .7]].forEach(function (s) {
        A(cone(Rr * s[2] * .55, Hh * s[3], 7), P.rock, Rr * s[0], 0, Rr * s[1]);
      });
      return A(cone(Rr * .17, Hh * .22, 7), P.snow, Rr * .25, Hh * .8, Rr * .05);
    },
    /* 속리산: 둥근 바위(문장대)들이 얹힌 녹색 봉우리 */
    songni: function (A, Hh, Rr, P) {
      A(cone(Rr, Hh * .8), P.green);
      A(cone(Rr * .55, Hh * .55), P.greenDeep, -Rr * .6, 0, Rr * .2);
      A(rockGeo(Rr * .22), P.rock, Rr * .3, Hh * .5, Rr * .15);
      return A(rockGeo(Rr * .26), P.rock, 0, Hh * .72, 0);
    },
    /* 계룡산: 닭 볏·용 등줄기처럼 작은 봉우리가 한 줄로 이어진 능선 */
    gyeryong: function (A, Hh, Rr, P) {
      A(dome(Rr, Hh * .45), P.green);
      var top = null;
      [-.7, -.35, 0, .35, .7].forEach(function (x, i) {
        var hh = Hh * (i === 2 ? .8 : .5 + (i % 2) * .1);   /* 닭 볏처럼 둥근 혹이 줄지어 */
        var m = A(dome(Rr * .26, hh), i === 2 ? P.rock : P.greenDeep, Rr * x, Hh * .12, -Rr * x * .25);
        if (i === 2) top = m;
      });
      return top;
    },
    /* 덕유산: 넓고 부드러운 능선 + 하얀 상고대(서리꽃) */
    deogyu: function (A, Hh, Rr, P) {
      A(dome(Rr * 1.1, Hh * .7), P.green);
      A(dome(Rr * .6, Hh * .75), P.greenDeep, Rr * .65, 0, Rr * .1);
      A(dome(Rr * .55, Hh * .65), P.greenDeep, -Rr * .7, 0, -Rr * .05);
      A(dome(Rr * .28, Hh * .14), P.snow, Rr * .65, Hh * .66, Rr * .1);
      return A(dome(Rr * .38, Hh * .2), P.snow, 0, Hh * .64, 0);
    },
    /* 지리산: 크고 웅장한 산줄기, 봉우리 여럿이 길게 이어진다 */
    jiri: function (A, Hh, Rr, P) {
      A(dome(Rr * 1.15, Hh * .55), P.green);
      [[-.85, .1, .55, .6], [-.4, -.15, .55, .75], [.45, .1, .5, .7], [.85, -.1, .45, .55]].forEach(function (s, i) {
        A(cone(Rr * s[2], Hh * s[3], 16), i % 2 ? P.greenDeep : P.green, Rr * s[0], 0, Rr * s[1]);
      });
      A(cone(Rr * .55, Hh * .95, 16), P.greenDeep, Rr * .05, 0, 0);
      return A(cone(Rr * .2, Hh * .2, 12), P.snow, Rr * .05, Hh * .76, 0);
    },
    /* 주왕산: 깎아지른 바위 기둥(기암)이 우뚝 선 모양 */
    juwang: function (A, Hh, Rr, P) {
      A(dome(Rr, Hh * .35), P.green);
      A(pillar(Rr * .2, Hh * .7), P.cliff, -Rr * .45, 0, Rr * .15);
      A(pillar(Rr * .18, Hh * .55), P.cliff, Rr * .5, 0, Rr * .2);
      A(dome(Rr * .2, Hh * .1), P.greenDeep, -Rr * .45, Hh * .7, Rr * .15);
      var top = A(pillar(Rr * .26, Hh * .9), P.cliff, 0, 0, -Rr * .1);
      A(dome(Rr * .27, Hh * .12), P.green, 0, Hh * .9, -Rr * .1);
      return top;
    },
    /* 한라산: 넓고 완만한 방패 모양 + 꼭대기 백록담 */
    halla: function (A, Hh, Rr, P) {
      A(dome(Rr, Hh), P.green);
      A(dome(Rr * .5, Hh * .9), P.greenDeep, 0, 0, 0);
      var top = A(new THREE.CylinderGeometry(Rr * .32, Rr * .36, Hh * .06, 24), P.rock, 0, Hh * .97, 0);
      A(new THREE.CylinderGeometry(Rr * .22, Rr * .22, Hh * .02, 24), P.lake, 0, Hh * 1.0, 0, false);
      return top;
    },
    /* 관악산: 바위 봉우리 + 절벽 위 작은 암자(연주대) */
    gwanak: function (A, Hh, Rr, P) {
      A(cone(Rr, Hh * .75), P.green);
      var top = A(rockGeo(Rr * .3), P.rock, 0, Hh * .62, 0); top.scale.set(1, 1.3, 1);
      A(new THREE.BoxGeometry(Rr * .22, Rr * .14, Rr * .22), P.pink, Rr * .05, Hh * .62 + Rr * .48, 0);
      A(new THREE.ConeGeometry(Rr * .2, Rr * .14, 4), P.cliff, Rr * .05, Hh * .62 + Rr * .62, 0);
      return top;
    },
    /* 북한산: 커다란 흰 화강암 봉우리 셋(백운대·인수봉·만경대) */
    bukhan: function (A, Hh, Rr, P) {
      A(cone(Rr, Hh * .5), P.green);
      A(dome(Rr * .3, Hh * .7), P.rock, Rr * .45, Hh * .1, Rr * .1);    /* 인수봉: 둥근 바위 */
      A(cone(Rr * .28, Hh * .8, 8), P.rock, -Rr * .4, Hh * .1, -Rr * .05);
      return A(cone(Rr * .32, Hh * .95, 8), P.rock, 0, Hh * .1, -Rr * .2);
    },
    /* 인왕산: 낮은 언덕 + 둥근 바위(선바위) + 성곽 줄 */
    inwang: function (A, Hh, Rr, P) {
      A(dome(Rr, Hh * .8), P.green);
      A(rockGeo(Rr * .2), P.rock, -Rr * .35, Hh * .45, Rr * .2);
      for (var i = 0; i < 5; i++) { var t = i / 4 - .5; A(new THREE.BoxGeometry(Rr * .2, Rr * .09, Rr * .1), P.wall, Rr * t * 1.4, Hh * (.75 - t * t * 1.6) * .82, Rr * (.35 + t * .1), false); }
      return A(rockGeo(Rr * .26), P.rock, Rr * .1, Hh * .68, 0);
    }
  };
  function buildMountains(D) {
    R.mts = {};
    var P = { green: toon(K.leaf), greenDeep: toon(K.leafDeep), rock: toon(K.rock), snow: toon(K.snow), lake: toon(mix(K.sea, C.info, .2)),
      cliff: toon(K.cliff), pink: toon(K.pink), wall: toon(mix(K.rock, C.white, .4)) };
    Object.keys(D.MTS).forEach(function (id) {
      var m = D.MTS[id], seoul = m.region === 'seoul', xy = mtXY(id);
      /* 크기는 산끼리 비슷하게(높은 산이 조금만 크다). 지역 지도에서 꽉 차 보이는 크기가 비슷하도록 지역 범위 폭에 맞춘다 */
      var reg = regionOf(m.region), span = seoul ? 22 : reg.vb ? reg.vb[2] : 95;
      var Hh = (seoul ? 2.3 : 7.5) * (.9 + m.h / 1947 * .25) * (seoul ? 1 : Math.max(.7, Math.min(1.2, span / 95))), Rr;
      Hh *= MAP_SIZE[id] || 1; Rr = Hh * (m.type === 'jagged' ? .7 : .8);
      if (id === 'halla') { Rr = Math.min(Hh * .85, 12); Hh *= .55; }
      if (id === 'jiri' || id === 'deogyu') Rr *= 1.15;
      var g = new THREE.Group(); g.position.copy(W(xy[0], xy[1], LAND_TOP - .05)); R.scene.add(g);
      var body = new THREE.Group(); g.add(body);
      function add(geo, mat, x, y, z, th) { var mm = new THREE.Mesh(geo, mat); mm.position.set(x || 0, y || 0, z || 0); mm.castShadow = mm.receiveShadow = true; body.add(mm); if (th !== false) outline(mm, th == null ? Hh * .025 : th); return mm; }
      (SHAPES[id] || SHAPES.songni)(add, Hh, Rr, P);
      /* 고른 산 표시: 꼭대기 위 분홍 별 */
      var star = new THREE.Mesh(starGeo(Hh * .16), toon(K.pink)); star.position.y = Hh * 1.35; star.visible = false; g.add(star); outline(star, Hh * .015);
      R.mts[id] = { g: g, body: body, star: star, h: Hh, r: Rr, xy: xy };
    });
  }
  function starGeo(r) {
    var sh = new THREE.Shape();
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * .45 : r; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, -Math.sin(a) * rr); }
    var g = new THREE.ExtrudeGeometry(sh, { depth: r * .35, bevelEnabled: true, bevelSize: r * .08, bevelThickness: r * .08, bevelSegments: 2 }); g.center(); return g;
  }

  /* ---------- 뭉게구름 ---------- */
  function buildClouds() {
    var mat = toon(mix(C.white, C.bg, .4)), rr = seededRnd(21), puff = new THREE.SphereGeometry(1, 16, 10);
    R.clouds = [];
    for (var i = 0; i < 14; i++) {
      var g = new THREE.Group(), s = 4 + rr() * 5;
      [[0, 0, 0, 1], [1.1, -.2, .2, .75], [-1.1, -.25, 0, .7], [.4, .5, -.1, .7]].forEach(function (b) {
        var m = new THREE.Mesh(puff, mat); m.position.set(b[0] * s, b[1] * s, b[2] * s); m.scale.set(b[3] * s, b[3] * s * .8, b[3] * s); g.add(m); outline(m, .06);
      });
      var a = rr() * Math.PI * 2, d = 90 + rr() * 220;
      g.position.set(Math.cos(a) * d * .8, 40 + rr() * 35, Math.sin(a) * d);
      g.userData.speed = .6 + rr() * .8; R.scene.add(g); R.clouds.push(g);
    }
  }

  /* ---------- 카메라 자리 ---------- */
  function aspect() { var c = R.canvas; return (c.clientWidth || 380) / (c.clientHeight || 820); }
  function camFor(screen, st) {
    var D = R.D, a = aspect();
    if (screen === 'home' || screen === 'splash' || !screen) {     /* 시작 화면도 다음 화면의 전국 지도를 그대로 흐리게 보여준다 */
      var c = W(76, 156, 0), dist = Math.max(440, 240 / a);
      return { pos: c.clone().add(new V3(0, dist * .84, dist * .55)), look: c.clone().add(new V3(0, 0, 4)) };
    }
    if (screen === 'region') {
      var r = regionOf(st.region), vb = r.seoul ? [36, 54, 22, 20] : r.vb, cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2;
      var d2 = Math.max(vb[2] / a, vb[3]) * 1.05 + 4;   /* 가로 폭이 휴대폰 화면에 들어오게 */
      var cc = W(cx, cy, 0);
      return { pos: cc.clone().add(new V3(0, d2 * .82, d2 * .6)), look: cc.clone().add(new V3(0, 0, d2 * .06)) };
    }
    /* 산 확인: 산 앞쪽(남동쪽) 조금 위에서. 아래쪽 정보 카드에 가리지 않게 산이 화면 위쪽에 오도록 */
    var q = R.mts[st.mountain], base = q.g.position, hh = q.h, rr = q.r;
    var dist3 = Math.max(hh * 4.4, rr * 5.2) / Math.min(1, a / .5);
    return { pos: base.clone().add(new V3(dist3 * .3, hh * .5 + dist3 * .28, dist3 * .95)), look: base.clone().add(new V3(0, hh * .08, 0)) };
  }
  function regionOf(id) { var L = R.D.REGIONS; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return L[0]; }
  function moveCam(target, instant, dur, done) {
    var c = R.cam;
    c.fromPos.copy(c.pos); c.fromLook.copy(c.look); c.toPos.copy(target.pos); c.toLook.copy(target.look);
    c.t = instant || reduce ? 1 : 0; c.dur = dur || .7; c.done = done || null;
    if (c.t >= 1) { c.pos.copy(c.toPos); c.look.copy(c.toLook); if (done) { c.done = null; done(); } }
  }

  M.show = function (screen, st, instant) {
    var first = R.state.screen === null;
    R.state.screen = screen; R.state.region = st.region; R.state.mountain = st.mountain;
    M.select(st);
    moveCam(camFor(screen, st), instant || first);
  };
  M.select = function (st) {
    if (!R.D) return;
    var hl = R.state.screen === 'mountain' || R.state.screen === 'splash' ? null : st.region;   /* 산 확인·시작 화면에서는 지역 색칠을 끈다 */
    if (hl !== R.selRegion) { R.selRegion = hl; drawLand(hl); }
    R.state.region = st.region; R.state.mountain = st.mountain;
    for (var id in R.mts) R.mts[id].star.visible = (id === st.mountain) && R.state.screen === 'region';
  };
  /* 더블탭 뒤 확대: 다음 화면 자리보다 조금 더 가깝게 날아간 뒤 done → index.html이 화면을 바꾼다 */
  M.fly = function (kind, st, done) {
    var t = camFor(kind, st), look = t.look, pos = t.pos.clone().lerp(look, .35);
    moveCam({ pos: pos, look: look }, false, .75, done);
  };

  /* ---------- 칩(DOM)을 3D 위치에 붙이기 ---------- */
  /* 지금 보이는 화면의 칩만 옮긴다(전국 지도면 지역 칩, 지역 지도면 산 칩). 3D 자리는 init에서 한 번 만든 R.chipAt */
  var tmp = new V3();
  function placeChips(w, h) {
    var sel = R.state.screen === 'home' ? '#korea-map [data-region]' : R.state.screen === 'region' ? '#region-map [data-mt]' : null;
    if (!sel) return;
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      var el = list[i], key = el.hasAttribute('data-mt') ? 'm:' + el.getAttribute('data-mt') : 'r:' + el.getAttribute('data-region'), v = R.chipAt[key];
      if (!v) continue;
      tmp.copy(v).project(R.camera);
      el.style.left = (tmp.x + 1) / 2 * w + 'px'; el.style.top = (1 - tmp.y) / 2 * h + 'px';
      el.style.visibility = tmp.z < 1 && tmp.z > -1 ? '' : 'hidden';
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(.05, (now - R.last) / 1000); R.last = now;
    var cv = R.canvas, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h || document.hidden) return;
    var r = R.renderer, size = r.getSize(tmp);
    if (size.x !== w || size.y !== h) { r.setSize(w, h, false); R.camera.aspect = w / h; R.camera.updateProjectionMatrix(); if (R.cam.t >= 1) moveCam(camFor(R.state.screen, R.state), true); }
    /* 카메라 날기 */
    var c = R.cam;
    if (c.t < 1) {
      c.t = Math.min(1, c.t + dt / c.dur);
      var k = c.t < .5 ? 2 * c.t * c.t : 1 - Math.pow(-2 * c.t + 2, 2) / 2;
      c.pos.lerpVectors(c.fromPos, c.toPos, k); c.look.lerpVectors(c.fromLook, c.toLook, k);
      if (c.t >= 1 && c.done) { var d = c.done; c.done = null; d(); }
    }
    var sway = reduce ? 0 : Math.sin(now / 2600) * .6;
    R.camera.position.copy(c.pos).add(tmp.set(sway, 0, 0)); R.camera.lookAt(c.look);
    R.sky.position.copy(R.camera.position);
    /* 가까이 볼수록 뒤쪽이 하늘색으로 흐려지게(애니 원근감) */
    var cd = c.pos.distanceTo(c.look); R.scene.fog.near = cd * 1.3; R.scene.fog.far = Math.max(cd * 6, 300);
    /* 고른 산: 별이 빙글 돌고 산이 살짝 통통 */
    for (var id in R.mts) {
      var q = R.mts[id], on = q.star.visible;
      q.star.rotation.y += dt * 1.6;
      q.star.position.y = q.h * 1.35 + (reduce ? 0 : Math.sin(now / 300) * q.h * .04);
      var sc = on && !reduce ? 1 + Math.max(0, Math.sin(now / 260)) * .04 : 1; q.body.scale.set(1, sc, 1);
    }
    R.clouds.forEach(function (g) { g.position.x += dt * g.userData.speed; if (g.position.x > 320) g.position.x = -320; });
    r.render(R.scene, R.camera);
    placeChips(w, h);
  }

  M._debug = R;
  window.YAHO_MAP3D = M;
})();
