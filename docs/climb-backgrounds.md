# climb-backgrounds.md — 등반 화면 배경 그림 12장 만들기

등반 화면 배경을 이미지 AI(제미나이 등)로 만드는 프롬프트예요.
방향: **슈갤과 같은 스티커 그림체의 산별 배경 그림(C) + 높이 올라갈수록 하늘색이 바뀌는 것(B)**.

## 등반 화면 구조 (왜 이렇게 나눴는지)
- 등반 화면은 높이 구간마다 1장씩, 최대 3장이에요. **0~500m → 500~1000m → 1000m~정상**
- 세 장을 위아래로 이어 붙여 두고, 구간이 바뀌면 화면이 위로 올라가듯 넘어가요
- 산이 그 구간 안에서 끝나면 그 장에 꼭대기가 보여요

| 산 | 쓰는 그림 |
|---|---|
| 인왕산 (338m) | 정상 그림 1장 (산 아래부터 꼭대기까지) |
| 관악·북한·계룡·주왕 | 공통 `base` → 산별 정상 그림 |
| 설악·속리·덕유·지리·한라 | 공통 `base` → 공통 `mid` → 산별 정상 그림 |

그래서 필요한 그림은 **공통 2장 + 산별 정상 10장 = 12장**이에요.

### 진행 상황 (2026-10-18)
- 12장 모두 넣음. 원본은 `assets/reference/climb-bg/*-src.webp`
- 한라산은 분화구 앞 평지가 낮아서 등산로를 일찍 멈춘다 (`index.html`의 `TRAIL_NEAR_BG`)
- 지리산은 처음 그림이 꼭대기가 안 보여서 2026-10-18에 바위 봉우리가 보이는 그림으로 다시 넣었다
- 여러 장을 한 번에 받을 때 순서가 섞일 수 있으니, 그림 내용(관악 = 정자, 주왕 = 폭포 절벽, 덕유 = 서리 나무 …)으로 짝을 맞춰 확인한다

## 하늘색 (B) — 그림마다 위·아래 하늘색을 맞춰 주세요
아래 그림의 위쪽 하늘색이 바로 위 그림의 아래쪽 하늘색과 같아야 이어 붙였을 때 끊기지 않아요.
색은 design.md 색(primary 핑크, info 하늘색)에서 섞어 만든 것이에요. 코드의 `--sky-0~3`과 같아요.

| 이름 | 대략 색 | 느낌 |
|---|---|---|
| sky-0 | #D0E7F8 | 맑은 아침 하늘색 |
| sky-1 | #D2D6ED | 연한 라벤더 하늘색 |
| sky-2 | #D3BDDD | 연보라 |
| sky-3 | #EFA7CC | 핑크 노을 |

| 그림 | 위쪽 하늘 | 아래쪽 하늘 |
|---|---|---|
| `base` (0~500m) | sky-1 | sky-0 |
| `mid` (500~1000m) | sky-2 | sky-1 |
| 산별 정상 (높은 산) | sky-3 | sky-2 |
| `summit-inwang` (인왕산만) | sky-3 | sky-0 |

## 만드는 법
1. 아래 **공통 블록**과 **그림 한 줄**을 붙여서 한 장씩 만들어요
2. 정사각형(1:1)으로, 가능하면 1536px 이상으로 만들어요. 앱에서는 거의 정사각형(268:284)으로 가운데를 잘라 써요
3. 결과에 글자, 사람, 캐릭터가 들어가면 "no text, no people"을 앞에 한 번 더 붙여 다시 만들어요
4. 다 되면 PNG로 받아 `assets/climb-bg/`에 아래 파일 이름으로 넣어 주세요. 크기 맞추기, webp 변환, 앱에 넣기는 Claude가 해요

## 공통 블록 (매번 그대로 붙이기)
`assets/reference/character-sheet.png`(슈갤 스티커 시트)를 **같이 첨부**해요. 캐릭터를 그리라는 게 아니라 **그림체(선 굵기·색칠 방식)를 맞추는 기준**이에요.

> 처음엔 "반실사 애니풍"으로 했는데, 바위 결·빛 번짐까지 그려져서 굵은 검정 외곽선 스티커인 슈갤이 따로 놀았어요(2026-10-18 시험 결과). 그래서 배경도 슈갤과 같은 **납작한 스티커 그림체**로 바꿨어요. 구도(가운데 비탈 비우기, 위·아래 안개, 꼭대기 위치)는 그대로예요.

```
Background art for a cute mobile hiking game, square 1:1, high resolution.
Style: match the drawing style of the attached sticker sheet exactly — 2D flat sticker illustration, bold clean black outlines (same thickness as the character's outlines) around every mountain, rock, tree and cloud, flat solid color fills with at most one simple shade per shape, a few tiny white glitter highlights. Simple, readable shapes with few details, like a kids' picture book or a sticker pack. NO realistic textures, NO rock cracks or grain, NO painterly light, NO soft gradients on the ground, not semi-realistic, not anime film background, not 3D, not photo. Do not draw the character from the sheet.
Colors: bright pastel. Mountains in clear greens, rocks in light warm grey, trees in two greens, white clouds with black outlines.
Composition: we are looking UP the mountain slope. A gentle open slope runs up the CENTER of the image from the bottom edge to the top edge — leave this center column clear (no trees, no big rocks, no path drawn), a character and a trail will be placed there later.
Edges: the top 8% and bottom 8% fade into soft white mist / clouds so images can be stacked vertically.
Sprinkle a few small white sparkle stars in the sky.
No people, no characters, no animals, no text, no letters, no signs with writing, no logos, no flags.
```

