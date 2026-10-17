# HANDOFF.md — 다음 작업자(다음 대화의 Claude)를 위한 인수인계

마지막 정리: 2026-10-17 · 마지막 커밋 `f9f6ca7` 기준. 새 대화에서는 이 문서 → CLAUDE.md → brand.md·design.md 순서로 읽고 바로 아래 "다음 작업"부터 시작하면 된다.

## 사용자와 일하는 법 (지금까지 겪은 것)
- 한국어, 쉬운 말. 결과는 **스크린샷을 보내서** 보여 준다(사용자는 브라우저 창을 잘 못 찾는다. `SendUserFile`로 이미지 전달)
- 사용자는 "형식은 그대로, 디자인만 바꿔"를 자주 말한다. 레퍼런스(듀오링고 등)는 **느낌만** 참고하고 구조·탭바 같은 형식은 따라 하지 않는다
- 로고·손·캐릭터는 **원본 그림을 그대로** 쓰는 걸 원한다. 직접 벡터로 다시 그리면 "다 따로 논다"는 반응이었다. 그림은 사용자가 제미나이로 만들어 주고, Claude는 배경 지우기·배치·코드를 맡는다
- 질문을 너무 자주 하면 싫어한다(질문 도구를 거절한 적 있음). 판단할 수 있는 건 하고, 꼭 필요한 것만 짧게 묻는다
- 커밋은 사용자가 말할 때만. 작업 끝나면 "커밋은 아직 안 했어요"라고 알려 준다

## 지금까지 한 일 (커밋 순서)
| 커밋 | 내용 |
|---|---|
| `3268381` | 프로젝트 초기 커밋. 시작 화면 첫 시도, 지역 지도 왼쪽 위 '‹ 전국 지도' 버튼 |
| `b6d3f3e` | 시작 화면 = 정지 화면. 사용자가 준 손 그림(`assets/splash/hand.png`) + 로고 배경·산·언덕·장식 + 제목 "야호산악회". 손 애니메이션은 시도 후 뺌 |
| `f9f6ca7` | 아래 전부 |

`f9f6ca7`에 들어간 것
- **화면 스타일**: 듀오링고 느낌. 굵은 검정 테두리 대신 연한 테두리 + 아래쪽 두께(립). CSS 변수 `--lip`(4px), `--primary-dark`, `--line-dark`. 버튼·칩·카드·바로가기·지도 틀·장면 틀에 적용, 누르면 립만큼 내려감. 캐릭터·스티커·키캡·`.fx` 제목은 컨셉이라 검정 외곽선 유지
- **홈(전국 지도)**: 지역 누르면 슈갤 말풍선 문구가 바뀜(`SAY`), 지도 아래 산 카드(최고봉·높이·키캡 횟수·예상 시간·난이도 산책/보통/도전, `renderHomeInfo()`). 카드 누르면 바로 산 확인
- **지도**: 도 경계 실선 + 도별 파스텔 색(`PROV`, `landSVG()`), 칩은 도 가운데, 세모 대신 산 아이콘 `#mtn-ico`, 전북+전남 = **'전라도'**(id `jeolla`), 경기는 회색(고를 수 없음). 울릉도·독도는 약식 위치
- **줌인**: 전국→지역(`zoomToRegion()`), 지역→산 확인(`zoomToMountain()`), 공통 `zoomSvg()` 0.75초. 지도 칩 **더블클릭/두 번 탭**(`isDoubleTap()`, 0.4초)으로도 넘어감
- **키캡 횟수**: 100m당 30번(`stepsFor()`), 예상 시간 `climbTime()`(1초 5번 기준). 인왕산 101 · 관악산 190 · 한라산 584
- **산 확인 화면**: 위키미디어 공용 CC 사진(`PHOTOS`, 핫링크, 실패 시 일러스트로 대체) + 슈갤 뒷모습(`sue-back.png`) + 登山 스티커. 라이선스 표시는 휴대폰 밖 `.photo-credits`
- **에셋 정리**: `assets/characters/poses/`(갸루 포즈 6), `assets/characters/climb/`(걷기·멈춤·휴식·체조·점프), 원본 `assets/reference/sue-src/`
- **문서**: brand.md(키캡 규칙), design.md(지역 칩 '전라도'), docs/sue-poses.md(포즈 이미지 프롬프트)

## 다음 작업: 등반 화면 (사용자가 다음에 하겠다고 한 것)
`index.html`의 `climb` 화면. 지금은 `#climber`에 `sue-climb.png` 한 장이 등산로(`TRAIL` 경로)를 따라 움직인다(`renderClimb()`, `step()`). 사용자가 준 그림으로 바꾼다. 제안해 둔 계획(사용자 확정 전):
- **걷기**: 키캡 누를 때마다 `climb/walk-left.png` ↔ `climb/walk-right.png` 번갈아. 왼발 키(F) = walk-left, 오른발 키(J) = walk-right
- **멈춤**: 잠깐 안 누르면 `climb/stand.png`
- **휴식**: 중간 지점(예: 절반)에서 `rest-selfie` / `rest-drink` / `stretch-1~6` 중 하나가 잠깐
- **완료**: 100%에서 `climb/jump.png` 후 정상 화면으로
- 그림 크기가 제각각이라 화면에서 같은 키로 보이게 높이를 맞춰야 한다 (아래 에셋 표의 원본 크기 참고)
- 함께 할 일: **산 확인 화면에 `poses/pose-1~6`을 산마다 랜덤**(같은 포즈 연달아 안 나오게). 지금의 `sue-back.png` 대신

