# terrain-data.md — 3D 등반용 지형 자료

산 10곳의 실제 산 모양(높이 그림)과 실제 등산로를 미리 만들어 `assets/terrain/`에 둔다. 3D 등반(`game/climb.js`)이 이 파일을 읽는다. 형식 약속은 `docs/3d-game-plan.md` "파일끼리 약속 → 지형 자료".

## 만든 파일 (산마다 3개)
| 파일 | 내용 |
|---|---|
| `assets/terrain/<산 id>.png` | 높이 그림 256×256. Terrarium 방식: 높이(m) = R×256 + G + B÷256 − 32768. 북쪽이 위. 픽셀 i ↔ x = (i/255 − 0.5) × size_m |
| `assets/terrain/<산 id>.json` | `id` `size_m` `grid` `min_h` `max_h` `center`([경도, 위도]) `trail`([[x, z, h], …] 들머리→정상, 10m 간격) `start` `summit` `credit` + 덧붙임 `course` `trailhead` `peak` `trail_len_m` `tile_zoom` |
| `assets/terrain/<산 id>.js` | 위 json + 높이 그림(base64)을 `window.YAHO_TERRAIN.<id> = { json, heightmap }`로 담은 것. `game.html`을 서버 없이 파일로 열 때 브라우저가 json·png를 못 읽어서 이걸 읽는다(등반 세션 요청) |

- x·z는 그림 가운데를 0으로 한 미터(x 동쪽 +, z 남쪽 +). 위경도 ↔ 미터는 가운데 위도 기준 평면 근사(경도 1° = 111,320 × cos(위도) m, 위도 1° = 110,540 m)
- trail의 h는 높이 그림에서 다시 읽은 값이라 땅과 딱 맞는다
- 범위(size_m)는 등산로 전체 + 정상 둘레 800m(`SUMMIT_PAD_M`, 정상에서 둘러볼 풍경)가 들어가는 상자의 긴 쪽 + 양쪽 여유 300m(`EDGE_M`), 100m 단위 올림. 그 상자의 가운데가 그림 가운데

## 산별 코스
정상 높이는 높이 그림에서 읽은 값. 괄호는 brand.md 높이와 차이. 길 길이는 실제 거리(게임에서는 가로를 줄여 씀, `docs/3d-game-plan.md`)

| 산 | 최고봉 | 코스 (들머리 → 거쳐 감 → 정상) | 들머리 높이 | 정상 높이 (brand.md) | 길 길이 | 범위 | png·json·js |
|---|---|---|---|---|---|---|---|
| 한라산 | 백록담 | 성판악 코스: 성판악 탐방안내소 → 백록담 | 755m | 1911m (1,947, -36m) | 9.2km | 9.2km | 125·21·188KB |
| 설악산 | 대청봉 | 오색 코스: 오색(남설악탐방지원센터) → 대청봉 | 434m | 1700m (1,708, -8m) | 4.7km | 5.3km | 132·11·186KB |
| 지리산 | 천왕봉 | 중산리 코스: 중산리 탐방안내소 → 법계사 → 천왕봉 | 618m | 1897m (1,915, -18m) | 5.1km | 5.1km | 130·12·185KB |
| 덕유산 | 향적봉 | 구천동·백련사 코스: 구천동 탐방지원센터 → 백련사 → 향적봉 | 612m | 1601m (1,614, -13m) | 8.0km | 5.3km | 128·18·189KB |
| 속리산 | 천왕봉 | 법주사·상환암 코스: 법주사 탐방지원센터 → 세심정 → 상환암 → 천왕봉 | 350m | 1034m (1,058, -24m) | 6.4km | 5.3km | 130·14·188KB |
| 계룡산 | 천황봉 | 동학사·남매탑·관음봉 코스: 동학사 탐방지원센터 → 남매탑 → 관음봉 → 천황봉 | 198m | 828m (845, -17m) | 6.0km | 4.1km | 126·14·182KB |
| 주왕산 | 주봉 | 대전사 코스: 상의탐방지원센터 → 대전사 → 주봉 | 258m | 714m (721, -7m) | 2.9km | 3.3km | 120·7·167KB |
| 관악산 | 연주대 | 관악산공원 코스: 관악산공원 입구 → 연주대 | 62m | 618m (632, -14m) | 3.5km | 4.0km | 119·8·167KB |
| 북한산 | 백운대 | 우이동·하루재 코스: 백운대탐방지원센터(우이동 도선사 주차장) → 하루재 → 백운대 | 314m | 804m (836, -32m) | 1.9km | 2.6km | 112·4·154KB |
| 인왕산 | 정상 | 사직단 코스: 사직단(사직공원) → 정상 | 51m | 321m (338, -17m) | 2.2km | 2.8km | 107·5·147KB |

