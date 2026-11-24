# 야호산악회 — Claude Code 작업 안내

대학생 팀 프로젝트. 현실에서 소리 지를 곳이 없는 사람이 쌓인 말을 들고 산에 올라, 정상에서 외치고 내려오는 스트레스 해소 서비스.
갸루 컨셉의 산악회 회장 캐릭터 **슈갤(SUE GAL)** 이 같이 올라간다.

설명과 답변은 한국어로, 쉬운 말로 한다. 디자인 용어나 코드 용어를 쓸 때는 한 줄 풀이를 붙인다.

## 먼저 읽을 문서
- 인수인계(사용자와 일하는 법·지금 상태·다음 작업·도구): @docs/HANDOFF.md
- 브랜드(스토리·말투·금지어·일본어 규칙·산 목록·캐릭터·이미지 스타일): @docs/brand.md
- 화면 규칙(색·글자·간격·버튼·키캡·하산·지도·기본 문구·CSS 변수 이름): @docs/design.md
- 3D 게임 기획서(등반·정상 전망데크·파일끼리 약속): `docs/3d-game-plan.md` — "정한 것"과 "일 나누기 (최종)"가 우선

brand.md·design.md와 코드가 다르면 문서를 따른다. 두 문서는 팀 과제 문서라 바꿔야 할 것 같으면 먼저 물어본다.

## 파일 지도
| 파일 | 내용 |
|---|---|
| `index.html` | 지도 페이지(2D). 한 파일 안에 HTML·CSS·JS. 화면 가운데 휴대폰 한 대만(왼쪽 패널은 2026-11-04에 뺌). 시작 → 전국 지도 → 지역 지도 → 산 확인 |
| `game.html` · `game/` | 3D 게임(three.js): 등반 → 정상 전망데크에서 소리 지르기. `game.html?mt=<산 id>`로 연다. 구조·파일 나누기는 `docs/3d-game-plan.md` |
| `assets/vendor/three.min.js` | three.js (서버 없이 열림) |
| `assets/vendor/GLTFLoader.js` | `.glb` 모델 읽기(three r160 GLTFLoader를 일반 script로 묶음, 만드는 법 `tools/vendor/build-gltfloader.mjs`). 모델이 있을 때만 `game/common.js`가 읽는다 |
| `assets/models/` | 내 캐릭터 모델 자리(`sue.glb` + 파일로 열 때용 `sue.glb.js`, `tools/glb_to_js.py`). 없으면 마네킹. `test/`는 시험 로봇(CC0). 넣는 법은 `docs/3d-game-plan.md` 2-1 |
| `game/map3d.js` | `index.html`의 3D 장면(2026-11-17): 남한 디오라마 지도 + 산 10곳 봉우리 + 구름. 화면마다 카메라만 옮기고, 칩은 DOM 그대로 3D 위치에 붙인다. 슈갤은 3D가 아니라 2D 그림(홈 인사 `sue-greet.png`, 산 확인 포즈 `pickPose()`)을 지도 위에 올린다(캐릭터 3D는 `game.html`의 믹사모 슈갤만). WebGL이 없으면 예전 2D SVG 지도로 동작 |
| `landing.html` | 소개(랜딩) 페이지. **나중에 새로 만들 예정이라 지금은 손대지 않는다** (`assets/shots/`도 옛 화면 그대로 둠) |
| `assets/icon.png` · `assets/splash/hand.png` | 앱 아이콘(거꾸로 든 브이 손) · 시작 화면 손 그림 |
| `assets/characters/` | 슈갤 기본 포즈(greet·cheer·front·wink·yaho). `index.html`은 greet(홈)만, 나머지는 `landing.html`이 씀 |
| `assets/characters/poses/` | 갸루 포즈 6종(`pose-1~6.webp`). 산 확인 화면에서 산마다 랜덤(`pickPose()`) |
| `assets/mountain-bg/` | 산 확인 화면 배경(산별 입체 그림 10장 `<산 id>-3d.webp`, `MOUNTAIN_ART_3D`). 못 불러오면 일러스트 |
| `assets/keycap/` | 3D 등반의 F·J 키캡(`cap-l/r`·`base-l/r.webp`, `game/climb.js`) |
| `assets/terrain/` | 산 10곳 실제 지형 자료(`<산 id>.png·json·js`, `docs/terrain-data.md`) |
| `assets/sound/` | 키캡 청축 녹음 `keycap/press1~6.wav` + 파일로 열 때용 묶음 `keycap.js`(`tools/sound_to_js.py`로 만듦). 출처 `docs/sound-credits.md` |
| (지움) | 옛 2D 그림(`assets/characters/climb/`·`climb-bg/`·`summit/`·`shout-bg.webp`, 슈갤 back·climb), 원본 보관 `assets/reference/`, 시연품 `climb3d.html`은 2026-11-05에 지웠다(사용자 결정). 필요하면 git 기록 커밋 `ac3d394`에서 꺼낸다(예: `git checkout ac3d394 -- assets/reference`). 큰 PNG(산 확인 배경·키캡·포즈)도 이때 webp로 바꿨고 PNG 원본도 `ac3d394`에 있다 |
| `docs/` | brand.md · design.md · HANDOFF.md · 3d-game-plan.md(3D 기획서) · 그림 프롬프트 기록(sue-poses.md, climb-backgrounds.md, summit-arrival.md) |
| `tools/` | 그림 배경 지우기 파이썬 도구. 사용법은 HANDOFF.md |

