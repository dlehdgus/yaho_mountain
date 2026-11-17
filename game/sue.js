/* game/sue.js — 슈갤(SUE GAL) 3D 캐릭터 (2026-11-17, 1차)
 * 스티커 시트(치비 2~3등신, 핫핑크 양쪽 똥머리 + 호피 리본 + 금발 앞머리, 링 귀걸이, 태닝 피부,
 * 핑크 아노락 + 보라 배색 + 핑크 호피 소매, 남색 플리츠 스커트, 검정 레깅스, 흰 레그워머, 핑크 등산화,
 * 핑크 배낭, 트레킹 폴)를 three.js 도형으로 만든다. 그림 파일 없이 코드만으로 그린다(얼굴은 캔버스 그림).
 *
 * 동작에 hello(한 손 들고 인사)도 있다 (지도 화면용)
 * 쓰는 법: var sue = YAHO_SUE.create(THREE, { poles: true, style: 'toon' | 'anime' | 'soft' })
 *   → { object, setSpeed(m_per_s), play('idle'|'walk'|'run'|'dash'|'shout'|'cheer'), update(dt), setFace(name|null) }
 *   common.js의 createPlayer()와 바깥 모양이 같다(발바닥이 원점, 앞이 +Z, 키 약 1.6). 그래서 나중에
 *   createPlayer() 안에서 이것을 돌려주기만 하면 등반·전망데크에 그대로 들어간다(가짜 등산객은 마네킹 유지).
 * 표정 6종(스티커 시트 2번): basic 기본 · happy 행복 · surprise 놀람 · tired 지침 · yaho 야호! · wink 윙크
 *   setFace(null)이면 동작에 따라 자동(걷기 기본, 달리기 행복, 대시·외치기 야호, 환호 윙크). 눈은 가끔 깜빡인다
 * 색은 design.md 5색 + 시맨틱 색을 섞어서만 만든다(새 HEX 없음)
 */
