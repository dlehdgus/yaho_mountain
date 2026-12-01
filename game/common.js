/* game/common.js — 3D 틀 (2026-11-04)
 * window.YAHO 를 만든다. 약속(docs/3d-game-plan.md "3D 틀")
 *   YAHO.MTS            산 10곳 데이터
 *   YAHO.toon(color)    툰(만화) 재질 · YAHO.outline(mesh, 두께) 검정 외곽선 · YAHO.C 색
 *   YAHO.createPlayer(opt) → { object, setSpeed(m_per_s), play('idle'|'walk'|'run'|'dash'|'shout'|'cheer'), update(dt), state }
 *     opt.model 이 있으면 .glb 모델(맨 위 PLAYER_MODEL), 없으면 마네킹. ctx.player는 모델 쪽
 *   YAHO.register(name, scene)  scene = { enter(ctx), exit(), frame(dt), resize?(w, h) }
 *   YAHO.goScene(name)  구름 전환(0.8초)으로 덮고 → 앞 장면 exit() → 다음 장면 enter() → 구름 걷힘
 * ctx = { THREE, renderer, camera, mtId, player, ui }
 *   - 장면마다 자기 new THREE.Scene()을 만들고 frame(dt)에서 ctx.renderer.render(내 장면, ctx.camera)를 부른다
 *   - player는 장면끼리 같이 쓴다. 장면에 add 하고 exit()에서 remove만 한다(지우지 않는다)
 *   - enter()가 Promise를 돌려주면 다 될 때까지 구름(첫 화면은 로딩 문구)이 덮고 기다린다
 *   - ui = { stage, layer, top, labels, size(), project(v3), setCredit(text), say? 없음 }
 *       layer: 장면 HUD를 넣는 칸, top: 위쪽 뒤로가기 옆 칸, labels: 머리 위 이름표 칸. exit() 뒤에 틀이 비운다
 *   - YAHO.state = { mtId, climbMs } 장면끼리 넘겨줄 값
 * 색은 design.md 5색 + 시맨틱 색에서만 섞어 만든다(새 HEX 없음)
 */