## 전체 흐름
```
index.html (2D 지도)                                    game.html (3D, docs/3d-game-plan.md)
splash 시작 → home 전국 지도 → region 지역 지도 → mountain 산 확인 ──"올라가볼까요~"──▶ 등반 ──구름 전환──▶ 정상 전망데크(소리 지르기)
                                                  ◀── index.html#mt=<산 id> (게임의 뒤로가기)
```
- 등반·정상 도착·정상 인증 카드(`snap`)·완등방(`log`)·소리 지르기 화면은 `index.html`에서 지웠다(2026-11-04). 3D로 다시 만든다

## 지도 페이지 구조 (`index.html`)
- **휴대폰 틀**: `index.html`의 `.phone`과 `game.html`의 `.stage`는 같은 크기(`--phone-w`, 비율 9:19.5)·같은 자리(화면 가운데)·같은 틀(검정 8px)이라 넘어갈 때 휴대폰이 움직이지 않는다. 크기 식을 바꾸면 두 파일을 같이 바꾼다. 폭 520px 이하에서는 화면을 꽉 채운다
- **휴대폰 둘레 배경**(넓은 화면): `index.html`은 `.backdrop`의 겹(`data-bd` splash·map·mountain) 중 지금 화면 것만 0.3초 동안 나타난다(`go()`가 바꿈). 산 확인은 산 그림을 크게 흐리게 늘린 것(`#bd-mountain-art`, `renderMountain()`이 바꿈). `game.html`은 3D 하늘과 같은 색 그라데이션(`--sky-*`)
화면이 `<section class="screen" data-screen="...">`로 겹쳐 있고 `go(name)`으로 전환한다. 화면은 `splash` · `home` · `region` · `mountain` 네 개
- 산 확인의 "올라가볼까요~"는 `<a id="mountain-go">` 링크. `renderMountain()`이 주소를 `game.html?mt=<산 id>`로 바꾼다
- `index.html#mt=<산 id>`로 들어오면 `openFromHash()`가 시작 화면 없이 그 산의 산 확인 화면을 바로 열고, 주소의 `#mt=`는 지운다

- 데이터: 스크립트 위쪽 `REGIONS`(지역 칩 위치·확대 범위), `MTS`(산 10곳: 이름·지역·위치·높이·최고봉·지형 타입)
- 지도 좌표: `x = (경도 − 125.9) × 43.5`, `y = (38.75 − 위도) × 54`. 남한 윤곽 `KOREA_D`, 도 경계 `PROV`, 서울 `SEOUL_D`·`SEOUL_NAT_D`, 한강 `HAN_D`. `landSVG()`가 전국·지역 지도를 같이 그린다
- **꽉 찬 화면**(`.screen.full`: 홈·지역 지도·산 확인): 박스 없이 지도·장면이 휴대폰 화면 전체를 채우고, 상태 줄·버튼·안내를 그 위에 띄운다. 지도 보이는 범위는 `homeVB()`·`regionVB()`가 화면 비율(`screenSize()`)에 맞춰 정한다
- 홈·지역 지도에는 제목·카드·아래 버튼이 없다. 칩을 한 번 누르면 고르기(홈은 슈갤 말풍선 `SAY`가 바뀜), **두 번 누르면**(`isDoubleTap()`, 0.4초) `zoomToRegion()`·`zoomToMountain()` → `zoomSvg()`가 0.75초 동안 확대 후 다음 화면
- 산 확인: 산별 입체 그림(`MOUNTAIN_ART_3D`, `assets/mountain-bg/`)이 화면 전체 배경(못 불러오면 일러스트), 위에 산 이름(28px 제목 효과)·登山 스티커·위치, 아래 정보 카드(슈갤 한마디 `MT_SAY` · 정보 3칸 높이·예상 시간·난이도 · "올라가볼까요~" 버튼 하나). 갸루 포즈(`pickPose()`)는 카드 위에 걸쳐 선다
- 예상 시간 `climbTime()` = 높이 ÷ 100 × 18초(`SEC_PER_100M`, 3D 등반에서 걷기만 했을 때), 30초 단위. 키캡 횟수 규칙(100m당 30번)은 없앴다(2026-11-04)
- 등반·정상·소리는 `game.html` 쪽. 구조는 `docs/3d-game-plan.md`
- 글꼴: Jua(제목) · Pretendard(본문, jsDelivr) · Dela Gothic One(일본어 스티커) · Noto Sans KR(대체)

