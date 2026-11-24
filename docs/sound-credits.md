# sound-credits.md — 소리 출처

화면에는 출처를 넣지 않는다(CLAUDE.md "꼭 지킬 것"). 출처는 이 문서에만 적는다.

## 키캡 소리 (3D 등반 F·J, 2026-11-24)
| 파일 | 출처 | 라이선스 |
|---|---|---|
| `assets/sound/keycap/press1~6.wav` → `assets/sound/keycap.js` | Freesound 489424 "Typing on a keyboard" by SamsterBirdies (Cherry MX Blue 청축 녹음), https://freesound.org/people/samsterbirdies/sounds/489424/ | CC0 (출처 표시 의무 없음) |

- 원본 flac(약 13MB)은 저장소에 넣지 않는다(메인 폴더에 받아만 둠)
- 자른 방법: 키를 누르는 순간부터 90ms, 모노 32kHz 16비트 WAV(각 약 5.8KB), 최고 크기 -1dB, 끝 20ms 페이드아웃, 90Hz 아래 잘라 냄. 손 떼는 소리는 들어 있지 않다
- `assets/sound/keycap.js`는 6개를 base64로 묶은 파일이다(서버 없이 `file://`로 열어도 읽히게). wav를 바꾸면 `python -I tools/sound_to_js.py < /dev/null`로 다시 만든다
- 쓰는 곳: `game/climb.js`의 `clack()`. 녹음을 못 읽으면 합성 "찰칵"으로 대신한다