(function () {
  'use strict';

  function create(THREE, opt) {
    opt = opt || {};
    var V3 = THREE.Vector3;
    var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* ---------- 색 (design.md에서 섞기) ---------- */
    var C = {
      primary: new THREE.Color('#D6247F'), text: new THREE.Color('#1A1A1A'), muted: new THREE.Color('#6B7280'),
      bg: new THREE.Color('#FFF4F9'), warning: new THREE.Color('#D99A1E'), info: new THREE.Color('#3B9AE1'),
      danger: new THREE.Color('#C0392B'), white: new THREE.Color('#FFFFFF')
    };
    function mix(a, b, t) { return a.clone().lerp(b, t); }
    var K = {
      skin: mix(mix(mix(C.warning, C.white, .38), C.primary, .1), C.text, .1),   /* 태닝 피부 */
      hair: mix(C.primary, C.white, .1),                                       /* 핫핑크 머리 */
      blonde: mix(C.warning, C.white, .5),                                     /* 금발 브릿지 */
      pink: mix(C.primary, C.white, .12),                                      /* 아노락 */
      pinkLight: mix(C.primary, C.white, .5),                                  /* 배낭·레그워머 끈 */
      purple: mix(mix(C.primary, C.info, .55), C.text, .12),                   /* 보라 배색 */
      navy: mix(mix(C.info, C.primary, .15), C.text, .62),                     /* 남색 스커트 */
      legging: mix(C.text, C.primary, .06),                                    /* 검정 레깅스 */
      warmer: mix(C.white, C.bg, .6),                                          /* 흰 레그워머 */
      gold: mix(C.warning, C.white, .2),                                       /* 링 귀걸이 */
      pole: mix(mix(C.info, C.primary, .3), C.muted, .5),                      /* 폴 */
      ink: C.text
    };
    function css(c) { return '#' + c.getHexString(); }

    /* ---------- 재질 · 외곽선 (common.js와 같은 방식) ---------- */
    /* opt.style === 'anime': 셀 애니풍. 명암을 2단으로 딱 끊고, 외곽선은 검정 대신 진한 자두색 */
    var anime = opt.style === 'anime';
    var ramp = anime ? new THREE.DataTexture(new Uint8Array([120, 255]), 2, 1, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array([140, 205, 255]), 3, 1, THREE.RedFormat);
    var INK = anime ? mix(mix(C.primary, C.text, .72), C.info, .08) : C.text;
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    /* opt.style === 'soft': 말랑한 3D(점토 피규어) 느낌. 부드러운 명암 + 외곽선 없음 */
    var soft = opt.style === 'soft';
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
    function ellip(rx, ry, rz, ws, hs) { var g = new THREE.SphereGeometry(1, ws || 16, hs || 12); g.scale(rx, ry, rz); return g; }

    /* ---------- 호피 무늬 (캔버스) ---------- */
    function leopard(base, ring, inner, seed) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 256;
      var g = cv.getContext('2d'), s = seed || 7;
      function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
      g.fillStyle = css(base); g.fillRect(0, 0, 256, 256);
      for (var i = 0; i < 26; i++) {
        var x = rnd() * 256, y = rnd() * 256, r = 9 + rnd() * 9;
        for (var dx = -256; dx <= 256; dx += 256) for (var dy = -256; dy <= 256; dy += 256) {   /* 이음매 없이 반복 */
          var cx = x + dx, cy = y + dy;
          if (cx < -30 || cx > 286 || cy < -30 || cy > 286) continue;
          g.fillStyle = css(inner); g.beginPath(); g.ellipse(cx, cy, r * .7, r * .55, rnd() * 3, 0, 7); g.fill();
          g.strokeStyle = css(ring); g.lineWidth = r * .38; g.lineCap = 'round';
          var a0 = rnd() * 6;
          for (var k = 0; k < 3; k++) { g.beginPath(); g.ellipse(cx, cy, r, r * .8, 0, a0 + k * 2.1, a0 + k * 2.1 + 1.3); g.stroke(); }
        }
      }
      var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    var leoPink = leopard(mix(C.primary, C.white, .3), mix(C.primary, C.text, .55), mix(mix(C.primary, C.info, .5), C.text, .2), 11);
    leoPink.repeat.set(2, 1);
    var leoGold = leopard(mix(C.warning, C.white, .3), C.text, mix(C.warning, C.text, .45), 5);

    var M = {
      skin: toon(K.skin), hair: toon(K.hair, { side: THREE.DoubleSide }), blonde: toon(K.blonde),
      pink: toon(K.pink), pinkLight: toon(K.pinkLight), purple: toon(K.purple), navy: toon(K.navy, { side: THREE.DoubleSide }),
      legging: toon(K.legging), warmer: toon(K.warmer), gold: toon(K.gold), pole: toon(K.pole), ink: toon(K.ink),
      sleeve: toon(C.white, { map: leoPink }), leo: toon(C.white, { map: leoGold })
    };
    var TH = .02;

    var root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
    function part(parent, geo, mat, x, y, z, th) {
      var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; parent.add(m);
      if (th !== false) outline(m, th || TH);
      return m;
    }

    /* ---------- 다리: 레깅스 + 흰 레그워머 + 핑크 등산화 ---------- */
    function leg(side) {
      var hip = new THREE.Group(); hip.position.set(side * .1, .5, 0); rig.add(hip);
      part(hip, new THREE.CapsuleGeometry(.07, .14, 4, 12), M.legging, 0, -.11, 0);
      var knee = new THREE.Group(); knee.position.y = -.24; hip.add(knee);
      part(knee, new THREE.CapsuleGeometry(.062, .1, 4, 12), M.legging, 0, -.06, 0);
      /* 레그워머: 통통한 원통 + 주름 두 줄 */
      part(knee, new THREE.CylinderGeometry(.088, .1, .12, 18), M.warmer, 0, -.13, 0, .014);
      part(knee, new THREE.TorusGeometry(.094, .014, 6, 18), M.warmer, 0, -.1, 0, false).rotation.x = Math.PI / 2;
      part(knee, new THREE.TorusGeometry(.1, .014, 6, 18), M.warmer, 0, -.15, 0, false).rotation.x = Math.PI / 2;
      /* 등산화: 핑크 몸통 + 보라 밑창 + 흰 끈 */
      part(knee, roundBox(.16, .1, .24, .045), M.pink, 0, -.205, .035);
      part(knee, roundBox(.17, .035, .26, .015), M.purple, 0, -.245, .035, .012);
      part(knee, roundBox(.07, .012, .07, .005), M.warmer, 0, -.155, .1, false);
      hip.userData.knee = knee;
      return hip;
    }
    var legL = leg(-1), legR = leg(1);

    /* ---------- 남색 플리츠 스커트 (원뿔을 지그재그로 접음) ---------- */
    (function () {
      var seg = 28, geo = new THREE.CylinderGeometry(.205, .3, .17, seg, 2, true), p = geo.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var j = i % (seg + 1), y = p.getY(i), w = (.085 - y) / .17;     /* 아래로 갈수록 주름이 깊다 */
        var k = 1 + (j % 2 ? .07 : -.02) * w;
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * .9);
      }
      geo.computeVertexNormals();
      part(rig, geo, M.navy, 0, .535, 0, .012);
    })();

    /* ---------- 몸통: 핑크 아노락 + 보라 어깨 배색 + 주머니 + 지퍼 ---------- */
    var torso = part(rig, new THREE.CapsuleGeometry(.2, .2, 6, 18), M.pink, 0, .74, 0);
    torso.scale.set(1, 1, .82);
    var yoke = part(rig, new THREE.SphereGeometry(.212, 22, 10, 0, Math.PI * 2, 0, 1.15), M.purple, 0, .84, 0, .012);
    yoke.scale.set(1, 1, .84);
    part(rig, new THREE.CylinderGeometry(.205, .205, .05, 20), M.purple, 0, .62, 0, false).scale.set(1, 1, .84);   /* 밑단 */
    part(rig, roundBox(.2, .09, .03, .012), M.purple, 0, .7, .162, .01);                                          /* 캥거루 주머니 */
    part(rig, new THREE.BoxGeometry(.012, .2, .01), M.ink, 0, .84, .168, false);                                    /* 지퍼 */
    part(rig, new THREE.TorusGeometry(.1, .035, 8, 20), M.purple, 0, 1, 0, .012).rotation.x = Math.PI / 2;         /* 목 칼라 */
    /* 배낭 끈 */
    [-1, 1].forEach(function (s) { part(rig, roundBox(.04, .22, .02, .008), M.pinkLight, s * .11, .85, .158, .01).rotation.z = s * .12; });

    /* ---------- 핑크 배낭 + 앞주머니 + 인형 키링 ---------- */
    var pack = new THREE.Group(); pack.position.set(0, .8, -.2); rig.add(pack);
    part(pack, roundBox(.3, .33, .15, .06), M.pinkLight, 0, 0, 0);
    part(pack, roundBox(.2, .13, .05, .025), M.pink, 0, -.06, -.085, .012);
    part(pack, new THREE.TorusGeometry(.04, .01, 6, 14, Math.PI), M.purple, 0, .165, 0, false);
    var charm = new THREE.Group(); charm.position.set(.14, -.02, -.06); pack.add(charm);
    part(charm, new THREE.CylinderGeometry(.004, .004, .05, 6), M.gold, 0, -.025, 0, false);
    part(charm, new THREE.SphereGeometry(.032, 12, 8), M.purple, 0, -.07, 0, .008);
    part(charm, new THREE.SphereGeometry(.026, 12, 8), M.pinkLight, 0, -.115, 0, .008);

    /* ---------- 팔: 핑크 호피 소매 + 핑크 소맷부리 + 손 (+ 트레킹 폴) ---------- */
    function arm(side) {
      var sh = new THREE.Group(); sh.position.set(side * .25, .9, 0); rig.add(sh);
      part(sh, new THREE.SphereGeometry(.072, 14, 10), M.sleeve, 0, 0, 0, .014);
      part(sh, new THREE.CapsuleGeometry(.06, .1, 4, 12), M.sleeve, 0, -.08, 0);
      var el = new THREE.Group(); el.position.y = -.17; sh.add(el);
      part(el, new THREE.CapsuleGeometry(.056, .07, 4, 12), M.sleeve, 0, -.05, 0);
      part(el, new THREE.CylinderGeometry(.06, .062, .04, 14), M.pink, 0, -.12, 0, .01);
      part(el, new THREE.SphereGeometry(.055, 14, 10), M.skin, 0, -.17, 0);
      if (opt.poles !== false) {
        var pole = new THREE.Group(); pole.position.set(0, -.17, .01); pole.rotation.x = .3; el.add(pole);
        part(pole, new THREE.CylinderGeometry(.02, .02, .12, 10), M.ink, 0, .01, 0, false);
        part(pole, new THREE.CylinderGeometry(.011, .009, .82, 8), M.pole, 0, -.45, 0, .008);
        part(pole, new THREE.CylinderGeometry(.04, .04, .008, 12), M.ink, 0, -.76, 0, false);
        part(pole, new THREE.ConeGeometry(.01, .05, 6), M.ink, 0, -.885, 0, false).rotation.x = Math.PI;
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

    /* 머리 표면의 한 점: a = 정면에서 옆으로 돈 각도(+는 캐릭터 왼쪽 = 화면 오른쪽), th = 정수리에서 내려온 각도 */
    function surf(a, th, r) { return new V3(Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a)).multiplyScalar(r); }
    function orient(obj, dir, twist) {
      var z = dir.clone().normalize(), x = new V3(0, 1, 0).cross(z);
      if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
      var y = z.clone().cross(x);
      obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      if (twist) obj.rotateZ(twist);
    }

    /* 얼굴: 머리 앞쪽에 살짝 큰 껍질을 씌우고 캔버스로 눈·입·볼터치를 그린다 (2배 해상도로 그려 선명하게) */
    var FA = 1.6, FT0 = .85, FT = 1.35, FW = 512, FH = 448, FS = 2;
    var faceMat = toon(C.white, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    var face = new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 48, 36, Math.PI / 2 - FA / 2, FA, FT0, FT), faceMat);
    face.renderOrder = 2; head.add(face);
    var faceTex = {};
    function rgba(c, a) { return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')'; }
    function drawFace(name) {
      var cv = document.createElement('canvas'); cv.width = FW * FS; cv.height = FH * FS;
      var g = cv.getContext('2d'); g.scale(FS, FS);
      var EX = [130, 382], EY = 262, EW = 142, EH = 172;
      var brown = css(mix(C.warning, C.text, .7)), amber = css(mix(C.warning, C.text, .2)), gold = css(mix(C.warning, C.white, .45)), lash = css(C.text);
      var mouthC = css(mix(C.danger, C.text, .4)), tongue = css(mix(C.primary, C.white, .5)), skin = css(K.skin);
      var lip = mix(mix(C.primary, C.danger, .35), C.white, .05), lipC = css(lip);
      var shadow = mix(C.primary, mix(C.primary, C.info, .5), .4);
      /* 볼터치: 진한 핑크 + 흰 빗금 */
      [74, 438].forEach(function (x) {
        var gr = g.createRadialGradient(x, 362, 6, x, 362, 62);
        gr.addColorStop(0, rgba(C.primary, .68)); gr.addColorStop(.6, rgba(C.primary, .35)); gr.addColorStop(1, rgba(C.primary, 0));
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, 362, 64, 38, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4.5; g.lineCap = 'round';
        for (var k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x + k * 15 - 6, 372); g.lineTo(x + k * 15 + 6, 352); g.stroke(); }
      });
      function sparkle(x, y, r) {   /* 4갈래 반짝이 */
        g.fillStyle = '#fff'; g.beginPath();
        g.moveTo(x, y - r); g.quadraticCurveTo(x + r * .18, y - r * .18, x + r, y); g.quadraticCurveTo(x + r * .18, y + r * .18, x, y + r);
        g.quadraticCurveTo(x - r * .18, y + r * .18, x - r, y); g.quadraticCurveTo(x - r * .18, y - r * .18, x, y - r); g.fill();
      }
      function openEye(cx, side, o) {
        o = o || {};
        var w = EW, h = EH, irisK = o.small ? .48 : 1;
        /* 아이섀도(핑크 보라) */
        var sh = g.createRadialGradient(cx, EY - h * .32, 10, cx, EY - h * .32, w * .75);
        sh.addColorStop(0, rgba(shadow, .55)); sh.addColorStop(1, rgba(shadow, 0));
        g.fillStyle = sh; g.beginPath(); g.ellipse(cx, EY - h * .3, w * .72, h * .42, 0, 0, 7); g.fill();
        g.save();
        g.beginPath(); g.ellipse(cx, EY, w / 2, h / 2, 0, 0, 7); g.fillStyle = '#fff'; g.fill();
        g.clip();
        var iy = EY + h * .05, iw = w * .45 * irisK, ih = h * .46 * irisK;
        var gr = g.createLinearGradient(0, iy - ih, 0, iy + ih);
        gr.addColorStop(0, brown); gr.addColorStop(.55, amber); gr.addColorStop(1, gold);
        g.fillStyle = gr; g.beginPath(); g.ellipse(cx, iy, iw, ih, 0, 0, 7); g.fill();
        g.strokeStyle = brown; g.lineWidth = 4; g.stroke();
        g.fillStyle = lash; g.beginPath(); g.ellipse(cx, iy - ih * .05, iw * .46, ih * .48, 0, 0, 7); g.fill();
        /* 아래쪽 분홍 빛 */
        g.fillStyle = rgba(mix(C.primary, C.white, .55), .55); g.beginPath(); g.ellipse(cx, iy + ih * .62, iw * .62, ih * .22, 0, 0, 7); g.fill();
        /* 하이라이트: 큰 타원 + 작은 점 + 반짝이 */
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(cx - iw * .32, iy - ih * .38, iw * .34, ih * .28, -.3, 0, 7); g.fill();
        g.beginPath(); g.arc(cx + iw * .42, iy + ih * .4, iw * .14, 0, 7); g.fill();
        sparkle(cx + iw * .38, iy - ih * .5, iw * .3);
        if (o.lid) { g.fillStyle = skin; g.fillRect(cx - w, EY - h, w * 2, h * (.5 + o.lid)); }
        g.restore();
        /* 위 속눈썹: 두꺼운 선 + 바깥 날개 + 4가닥 */
        var top = o.lid ? EY - h / 2 + h * o.lid : EY - h / 2;
        g.strokeStyle = lash; g.fillStyle = lash; g.lineCap = 'round'; g.lineWidth = 13;
        g.beginPath();
        if (o.lid) { g.moveTo(cx - w / 2 - 4, top + 6); g.lineTo(cx + w / 2 + 4, top + 6); }
        else g.ellipse(cx, EY, w / 2 + 3, h / 2 + 3, 0, Math.PI * 1.06, Math.PI * 1.94);
        g.stroke();
        var ox = cx + side * (w / 2 + 2), oy = o.lid ? top + 6 : EY - h * .26;
        g.beginPath(); g.moveTo(ox - side * 12, oy - 6); g.quadraticCurveTo(ox + side * 18, oy - 4, ox + side * 30, oy - 20); g.quadraticCurveTo(ox + side * 12, oy + 6, ox - side * 4, oy + 8); g.fill();
        g.lineWidth = 5.5;
        for (var k = 0; k < 4; k++) { g.beginPath(); g.moveTo(ox - side * (k * 14), oy - 8 - k * 9); g.lineTo(ox + side * (14 - k * 5), oy - 28 - k * 10); g.stroke(); }
        /* 아래 속눈썹 */
        g.lineWidth = 3.5; g.beginPath(); g.ellipse(cx, EY, w / 2 - 4, h / 2, 0, Math.PI * .22, Math.PI * .78); g.stroke();
        g.lineWidth = 3;
        for (var j = 0; j < 3; j++) { var ax = cx + side * (w * .22 + j * 12), ay = EY + h * .43 - j * 5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + side * 5, ay + 12); g.stroke(); }
      }
      function closedEye(cx, up) {          /* up: ^ 모양(웃으며 감음), 아니면 ‿ 모양(깜빡임) */
        g.strokeStyle = lash; g.lineCap = 'round'; g.lineWidth = 13;
        g.beginPath();
        if (up) g.ellipse(cx, EY + 24, EW / 2, EH * .32, 0, Math.PI * 1.1, Math.PI * 1.9);
        else g.ellipse(cx, EY - 6, EW / 2, EH * .2, 0, Math.PI * .1, Math.PI * .9);
        g.stroke();
        var side = cx < 256 ? -1 : 1, ex = cx + side * EW / 2 * .95, ey = up ? EY + 2 : EY - 2;
        g.lineWidth = 5; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + side * 16, ey - 12); g.stroke();
      }
      function brows(lift, slant) {
        g.strokeStyle = brown; g.lineWidth = 7; g.lineCap = 'round';
        EX.forEach(function (cx, i) {
          var s = i ? 1 : -1, y = EY - EH * .74 - lift;
          g.beginPath(); g.moveTo(cx - s * 34, y + slant * 10); g.quadraticCurveTo(cx, y - 12, cx + s * 46, y - slant * 6); g.stroke();
        });
      }
      function smile(w, open, tongueOut) {
        var mx = 256, my = 392;
        g.lineCap = 'round'; g.lineJoin = 'round';
        if (open) {
          g.beginPath(); g.moveTo(mx - w, my - 8); g.quadraticCurveTo(mx, my - 14, mx + w, my - 8);
          g.quadraticCurveTo(mx + w * .9, my + open, mx, my + open); g.quadraticCurveTo(mx - w * .9, my + open, mx - w, my - 8);
          g.fillStyle = mouthC; g.fill();
          g.save(); g.clip();
          g.fillStyle = tongue; g.beginPath(); g.ellipse(mx, my + open, w * .6, open * .5, 0, 0, 7); g.fill();
          g.fillStyle = '#fff'; g.fillRect(mx - w * .7, my - 16, w * 1.4, 10);   /* 윗니 */
          g.restore();
          g.strokeStyle = lipC; g.lineWidth = 8; g.stroke();
          g.strokeStyle = lash; g.lineWidth = 3; g.stroke();
        } else {
          /* 핑크 입술 + 웃는 선 */
          g.fillStyle = lipC; g.beginPath(); g.moveTo(mx - w, my - 6); g.quadraticCurveTo(mx, my + 26, mx + w, my - 6); g.quadraticCurveTo(mx, my + 4, mx - w, my - 6); g.fill();
          g.strokeStyle = lash; g.lineWidth = 5;
          g.beginPath(); g.moveTo(mx - w, my - 6); g.quadraticCurveTo(mx, my + 8, mx + w, my - 6); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(mx - w * .25, my + 8, 5, 2.5, 0, 0, 7); g.fill();
          if (tongueOut) {
            g.fillStyle = tongue; g.beginPath(); g.ellipse(mx + 8, my + 4, 12, 14, 0, 0, Math.PI); g.fill();
            g.strokeStyle = lash; g.lineWidth = 3.5; g.stroke();
          }
        }
      }
      switch (name) {
        case 'happy': brows(6, 0); openEye(EX[0], -1); openEye(EX[1], 1); smile(32, 36); break;
        case 'surprise':
          brows(22, 0); openEye(EX[0], -1, { small: true }); openEye(EX[1], 1, { small: true });
          g.beginPath(); g.ellipse(256, 398, 16, 22, 0, 0, 7); g.fillStyle = mouthC; g.fill();
          g.strokeStyle = lipC; g.lineWidth = 7; g.stroke(); g.strokeStyle = lash; g.lineWidth = 3; g.stroke(); break;
        case 'tired':
          brows(0, -1.6); openEye(EX[0], -1, { lid: .38 }); openEye(EX[1], 1, { lid: .38 });
          g.fillStyle = css(mix(C.info, C.white, .45));
          [EX[0] - 22, EX[1] + 22].forEach(function (x) { g.beginPath(); g.moveTo(x, EY + 56); g.quadraticCurveTo(x + 14, EY + 88, x, EY + 96); g.quadraticCurveTo(x - 14, EY + 88, x, EY + 56); g.fill(); });
          g.strokeStyle = lipC; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(230, 392);
          g.quadraticCurveTo(243, 381, 256, 392); g.quadraticCurveTo(269, 403, 282, 392); g.stroke();
          g.strokeStyle = lash; g.lineWidth = 3; g.stroke(); break;
        case 'yaho': brows(10, 0); closedEye(EX[0], true); closedEye(EX[1], true); smile(42, 54); break;
        case 'wink': brows(6, 0); openEye(EX[0], -1); closedEye(EX[1], true); smile(26, 0, true); break;
        case 'blink': brows(4, 0); closedEye(EX[0]); closedEye(EX[1]); smile(24, 0); break;
        default: brows(4, 0); openEye(EX[0], -1); openEye(EX[1], 1); smile(24, 0);
      }
      var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    }
    function faceTexture(name) { return faceTex[name] || (faceTex[name] = drawFace(name)); }
    var curFace = '';
    function showFace(name) { if (name === curFace) return; curFace = name; faceMat.map = faceTexture(name); faceMat.needsUpdate = true; }

    /* 머리카락: 정수리 덮개 + 뒷머리 + 앞머리 가닥(금발 브릿지 2가닥) + 옆머리 */
    var HR = R * 1.07;
    part(head, new THREE.SphereGeometry(HR, 32, 14, 0, Math.PI * 2, 0, 1.12), M.hair);
    part(head, new THREE.SphereGeometry(HR, 32, 16, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, .9, 1.25), M.hair);
    var bangs = [[-.8, .19, 0], [-.52, .21, 0], [-.26, .22, 0], [-.08, .2, 1], [.12, .22, 0], [.38, .21, 0], [.62, .2, 0], [.86, .16, 0]];
    bangs.forEach(function (b) {
      var geo = ellip(b[2] ? .05 : .08, b[1] * .58, .05, 14, 10);
      var m = part(head, geo, b[2] ? M.blonde : M.hair);
      var th = .98;
      m.position.copy(surf(b[0], th, R * 1.04));
      orient(m, m.position, -b[0] * .35);
      m.translateY(-.035);
    });
    [-1, 1].forEach(function (s) {    /* 얼굴 옆 긴 가닥 */
      var m = part(head, ellip(.06, .17, .05, 12, 10), M.hair);
      m.position.copy(surf(s * 1.08, 1.45, R * 1.03)); orient(m, m.position, s * .12);
    });
    /* 별 헤어핀(노랑) + 하트 핀(핑크) */
    function starGeo(r) {
      var sh = new THREE.Shape();
      for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * .45 : r; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, -Math.sin(a) * rr); }
      var g = new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false }); g.center(); return g;
    }
    var pin = part(head, starGeo(.045), toon(mix(C.warning, C.white, .35)), 0, 0, 0, .006);
    pin.position.copy(surf(.55, .9, R * 1.12)); orient(pin, pin.position, .3);
    var pin2 = part(head, starGeo(.032), M.pinkLight, 0, 0, 0, .006);
    pin2.position.copy(surf(.75, 1.05, R * 1.1)); orient(pin2, pin2.position, -.2);

    /* 양쪽 똥머리: 동그란 번 + 잔머리 뭉치 + 앞쪽 호피 리본 (흔들리게 그룹으로) */
    var buns = [];
    [-1, 1].forEach(function (s) {
      var base = surf(s * 1.0, .62, R * .98);
      var bun = new THREE.Group(); bun.position.copy(base); orient(bun, base); head.add(bun);
      part(bun, new THREE.SphereGeometry(.135, 22, 16), M.hair, 0, 0, .1, .016);
      for (var i = 0; i < 6; i++) {    /* 동글동글 잔머리 */
        var a = i / 6 * Math.PI * 2 + s * .4;
        part(bun, new THREE.SphereGeometry(.055, 12, 8), M.hair, Math.cos(a) * .11, Math.sin(a) * .11, .13 + (i % 2) * .03, .012);
      }
      var tie = part(bun, new THREE.TorusGeometry(.1, .025, 8, 20), M.leo, 0, 0, .0, .01);
      /* 리본: 번의 앞쪽 아래(얼굴 쪽)에 */
      var bow = new THREE.Group(); bow.position.set(-s * .02, -.07, .12); bow.rotation.set(.2, s * .5, -s * .5); bun.add(bow);
      [-1, 1].forEach(function (k) { var w = part(bow, ellip(.085, .06, .03, 16, 12), M.leo, k * .08, 0, 0, .012); w.rotation.z = k * .35; });
      [-1, 1].forEach(function (k) { var tl = part(bow, ellip(.025, .06, .015, 10, 8), M.leo, k * .035, -.07, -.01, .01); tl.rotation.z = k * .4; });
      part(bow, ellip(.034, .04, .034), M.leo, 0, 0, .008, .012);
      bun.userData.side = s; bun.userData.q = bun.quaternion.clone();
      buns.push(bun);
    });
    /* 뒷머리 끝 몇 가닥 */
    [-.5, 0, .5].forEach(function (a) {
      var m = part(head, ellip(.07, .13, .05, 12, 10), M.hair);
      m.position.copy(surf(Math.PI + a, 1.95, R * 1.0)); orient(m, m.position, a * .3);
    });

    /* 큰 링 귀걸이 */
    [-1, 1].forEach(function (s) {
      part(head, new THREE.TorusGeometry(.055, .009, 8, 24), M.gold, s * R * .93, -.16, .03, false);
    });

    root.scale.setScalar(opt.scale || 1);

    /* ---------- 움직임 (common.js 마네킹과 같은 동작 + 포니테일·표정) ---------- */
    var P = { stride: 0, lean: 0, bob: 0, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0, hi: 0 };   /* hi: 한 손 들고 흔들기(인사) */
    var GOAL = {
      idle:  { stride: 0,    lean: .02, bob: 0,   armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      hello: { stride: 0,    lean: .02, bob: 0,   armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0, hi: 1 },
      walk:  { stride: .6,   lean: .08, bob: .05, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      run:   { stride: 1,    lean: .32, bob: .11, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 0 },
      dash:  { stride: 1.25, lean: .58, bob: .07, armUp: 0, mouth: 0, wave: 0, jump: 0, armBack: 1 },
      shout: { stride: 0,    lean: -.1, bob: 0,   armUp: 0, mouth: 1, wave: 0, jump: 0, armBack: 0 },
      cheer: { stride: 0,    lean: 0,   bob: 0,   armUp: 1, mouth: 0, wave: 1, jump: 1, armBack: 0 }
    };
    var AUTO_FACE = { idle: 'basic', hello: 'happy', walk: 'basic', run: 'happy', dash: 'yaho', shout: 'yaho', cheer: 'wink' };
    var state = 'idle', prevState = 'idle', speed = 0, phase = Math.random() * 6, t = 0, shoutT = 0, SHOUT_TIME = 1.8;
    var fixedFace = null, blinkAt = 2 + Math.random() * 2, ponySwing = 0, ponyVel = 0;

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
        if (n === 1) {   /* 인사: 한 손을 들고 팔꿈치로 흔든다 */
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
      /* 똥머리: 몸이 기울고 들썩이는 만큼 뒤로 흔들림(스프링) */
      var target = -(P.lean * .9) - P.stride * .25 - Math.cos(phase * 2) * .12 * st + P.jump * Math.sin(t * 7) * .25 * amp;
      ponyVel += ((target - ponySwing) * 60 - ponyVel * 9) * Math.min(dt, .05);
      ponySwing += ponyVel * Math.min(dt, .05);
      buns.forEach(function (b) {
        b.quaternion.copy(b.userData.q);
        b.rotateX(-ponySwing * .25); b.rotateY(b.userData.side * Math.sin(phase) * .05 * st);
      });
      /* 표정 + 깜빡임 */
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

  window.YAHO_SUE = { create: create };
})();