## 꼭 지킬 것
- 색은 design.md의 5색 + 시맨틱 색만 쓴다. 새 HEX 대신 `color-mix()`로 primary 등에서 파생한다
- 제목 효과(`.fx`)는 22·28px 제목과 로고에만 쓴다
- 한 화면에 primary 버튼은 1개, 아래에 둔다. 모서리는 전부 999(알약형)
- 호피 패턴은 키캡 옆면·스티커 같은 장식에만. 화면 배경이나 글자 뒤에는 깔지 않는다
- 하산은 오른쪽 위 작은 버튼(왼쪽 위 뒤로가기와 같은 줄) + 확인 한 번 (primary 아님, 작은 알약형. 오른쪽 위는 2026-11-04 사용자 결정)
- 정상에서 외칠 때 캐릭터는 말하지 않는다. 외치기는 몇 번이든 이어서 할 수 있고, 끝에 ✌🏻를 띄우지 않는다(2026-11-03 사용자 결정, brand.md도 고침)
- 문구는 brand.md 말투(내 편인 · 텐션 높은 · 비꼬지 않는, 해요체 제안형)와 금지어 10개를 지킨다. 새 문구를 쓰면 금지어를 검사한다
- 일본어 표기 단어는 한 문장 1개, 한 화면 2개까지. 일본어 원문 스티커에는 한글 독음 자막을 단다
- 화면에 외부 기관 배지나 출처를 넣지 않는다
- 산은 brand.md의 10곳만. 높이는 최고봉 기준
- 휴대폰 폭(약 400px)에서 가로 스크롤 금지. `prefers-reduced-motion`을 존중한다

## 확인하는 법
- 브라우저로 `index.html`을 열면 된다(서버 필요 없음). 산 확인 → "올라가볼까요~"를 누르면 `game.html`로 넘어간다. 미리보기 도구 사용법은 HANDOFF.md

## 보류 (지금은 손대지 않음)
- 하지 않기로 함: 진동(`navigator.vibrate`) 전부 — 키캡·정상 도착 모두 (2026-11-24 사용자 결정)
- **랜딩**: 나중에 처음부터 다시 만든다(만든 사람·이메일 빈칸, 스크린샷 포함)
- 등반을 더 재미있게 만드는 요소 (아이디어가 나오면 여기에 적는다)
- 하지 않기로 함: 도 경계를 실제 행정구역 데이터로 다듬기