## 에셋 표 (배경 지운 PNG)
| 파일 | 크기(px) | 설명 |
|---|---|---|
| `characters/poses/pose-1.png` | 241×409 | 눈가 브이 + 윙크 |
| `characters/poses/pose-2.png` | 262×415 | 폴더폰 셀카 + 혀 + 브이 |
| `characters/poses/pose-3.png` | 294×450 | 팔 뻗어 브이, 폴 바닥 |
| `characters/poses/pose-4.png` | 266×384 | 토끼 브이 + 폴더폰 셀카 |
| `characters/poses/pose-5.png` | 275×460 | 양손 하트 + 폴 |
| `characters/poses/pose-6.png` | 253×415 | 폴더폰 셀카 + 윙크 |
| `characters/climb/walk-left.png` | 635×819 | 왼발 앞 걷기 (폴 두 개) |
| `characters/climb/walk-right.png` | 702×915 | 오른발 앞 걷기 |
| `characters/climb/stand.png` | 476×919 | 멈춰 서 있기 |
| `characters/climb/rest-selfie.png` | 386×507 | 앉아서 셀카 (가로가 긴 원본에서 자름) |
| `characters/climb/rest-drink.png` | 667×822 | 앉아서 물 마시기 |
| `characters/climb/stretch-1~6.png` | 441×907 · 233×327 · 232×293 · 210×274 · 221×344 · 210×309 | 만세 · 옆구리 · 앉아서 비틀기 · 땅 짚기 · 한 발 · 앞굽이 |
| `characters/climb/jump.png` | 513×934 | 폴 들고 점프, 아래 바위 포함 |
| `characters/sue-back.png` | 174×357 | 뒷모습 (지금 산 확인 화면) |
정확한 크기는 `ffprobe -v error -show_entries stream=width,height -of csv=p=0 <파일>`로 확인.

## 그림 배경 지우기 도구 (`tools/`)
- `tools/cut_bg.py <원본> <w:h:x:y> <출력.png> <미리보기.png> [시작점 'x,y;x,y']`: 잘라 낸 뒤 가장자리부터 흰 바탕·모눈·연회색 그림자를 지우고, 가장 큰 덩어리만 남기고, 여백을 다듬는다. 검정 외곽선 안쪽은 지우지 않는다. 외곽선에 둘러싸인 흰 바탕은 시작점을 넘겨 지운다
- `tools/cut_all.py [파일이름...]`: 위 18장을 한 번에(또는 이름 준 것만) 다시 자른다. 프로젝트 폴더에서 실행
- `tools/contact.py`: 결과를 자홍색 바탕에 모은 확인용 `tools/_contact.png`를 만든다. **PNG 투명 부분은 원래 색이 남아 있으므로 자홍색 위에 겹쳐 봐야 제대로 보인다**
- PIL·numpy 없음. `ffmpeg`·`ffprobe`·`yt-dlp`는 있음(WinGet). 파이썬은 `python -I`
- 주의: bash에서 `python -I - <<'EOF'` 같은 표준입력 파이썬을 백그라운드로 돌리면 REPL 오류가 무한 반복된다. 스크립트 파일로 실행하고 `< /dev/null`을 붙인다
- 홀수 크기 webp를 자를 때는 `format=rgba`를 crop 앞에 둬야 크기가 안 틀어진다(이미 반영됨)

## 미리보기 방법
- `.claude/launch.json`에 `yaho` 서버(python http.server 5173). `preview_start name=yaho` → `http://localhost:5173/index.html`
- 브라우저 창이 좁고 캐시가 남으니 주소 뒤에 `?v=숫자`를 바꿔 가며 연다. 캡처할 때는 viewport를 1000×900으로 바꾸고 `.side`를 숨기면 휴대폰이 왼쪽에 크게 보인다. 끝나면 viewport를 desktop으로 되돌린다
- 시작 화면은 2.4초 뒤 홈으로 넘어간다. 캡처하려면 `setTimeout`을 잠시 가로채거나 왼쪽 '0 시작 화면'을 누른다. 화면 전환에 0.22초 페이드가 있어 바로 찍으면 흐리게 나온다

## 보류·남은 일 (CLAUDE.md와 같음)
- 소리 지르기 화면: TTS, UI 변경 (보류)
- 정상 인증샷 화면 (보류, 기획 메모는 CLAUDE.md)
- 랜딩 `assets/shots/*.webp` 8장이 **옛 디자인**이라 다시 캡처 필요. 랜딩 빈칸(만든 사람, 이메일)
- design.md 버튼 규칙("secondary 테두리 1px")이 새 입체 스타일과 다름 → 고칠지 사용자에게 아직 확인 안 함
- 도 경계는 위경도로 대략 그린 것. 정확히 하려면 공개 행정구역 데이터가 필요(다운로드는 사용자 허락 후)
- Pretendard 폰트, 키캡 효과음·진동
