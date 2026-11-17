# 시험 모델 (캐릭터 연결 확인용)

- `RobotExpressive.glb` — 모델 Tomás Laulhé (Quaternius), CC0 1.0. three.js 저장소 r160 `examples/models/gltf/RobotExpressive/`에서 받음(수정 Don McCurdy)
- `RobotExpressive.glb.js` — 서버 없이 열 때용(`python -I tools/glb_to_js.py assets/models/test/RobotExpressive.glb`)
- 클립 이름(Idle·Walking·Running·Yes·Wave)은 `game/common.js` 맨 위 `MODEL.rename` 표로 약속 이름에 맞춘다
- 시험: `game.html?mt=inwang&model=assets/models/test/RobotExpressive.glb`
- 게임 화면에는 쓰지 않는다. 슈갤 모델이 오면 지워도 된다
