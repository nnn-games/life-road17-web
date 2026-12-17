---
name: asset-mcp
description: Blender MCP와 Tripo MCP로 3D 에셋을 조회·생성·가공하고 게임용 GLB로 내보내거나 검사한다.
---

# asset-mcp

1. [AI 에셋 제작 환경 설정](../../../docs/web/asset-mcp.md)과 [환경 검증 기록](../../../docs/verification/mcp-environment.md)에서 현재 절차와 미확인 항목을 확인한다. 품목의 에셋 ID, 작업 폴더(저장소 밖 `LifeRoad17-Art/02/<품목>`), 크기·원점·면 수 목표, 승인 범위를 정한다.
2. 먼저 조회 도구로 연결을 확인한다. Blender는 열린 파일과 오브젝트를, Tripo는 진행 중인 작업을 본다. 다른 작업물이 열린 Blender나 응답하는 Blender가 둘 이상이면 멈추고 확인한다.
3. Tripo의 이미지 업로드·생성·후처리·내보내기는 사용자가 승인한 품목, 파일, 기능, 예상 크레딧 범위 안에서만 실행한다. 승인 전에는 안내 문서의 승인 요청 표를 채워 제시한다. 같은 의도에는 같은 `idempotency_key`를 쓰고, 응답이 끊기면 새로 제출하지 말고 키로 기존 작업을 찾는다. 업로드·다운로드 주소와 토큰은 출력하거나 기록하지 않는다.
4. Blender에서는 새 장면에서만 작업하고 기존 장면·컬렉션·파일을 지우거나 덮어쓰지 않는다. GLB는 대상만 선택해 `use_selection=True`, `use_active_scene=True`로 내보낸다. 렌더 도구 결과는 Blender 임시 폴더에 저장되므로 review 폴더로 복사한다. 스크린샷은 Blender 창이 보일 때만 믿는다.
5. 내보낸 GLB를 새 장면에 다시 가져와 오브젝트·삼각형·재질 수, 크기, 바닥 높이를 원본과 비교한다. 가능하면 glTF 검증기와 Three.js 로더로도 검사한다. 앱에 넣기 전 게임 카메라 검수는 `three-scene-production`과 `browser-game-verify`를 따른다.
6. 결과에 작업 ID, 크레딧 사용 여부, 파일 경로·크기·해시, 측정값, 실패와 미확인 항목을 적고 [에셋 기록](../../../docs/assets/_template.md)과 관련 문서에 구현 상태와 검증 결과를 구분해 반영한다.
