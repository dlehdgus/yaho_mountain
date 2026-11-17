/* game/curly.js — 곱슬머리 산악회원 3D 캐릭터 (2026-11-17, 1차)
 * 사용자가 준 사진의 분위기(풍성한 검은 곱슬머리, 밝게 웃는 얼굴)를 참고한 치비 캐릭터.
 * 옷: 남색 패딩 점퍼 + 흰 셔츠 깃 + 검은 바지 + 검은 운동화 + 검은 크로스백, 한 손에 스마트폰.
 * 실제 인물을 그대로 닮게 만들지는 않고, 슈갤과 같은 셀 애니풍 그림체의 우리 캐릭터로 만든다.
 *
 * 쓰는 법: var c = YAHO_CURLY.create(THREE, { style: 'anime' | 'toon' | 'soft' })
 *   → game/sue.js와 바깥 모양이 같다: { object, setSpeed, play(idle|hello|walk|run|dash|shout|cheer), update, setFace }
 *   발바닥이 원점, 앞이 +Z, 키 약 1.6. 스마트폰은 왼손(인사는 오른손)
 */
(function () {
  'use strict';

  function create(THREE, opt) {
    opt = opt || {};
    var V3 = THREE.Vector3;
    var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    var C = {
      primary: new THREE.Color('#D6247F'), text: new THREE.Color('#1A1A1A'), muted: new THREE.Color('#6B7280'),
      bg: new THREE.Color('#FFF4F9'), warning: new THREE.Color('#D99A1E'), info: new THREE.Color('#3B9AE1'),
      danger: new THREE.Color('#C0392B'), success: new THREE.Color('#2E8B57'), white: new THREE.Color('#FFFFFF')
    };
    function mix(a, b, t) { return a.clone().lerp(b, t); }
    var K = {
      skin: mix(mix(C.warning, C.white, .62), C.primary, .06),            /* 밝은 피부 */
      hair: mix(mix(C.text, C.info, .05), C.primary, .03),                /* 검은 곱슬머리 (살짝 푸른빛) */
      hairHi: mix(mix(C.text, C.info, .16), C.white, .06),                 /* 머리 하이라이트 */
      navy: mix(mix(C.info, C.text, .62), C.primary, .04),                /* 남색 패딩 */
      navyDeep: mix(mix(C.info, C.text, .74), C.primary, .04),            /* 패딩 누빔 선 */
      shirt: mix(C.white, C.bg, .4),                                      /* 흰 셔츠 */
      pants: mix(C.text, C.info, .05),                                    /* 검은 바지 */
      shoe: mix(C.text, C.muted, .15), sole: mix(C.white, C.muted, .25),
      strap: mix(C.text, C.muted, .2), patch: mix(C.warning, C.text, .5),
      phone: mix(C.success, C.white, .35), screen: mix(mix(C.info, C.text, .55), C.white, .1),
      ink: C.text
    };
    function css(c) { return '#' + c.getHexString(); }

    /* ---------- 재질 · 외곽선 (game/sue.js와 같은 방식) ---------- */
    var anime = opt.style !== 'toon' && opt.style !== 'soft', soft = opt.style === 'soft';
    var ramp = anime ? new THREE.DataTexture(new Uint8Array([120, 255]), 2, 1, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array([140, 205, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    var INK = anime ? mix(mix(C.primary, C.text, .72), C.info, .08) : C.text;
    function toon(color, extra) {
      var o = soft ? { color: color, roughness: .62, metalness: 0 } : { color: color, gradientMap: ramp };
      if (extra) for (var k in extra) o[k] = extra[k];
      return soft ? new THREE.MeshStandardMaterial(o) : new THREE.MeshToonMaterial(o);
    }
    var lineMat = {};
    function outlineMat(th) {
      var key = th.toFixed(4); if (lineMat[key]) return lineMat[key];
      return (lineMat[key] = new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: { thick: { value: th }, ink: { value: INK } },
        vertexShader: 'uniform float thick; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * thick, 1.0); }',
        fragmentShader: 'uniform vec3 ink; void main(){ gl_FragColor = vec4(ink, 1.0);\n#include <colorspace_fragment>\n}'
      }));
    }
    function outline(mesh, th) { if (soft) return null; var o = new THREE.Mesh(mesh.geometry, outlineMat(th)); o.userData.isOutline = true; mesh.add(o); return o; }
    function roundBox(w, h, d, r) {
      var geo = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = geo.attributes.position, v = new V3(), c = new V3(), n = new V3();
      var hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
        n.copy(v).sub(c); if (n.lengthSq() > 0) n.setLength(r);
        p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z);
      }
      geo.computeVertexNormals(); return geo;
    }

    var M = {
      skin: toon(K.skin), hair: toon(K.hair), hairHi: toon(K.hairHi), navy: toon(K.navy), navyDeep: toon(K.navyDeep),
      shirt: toon(K.shirt), pants: toon(K.pants), shoe: toon(K.shoe), sole: toon(K.sole), strap: toon(K.strap),
      patch: toon(K.patch), phone: toon(K.phone), screen: toon(K.screen), ink: toon(K.ink)
    };
    var TH = .02;
    var root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
    function part(parent, geo, mat, x, y, z, th) {
      var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; parent.add(m);
      if (th !== false) outline(m, th || TH);
      return m;
    }

    /* ---------- 다리: 검은 바지 + 검은 운동화(흰 밑창) ---------- */
    function leg(side) {
      var hip = new THREE.Group(); hip.position.set(side * .1, .5, 0); rig.add(hip);
      part(hip, new THREE.CapsuleGeometry(.078, .14, 4, 12), M.pants, 0, -.11, 0);
      var knee = new THREE.Group(); knee.position.y = -.24; hip.add(knee);
      part(knee, new THREE.CapsuleGeometry(.072, .12, 4, 12), M.pants, 0, -.08, 0);
      part(knee, roundBox(.15, .09, .23, .04), M.shoe, 0, -.205, .035);
      part(knee, roundBox(.16, .03, .25, .012), M.sole, 0, -.25, .035, .012);
      hip.userData.knee = knee;
      return hip;
    }
    var legL = leg(-1), legR = leg(1);

    /* ---------- 몸통: 남색 패딩 (가로 누빔) + 갈색 패치 + 지퍼 + 흰 셔츠 깃 ---------- */
    var torso = part(rig, new THREE.CapsuleGeometry(.215, .26, 6, 20), M.navy, 0, .74, 0);
    torso.scale.set(1, 1, .84);
    [.6, .69, .78, .87].forEach(function (y) {   /* 누빔: 살짝 볼록한 줄 */
      var r = y > .82 ? .2 : .218;
      var q = part(rig, new THREE.TorusGeometry(r, .012, 6, 28), M.navyDeep, 0, y, 0, false); q.rotation.x = Math.PI / 2; q.scale.set(1, .84, 1);
    });
    part(rig, new THREE.BoxGeometry(.012, .34, .01), M.navyDeep, 0, .76, .183, false);                       /* 지퍼 */
    part(rig, roundBox(.07, .03, .012, .006), M.patch, .1, .86, .17, false).rotation.y = .3;                     /* 가슴 갈색 패치 */
    var collar = part(rig, new THREE.CylinderGeometry(.11, .13, .08, 20, 1, true), M.navy, 0, 1.0, 0, .012);    /* 패딩 깃 (세운 깃) */
    collar.material = toon(K.navy, { side: THREE.DoubleSide });
    [-1, 1].forEach(function (s) {   /* 흰 셔츠 깃 두 장 */
      var w = part(rig, new THREE.ConeGeometry(.045, .07, 3), M.shirt, s * .045, .99, .1, .008);
      w.rotation.set(-.4, 0, Math.PI + s * .5);
    });
    /* 크로스백 끈: 오른쪽 어깨 → 왼쪽 허리 + 왼쪽 엉덩이의 작은 가방 */
    var strap = part(rig, roundBox(.035, .52, .015, .006), M.strap, .02, .76, .19, .008); strap.rotation.z = .62;
    var strapB = part(rig, roundBox(.035, .5, .015, .006), M.strap, .02, .78, -.19, .008); strapB.rotation.z = -.62;
    part(rig, roundBox(.15, .13, .06, .03), M.strap, -.24, .56, .02, .012);

    /* ---------- 팔: 남색 패딩 소매(누빔) + 손. 왼손에 스마트폰 ---------- */
    function arm(side) {
      var sh = new THREE.Group(); sh.position.set(side * .26, .9, 0); rig.add(sh);
      part(sh, new THREE.SphereGeometry(.078, 14, 10), M.navy, 0, 0, 0, .014);
      part(sh, new THREE.CapsuleGeometry(.068, .1, 4, 12), M.navy, 0, -.08, 0);
      var el = new THREE.Group(); el.position.y = -.17; sh.add(el);
      part(el, new THREE.CapsuleGeometry(.064, .07, 4, 12), M.navy, 0, -.05, 0);
      part(el, new THREE.TorusGeometry(.062, .012, 6, 16), M.navyDeep, 0, -.03, 0, false).rotation.x = Math.PI / 2;
      part(el, new THREE.CylinderGeometry(.058, .06, .03, 14), M.navyDeep, 0, -.12, 0, .01);
      part(el, new THREE.SphereGeometry(.052, 14, 10), M.skin, 0, -.165, 0);
      if (side < 0) {   /* 스마트폰: 연두색 케이스, 화면이 위(얼굴 쪽)를 보게 */
        var ph = new THREE.Group(); ph.position.set(0, -.19, .05); ph.rotation.set(-1.1, 0, 0); el.add(ph);
        part(ph, roundBox(.07, .13, .016, .012), M.phone, 0, 0, 0, .008);
        part(ph, roundBox(.058, .11, .004, .008), M.screen, 0, 0, .009, false);
      }
      sh.userData.elbow = el; sh.userData.side = side;
      return sh;
    }
    var armL = arm(-1), armR = arm(1);

    /* ---------- 머리 ---------- */
    var R = .32;
    var neck = new THREE.Group(); neck.position.y = 1.02; rig.add(neck);
    part(neck, new THREE.CylinderGeometry(.055, .06, .08, 12), M.skin, 0, .02, 0, false);
    var head = new THREE.Group(); head.position.y = .29; neck.add(head);
    part(head, new THREE.SphereGeometry(R, 32, 24), M.skin);
    function surf(a, th, r) { return new V3(Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a)).multiplyScalar(r); }
    /* 귀 */
    [-1, 1].forEach(function (s) { var e = part(head, new THREE.SphereGeometry(.055, 12, 8), M.skin, s * R * .97, -.04, -.01, .012); e.scale.set(.6, 1, .9); });

    /* 얼굴 (캔버스 그림, 2배 해상도) */
    var FA = 1.6, FT0 = .85, FT = 1.35, FW = 512, FH = 448, FS = 2;
    var faceMat = toon(C.white, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    var face = new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 48, 36, Math.PI / 2 - FA / 2, FA, FT0, FT), faceMat);
    face.renderOrder = 2; head.add(face);
    var faceTex = {};
    function rgba(c, a) { return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')'; }
    function drawFace(name) {
      var cv = document.createElement('canvas'); cv.width = FW * FS; cv.height = FH * FS;
      var g = cv.getContext('2d'); g.scale(FS, FS);
      var EX = [150, 362], EY = 268, EW = 104, EH = 118;
      var brown = css(mix(C.text, C.warning, .18)), iris = css(mix(C.warning, C.text, .55)), lash = css(C.text);
      var mouthC = css(mix(C.danger, C.text, .45)), tongue = css(mix(C.primary, C.white, .5)), skin = css(K.skin);
      /* 볼터치 (연하게) */
      [92, 420].forEach(function (x) {
        var gr = g.createRadialGradient(x, 356, 4, x, 356, 50);
        gr.addColorStop(0, rgba(C.primary, .32)); gr.addColorStop(1, rgba(C.primary, 0));
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, 356, 52, 30, 0, 0, 7); g.fill();
      });
      function openEye(cx, o) {
        o = o || {};
        var w = EW, h = EH, k = o.small ? .55 : 1;
        g.save(); g.beginPath(); g.ellipse(cx, EY, w / 2, h / 2, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip();
        var iy = EY + h * .06, iw = w * .42 * k, ih = h * .46 * k;
        var gr = g.createLinearGradient(0, iy - ih, 0, iy + ih); gr.addColorStop(0, lash); gr.addColorStop(1, iris);
        g.fillStyle = gr; g.beginPath(); g.ellipse(cx, iy, iw, ih, 0, 0, 7); g.fill();
        g.fillStyle = lash; g.beginPath(); g.ellipse(cx, iy, iw * .5, ih * .5, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx - iw * .3, iy - ih * .35, iw * .32, ih * .26, -.3, 0, 7); g.fill();
        g.beginPath(); g.arc(cx + iw * .4, iy + ih * .38, iw * .13, 0, 7); g.fill();
        if (o.lid) { g.fillStyle = skin; g.fillRect(cx - w, EY - h, w * 2, h * (.5 + o.lid)); }
        g.restore();
        /* 위 눈꺼풀 선 (남자 캐릭터라 속눈썹 가닥 없이 굵은 선만) */
        g.strokeStyle = lash; g.lineCap = 'round'; g.lineWidth = 10;
        g.beginPath();
        if (o.lid) { var y = EY - h / 2 + h * o.lid + 5; g.moveTo(cx - w / 2, y); g.lineTo(cx + w / 2, y); }
        else g.ellipse(cx, EY, w / 2 + 2, h / 2 + 2, 0, Math.PI * 1.08, Math.PI * 1.92);
        g.stroke();
      }
      function closedEye(cx, up) {
        g.strokeStyle = lash; g.lineCap = 'round'; g.lineWidth = 11; g.beginPath();
        if (up) g.ellipse(cx, EY + 22, EW / 2, EH * .32, 0, Math.PI * 1.1, Math.PI * 1.9);
        else g.ellipse(cx, EY - 6, EW / 2, EH * .2, 0, Math.PI * .1, Math.PI * .9);
        g.stroke();
      }
      function brows(lift, slant) {   /* 진하고 도톰한 눈썹 */
        g.strokeStyle = brown; g.lineWidth = 13; g.lineCap = 'round';
        EX.forEach(function (cx, i) {
          var s = i ? 1 : -1, y = EY - EH * .82 - lift;
          g.beginPath(); g.moveTo(cx - s * 38, y + slant * 10 + 4); g.quadraticCurveTo(cx, y - 8, cx + s * 42, y - slant * 6); g.stroke();
        });
      }
      function grin(w, open) {   /* 활짝 웃는 입 (윗니가 보임) */
        var mx = 256, my = 388;
        g.lineCap = 'round'; g.lineJoin = 'round';
        if (open) {
          g.beginPath(); g.moveTo(mx - w, my - 8); g.quadraticCurveTo(mx, my - 12, mx + w, my - 8);
          g.quadraticCurveTo(mx + w * .9, my + open, mx, my + open); g.quadraticCurveTo(mx - w * .9, my + open, mx - w, my - 8);
          g.fillStyle = mouthC; g.fill();
          g.save(); g.clip();
          g.fillStyle = tongue; g.beginPath(); g.ellipse(mx, my + open, w * .55, open * .45, 0, 0, 7); g.fill();
          g.fillStyle = '#fff'; g.fillRect(mx - w, my - 16, w * 2, 14);
          g.restore();
          g.strokeStyle = lash; g.lineWidth = 5; g.stroke();
        } else {
          g.strokeStyle = lash; g.lineWidth = 6;
          g.beginPath(); g.moveTo(mx - w, my - 6); g.quadraticCurveTo(mx, my + 14, mx + w, my - 6); g.stroke();
        }
      }
      switch (name) {
        case 'happy': brows(8, 0); openEye(EX[0]); openEye(EX[1]); grin(34, 34); break;
        case 'surprise':
          brows(24, 0); openEye(EX[0], { small: true }); openEye(EX[1], { small: true });
          g.fillStyle = mouthC; g.beginPath(); g.ellipse(256, 394, 15, 20, 0, 0, 7); g.fill(); g.strokeStyle = lash; g.lineWidth = 5; g.stroke(); break;
        case 'tired':
          brows(0, -1.6); openEye(EX[0], { lid: .4 }); openEye(EX[1], { lid: .4 });
          g.strokeStyle = lash; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(232, 390);
          g.quadraticCurveTo(244, 380, 256, 390); g.quadraticCurveTo(268, 400, 280, 390); g.stroke(); break;
        case 'yaho': brows(12, 0); closedEye(EX[0], true); closedEye(EX[1], true); grin(42, 52); break;
        case 'wink': brows(8, 0); openEye(EX[0]); closedEye(EX[1], true); grin(30, 26); break;
        case 'blink': brows(6, 0); closedEye(EX[0]); closedEye(EX[1]); grin(30, 24); break;
        default: brows(6, 0); openEye(EX[0]); openEye(EX[1]); grin(30, 24);   /* 기본도 말하듯 살짝 벌린 웃음 */
      }
      var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    }
    function faceTexture(name) { return faceTex[name] || (faceTex[name] = drawFace(name)); }
    var curFace = '';
    function showFace(name) { if (name === curFace) return; curFace = name; faceMat.map = faceTexture(name); faceMat.needsUpdate = true; }

    /* 풍성한 곱슬머리: 바탕 덮개 + 동글동글한 컬 뭉치를 머리 위·옆·뒤에 빽빽하게, 이마 위에 앞머리 컬 한 줄 */
    var hairG = new THREE.Group(); head.add(hairG);
    part(hairG, new THREE.SphereGeometry(R * 1.1, 32, 16, 0, Math.PI * 2, 0, 1.25), M.hair).scale.set(1, 1.08, 1);
    part(hairG, new THREE.SphereGeometry(R * 1.08, 32, 16, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, .9, 1.15), M.hair);
    var curlGeo = new THREE.SphereGeometry(1, 14, 10), seed = 17;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var golden = Math.PI * (3 - Math.sqrt(5)), N = 64;
    for (var i = 0; i < N; i++) {
      var y = 1 - (i + .5) / N * 1.55, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * golden;
      var th = Math.acos(Math.max(-1, Math.min(1, y))), az = Math.atan2(Math.cos(a) * rr, Math.sin(a) * rr);   /* az: 정면이 0 */
      var front = Math.abs(((az + Math.PI) % (Math.PI * 2)) - Math.PI) < 1.05;
      if (front && th > .95) continue;          /* 얼굴은 비운다 */
      if (!front && th > 1.95) continue;        /* 뒷목 아래는 비운다 */
      var cs = .085 + rnd() * .045, lift = th < .6 ? 1.17 : 1.1;
      var m = part(hairG, curlGeo, rnd() < .18 ? M.hairHi : M.hair, 0, 0, 0, .014);
      m.position.copy(surf(az, th, R * lift)); m.scale.set(cs, cs * .92, cs);
    }
    for (i = 0; i < 9; i++) {   /* 앞머리 컬: 이마 위로 동글동글 */
      var ba = -.9 + i * .225, bt = .98 + (i % 2) * .07, bs = .075 + (i % 3) * .01;
      var b = part(hairG, curlGeo, i % 4 === 1 ? M.hairHi : M.hair, 0, 0, 0, .012);
      b.position.copy(surf(ba, bt, R * 1.04)); b.scale.set(bs, bs * .85, bs * .8);
    }
    [-1, 1].forEach(function (s) {   /* 구레나룻 */
      var sb = part(hairG, curlGeo, M.hair, 0, 0, 0, .012); sb.position.copy(surf(s * 1.25, 1.55, R * 1.0)); sb.scale.set(.05, .09, .05);
    });

    root.scale.setScalar(opt.scale || 1);

    /* ---------- 움직임 (game/sue.js와 같은 동작) ---------- */
    var P = { stride: 0, lean: 0, bob: 0, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0, hi: 0 };
    var GOAL = {
      idle:  { lean: .02 }, hello: { lean: .02, hi: 1 },
      walk:  { stride: .6, lean: .08, bob: .05 }, run: { stride: 1, lean: .32, bob: .11 },
      dash:  { stride: 1.25, lean: .58, bob: .07, armBack: 1 },
      shout: { lean: -.1, mouth: 1 }, cheer: { armUp: 1, wave: 1, jump: 1 }
    };
    var AUTO_FACE = { idle: 'basic', hello: 'happy', walk: 'basic', run: 'happy', dash: 'yaho', shout: 'yaho', cheer: 'wink' };
    var state = 'idle', prevState = 'idle', speed = 0, phase = Math.random() * 6, t = 0, shoutT = 0, SHOUT_TIME = 1.8;
    var fixedFace = null, blinkAt = 2 + Math.random() * 2, hairSwing = 0, hairVel = 0;
    function play(name) {
      if (!GOAL[name]) return;
      if (name === 'shout') { if (state !== 'shout') prevState = state; shoutT = 0; }
      state = name;
    }
    function setSpeed(v) { speed = Math.max(0, v || 0); }
    function setFace(name) { fixedFace = name || null; }
    function update(dt) {
      t += dt;
      if (state === 'shout') { shoutT += dt; if (shoutT > SHOUT_TIME) state = prevState === 'shout' ? 'idle' : prevState; }
      var g = GOAL[state], k = Math.min(1, dt * 7);
      for (var key in P) P[key] += ((g[key] || 0) - P[key]) * k;
      var amp = reduce ? .5 : 1;
      var cadence = Math.max(state === 'walk' || state === 'run' || state === 'dash' ? 1.2 : 0, speed / .75);
      phase += dt * cadence * Math.PI;
      var s = Math.sin(phase), st = P.stride * amp;
      legL.rotation.x = s * .7 * st; legR.rotation.x = -s * .7 * st;
      legL.userData.knee.rotation.x = Math.max(0, -s) * 1.1 * st + .05;
      legR.userData.knee.rotation.x = Math.max(0, s) * 1.1 * st + .05;
      var bent = P.stride > .8 ? 1 : P.stride, armSwing = -s * .75 * st, up = P.armUp, mouth = P.mouth, ab = P.armBack;
      [armL, armR].forEach(function (a, n) {
        var sd = a.userData.side, sw = n ? -armSwing : armSwing;
        var waveA = P.wave * Math.sin(t * 9 + n) * .3 * amp;
        var rx = sw * (1 - up) * (1 - mouth) - mouth * 2.2;
        a.rotation.x = rx * (1 - ab) + ab * (1.25 + sw * .12);
        a.rotation.z = sd * (.1 + up * 2.6 + waveA + ab * .22) - sd * mouth * .55;
        a.userData.elbow.rotation.x = (-(.15 + bent * .9 * (1 - up)) * (1 - mouth) - mouth * 1.5) * (1 - ab) - ab * .12;
        if (n === 0 && state === 'idle') a.userData.elbow.rotation.x -= .9;   /* 서 있을 때는 폰을 들여다보듯 팔꿈치를 굽힘 */
        if (n === 1) {
          var hi = P.hi;
          a.rotation.z += sd * hi * 2.5; a.rotation.x *= 1 - hi; a.userData.elbow.rotation.x *= 1 - hi * .6;
          a.userData.elbow.rotation.z = sd * hi * (.35 + Math.sin(t * 9) * .4 * amp);
        }
      });
      var bob = Math.abs(Math.cos(phase)) * P.bob * amp;
      if (state === 'idle' && !reduce) bob += Math.sin(t * 2.2) * .008;
      if (P.jump > .05 && !reduce) bob += Math.max(0, Math.sin(t * 7)) * .3 * P.jump;
      if (state === 'shout' && !reduce) rig.rotation.x = P.lean + Math.sin(Math.min(1, shoutT / .35) * Math.PI) * .18;
      else rig.rotation.x = P.lean;
      rig.position.y = bob;
      neck.rotation.x = -mouth * .25 - P.lean * (.4 + ab * .3) - up * .2;
      head.rotation.z = Math.sin(phase * .5) * .05 * P.stride * amp;
      /* 곱슬머리: 뛸 때 통통 튐 */
      var target = -P.lean * .3 + Math.abs(Math.cos(phase)) * .04 * st + P.jump * Math.max(0, Math.sin(t * 7)) * .05 * amp;
      hairVel += ((target - hairSwing) * 80 - hairVel * 8) * Math.min(dt, .05);
      hairSwing += hairVel * Math.min(dt, .05);
      hairG.scale.set(1 - hairSwing * .3, 1 + hairSwing, 1 - hairSwing * .3);
      var fname = fixedFace || AUTO_FACE[state] || 'basic';
      var canBlink = fname === 'basic' || fname === 'happy' || fname === 'surprise';
      blinkAt -= dt;
      if (blinkAt < 0) blinkAt = 2.5 + Math.random() * 2.5;
      showFace(canBlink && !reduce && blinkAt < .12 ? 'blink' : fname);
    }
    showFace('basic');
    return { object: root, setSpeed: setSpeed, play: play, update: update, setFace: setFace, get state() { return state; },
      FACES: ['basic', 'happy', 'surprise', 'tired', 'yaho', 'wink'], colors: K };
  }

  window.YAHO_CURLY = { create: create };
})();