## 그림 12장 (공통 블록 뒤에 한 줄 붙이기)
`<위쪽>`·`<아래쪽>`에는 위 하늘색 표의 HEX를 넣어요.

### 공통 2장
| 파일 이름 | 구간 | 그림 한 줄 |
|---|---|---|
| `base.png` | 0~500m 산 아래 숲길 | `Scene: the foot of a Korean mountain in the morning. Green pine and oak forest on both sides, small wildflowers and grass at the bottom, the slope keeps rising beyond the top edge so the summit is NOT visible. Sky gradient from #D2D6ED at the top to #D0E7F8 at the bottom, a small soft sun on the right.` |
| `mid.png` | 500~1000m 중턱 능선 | `Scene: the middle of a Korean mountain above the clouds. Grey granite rocks and a few twisted pine trees on both sides, a sea of fluffy clouds below at the bottom corners, the ridge keeps rising beyond the top edge so the summit is NOT visible. Sky gradient from #D3BDDD at the top to #D2D6ED at the bottom.` |

### 산별 정상 10장
높은 산(인왕산 빼고 전부)은 하늘을 `from #EFA7CC at the top to #D3BDDD at the bottom`으로, **꼭대기는 그림 위쪽 4분의 1 지점 가운데**에 오게 해요.

| 파일 이름 | 산 | 그림 한 줄 |
|---|---|---|
| `summit-inwang.png` | 인왕산 338m | `Scene: Inwangsan in Seoul, the whole small mountain from its foot to its rocky granite summit at the upper quarter center, big smooth pale granite boulders and pine trees, the Seoul city skyline tiny and far below on one side. Sky gradient from #EFA7CC at the top through #D2D6ED to #D0E7F8 at the bottom.` |
| `summit-gwanak.png` | 관악산 632m (연주대) | `Scene: the summit of Gwanaksan, a small traditional Korean hermitage pavilion perched on top of a sheer rocky cliff at the upper quarter center, jagged grey rocks and pines around it, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-bukhan.png` | 북한산 836m (백운대) | `Scene: the summit of Bukhansan, a huge bare rounded granite dome peak (Baegundae) at the upper quarter center with a second bald granite rock tower beside it, steep smooth rock faces, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-gyeryong.png` | 계룡산 845m (천황봉) | `Scene: the summit of Gyeryongsan, a long ridge shaped like a dragon's back with rocky crests like a rooster's comb, the highest point at the upper quarter center, autumn red and orange trees on the slopes, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-juwang.png` | 주왕산 721m (주봉) | `Scene: the summit area of Juwangsan, dramatic tall vertical rock cliffs and stone pillars on both sides, a thin waterfall in a gorge far below, the forested top at the upper quarter center, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-songni.png` | 속리산 1,058m (천왕봉) | `Scene: the summit of Songnisan, many granite rock pinnacles and flat rock platforms along the ridge, the highest rocky peak at the upper quarter center, pines clinging to the rocks, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-deogyu.png` | 덕유산 1,614m (향적봉) | `Scene: the summit of Deogyusan, a broad gently rounded summit at the upper quarter center, old gnarled yew trees covered with white frost (rime ice) like sugar, soft rolling ridges behind, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-seorak.png` | 설악산 1,708m (대청봉) | `Scene: the summit of Seoraksan, a rocky peak at the upper quarter center with very jagged sharp granite ridges like dinosaur spines on both sides, low alpine shrubs, the sea far on the horizon, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-jiri.png` | 지리산 1,915m (천왕봉) | `Scene: the summit of Jirisan, a rocky peak at the upper quarter center, endless wide layered mountain ridges fading into the distance, a big sea of clouds filling the valleys, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |
| `summit-halla.png` | 한라산 1,947m (백록담) | `Scene: the summit of Hallasan on Jeju island, a wide volcanic crater rim at the upper quarter center with a small crater lake inside, gentle volcanic slopes with low alpine shrubs and Korean fir trees, the ocean on the horizon, sunset glow. Sky gradient from #EFA7CC at the top to #D3BDDD at the bottom.` |

## 앱에 넣을 때 (그림이 준비되면 Claude가 할 일)
- `assets/climb-bg/`의 PNG를 268:284 비율로 가운데를 잘라 webp로 바꾼다 (폭 약 800px)
- `index.html`의 `CLIMB_BG` 목록에 준비된 이름(`'base'`, `'mid'`, `'summit-halla'` …)을 넣는다. 목록에 없는 그림은 지금의 스티커 일러스트로 그려진다
- 그림 위에 등산로·슈갤·높이 표지판은 코드로 그린다. 등산로가 반실사 그림과 안 어울리면 선 굵기·색을 다시 맞춘다
- 이어 붙인 경계(위·아래 안개)가 자연스러운지 한라산(3장)으로 확인한다