## 결정 기록
- **키캡 소리(2026-11-24)**: 실제 청축(Cherry MX Blue) 녹음 6개(`assets/sound/keycap/press1~6.wav`를 base64로 묶은 `assets/sound/keycap.js`, 출처 CC0는 `docs/sound-credits.md`, 화면에는 안 넣음) 중 무작위, 재생 속도 ±4%, J는 조금 느리고 작게, 손 뗄 때는 녹음 앞부분 "틱"만 작게. 녹음을 못 읽으면 예비로 합성 "찰칵"을 쓴다. 합성은 Web Audio로 만든다: 고음 "찰칵"(어택 즉시) + 바로 뒤 단단한 "탁" + 높이 고정된 아주 작은 금속 울림 "핑" + 손 뗄 때 또렷한 "틱". 음 높이가 미끄러지는 소리는 레이저 같다고 해서 키캡에는 쓰지 않고, 둔한 사무실 키보드 느낌도 뺐다. F·J는 필터·크기만 살짝 다르고 누를 때마다 ±5% 흔들림, 달리기·대시는 조금 짧고 가볍게. 대시 들어갈 때는 "휘융~"(올라가는 소리) 한 번(사용자가 정함). 숫자는 `game/climb.js` 맨 위 `KEY_*`·`DASH_VOL`. AudioContext·켜기/끄기는 `game/common.js`의 `YAHO.sound`(장면끼리 같이 씀, 끈 상태는 localStorage `yaho-sound`). 끄기 버튼 `#snd`는 `game.html` 위 줄 맨 오른쪽 작은 알약(하산 버튼 오른쪽)이고, 끄면 정상 바람 소리·TTS도 꺼진다. 진동은 넣지 않는다
- **셀 애니풍 3D로 통일(2026-11-17)**: 시작 화면부터 정상까지 3D. 명암 2단, 그늘 보라빛, 외곽선 자두색(`--ink`), 파스텔 색. 캐릭터는 슈갤 3D(양쪽 똥머리 + 호피 리본). 버튼·카드 모양은 그대로. brand.md의 '2D 스티커·검정 외곽선' 문구는 아직 안 고침(팀과 상의 필요)
- 이름 야호산악회, 갸루 컨셉. 페르소나는 갸루 회장 슈갤
- primary #D6247F(핑크 호피 계열, 흰 글자 대비 약 4.7:1), bg #FFF4F9
- 화면 스타일은 듀오링고처럼 깔끔하게(디자인만 참고, 구조·흐름은 그대로): 연한 테두리 + 아래쪽 두께(립, `--lip` 4px). 누르면 립만큼 내려감. 캐릭터·스티커·키캡·제목 효과의 검정 외곽선은 유지. 탭바 없음
- 시작 화면: 움직임 없는 정지 화면(손 그림 + 로고 배경 + 제목). 누르거나 2.4초 뒤 홈. 예외: 로고 색(`--logo-*`)과 제목 44px은 규칙 밖
- 지역: 전북·전남은 '전라도'(`jeolla`) 하나. 경기는 산이 없어 회색
- 난이도: 700m 미만 산책, 1,300m 미만 보통, 그 이상 도전
- 산 확인 화면은 산별 입체 그림(`assets/mountain-bg/`, 처음엔 실제 산 사진이었음) + 갸루 포즈. 옛 2D 등반·정상 화면은 스티커 일러스트
- 화면을 박스에서 꺼낸다(2026-10-19): 홈·지역 지도·산 확인은 지도·사진이 화면 전체를 채운다. 홈의 제목·산 카드·"○○로 갈까요" 버튼, 지역 지도의 제목·산 목록·버튼은 뺐다(들어가기는 두 번 누르기). 산 확인은 사진 배경 + 아래 정보 카드("다른 산 볼까요?" 버튼은 빼고 왼쪽 위 뒤로가 대신함). 탭바는 여전히 넣지 않는다
- 등반 화면: 높이 500m마다 1장(최대 3장), 구간이 바뀌면 위로 미끄러져 넘어감. 박스에서 꺼내 화면을 꽉 채우는 것을 두 번 시도했다가 되돌렸다(2026-10-19, HANDOFF.md). 배경은 슈갤과 같은 스티커 그림체(반실사는 캐릭터가 따로 놀아서 뺌)
- 키캡: 사용자가 준 그림(호피 키캡 + 큐빅 테두리 + 스프링 받침)을 키캡·받침으로 나눠 씀. 누르면 키캡만 5px 내려감. 받침이 너무 커 보여서 가운데를 잘라 줄였다(2026-10-18)
- 소리 지르기 화면을 박스에서 꺼낸다(2026-11-03): 산 정상 사진(`SHOUT_BG`, 모든 산 공통 1장, 비면 하늘·바위 일러스트)이 화면 전체 배경, 가운데 입력칸에서 Enter로 외침("소리 지르기✌🏻" 버튼 뺌), 하산은 오른쪽 아래 작은 버튼 + 확인 한 번
- **3D 게임으로 다시 기획(2026-11-04, `docs/3d-game-plan.md`)**: 지도까지는 `index.html`, 등반·정상 전망데크·소리 지르기는 `game.html`(3D). `index.html`의 등반·정상 도착·정상 인증 카드(`snap`)·완등방(`log`)·소리 지르기 화면과 그 코드는 지웠다(위의 2D 등반·키캡·소리 지르기 결정은 옛 기록). 키캡 횟수 규칙(100m당 30번)도 없앴다 — 실제 산 모양대로 만든 길을 걷거나 달려서 오른다. 산 확인 정보는 높이·예상 시간·난이도 3칸
