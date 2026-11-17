# sue-poses.md — 슈갤 갸루 포즈 5종 만들기 (산 확인 화면용)

산 확인 화면에서 산마다 랜덤으로 나올 슈갤 포즈를 이미지 AI(제미나이 등)로 만드는 프롬프트예요.
레퍼런스 사진은 **포즈만** 참고해요. 사진 속 실제 인물의 얼굴·옷·몸매는 따라 하지 않아요 (brand.md: 실제 인물과 닮은 얼굴, 성적 어필이 강조된 포즈나 의상 금지).

## 만드는 법
1. 이미지 AI에 `assets/reference/character-sheet.png`(슈갤 스티커 시트)를 **같이 첨부**해요. 캐릭터 모습을 맞추는 기준이에요
2. 아래 **공통 블록** + **포즈 한 줄**을 붙여서 한 장씩 만들어요 (포즈 5개 = 5장)
3. 결과가 시트의 슈갤과 다르면 "Keep the exact same character as the attached sheet"를 앞에 한 번 더 붙여 다시 만들어요
4. 다 되면 PNG로 받아 `assets/characters/pose/`에 넣어 주세요. 배경 지우기와 앱에 넣는 건 Claude가 해요

## 공통 블록 (매번 그대로 붙이기)
```
Draw the SAME character as the attached sticker sheet: "Sue Gal", a chibi gyaru hiking club leader, 2.5 heads tall.
Tanned skin, hot pink high ponytail with a leopard print scrunchie, blonde streak in the front bangs, star and heart hairpins, big hoop earrings, pink blush, big sparkly eyes.
Outfit: pink anorak with purple panels and leopard print sleeves, navy pleated skirt, black leggings, white leg warmers, pink hiking boots, small pink backpack. Glitter nails, beaded bracelet.
Style: 2D sticker illustration, bold black outlines, flat vivid colors, soft glitter highlights. Not 3D, not realistic.
Full body, centered, plain pure white background, no text, no other people, no shadow on the floor. High resolution, at least 2000 px tall.
Cute and cheerful, not sexy. Do not copy any real person's face.
```

## 포즈 5종 (공통 블록 뒤에 한 줄 붙이기)
| 번호 | 레퍼런스 | 포즈 한 줄 |
|---|---|---|
| 1 | 애니 소녀, 눈가 브이 | `Pose: tilting her head, holding a sideways peace sign (V) right over one eye, winking with the other eye, other arm relaxed by her side, playful smile.` |
| 2 | 거울 셀카, 손 내밀기 + 혀 | `Pose: holding a pink flip phone up like a mirror selfie with one hand, the other hand stretched toward the viewer with fingers spread in a bent gyaru peace sign, sticking her tongue out cheekily.` |
| 3 | 팔 뻗어 거꾸로 브이 | `Pose: standing straight, one arm stretched straight toward the viewer, hand making an upside-down peace sign with the two fingers pointing down like a mountain shape (Λ), other hand on her hip, confident cute face.` |
| 4 | 머리 위 토끼 브이 + 셀카 | `Pose: one hand making a peace sign above her head like bunny ears, the other hand holding a pink flip phone for a selfie, looking slightly to the side with a cool cute expression.` |
| 5 | 두 손 하트 | `Pose: both hands raised in front of her chest forming one big heart shape toward the viewer, bright open-mouth smile, slightly leaning forward.` |

## 앱에 넣을 때 (그림이 준비되면 Claude가 할 일)
- 파일 이름: `pose-1.png` ~ `pose-5.png`
- 배경을 지워 투명 PNG로 만들고 크기를 맞춘다
- 산 확인 화면에 들어갈 때마다 5개 중 하나가 랜덤으로 나온다 (같은 포즈가 연달아 나오지 않게)
