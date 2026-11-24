/* 구글 애널리틱스(GA4) — index.html(지도)·game.html(3D 게임)이 같이 쓴다 (2026-11-24)
 *
 * ▶ 할 일은 아래 GA_ID 한 줄뿐: GA에서 받은 측정 ID(G-로 시작)를 넣는다.
 *   ID가 비어 있거나(G-XXXXXXXXXX) 파일로 열면(file://) 아무것도 보내지 않는다 → 그대로 올려도 안전
 *
 * 세는 것
 *   - page_view      : 페이지 열림(자동). 인스타 링크의 utm_ 꼬리표도 여기서 같이 잡힌다
 *   - start_climb    : 산 확인 화면에서 "올라가볼까요~" 누름 (mountain_id)
 *   - climb_complete : 3D 등반을 끝내고 정상 전망데크에 도착 (mountain_id)
 *   - shout          : 정상에서 외치기 (mountain_id) — 외친 글자는 보내지 않는다
 *
 * 랜딩(chatgpt.site)과 이 사이트는 주소가 달라서, LINK_DOMAINS로 두 주소를 한 사람으로 이어 준다
 * (GA 관리 › 데이터 스트림 › 태그 설정 구성 › 도메인 구성에도 같은 두 주소를 넣는다)
 * 게임 파일(climb.js·summit.js)은 건드리지 않고, 화면에서 일어난 일을 바깥에서 지켜보기만 한다
 */
(function () {
  var GA_ID = 'G-PQ98BJT38G';   /* GA 측정 ID (랜딩과 같은 속성 yaho-mountain) */
  var LINK_DOMAINS = ['yaho-mountain-launch.bestblade16.chatgpt.site', 'yahomountain.vercel.app'];

  var on = /^G-[A-Z0-9]+$/.test(GA_ID) && GA_ID !== 'G-XXXXXXXXXX' && /^https?:$/.test(location.protocol);
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.yahoTrack = function (name, params) { if (on) window.gtag('event', name, params || {}); };
  if (!on) return;

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { linker: { domains: LINK_DOMAINS } });

  function mtFrom(url) { var m = /[?&#]mt=([a-z]+)/.exec(url || ''); return m ? m[1] : ''; }
  var pageMt = mtFrom(location.search);

  /* 지도: "올라가볼까요~" (index.html #mountain-go) */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('#mountain-go');
    if (a) window.yahoTrack('start_climb', { mountain_id: mtFrom(a.getAttribute('href')) });
  }, true);

  /* 게임: 정상 도착 = body[data-scene]이 summit으로 바뀔 때 (game/common.js swap) */
  var reached = false;
  function watchScene() {
    if (!document.body) return;
    new MutationObserver(function () {
      if (!reached && document.body.dataset.scene === 'summit') {
        reached = true;
        window.yahoTrack('climb_complete', { mountain_id: pageMt });
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['data-scene'] });
  }
  if (document.body) watchScene(); else document.addEventListener('DOMContentLoaded', watchScene);

  /* 게임: 외치기 (game/summit.js .sm-form). 빈칸이면 세지 않는다 */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f.classList || !f.classList.contains('sm-form')) return;
    var input = f.querySelector('input, textarea');
    if (input && input.value.trim()) window.yahoTrack('shout', { mountain_id: pageMt });
  }, true);
})();