## 다시 만드는 법
명령은 저장소 맨 위 폴더에서 실행한다. 파이썬은 `python -I`(PIL·numpy 없이 표준 라이브러리만), 미리보기만 ffmpeg가 필요하다.
```bash
python -I tools/terrain/fetch_osm.py              # 등산로 받기 → tools/terrain/raw/osm/<id>.json (있으면 건너뜀, --force)
python -I tools/terrain/build.py                  # 높이 타일 받기(없을 때만) + assets/terrain/ 만들기 + tools/terrain/report.json
python -I tools/terrain/preview.py <출력 폴더>      # 확인용 모음 그림 terrain-preview.png
```
- 산 하나만: 끝에 산 id를 붙인다(`build.py halla`)
- 들머리·정상·거쳐 갈 곳은 `tools/terrain/mountains.json`의 `trailhead`·`summit`·`via`([위도, 경도])로 정한다. `pad_m`은 `fetch_osm.py`가 들머리·정상 둘레로 OSM 자료를 받을 여유 거리다(그림 범위와는 상관없음). 고를 때는 `python -I tools/terrain/inspect_osm.py <id> [이름 글자]`로 받은 자료 속 봉우리·안내소 위치를 찾는다
- 길 찾기: OSM의 `highway=path|footway|steps|track|bridleway` 길을 그물로 이어 들머리 → (거쳐 갈 곳) → 정상의 가장 짧은 길. 임도(track)는 1.3배, 출입 금지(access=no) 길은 20배 멀게 쳐서 피한다. 점이 안 붙은 길끼리는 25m 안이면 이어 준다
- 높이: 범위에 맞는 확대 단계(z12~13)의 타일을 받아 256×256으로 다시 뽑는다(쌍선형 보간)
- 받은 원본은 `tools/terrain/raw/`(OSM `osm/`, 높이 타일 `tiles/z/x/y.png`)에만 있다. 이 폴더 안에서 스크립트를 실행하지 않는다. 압축해서 넘길 때는 빼도 된다(다시 받으면 됨)

## 출처 · 라이선스
- 높이: **Mapzen Terrain Tiles** (AWS Open Data, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`). 한국 지역은 주로 SRTM(NASA/USGS, 공공 자료) 기반, 일부 GMTED·ETOPO1. 사용 조건: 출처 표시. 원문: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- 등산로: **© OpenStreetMap contributors**, ODbL 1.0 (https://www.openstreetmap.org/copyright). 받은 곳: Overpass API (`https://overpass-api.de/api/interpreter`)
- 각 json의 `credit`에 두 출처를 적어 두었다. CLAUDE.md 규칙대로 게임 화면 안이 아니라 화면 밖(휴대폰 밖 아래 줄 등)에 보여 준다
- ODbL이라 이 등산로 자료를 고쳐서 공개하면 그 자료도 같은 조건(출처 표시 + ODbL)으로 공개해야 한다

## 알아 둘 점
- **정상 높이가 모두 brand.md보다 조금 낮다**(7~36m). 위성 높이 자료(SRTM)가 약 30m 칸의 평균이라 뾰족한 봉우리 끝이 깎여 보인다. 화면에 높이 숫자를 보여 줄 때 정상에서는 brand.md 높이를 쓰는 게 낫다. ±30m 넘는 곳:
  - 한라산 −36m: 성판악 길은 백록담 동쪽 능선 정상석에서 끝난다(서쪽 최고점 1,947m는 출입 통제). 그림 안 가장 높은 곳도 1,933m(그림 한 칸이 약 36m라 더 깎임)
  - 북한산 −32m: 백운대는 바위 봉우리라 30m 칸에서는 특히 많이 깎인다
- **계룡산 천황봉은 군사 시설이라 실제로는 못 올라간다**. 관음봉 → 쌀개봉 → 천황봉 마지막 구간은 OSM에 "비법정탐방로(출입 금지)"로 있는 길이다. 또 OSM에 동학사 → 은선폭포 길이 끊겨 있어서, 많이 다니는 동학사 → 남매탑 → 삼불봉 → 관음봉 길을 골랐다
- 들머리가 찻길 끝에 있는 산(속리산·계룡산·주왕산·덕유산)은 들머리까지 작은 찻길(service·unclassified·residential 등)도 1.6배 멀게 쳐서 넣었다
- 덕유산은 길이 실제로 구천동 계곡을 따라 8km 걸어 올라간다(가로가 긴 산). 한라산도 9km
- 길 높이(trail의 h)는 높이 그림에서 읽은 값이라, 다리·계단처럼 땅 위로 뜬 곳도 땅 높이로 나온다
