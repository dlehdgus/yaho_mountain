# summit-arrival.md — 정상 도착 그림 10장 만들기

정상 도착 화면(+ 정상 인증 카드, 완등방 썸네일)에 쓰는 산별 그림이에요. **정상석 + 슈갤 + 탁 트인 경치**.

## 진행 상황 (2026-11-03)
- 10장 모두 만듦. 원본(2048px PNG)은 `assets/reference/summit-arrival/<산 id>-src-v1.png`
- 앱에 넣음: `assets/summit/<산 id>.webp`(800px). `index.html`의 `summitArt(id)`가 정상 도착 장면·인증 카드 캡처·완등방 썸네일에 같이 쓴다. 頂上 스티커는 정상석과 겹쳐서 뺐다
- 제미나이 MCP는 비용 때문에 이후 쓰지 않기로 함(2026-11-03). 새 그림은 다시 프롬프트 → 사용자가 제미나이 웹에서 만드는 방식

## 만든 방법
- 제미나이 MCP(`@mindstone/mcp-server-nano-banana`, Claude Code에 `nano-banana`로 연결)의 `nano_banana_edit`
  - 모델 `gemini-3-pro-image-preview`, 1:1, 2K
  - API로 그림을 만들려면 결제(크레딧 충전)가 필요해요. 무료 키는 429·402로 막혀요
- 옛 `nano-banana-mcp`(1.0.3)는 없어진 모델 이름을 써서 404가 나요. 쓰지 않아요

### 1장째 (관악산) — 기준 그림
첨부: `assets/reference/climb-bg/summit-gwanak-src.webp`(그림체·장소) · `assets/characters/sue-front.png` · `assets/reference/character-sheet.png`

```
Create a NEW square illustration (do not copy the first image's composition): the "summit arrival" scene for a cute mobile hiking game, at the very top of Gwanaksan mountain in Seoul.
Style: exactly the same drawing style as the first image (the mountain background) and the character images — 2D flat sticker illustration, bold clean black outlines around everything, flat solid pastel color fills with at most one simple shade, a few tiny white glitter sparkle stars. No realistic textures, no painterly light, not 3D, not photo.
Composition: we are now standing ON the summit. Foreground bottom third: flat light-grey granite summit rocks. On the left of the foreground stands a tall black summit marker stone (a vertical rounded stele with a black outline) with the Korean text "관악산" written vertically in white. On the right of the marker stands the chibi gyaru girl from the second image — draw her with exactly the same design: hot pink twin-bun hair with a blonde bangs streak, leopard bows, star hairpins, big hoop earrings, tanned skin, pink anorak with purple panels and leopard sleeves, navy pleated skirt, black leggings, white leg warmers, pink hiking boots. Full body, smiling happily, doing a V-sign with one hand, other hand on her hip.
Behind them: a wide open view looking out from the summit — layered purple and green mountain ridges spreading far below, the small traditional Korean pavilion (Yeonjudae) perched on a rocky cliff in the middle distance on the right, a few white clouds with black outlines.
Sky: pink sunset gradient from #EFA7CC at the top to #D3BDDD near the horizon, a small soft yellow sun, a few sparkle stars.
Keep the top 20% mostly empty sky. No other people, no animals, no other text, no logos.
```

### 나머지 9장 — 관악산 그림을 기준으로
첨부: `assets/reference/summit-arrival/gwanak-src-v1.png`(기준) · `assets/reference/climb-bg/summit-<산 id>-src.webp`(그 산 모양) · `assets/characters/sue-front.png`

공통 앞부분:
```
Make a NEW square "summit arrival" illustration in exactly the same style, layout and character as the FIRST image (2D flat sticker art, bold black outlines, flat pastel fills, sparkle stars). Keep the same layout: flat light-grey summit rocks across the bottom third, a tall black rounded summit marker stone on the left with white vertical Korean text, the same chibi gyaru girl (exactly as in the first and third images: hot pink twin buns, blonde bangs streak, leopard bows, hoop earrings, tanned skin, pink anorak with purple panels and leopard sleeves, navy pleated skirt, black leggings, white leg warmers, pink boots) standing on the right of the marker, smiling and doing a V-sign, other hand on hip. Pink sunset sky from #EFA7CC at the top to #D3BDDD at the horizon, outlined white clouds, small sun, sparkles, top 20% mostly empty sky.
CHANGE for this mountain: the text on the marker stone is "<산 이름>" (written vertically). The view behind is <경치>. No pavilion. No other people, no animals, no flags, no other text, no logos.
```

| 파일 | 산 | `<경치>` |
|---|---|---|
| `bukhan-src-v1.png` | 북한산 | Bukhansan: a huge bare rounded granite dome rock (Baegundae) and a tall bald granite rock tower (Insubong) nearby in the middle distance on the right, steep smooth pale rock faces, green forested ridges and layered purple mountains far below |
| `inwang-src-v1.png` | 인왕산 | Inwangsan in Seoul: big smooth rounded pale granite boulders and small pine trees nearby, and the Seoul city far below — a cute simple sticker-style city skyline with small buildings and a tower on a hill, the Han river as a light blue band, low green hills around |
| `seorak-src-v1.png` | 설악산 | Seoraksan seen from Daecheongbong: very jagged sharp granite ridges like dinosaur spines spreading out below, low alpine shrubs near the summit, the blue sea on the far horizon |
| `songni-src-v1.png` | 속리산 | Songnisan: many pale granite rock pinnacles and flat rock platforms along a long ridge, pine trees clinging to the rocks, green forested slopes and layered purple mountains below |
| `gyeryong-src-v1.png` | 계룡산 | Gyeryongsan: a long winding ridge shaped like a dragon's back with rocky crests like a rooster's comb, slopes covered in autumn red, orange and yellow trees, layered purple mountains far below |
| `deogyu-src-v1.png` | 덕유산 | Deogyusan: a broad gently rounded summit, old gnarled yew trees covered in white frost (rime ice) like sugar near the summit rocks, soft rolling layered ridges far below |
| `juwang-src-v1.png` | 주왕산 | Juwangsan: dramatic tall vertical rock cliffs and stone pillars across a deep gorge, a thin white waterfall far below, green forest |
| `jiri-src-v1.png` | 지리산 | Jirisan from Cheonwangbong: endless wide layered mountain ridges fading into the distance in purples and blues, a big fluffy sea of white clouds (with black outlines) filling the valleys below |
| `halla-src-v1.png` | 한라산 | the summit of Hallasan on Jeju island: a wide volcanic crater (Baengnokdam) with a small light-blue crater lake inside in the middle distance on the right, low alpine shrubs and small Korean fir trees, gentle volcanic slopes, the blue ocean on the far horizon |

## 다시 만들 때
- 한 장만 고칠 때는 위 공통 앞부분 + 그 산 경치 한 줄로 다시 만들고, 파일 이름 끝을 `-v2`로 올려요(덮어쓰기 안 됨)