(function () {
  'use strict';

  /* ===== 캐릭터 모델 설정 (docs/3d-game-plan.md 2-1 "모델 받으면 넣는 법") =====
   * PLAYER_MODEL: 내 캐릭터 .glb 경로. 이 파일이 없으면 마네킹으로 연다(서버로 열면 콘솔에 404 한 줄은 남는다)
   *   시험: game.html?mt=inwang&model=assets/models/test/RobotExpressive.glb  (?model=none 이면 마네킹)
   * MODEL.rename: 클립 이름 맞춤표. 모델 클립 이름(왼쪽)을 약속 이름(오른쪽 idle·walk·run·dash·shout·cheer)으로.
   *   약속 이름 클립이 이미 있으면 표는 무시된다. 아래 Idle~Wave는 시험 로봇(RobotExpressive) 이름
   * MODEL.gait: 클립을 1배속으로 틀 때 발이 땅을 미는 속도(m/초). 실제 이동 속도 ÷ 이 값 = 재생 빠르기
   *   발이 미끄러져 보이면 이 값을 고친다(발이 뒤로 끌리면 값을 줄이고, 헛걸음이면 키운다) */
  var PLAYER_MODEL = 'assets/models/sue.glb';
  var MODEL = {
    rename: { Idle: 'idle', Walking: 'walk', Running: 'run', Yes: 'shout', Wave: 'cheer' },
    gait: { walk: 1.6, run: 3.6, dash: 6.4 },
    dashBoost: 1.4,     /* dash 클립이 없으면 run 클립을 이 배속 이상으로 */
    height: 1.6,        /* 키(m). fit이 true면 모델을 이 키로 맞춘다 */
    fit: true,          /* 크기·원점 자동 맞춤 (발바닥 0, 가운데 원점) */
    turn: 0,            /* 모델이 +Z가 아닌 쪽을 보면 돌린다(라디안, 뒤를 보면 Math.PI) */
    toon: true,         /* 재질을 툰(3단 명암)으로 바꾼다. 원래 재질 그대로 보려면 false */
    outline: true,      /* 검정 외곽선 (뼈대 메시도 됨) */
    outlineWidth: .022  /* 외곽선 두께(m, 마네킹과 같음) */
  };
  var SHOUT_HOLD = 1.8; /* shout·cheer 클립이 없을 때 그 동작으로 있는 시간(초) */
  function $(id) { return document.getElementById(id); }
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (typeof THREE === 'undefined' || !window.WebGLRenderingContext) { fail(); return; }
  function fail() { var l = $('loading'); if (l) l.hidden = true; var n = $('noscene'); if (n) n.hidden = false; }

  /* ---------- 산 데이터 (index.html의 MTS와 같은 10곳, 높이는 최고봉) ---------- */
  var MTS = {
    inwang:   { name: '인왕산', h: 338,  peak: '정상',   loc: '서울 종로구·서대문구', type: 'rocky' },
    gwanak:   { name: '관악산', h: 632,  peak: '연주대', loc: '서울 관악구',          type: 'rocky' },
    juwang:   { name: '주왕산', h: 721,  peak: '주봉',   loc: '경북 청송',            type: 'rocky' },
    bukhan:   { name: '북한산', h: 836,  peak: '백운대', loc: '서울 강북구·경기 고양', type: 'jagged' },
    gyeryong: { name: '계룡산', h: 845,  peak: '천황봉', loc: '충남 공주·계룡',       type: 'jagged' },
    songni:   { name: '속리산', h: 1058, peak: '천왕봉', loc: '충북 보은',            type: 'rocky' },
    deogyu:   { name: '덕유산', h: 1614, peak: '향적봉', loc: '전북 무주',            type: 'round' },
    seorak:   { name: '설악산', h: 1708, peak: '대청봉', loc: '강원 속초·인제·양양',   type: 'jagged' },
    jiri:     { name: '지리산', h: 1915, peak: '천왕봉', loc: '경남 산청·함양·하동',   type: 'round' },
    halla:    { name: '한라산', h: 1947, peak: '백록담', loc: '제주',                 type: 'dome' }
  };

  /* ---------- 색 ---------- */
  var C = {
    primary: new THREE.Color('#D6247F'), text: new THREE.Color('#1A1A1A'), muted: new THREE.Color('#6B7280'),
    line: new THREE.Color('#E5E7EB'), bg: new THREE.Color('#FFF4F9'), success: new THREE.Color('#2E8B57'),
    warning: new THREE.Color('#D99A1E'), danger: new THREE.Color('#C0392B'), info: new THREE.Color('#3B9AE1'), white: new THREE.Color('#FFFFFF')
  };
  function mix(a, b, t) { return a.clone().lerp(b, t); }
  var PAL = {
    skyTop: mix(C.white, C.info, .55),
    skyMid: mix(C.white, mix(C.primary, C.info, .55), .32),
    skyLow: mix(C.white, C.primary, .2),
    grass: mix(C.success, C.warning, .18),
    grassDark: mix(C.success, C.text, .35),
    grassLight: mix(mix(C.success, C.warning, .35), C.white, .25),
    pine: mix(C.success, C.text, .25),
    pine2: mix(mix(C.success, C.info, .2), C.text, .1),
    trunk: mix(C.warning, C.text, .62),
    dirt: mix(mix(C.warning, C.text, .38), C.white, .18),
    rock: mix(C.muted, C.white, .35),
    rockDark: mix(C.muted, C.text, .2),
    far: mix(mix(C.info, C.primary, .25), C.white, .45),
    gold: mix(C.warning, C.white, .15),
    dummy: mix(C.muted, C.white, .5),       /* 마네킹 회색 */
    dummyDark: mix(C.muted, C.white, .2)
  };
  /* 셀 애니풍 (2026-11-17, 팀원 sue-3d에서 고른 그림체): 밝은 파스텔, 그늘은 보라빛, 외곽선은 자두색 */
  function H(h, s, l) { return new THREE.Color().setHSL(h, s, l); }
  var ANIME = true;
  if (ANIME) {
    PAL.skyTop = H(.57, .75, .68); PAL.skyMid = H(.75, .55, .86); PAL.skyLow = H(.9, .7, .92);
    PAL.grass = H(.25, .6, .58); PAL.grassDark = H(.3, .5, .44); PAL.grassLight = H(.2, .75, .7);
    PAL.pine = H(.42, .45, .5); PAL.pine2 = H(.45, .45, .4);
    PAL.leaf = H(.27, .62, .55); PAL.leafDeep = H(.33, .5, .42); PAL.lime = H(.2, .8, .66);
    PAL.trunk = H(.06, .48, .46); PAL.dirt = H(.07, .7, .8);
    PAL.rock = H(.75, .2, .76); PAL.rockDark = H(.75, .18, .6); PAL.far = H(.68, .4, .82);
  }
  var INK = ANIME ? mix(mix(C.primary, C.text, .72), C.info, .08) : C.text;
  /* 애니 빛: 하늘빛·바닥빛을 라벤더로 해서 그늘이 보라빛으로 진다 */
  function lights() {
    return ANIME ? [new THREE.HemisphereLight(H(.7, .55, .82), H(.8, .35, .72), 1.45), new THREE.DirectionalLight(mix(C.white, C.warning, .12), 1.6)]
      : [new THREE.HemisphereLight(mix(C.white, C.info, .25), mix(C.success, C.white, .3), 1.15), new THREE.DirectionalLight(mix(C.white, C.warning, .12), 2.1)];
  }

  /* ---------- 기기 성능 ---------- */
  var q = new URLSearchParams(location.search);
  var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
  /* 오래된 폰: 메모리 2GB 이하 또는 코어 4개 이하인 휴대폰. ?quality=low 로 강제 */
  var low = q.get('quality') === 'low' || (q.get('quality') !== 'high' && mobile && ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)));

  /* ---------- 작은 도구 ---------- */
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function smooth(e0, e1, x) { var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }

  /* 툰 재질: 애니는 2단(밝은 면 · 그늘), 아니면 3단 명암 */
  var toonRamp = (function () {
    var t = ANIME ? new THREE.DataTexture(new Uint8Array([120, 255]), 2, 1, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; t.userData.shared = true; return t;
  })();
  function toon(color, extra) { var o = { color: color, gradientMap: toonRamp }; if (extra) for (var k in extra) o[k] = extra[k]; return new THREE.MeshToonMaterial(o); }

  /* 검정 외곽선: 법선 방향으로 부풀린 뒷면을 검정으로. 두께마다 재질 하나를 같이 쓴다 */
  var outlineCache = {};
  function outlineMaterial(thick) {
    var key = thick.toFixed(4);
    if (outlineCache[key]) return outlineCache[key];
    var m = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thick: { value: thick }, ink: { value: INK } }]),
      vertexShader: [
        'uniform float thick;',
        '#include <common>', '#include <fog_pars_vertex>',
        'void main(){',
        '  vec4 p = vec4(position + normal * thick, 1.0);',
        '  #ifdef USE_INSTANCING', '  p = instanceMatrix * p;', '  #endif',
        '  vec4 mvPosition = modelViewMatrix * p;',
        '  gl_Position = projectionMatrix * mvPosition;',
        '  #include <fog_vertex>',
        '}'].join('\n'),
      fragmentShader: ['uniform vec3 ink;', '#include <common>', '#include <fog_pars_fragment>',
        'void main(){ gl_FragColor = vec4(ink, 1.0);', '  #include <colorspace_fragment>', '  #include <fog_fragment>', '}'].join('\n')
    });
    m.userData.shared = true;
    return (outlineCache[key] = m);
  }
  /* mesh에 외곽선을 자식으로 붙이고 돌려준다. 인스턴스 메시는 위치를 다 넣은 뒤에 부른다 */
  function outline(mesh, thick) {
    var mat = outlineMaterial(thick == null ? .03 : thick), o;
    if (mesh.isInstancedMesh) {
      o = new THREE.InstancedMesh(mesh.geometry, mat, mesh.count);
      o.instanceMatrix = mesh.instanceMatrix;
      if (mesh.boundingSphere) o.boundingSphere = mesh.boundingSphere;
    } else o = new THREE.Mesh(mesh.geometry, mat);
    o.castShadow = false; o.receiveShadow = false;
    o.userData.isOutline = true;
    mesh.add(o);
    return o;
  }

  /* 상자 모서리 둥글게 (꼭짓점을 구 쪽으로 당김) */
  function roundBox(geo, r) {
    geo.computeBoundingBox();
    var b = geo.boundingBox, p = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
    var hx = (b.max.x - b.min.x) / 2 - r, hy = (b.max.y - b.min.y) / 2 - r, hz = (b.max.z - b.min.z) / 2 - r;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      d.copy(v).sub(c); if (d.lengthSq() > 0) d.setLength(r);
      p.setXYZ(i, c.x + d.x, c.y + d.y, c.z + d.z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /* 글자 그림 (표지판·정상석) */
  function textTexture(lines, w, h, vertical) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.fillStyle = '#' + (vertical ? PAL.rock : mix(C.warning, C.white, .7)).getHexString(); g.fillRect(0, 0, w, h);
    g.fillStyle = '#' + C.text.getHexString(); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vertical) {
      var name = lines[0], size = Math.min(78, (h * .62) / name.length);
      g.font = size + 'px Jua, "Noto Sans KR", sans-serif';
      for (var i = 0; i < name.length; i++) g.fillText(name[i], w / 2, h * .1 + size * .6 + i * size * 1.05);
      g.font = '600 26px Pretendard, "Noto Sans KR", sans-serif';
      g.fillText(lines[1], w / 2, h * .86);
    } else {
      g.font = Math.round(h * .5) + 'px Jua, "Noto Sans KR", sans-serif';
      g.fillText(lines[0], w / 2, h / 2 + 2);
    }
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  /* 하늘: 핑크 → 보라 → 하늘색 그라데이션 돔. 매 프레임 sky.position = camera.position */
  function makeSky() {
    var sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: PAL.skyTop }, mid: { value: PAL.skyMid }, low: { value: PAL.skyLow } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(low, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.15, 0.6, h)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}'
    }));
    sky.renderOrder = -1; sky.frustumCulled = false;
    return sky;
  }

  /* 장면 하나를 통째로 지운다 (같이 쓰는 재질·텍스처·플레이어는 남김) */
  function disposeObject(root, keep) {
    root.traverse(function (o) {
      if (keep && isInside(o, keep)) return;
      if (o.geometry && !(o.userData && o.userData.isOutline)) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (mt) {
        if (mt.userData && mt.userData.shared) return;
        ['map', 'gradientMap'].forEach(function (k) { if (mt[k] && !(mt[k].userData && mt[k].userData.shared)) mt[k].dispose(); });
        mt.dispose();
      });
      if (o.isInstancedMesh && o.dispose && !(o.userData && o.userData.isOutline)) o.dispose();
    });
  }
  function isInside(o, keep) { for (var p = o; p; p = p.parent) if (p === keep) return true; return false; }

  /* ---------- 마네킹 캐릭터 ----------
   * 둥근 도형 인형(회색 + 핑크 포인트, 검정 외곽선). 발바닥이 원점, 앞이 +Z, 키 1.6
   * opt: { body, accent, scale }  (가짜 등산객은 accent 색만 바꿔 쓴다)
   * .glb 모델이 있으면 아래 createPlayer()가 이 마네킹 대신 모델을 쓴다(불러오는 동안은 마네킹)
   */
  function createDummy(opt) {
    opt = opt || {};
    var bodyC = opt.body || PAL.dummy, accC = opt.accent || C.primary;
    var root = new THREE.Group();
    var rig = new THREE.Group(); root.add(rig);           /* 들썩임·기울기 */
    var M = { body: toon(bodyC), joint: toon(PAL.dummyDark), acc: toon(accC), ink: toon(C.text) };
    var TH = .022;

    function part(parent, geo, mat, x, y, z, line) {
      var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true; parent.add(m);
      if (line !== false) outline(m, TH);
      return m;
    }
    /* 다리: 엉덩이에서 흔들고 무릎에서 굽힌다 */
    function leg(side) {
      var hip = new THREE.Group(); hip.position.set(side * .11, .5, 0); rig.add(hip);
      part(hip, new THREE.CapsuleGeometry(.075, .14, 4, 10), M.body, 0, -.11, 0);
      var knee = new THREE.Group(); knee.position.y = -.24; hip.add(knee);
      part(knee, new THREE.CapsuleGeometry(.068, .12, 4, 10), M.body, 0, -.1, 0);
      part(knee, roundBox(new THREE.BoxGeometry(.15, .1, .24, 2, 2, 2), .045), M.acc, 0, -.21, .035);   /* 핑크 신발 */
      hip.userData.knee = knee;
      return hip;
    }
    var legL = leg(-1), legR = leg(1);
    /* 몸통 */
    var torso = part(rig, new THREE.CapsuleGeometry(.2, .2, 6, 14), M.body, 0, .74, 0);
    torso.scale.set(1, 1, .82);
    part(rig, new THREE.CylinderGeometry(.205, .205, .06, 18), M.acc, 0, .6, 0, false);                 /* 핑크 허리띠 */
    part(rig, roundBox(new THREE.BoxGeometry(.28, .3, .13, 2, 2, 2), .06), M.acc, 0, .78, -.19);         /* 핑크 배낭 */
    /* 팔: 어깨에서 흔들고 팔꿈치에서 굽힌다 */
    function arm(side) {
      var sh = new THREE.Group(); sh.position.set(side * .25, .9, 0); rig.add(sh);
      part(sh, new THREE.CapsuleGeometry(.055, .1, 4, 10), M.body, 0, -.08, 0);
      var el = new THREE.Group(); el.position.y = -.17; sh.add(el);
      part(el, new THREE.CapsuleGeometry(.05, .09, 4, 10), M.body, 0, -.07, 0);
      part(el, new THREE.SphereGeometry(.06, 12, 8), M.joint, 0, -.17, 0);                               /* 손 */
      sh.userData.elbow = el; sh.userData.side = side;
      return sh;
    }
    var armL = arm(-1), armR = arm(1);
    /* 머리 (치비라 크게) + 앞을 알 수 있게 눈·핑크 똥머리 */
    var neck = new THREE.Group(); neck.position.y = 1.02; rig.add(neck);
    var head = new THREE.Group(); head.position.y = .27; neck.add(head);
    part(head, new THREE.SphereGeometry(.3, 24, 18), M.body, 0, 0, 0);
    part(head, new THREE.SphereGeometry(.1, 14, 10), M.acc, -.2, .22, -.05);
    part(head, new THREE.SphereGeometry(.1, 14, 10), M.acc, .2, .22, -.05);
    var eyeG = new THREE.SphereGeometry(.034, 10, 8);
    var eL = part(head, eyeG, M.ink, -.1, 0, .275, false); eL.scale.set(1, 1.4, .6);
    var eR = part(head, eyeG, M.ink, .1, 0, .275, false); eR.scale.set(1, 1.4, .6);
    var cheekM = new THREE.MeshBasicMaterial({ color: mix(accC, C.white, .4), transparent: true, opacity: .85 });
    var chG = new THREE.CircleGeometry(.042, 12);
    part(head, chG, cheekM, -.17, -.08, .245, false).rotation.y = -.55;
    part(head, chG, cheekM, .17, -.08, .245, false).rotation.y = .55;
    root.scale.setScalar(opt.scale || 1);

    /* 자세 값 (지금 → 목표로 부드럽게) */
    /* armBack: 대시 때 팔을 뒤로 쭉 젖힘 (만화 달리기) */
    var P = { stride: 0, lean: 0, bob: 0, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 };
    var GOAL = {
      idle:  { stride: 0,    lean: .02, bob: 0,   armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      walk:  { stride: .6,   lean: .08, bob: .05, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      run:   { stride: 1,    lean: .32, bob: .11, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      dash:  { stride: 1.25, lean: .58, bob: .07, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 1 },
      shout: { stride: 0,    lean: -.1, bob: 0,   armUp: 0, mouth: 1, wave: 0, jump: 0, armBack: 0 },
      cheer: { stride: 0,    lean: 0,   bob: 0,   armUp: 1, mouth: 0, wave: 1, jump: 1, armBack: 0 }
    };
    var state = 'idle', prevState = 'idle', speed = 0, phase = Math.random() * 6, t = 0, shoutT = 0;
    var SHOUT_TIME = 1.8;   /* shout는 1.8초 뒤 앞 동작으로 돌아간다 (다시 부르면 처음부터) */

    function play(name) {
      if (!GOAL[name]) return;
      if (name === 'shout') { if (state !== 'shout') prevState = state; shoutT = 0; }
      state = name;
    }
    function setSpeed(v) { speed = Math.max(0, v || 0); }
    function update(dt) {
      t += dt;
      if (state === 'shout') { shoutT += dt; if (shoutT > SHOUT_TIME) state = prevState === 'shout' ? 'idle' : prevState; }
      var g = GOAL[state], k = Math.min(1, dt * 7);
      for (var key in P) P[key] += (g[key] - P[key]) * k;
      var amp = reduce ? .5 : 1;
      /* 걸음 빠르기: 속도에 맞춰 (발이 미끄러지지 않게). 걸음 길이 약 0.75 */
      var cadence = Math.max(state === 'walk' || state === 'run' || state === 'dash' ? 1.2 : 0, speed / .75);
      phase += dt * cadence * Math.PI;
      var s = Math.sin(phase), st = P.stride * amp;
      legL.rotation.x = s * .7 * st; legR.rotation.x = -s * .7 * st;
      legL.userData.knee.rotation.x = Math.max(0, -s) * 1.1 * st + .05;
      legR.userData.knee.rotation.x = Math.max(0, s) * 1.1 * st + .05;
      var bent = P.stride > .8 ? 1 : P.stride;    /* 달리면 팔을 더 굽힘 */
      var armSwing = -s * .75 * st;
      var up = P.armUp, mouth = P.mouth, ab = P.armBack;
      [armL, armR].forEach(function (a, n) {
        var sd = a.userData.side, sw = n ? -armSwing : armSwing;
        var waveA = P.wave * Math.sin(t * 9 + n) * .3 * amp;
        var rx = sw * (1 - up) * (1 - mouth) - mouth * 2.2;
        /* 대시: 팔을 뒤로 젖히고(+x가 뒤쪽) 조금만 떨림 */
        a.rotation.x = rx * (1 - ab) + ab * (1.25 + sw * .12);
        a.rotation.z = sd * (.1 + up * 2.6 + waveA + ab * .22) - sd * mouth * .55;
        a.userData.elbow.rotation.x = (-(.15 + bent * .9 * (1 - up)) * (1 - mouth) - mouth * 1.5) * (1 - ab) - ab * .12;
      });
      var bob = Math.abs(Math.cos(phase)) * P.bob * amp;
      if (state === 'idle' && !reduce) bob += Math.sin(t * 2.2) * .008;
      if (P.jump > .05 && !reduce) bob += Math.max(0, Math.sin(t * 7)) * .3 * P.jump;
      if (state === 'shout' && !reduce) rig.rotation.x = P.lean + Math.sin(Math.min(1, shoutT / .35) * Math.PI) * .18;
      else rig.rotation.x = P.lean;
      rig.position.y = bob;
      neck.rotation.x = -mouth * .25 - P.lean * (.4 + ab * .3) - up * .2;   /* 크게 숙여도 얼굴은 앞을 봄 */
      head.rotation.z = Math.sin(phase * .5) * .05 * P.stride * amp;
    }
    return { object: root, setSpeed: setSpeed, play: play, update: update, get state() { return state; } };
  }

  /* ---------- 내 캐릭터 = .glb 모델 (없으면 마네킹) ----------
   * 바깥 모양은 마네킹과 같다: { object, setSpeed, play, update, state }
   *   - object는 바깥 껍데기(장면이 위치·방향을 바꾸는 것). 안에 마네킹 또는 모델이 들어간다
   *   - 모델은 MODEL 설정(맨 위)의 경로에서 읽는다. 못 읽으면 마네킹 그대로(게임은 계속)
   *   - 불러오는 동안은 마네킹을 보여 주고, 다 되면 같은 동작·속도로 모델로 바꾼다
   * opt.model 이 없으면(가짜 등산객) 마네킹만 만든다.
   *   나중에 가짜 등산객도 같은 모델로 하려면: 불러온 gltf.scene을 SkeletonUtils.clone()으로 복제하고
   *   (GLTFLoader처럼 tools/vendor에서 묶어야 함) 재질 color만 NPC_ACC로 바꾸면 된다. 휴대폰 부담 때문에 지금은 안 함
   */
  function createPlayer(opt) {
    opt = opt || {};
    if (!opt.model) return createDummy(opt);
    var root = new THREE.Group();
    var dummy = createDummy(opt); root.add(dummy.object);
    var impl = dummy, state = 'idle', speed = 0, status = 'loading';
    loadModel(opt.model).then(function (gltf) {
      var m = buildModel(gltf);
      m.setSpeed(speed); m.play(dummy.state === 'shout' ? 'idle' : state);
      root.remove(dummy.object); disposeObject(dummy.object);
      root.add(m.object); impl = m; status = 'model';
    }).catch(function (e) {
      status = 'dummy';
      console.info('[야호] 캐릭터 모델 없음 → 마네킹으로 (' + opt.model + '): ' + (e && e.message || e));
    });
    return {
      object: root,
      setSpeed: function (v) { speed = Math.max(0, v || 0); impl.setSpeed(speed); },
      play: function (name) { impl.play(name); state = impl.state; },
      update: function (dt) { impl.update(dt); state = impl.state; },
      get state() { return impl.state; },
      get model() { return status; },          /* 'loading' | 'model' | 'dummy' (확인용) */
      get clips() { return impl.clips || null; }
    };
  }

  /* 모델 바이트 읽기
   *   1) window.YAHO_MODELS[경로]에 base64가 미리 있으면 그걸로 (assets/models/<이름>.glb.js)
   *   2) 파일로 열면(file://) fetch가 막히니 <경로>.js 를 script로 읽어서
   *   3) 서버로 열면 fetch(<경로>). 없으면(404) 그냥 마네킹, 네트워크로 못 읽으면 2)를 한 번 더 */
  function modelData(url) {
    var M = window.YAHO_MODELS;
    if (!M) return null;
    return M[url] || M[url.replace(/^\.\//, '')] || null;
  }
  function b64ToBuffer(s) {
    var bin = atob(s.replace(/^data:[^,]*,/, '')), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function loadScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src;
      s.onload = function () { ok(); };
      s.onerror = function () { s.remove(); no(new Error('못 읽음: ' + src)); };
      document.head.appendChild(s);
    });
  }
  function modelBytes(url) {
    var pre = modelData(url);
    if (pre) return Promise.resolve(b64ToBuffer(pre));
    function viaScript() {
      return loadScript(url + '.js').then(function () {
        var d = modelData(url); if (!d) throw new Error(url + '.js 안에 모델이 없음');
        return b64ToBuffer(d);
      });
    }
    if (location.protocol === 'file:') return viaScript();
    return fetch(url).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.http = true; throw e; }
      return r.arrayBuffer();
    }).catch(function (e) { if (e.http) throw e; return viaScript(); });
  }
  /* GLTFLoader는 모델이 있을 때만 읽는다 (assets/vendor/GLTFLoader.js, tools/vendor/build-gltfloader.mjs로 묶음) */
  function gltfLoader() {
    var L = THREE.GLTFLoader || window.YAHO_GLTFLoader;
    if (L) return Promise.resolve(L);
    return loadScript('assets/vendor/GLTFLoader.js').then(function () {
      L = THREE.GLTFLoader || window.YAHO_GLTFLoader;
      if (!L) throw new Error('GLTFLoader 없음');
      return L;
    });
  }
  function loadModel(url) {
    return modelBytes(url).then(function (buf) {
      return gltfLoader().then(function (L) {
        return new Promise(function (ok, no) { new L().parse(buf, '', ok, no); });
      });
    });
  }

  /* 클립 이름 맞추기: CLIP_RENAME의 왼쪽 이름을 오른쪽(약속 이름)으로. 약속 이름 클립이 이미 있으면 그대로 */
  function clipTable(anims) {
    var out = {}, lower = {};
    anims.forEach(function (c) { lower[c.name.toLowerCase()] = c; });
    ['idle', 'walk', 'run', 'dash', 'shout', 'cheer'].forEach(function (k) { if (lower[k]) out[k] = lower[k]; });
    anims.forEach(function (c) { var k = MODEL.rename[c.name]; if (k && !out[k]) out[k] = c; });
    return out;
  }

  /* 뼈대(SkinnedMesh)도 되는 외곽선(색은 INK, 애니풍이면 자두색): 뼈대로 움직인 뒤 법선 방향으로 부풀린 뒷면 */
  var skinOutlineCache = {};
  function skinOutlineMaterial(thick) {
    var key = thick.toFixed(5);
    if (skinOutlineCache[key]) return skinOutlineCache[key];
    var m = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thick: { value: thick }, ink: { value: INK } }]),
      vertexShader: [
        'uniform float thick;',
        '#include <common>', '#include <morphtarget_pars_vertex>', '#include <skinning_pars_vertex>', '#include <fog_pars_vertex>',
        'void main(){',
        '  #include <beginnormal_vertex>', '  #include <morphnormal_vertex>', '  #include <skinbase_vertex>', '  #include <skinnormal_vertex>',
        '  #include <begin_vertex>', '  #include <morphtarget_vertex>', '  #include <skinning_vertex>',
        '  transformed += normalize(objectNormal) * thick;',
        '  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);',
        '  gl_Position = projectionMatrix * mvPosition;',
        '  #include <fog_vertex>',
        '}'].join('\n'),
      fragmentShader: ['uniform vec3 ink;', '#include <common>', '#include <fog_pars_fragment>',
        'void main(){ gl_FragColor = vec4(ink, 1.0);', '  #include <colorspace_fragment>', '  #include <fog_fragment>', '}'].join('\n')
    });
    m.userData.shared = true;
    return (skinOutlineCache[key] = m);
  }

  function buildModel(gltf) {
    var model = gltf.scene, clips = clipTable(gltf.animations || []);
    if (!clips.idle && !clips.walk && !clips.run) console.info('[야호] 모델에 idle·walk·run 클립이 없어요. 있는 클립: ' + (gltf.animations || []).map(function (c) { return c.name; }).join(', '));
    var fit = new THREE.Group(); fit.add(model);
    var holder = new THREE.Group(); holder.add(fit);
    var meshes = [];
    model.traverse(function (o) {
      if (!o.isMesh) return;
      meshes.push(o);
      o.castShadow = true; o.receiveShadow = false;
      if (o.isSkinnedMesh) o.frustumCulled = false;   /* 움직이면 상자 밖으로 나가 깜빡이는 것 막기 */
      if (MODEL.toon) {
        /* 툰 재질로 바꾸기: 색·그림(map)만 옮긴다 */
        var olds = Array.isArray(o.material) ? o.material : [o.material];
        var news = olds.map(function (mt) {
          if (mt.isMeshBasicMaterial) return mt;   /* 빛을 안 받는 재질은 그대로 */
          var x = { transparent: !!mt.transparent, opacity: mt.opacity == null ? 1 : mt.opacity, alphaTest: mt.alphaTest || 0, side: mt.side, vertexColors: !!mt.vertexColors, depthWrite: mt.depthWrite !== false };
          if (mt.map) x.map = mt.map;
          return toon(mt.color ? mt.color.clone() : C.white.clone(), x);
        });
        olds.forEach(function (mt) {
          if (mt.isMeshBasicMaterial) return;
          for (var k in mt) { var v = mt[k]; if (v && v.isTexture && v !== mt.map) v.dispose(); }
          mt.dispose();
        });
        o.material = Array.isArray(o.material) ? news : news[0];
      }
    });

    /* 동작 */
    var mixer = new THREE.AnimationMixer(model), actions = {};
    function act(clip) {
      if (!clip) return null;
      if (!actions[clip.uuid]) actions[clip.uuid] = mixer.clipAction(clip);
      return actions[clip.uuid];
    }
    function pick(name) {
      if (clips[name]) return { clip: clips[name], real: true };
      var sub = name === 'dash' ? (clips.run || clips.walk) : name === 'run' ? clips.walk : name === 'walk' ? clips.run : null;
      return { clip: sub || clips.idle || clips.walk || gltf.animations[0] || null, real: false };
    }

    /* 크기·방향·원점 맞추기: 가만히 선 자세로 재서 키 1.6, 발바닥이 0, 가운데가 원점 */
    fit.rotation.y = MODEL.turn;
    var first = act(pick('idle').clip);
    if (first) { first.play(); mixer.update(0); }
    holder.updateMatrixWorld(true);
    if (MODEL.fit) {
      meshes.forEach(function (o) { if (o.isSkinnedMesh) { o.skeleton.update(); o.boundingBox = null; o.boundingSphere = null; } });
      var box = new THREE.Box3().setFromObject(fit), h = box.max.y - box.min.y;
      var s = h > 1e-4 && isFinite(h) ? MODEL.height / h : 1, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      fit.scale.setScalar(s);
      fit.position.set(-cx * s, -box.min.y * s, -cz * s);
      holder.updateMatrixWorld(true);
    }

    /* 검정 외곽선: 화면에서 마네킹과 같은 두께가 되게 메시 크기로 나눈다 */
    if (MODEL.outline) {
      var ws = new THREE.Vector3();
      meshes.forEach(function (o) {
        if (!o.geometry.attributes.normal) return;
        /* 비치는 재질(머리카락 카드·속눈썹 등)은 외곽선이 검은 판으로 보이니 뺀다 */
        if ((Array.isArray(o.material) ? o.material : [o.material]).some(function (mt) { return mt.transparent || mt.alphaTest > 0; })) return;
        o.getWorldScale(ws);
        var th = MODEL.outlineWidth / Math.max(1e-6, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3), ol;
        if (o.isSkinnedMesh) {
          ol = new THREE.SkinnedMesh(o.geometry, skinOutlineMaterial(th));
          ol.bind(o.skeleton, o.bindMatrix);
          ol.bindMode = o.bindMode;
          ol.frustumCulled = false;
          ol.castShadow = false; ol.receiveShadow = false;
          ol.userData.isOutline = true;
          o.add(ol);
        } else outline(o, th);
      });
    }
    holder.remove(fit);
    var root = new THREE.Group(); root.add(fit);

    /* 섞기: 동작마다 목표 무게(0/1)를 두고 FADE초 동안 직선으로 옮긴다
     * (three의 crossFadeTo는 빨리 연달아 바꾸면 무게가 1로 튀어서 직접 한다) */
    var state = 'idle', prev = 'idle', speed = 0, cur = first, once = 0;
    var FADE = .25, MOVE = { walk: 1, run: 1, dash: 1 }, NAMES = ['idle', 'walk', 'run', 'dash', 'shout', 'cheer'];
    var blend = [];   /* { a: 액션, w: 지금 무게, goal: 목표 무게 } */
    function slot(a) { for (var i = 0; i < blend.length; i++) if (blend[i].a === a) return blend[i]; var x = { a: a, w: 0, goal: 0 }; blend.push(x); return x; }
    if (first) { var s0 = slot(first); s0.w = s0.goal = 1; }
    function play(name) {
      if (NAMES.indexOf(name) < 0) return;
      var oneShot = name === 'shout' || name === 'cheer';
      if (!oneShot && name === state) return;
      if (oneShot && state !== 'shout' && state !== 'cheer') prev = state;
      var p = pick(name), next = act(p.clip);
      state = name;
      if (oneShot) {
        once = p.real ? p.clip.duration : SHOUT_HOLD;
        if (next && p.real) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
      } else once = 0;
      if (!next) return;
      if (next === cur) {
        /* 같은 클립(예: 대시 클립이 없어 run 그대로)이면 빠르기만 바뀐다. 진짜 외치기 클립만 처음부터 다시 */
        if (oneShot && p.real) { next.reset(); next.play(); }
        return;
      }
      var sn = slot(next);
      if (sn.w <= 0.001 || (oneShot && p.real)) { next.reset(); next.setEffectiveWeight(0); next.play(); sn.w = 0; }
      blend.forEach(function (x) { x.goal = x === sn ? 1 : 0; });
      cur = next;
    }
    function setSpeed(v) { speed = Math.max(0, v || 0); }
    function update(dt) {
      if (once > 0) {
        once -= dt;
        if (once <= 0) {   /* 한 번 끝났으면 앞 동작으로 (서 있는데 걷기였으면 가만히) */
          var back = prev === 'shout' || prev === 'cheer' ? 'idle' : prev;
          if (MOVE[back] && speed < .06) back = 'idle';
          state = '_'; play(back);
        }
      }
      var step = dt / FADE;
      for (var i = 0; i < blend.length; i++) {
        var x = blend[i];
        if (x.w === x.goal) continue;
        x.w = x.goal > x.w ? Math.min(x.goal, x.w + step) : Math.max(x.goal, x.w - step);
        if (x.w <= 0) x.a.stop(); else x.a.setEffectiveWeight(x.w);
      }
      if (cur) {
        /* 걷기·달리기는 이동 속도 ÷ 그 클립의 1배속 속도 → 발이 미끄러지지 않게 */
        var ts = 1, g = MODEL.gait, clip = cur.getClip();
        if (MOVE[state]) {
          ts = speed / (clip === clips.dash ? g.dash : clip === clips.run ? g.run : g.walk);
          if (state === 'dash' && clip !== clips.dash) ts = Math.max(MODEL.dashBoost, ts);
          ts = Math.max(.4, Math.min(2.6, ts || 0));
        }
        cur.setEffectiveTimeScale(ts);
      }
      mixer.update(dt);
    }
    return {
      object: root, setSpeed: setSpeed, play: play, update: update,
      get state() { return state === '_' ? 'idle' : state; },
      clips: Object.keys(clips)
    };
  }

  /* ---------- 렌더러 · 카메라 ---------- */
  var stage = $('stage'), host = $('world'), renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' }); }
  catch (e) { fail(); return; }
  var maxRatio = low ? 1.25 : 2, ratio = Math.min(window.devicePixelRatio || 1, maxRatio);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;                 /* 그림자는 해 1개만 */
  renderer.shadowMap.type = low ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  var camera = new THREE.PerspectiveCamera(60, 1, .1, 1500);

  function size() { return { w: stage.clientWidth || innerWidth, h: stage.clientHeight || innerHeight }; }
  function resize() {
    var s = size();
    renderer.setSize(s.w, s.h, false);
    camera.aspect = s.w / s.h;
    camera.fov = camera.userData.baseFov = s.w / s.h < .8 ? 68 : 55;   /* 세로 화면은 조금 넓게. 장면이 잠깐 넓혀도(대시) baseFov로 돌아온다 */
    camera.updateProjectionMatrix();
    if (cur && cur.resize) cur.resize(s.w, s.h);
  }
  addEventListener('resize', resize);

  var _pv = new THREE.Vector3();
  /* 3D 점 → 게임 화면 안 px. { x, y, vis, dist } */
  function project(v) {
    var s = size(), dist = v.distanceTo(camera.position);
    _pv.copy(v).project(camera);
    return { x: (_pv.x * .5 + .5) * s.w, y: (-_pv.y * .5 + .5) * s.h, vis: _pv.z < 1 && _pv.z > -1 && Math.abs(_pv.x) < 1.2 && Math.abs(_pv.y) < 1.2, dist: dist };
  }

  /* ---------- 산 고르기 · 뒤로가기 ---------- */
  var mtId = q.get('mt'); if (!MTS[mtId]) mtId = 'inwang';
  $('back').href = 'index.html#mt=' + mtId;

  function setCredit(text) { var c = $('credit'); c.textContent = text || ''; c.hidden = !text; }
  var ui = { stage: stage, layer: $('scene-ui'), top: $('top-slot'), labels: $('labels'), size: size, project: project, setCredit: setCredit };
  function clearUi() { ui.layer.innerHTML = ''; ui.top.innerHTML = ''; ui.labels.innerHTML = ''; $('notice').hidden = true; }

  /* ---------- 장면 바꾸기 ---------- */
  var scenes = {}, cur = null, curName = null, busy = false;
  /* 모델 경로: 주소 ?model=<경로>가 있으면 그것, none이면 마네킹.
   * 남의 사이트 파일을 읽지 않게 assets/models/ 안의 .glb만 받는다(다른 값은 무시) */
  var modelUrl = PLAYER_MODEL, qm = q.get('model');
  if (qm === 'none') modelUrl = '';
  else if (qm && /^assets\/models\/[\w\-\/]+\.glb$/.test(qm)) modelUrl = qm;
  var player = createPlayer({ model: modelUrl });
  var ctx = { THREE: THREE, renderer: renderer, camera: camera, mtId: mtId, player: player, ui: ui };

  function register(name, scene) { scenes[name] = scene; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function swap(name) {
    if (cur) { try { cur.exit(); } catch (e) { console.error(e); } }
    if (player.object.parent) player.object.parent.remove(player.object);
    clearUi(); setCredit('');
    cur = null; curName = null;
    renderer.clear();
    var next = scenes[name];
    return Promise.resolve().then(function () { return next.enter(ctx); })
      .then(function () { cur = next; curName = name; document.body.dataset.scene = name; resize(); warm = 2; })
      .catch(function (e) {
        /* 반쯤 만든 장면을 치우고 안내 (design.md 에러 문구) */
        console.error(e);
        try { next.exit(); } catch (e2) {}
        if (player.object.parent) player.object.parent.remove(player.object);
        clearUi();
        var n = $('notice'); n.textContent = '앗, 길이 끊겼어요~ 다이조부예요! 인터넷 연결을 확인하고 다시 올라가볼까요?'; n.hidden = false;
      });
  }
  function goScene(name) {
    if (busy || name === curName) return Promise.resolve(false);
    if (!scenes[name]) {
      /* 아직 없는 장면 (예: summit.js는 다른 세션이 만드는 중) */
      var n = $('notice');
      n.textContent = name === 'summit' ? '정상 전망데크는 준비 중이에요~ 곧 열어 둘게요✨' : '여긴 아직 준비 중이에요~ 곧 열어 둘게요✨';
      n.hidden = false;
      return Promise.resolve(false);
    }
    busy = true;
    var clouds = $('clouds');
    clouds.classList.add('cover');
    return wait(400).then(function () { return swap(name); }).catch(function (e) { console.error(e); })
      .then(function () { return wait(60); })
      .then(function () { clouds.classList.remove('cover'); return wait(400); })
      .then(function () { busy = false; return true; });
  }
  function start(name) {
    if (!scenes[name]) { console.error('장면 없음: ' + name); return; }
    var fontWait = document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('40px Jua'), document.fonts.load('600 26px Pretendard')]), wait(1500)]) : Promise.resolve();
    fontWait.catch(function () {}).then(function () { return swap(name); }).catch(function (e) { console.error(e); })
      .then(function () { $('loading').hidden = true; });
    requestAnimationFrame(frame);
  }

  /* ---------- 매 프레임 · 느린 폰이면 해상도 낮추기 ---------- */
  var last = 0, fpsT = 0, fpsN = 0, lowered = false, warm = 2;
  function frame(now) {
    requestAnimationFrame(frame);
    var raw = last ? (now - last) / 1000 : 0, dt = Math.min(.05, raw); last = now;
    if (!cur) return;
    cur.frame(dt);
    /* 장면이 열리고 2초(셰이더 준비로 끊기는 때)가 지난 뒤, 3초 동안 평균 28장보다 느리면 픽셀 비율을 1로 */
    if (warm > 0) { warm -= raw; return; }
    if (!lowered && document.visibilityState === 'visible' && dt > 0) {
      fpsT += dt; fpsN++;
      if (fpsT > 3) { if (fpsN / fpsT < 28 && ratio > 1) { ratio = 1; renderer.setPixelRatio(1); resize(); lowered = true; } fpsT = 0; fpsN = 0; }
    }
  }

  /* ---------- 소리 (2026-11-24): 장면끼리 같이 쓰는 AudioContext + 켜기·끄기 ----------
   * sound.ctx(): 첫 누르기(키·터치) 안에서 불러야 휴대폰에서도 소리가 난다. 없으면 만들고, 멈춰 있으면 깨운다
   * sound.out(): 모든 효과음·바람이 여기로 간다. 끄면 이 음량이 0이 된다
   * sound.on / sound.onChange(fn): 끈 상태는 localStorage에 기억 (읽기·쓰기가 막혀도 동작) */
  var SOUND_KEY = 'yaho-sound';
  /* 휴대폰 소리 (2026-12-01 "핸드폰에서 소리가 잘 안 나"):
   *   ① 아이폰 무음 스위치를 켜면 웹 소리(Web Audio)가 통째로 꺼진다 → audioSession을 'playback'(음악 앱처럼)으로,
   *      그게 없는 옛 아이폰은 첫 터치 때 소리 없는 <audio>를 한 번 틀어 같은 효과를 낸다
   *   ② 전화·다른 앱을 다녀오면 'interrupted' 상태로 멈춰 있다 → 'running'이 아니면 다 깨우고, 화면에 돌아올 때도 깨운다
   *   ③ 휴대폰 스피커는 작다 → 휴대폰만 전체 음량 MOBILE_GAIN배 + 압축기(큰 소리가 찢어지지 않게)
   *   ④ 읽어 주기(TTS)는 아이폰에서 첫 말을 터치 안에서 해야 그 뒤에도 나온다 → 첫 터치 때 빈 말을 한 번 */
  var MOBILE_GAIN = 1.8;
  var sound = (function () {
    var ac = null, master = null, on = true, subs = [], primed = false;
    try { on = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) {}
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    var LEVEL = mobile ? MOBILE_GAIN : 1;
    function ctx() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        if (!ac) {
          ac = new AC(); master = ac.createGain(); master.gain.value = on ? LEVEL : 0;
          if (mobile && ac.createDynamicsCompressor) {
            var comp = ac.createDynamicsCompressor();
            comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .15;
            master.connect(comp); comp.connect(ac.destination);
          } else master.connect(ac.destination);
        }
        if (ac.state !== 'running') ac.resume().catch(function () {});
      } catch (e) { return null; }
      return ac;
    }
    /* 첫 터치 안에서 한 번만: 무음 스위치 우회(옛 아이폰) + 읽어 주기 깨우기 */
    function prime() {
      if (primed) return; primed = true;
      if (!navigator.audioSession) {
        try {
          var a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
          a.setAttribute('playsinline', ''); a.loop = false; var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
        } catch (e) {}
      }
      try {
        if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
          var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
        }
      } catch (e) {}
    }
    function set(v) {
      on = !!v;
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (e) {}
      if (master) { var t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(on ? LEVEL : 0, t + .08); }
      if (!on) { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
      paint();
      subs.forEach(function (f) { try { f(on); } catch (e) {} });
    }
    function paint() {
      var b = $('snd'); if (!b) return;
      /* 화면 읽기 프로그램용: 이름표는 "소리 끄기"로 두고 눌림 상태(aria-pressed)만 바꾼다. 마우스 풍선 도움말만 바뀜 */
      b.setAttribute('aria-pressed', on ? 'false' : 'true');
      b.title = on ? '소리 끄기' : '소리 켜기';
    }
    var btn = $('snd');
    if (btn) { paint(); btn.addEventListener('click', function () { set(!on); if (on) ctx(); }); }
    /* 휴대폰은 손을 뗄 때(pointerup·touchend)만 "사용자가 눌렀다"로 쳐서 소리를 허락한다 → 그때 깨운다 */
    function unlock() { prime(); if (ac && ac.state === 'running') return; ctx(); }
    ['pointerup', 'touchend', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, true); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && ac && ac.state !== 'running') ac.resume().catch(function () {}); });
    return {
      ctx: ctx,
      out: function () { return ctx() ? master : null; },
      get on() { return on; },
      set: set,
      onChange: function (f) { subs.push(f); }
    };
  })();

  window.YAHO = {
    sound: sound,
    MTS: MTS, C: C, PAL: PAL, mix: mix, toon: toon, lights: lights, ANIME: ANIME, H: H, outline: outline, outlineMaterial: outlineMaterial, toonRamp: toonRamp,
    createPlayer: createPlayer, register: register, goScene: goScene, start: start,
    makeSky: makeSky, roundBox: roundBox, textTexture: textTexture, disposeObject: disposeObject,
    mulberry: mulberry, smooth: smooth, fmt: fmt,
    reduce: reduce, low: low, mobile: mobile, ctx: ctx,
    state: { mtId: mtId, climbMs: 0 },
    get current() { return curName; }
  };
})();
