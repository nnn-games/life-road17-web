# 2026-12-16 · Blender·Tripo MCP 제작 환경 검증

[AI 에셋 제작 환경 설정](../web/asset-mcp.md) · [아트 제작 기준](../assets/production.md) · [02 MVP](../product/mvp-02.md) · [실행 기록 양식](_template.md)

Codex가 같은 세션에서 Blender Lab MCP와 Tripo Studio MCP를 호출해 3D 에셋을 만들 수 있는지 Windows 작업 PC에서 설치하고 확인했다. 요청서는 macOS Apple Silicon을 기준으로 했으나 실제 실행 환경은 아래 Windows PC였다. Mac 환경은 이번에 확인하지 않았다.

상태 표기는 다음과 같다. **계획**은 절차만 정한 상태, **설치 완료**는 파일·설정이 존재하는 상태, **연결 성공**은 프로토콜 응답을 받은 상태, **기능 검증 성공**은 실제 도구 호출 결과와 산출물을 확인한 상태다. 확인하지 못한 항목은 **미확인**, 사용자 결정이 필요한 항목은 **승인 대기**로 적는다.

## 1. 시스템 환경

| 항목 | 값 |
|---|---|
| OS | Windows 10 Pro 10.0.19045, 64비트(AMD64) |
| 하드웨어 | Intel Core i7-6700K, RAM 32 GB, NVIDIA GeForce GTX 960 2 GB(드라이버 32.0.15.7283) |
| Blender | 5.3.1(빌드 6dba84d904e6, 2026-12-08) · `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` · 내장 Python 3.13.13 · PATH에는 없음 |
| Python·uv | 시스템 Python 3.11.9, uv·uvx 0.11.8(`C:\Users\hsoh\.local\bin\uv.exe`) |
| Codex CLI | codex-cli 0.177.4(`%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe`, PATH 1순위). npm 셔림 0.146.0이 PATH 2순위에 남아 있다. ChatGPT 계정 로그인 상태 |
| 기타 | Node.js 18.20.1(같은 날 M0에서 24.24.0으로 교체), Git 2.42.0. 이 작업은 Claude Code 2.1.348 세션이 수행했다. |

## 2. 설치·설정 내역

| 구성 요소 | 상태 | 위치와 고정값 |
|---|---|---|
| Blender MCP 서버 | 설치 완료 | `https://projects.blender.org/lab/blender_mcp.git` → `C:\Users\hsoh\Tools\blender_mcp`. main `dbbf836ad4b1025f14a2b3b504c43903f39e0b04`(2026-09-29, `git describe --tags` = v1.0.2-3-gdbbf836). 패키지 blender-mcp 1.0.2, Python ≥ 3.10 |
| 서버 Python 환경 | 설치 완료 | `mcp\.venv`, Python 3.11.9, mcp 1.30.0, pydantic 2.14.4, docutils 0.23.1, pyyaml 6.0.5. uv가 만든 `mcp\uv.lock`은 원본 저장소가 추적하지 않는 로컬 잠금 파일이다. |
| Blender 애드온 | 설치 완료·활성화 | Blender Lab 확장 저장소 `https://lab.blender.org/`(저장소 ID `blender_lab`)의 `mcp` 1.0.3, 모듈 `bl_ext.blender_lab.mcp`. 원본 `mcp-1.0.3.zip` 17,975 B, SHA-256 `a7a9da816192502e5a0a202a396444e266b47d8fc4f74ad4698048bd43040707`(저장소 색인과 일치) |
| Blender 환경설정 | 설정 완료 | 5.3 사용자 설정을 새로 만들었다. 애드온 Host `localhost`, Port `9876`, Auto Start 켜짐. **System → Online Access 켜짐**(애드온이 브리지 시작 조건으로 검사). 기존 4.0 설정 폴더는 변경·이전하지 않았다. |
| Codex `blender` | 등록 완료 | `~/.codex/config.toml`의 `[mcp_servers.blender]`: stdio, command `C:\Users\hsoh\.local\bin\uv.exe`, args `--directory C:\Users\hsoh\Tools\blender_mcp\mcp run blender-mcp`, `startup_timeout_sec = 60`, `tool_timeout_sec = 300` |
| Codex `tripo` | 등록 완료·인증 완료 | `[mcp_servers.tripo]`: Streamable HTTP, `url = "https://msapi.tripo3d.ai/mcp"`, OAuth(DCR, client ID 없음). `default_tools_approval_mode = "prompt"`. 서버가 `readOnlyHint`로 표시한 조회 도구 16개만 `approval_mode = "approve"` |
| 기존 Codex 설정 | 보존 | 변경 전 백업 `~/.codex/config.toml.pre-mcp-20261216.bak`. 기존 MCP 서버 Roblox_Studio, codex_app, cua_repl, node_repl을 그대로 두었다. |
| 검증 도구 | 설치 완료 | 저장소 밖 `C:\Users\hsoh\Tools\mcp-verify\`: 독립 MCP 클라이언트 `mcp_stdio_client.py`, 테스트 단계 생성기, `glb_inspect.py`, Codex 도구 목록 조회 `codex_mcp_inventory.py`, `gltf-check\`(three 0.187.0, gltf-validator 2.0.0-dev.3.10) |

비밀 정보 처리: Tripo OAuth 토큰은 Codex가 `~/.codex/secrets/mcp_oauth.age`에 암호화해 저장한다. 이번 작업에서 토큰, 인증 URL, 업로드·다운로드 서명 URL을 읽거나 출력·기록하지 않았다. `.env` 파일은 열지 않았다.

## 3. 서버별 연결 방식

| 서버 | 전송 | 인증 | 연결 경로 |
|---|---|---|---|
| blender | stdio | 없음(로컬) | Codex → `uv run blender-mcp` → TCP `127.0.0.1:9876`(AF_INET, localhost에만 바인딩) → Blender 애드온 → 실행 중인 Blender GUI |
| tripo | Streamable HTTP | OAuth 2.1 + 동적 클라이언트 등록(DCR), PKCE S256 | Codex → `https://msapi.tripo3d.ai/mcp`. 인증 서버 `https://oauth.tripo3d.ai`. 범위 `asset:read/download/upload/create/edit`, `task:read/cancel`, `offline_access` |

## 4. 실제 사용 가능한 MCP 도구

**Blender (26개, 연결 성공)** · 독립 MCP 클라이언트의 `tools/list`로 확인했다. 서버 정보 `blender-mcp`, 프로토콜 2025-11-25. 리소스와 프롬프트는 0개다.

- 실행: `execute_blender_code`, `execute_blender_code_for_cli`
- 파일 요약: `get_blendfile_summary_datablocks`, `…_missing_files`, `…_of_linked_libraries`, `…_path_info`, `…_usage_guess`와 각각의 `_for_cli` 변형
- 오브젝트: `get_objects_summary`, `get_object_detail_summary`
- 화면·렌더: `get_screenshot_of_area_as_image`, `get_screenshot_of_window_as_image`, `get_screenshot_of_window_as_json`, `render_viewport_to_path`, `render_thumbnail_to_path`
- 이동: `jump_to_tab_by_name`, `jump_to_tab_by_space_type`, `jump_to_view3d_object_by_name`, `jump_to_view3d_object_data_by_name`
- 문서: `get_python_api_docs`, `search_api_docs`, `search_manual_docs`

**Tripo (40개, 연결 성공)** · OAuth 로그인 후 Codex app-server의 `mcpServerStatus/list`로 원시 도구 목록과 주석을 확인했다. 서버 정보 `tripo.base.api.mcp b93709dc95191d429677f224f877fb108573f320`. 목록 사본은 `C:\Users\hsoh\Tools\mcp-verify\tripo_tools_inventory.json`에 있다.

| 기능 | 도구 | 서버 주석 |
|---|---|---|
| 이미지 업로드 | `tripo_create_image_upload_grant`(HTTPS PUT 권한, PNG·JPEG·WebP 20 MiB 미만, 생성 크레딧 없음), `tripo_upload_image`(PUT 불가 호스트용 대체 경로) | 읽기 전용 아님 |
| Image to 3D | `tripo_image_to_model`, `tripo_multiview_to_model`, `tripo_generate_multiview_images`, `tripo_split_image`, `tripo_upscale_image` | 읽기 전용 아님 |
| Text to 3D | `tripo_text_to_model` | 읽기 전용 아님 |
| 텍스처·형상 | `tripo_texture_model`, `tripo_texture_upscale`, `tripo_generate_pbr`, `tripo_uv_unwrap`, `tripo_smart_low_poly_model`, `tripo_segment_model`, `tripo_complete_model`, `tripo_remesh_model` | 읽기 전용 아님 |
| 리깅·모션 | `tripo_rig_model`, `tripo_retarget_model`, `tripo_text_to_motion` | 읽기 전용 아님 |
| 모델 입력·복제 | `tripo_create_model_upload_grant`, `tripo_import_model`, `tripo_copy_model` | 읽기 전용 아님 |
| 내보내기 | `tripo_export_model`(glb·fbx·obj·stl·usdz·3mf, 피벗 하단 중앙, GLB에 `EXT_meshopt_compression` 가능) | 읽기 전용 아님 |
| 작업 취소 | `tripo_cancel_model_task` | destructive |
| 조회·추적(16) | `tripo_get_image_asset`, `tripo_get_image_task`, `tripo_get_image_task_by_idempotency_key`, `tripo_get_model_asset`, `tripo_get_model_export`, `tripo_get_model_task`, `tripo_get_model_task_by_idempotency_key`, `tripo_get_model_task_progress`, `tripo_get_motion_asset`, `tripo_list_active_model_tasks`, `tripo_list_image_assets`, `tripo_list_model_assets`, `tripo_list_model_exports`, `tripo_list_model_tasks`, `tripo_list_motion_assets`, `tripo_list_motion_presets` | readOnly |

잔액·크레딧 조회 도구는 없다. 모델 파일은 `tripo_get_model_asset`으로 받을 수 없고 `tripo_export_model` → `tripo_get_model_export`의 단기 다운로드 URL로만 받는다. `tripo_image_to_model` 필수 인자는 `idempotency_key`, `family`(`hd`·`smart_mesh`), `model_version`, `texture`다. HD v3.5의 기본 면 수 상한은 2,000,000이므로 게임 소품은 `face_limit`를 지정한다.

## 5. 실행한 테스트와 결과

경로 열의 **CLI**는 MCP를 거치지 않은 Blender 명령행 직접 실행, **MCP 독립**은 Codex와 별개인 Python MCP 클라이언트(`mcp_stdio_client.py`)로 MCP 프로토콜을 호출한 것, **Codex**는 `codex exec --json` 세션의 `mcp_tool_call` 이벤트, **파일**은 산출물을 별도 프로그램으로 검사한 것이다.

### 5-1. 설치와 연결

| ID | 경로 | 내용 | 결과 |
|---|---|---|---|
| E1 | CLI | `blender.exe --version` | 성공 · 5.3.1 |
| E2 | CLI | 임시 사용자 리소스(`BLENDER_USER_RESOURCES`)에서 `extension repo-add`·`sync`·`install -s -e mcp` | 성공 · 실제 프로필을 건드리지 않고 `mcp` 1.0.3 설치 확인 |
| E3 | MCP 독립 | 임시 프로필의 백그라운드 브리지(`-b --online-mode -c blender_mcp --port 9899`)에 `execute_blender_code` | 성공 · `5.3.1`, `background: true`. 확인 후 종료 |
| E4 | CLI | 실제 프로필에 같은 명령으로 설치·활성화, Online Access 저장 | 성공 · 모듈 `bl_ext.blender_lab.mcp` 1.0.3, Host `localhost`, Port 9876, Auto Start 켜짐 |
| E5 | 프로세스 | Blender GUI 실행 후 포트 확인 | 성공 · `127.0.0.1:9876` LISTEN, 소유 프로세스는 테스트용 Blender |
| E6 | MCP 독립 | `initialize` + `tools/list` | 성공 · 도구 26개 |
| E7 | Codex | `codex mcp add blender …` 후 `codex mcp get/list` | 성공 · stdio 등록, 기존 서버 보존 |
| E8 | Codex | `get_blendfile_summary_path_info`, `get_objects_summary` 호출 | 성공 · 2건 `completed`, `error: null`. 파일 경로와 오브젝트 4개를 보고 |
| P1 | HTTP | 인증 없이 `initialize` POST | 성공 · 401과 `WWW-Authenticate: Bearer resource_metadata=…/.well-known/oauth-protected-resource/mcp` |
| P2 | HTTP | 보호 자원·인증 서버 메타데이터 조회 | 성공 · DCR 등록 엔드포인트, PKCE S256 확인 |
| P3 | Codex | `codex mcp add tripo --url https://msapi.tripo3d.ai/mcp` | 등록 성공. 첫 OAuth 대기(300초)는 승인 없이 끝나 `Not logged in` |
| P4 | Codex | 사용자 승인 아래 `codex mcp login tripo` | 성공 · `Successfully logged in to MCP server 'tripo'`, 인증 상태 `OAuth` |
| P5 | Codex | 조회 도구 승인만 준 세션에서 `tripo_list_active_model_tasks`, `tripo_list_model_assets`, `tripo_list_model_tasks` | 성공 · 3건 `completed`. 진행 중 작업 0, 모델 0, 작업 0(개수만 확인) |
| P6 | Codex app-server | `mcpServerStatus/list`로 원시 도구 목록 | 성공 · 40개와 입력 스키마·주석 |
| N1 | Codex | 오버라이드 없이 새 세션에서 blender와 tripo 조회 도구를 함께 호출 | 성공 · 2건 `completed`. 저장된 설정만으로 동작 |

### 5-2. Blender 기능 (MCP 독립)

새 장면 `LR17_MCP_Test`와 컬렉션 `MCP_Test`에서만 작업했다. 파일은 저장 전 존재 여부를 검사해 덮어쓰지 않았다.

| ID | 도구 | 결과 |
|---|---|---|
| T01 | `execute_blender_code` | 성공 · Blender 5.3.1, 내장 Python 3.13.13, `online_access: true`, `background: false` |
| T02 | `get_blendfile_summary_path_info` | 성공 · 저장하지 않은 새 파일 |
| T03 | `get_objects_summary` | 성공 · 기본 장면 `Scene`의 Camera, Cube, Light |
| T04 | `execute_blender_code` | 성공 · 장면 `LR17_MCP_Test`, 컬렉션 `MCP_Test` 생성, 활성 장면 전환 |
| T05~T06 | `execute_blender_code` | 성공 · `MCP_TestCube` 생성, 위치 (1.2, 0, 0.25), 크기 0.5 |
| T07 | `execute_blender_code` | 성공 · `MAT_MCP_TestRed` 생성과 색상 적용 |
| T08 | `execute_blender_code` | 성공 · 농업용 나무 상자 `SM_FarmCrate`: 모서리 기둥 4, 가로 판재, 손잡이 틈이 있는 끝판, 바닥판 |
| T09 | `render_viewport_to_path`, `jump_to_view3d_object_by_name`, `get_screenshot_of_area_as_image` | 성공 · 1280×720 렌더와 뷰포트 캡처. 렌더 파일은 도구 설계상 Blender 임시 폴더에 저장되어 F1에서 복사했다. |
| T10 | `execute_blender_code` | 성공 · `blender-mcp-test.blend` 저장 |
| T11 | `execute_blender_code` | **실패 후 수정** · `use_selection=True`만 지정해 다른 장면에서 선택된 기본 Cube까지 내보냈다. |
| T12 | `execute_blender_code` | 첫 비교에서 불일치를 검출했다(`tris_match: false`). |
| F2~F4 | `execute_blender_code` | 성공 · 첫 파일을 증거로 이름 변경, `use_active_scene=True`로 다시 내보내고 새 장면에 재가져오기. 삼각형·치수·바닥 높이·재질 수 일치 |
| T13·F5 | `get_blendfile_summary_missing_files` | 성공 · 외부 파일 참조 0, 누락 0 |
| T14 | `get_object_detail_summary` | 성공 · 회전 0, 크기 1, 모디파이어 없음, 재질 2 |

**상자 측정값** (`SM_FarmCrate`, 최종 GLB 기준)

| 항목 | 값 |
|---|---|
| 오브젝트·메시 | 1개 오브젝트, 메시 1개, 프리미티브 2개(재질별) |
| 삼각형 | 252 (Blender 원본 정점 168, GLB 재가져오기 정점 504는 면별 법선·UV 분리 때문) |
| 재질 | 2 (`MAT_CrateWood`, `MAT_CrateWoodDark`), 텍스처·이미지 0 |
| 크기와 원점 | 0.60 × 0.40 × 0.32 m(Blender X·Y·Z), 원점 바닥 중앙. GLB Y-up 경계 x ±0.3, y 0~0.32, z ±0.2 |
| GLB | 19,832 B, 장면 1, 노드 1, 외부 URI 0, 확장 없음 |

### 5-3. Codex 자연어 작업

| ID | 지시 | MCP 호출 | 결과 |
|---|---|---|---|
| C2 | "Blender MCP를 이용해서 현재 장면의 모든 오브젝트와 재질을 분석해줘" + 조회 도구만 사용 | `get_objects_summary` 1, `get_object_detail_summary` 4, `get_blendfile_summary_datablocks` 1, `get_blendfile_summary_missing_files` 1 | 성공 · 오브젝트별 타입·치수·재질 표, 파일 재질 7개, 누락 0 |
| C3 | "박경작 스테이지에 사용할 나무 상자를 Blender에서 제작하고 게임용 GLB로 내보내줘" + 크기·면 수·경로 조건 | `execute_blender_code` 6(이번 실행만 승인), `node_repl` 1(저장소 스킬 문서 3개 읽기) | 성공 · `SM_OnionCrate_Codex`, 삼각형 924, 재질 1, 0.55 × 0.38 × 0.30 m, 바닥 원점, `codex-crate-v01.glb` 55,072 B. 재가져오기 비교 일치 |
| C4 | "제작한 모델을 Three.js 웹 게임에서 사용하기 적합한지 검사해줘" + 읽기 전용 | MCP 0, 셸 15(읽기 전용 샌드박스) | 성공 · 새 `asset-mcp` 스킬과 문서를 스스로 읽고 `glb_inspect.py`로 구조를 검사했다. 정적 소품으로 적합, 게임 카메라·충돌 형상은 미확인으로 분류. `check.mjs`는 샌드박스가 저장소 밖 Node 모듈 해석을 막아 실패했고, Codex는 해시가 같은 기존 검사 결과를 인용했다. |

### 5-4. 산출물 독립 검사 (파일)

| 검사 | blender-mcp-test.glb | codex-crate-v01.glb |
|---|---|---|
| `glb_inspect.py` 구조 | 장면 1, 노드 1, 삼각형 252, 재질 2, 외부 URI 0 | 장면 1, 노드 1, 삼각형 924, 재질 1, 외부 URI 0 |
| Khronos glTF Validator 2.0.0-dev.3.10 | 오류 0, 경고 0, 정보 2(텍스처 없는 UV) | 오류 0, 경고 0 |
| Three.js r187 `GLTFLoader.parse`(Node) | 메시 2, 삼각형 252, `MeshStandardMaterial` 2, 크기 0.6 × 0.32 × 0.4 | 메시 1, 삼각형 924, 크기 0.55 × 0.30 × 0.38 |

`@gltf-transform/cli` 4.5.1은 Node ≥ 20을 요구해 이 PC의 Node 18.20.1에서 실행되지 않았다. Node 24.24.0으로 올린 뒤 도구 폴더의 선택적 의존성(`sharp`)을 다시 설치했고, `blender-mcp-test.glb`의 `inspect`가 실행됐다(장면 `LR17_MCP_Test`, 경계 −0.3, 0, −0.2 ~ 0.3, 0.32, 0.2). 이 도구 폴더의 `npm audit`은 `glob` 경유 중간 등급 4건을 보고한다. 저장소 밖에서 자체 파일 처리에만 쓴다. 브라우저의 실제 게임 카메라에서는 확인하지 않았다. [M0 빈 앱](2026-12-16-m0-baseline.md)은 아직 외부 모델을 읽지 않는다.

## 6. 산출물 위치

`C:\Users\hsoh\LifeRoad17-Art\02\mcp-test\` · 저장소와 배포물에 포함하지 않는다.

| 파일 | 크기 | 비고 |
|---|---|---|
| blender-mcp-test.blend | 109,606 B | T10 저장본. 이후 Codex 장면 추가는 저장하지 않았다. |
| blender-mcp-test.glb | 19,832 B | 최종 상자 GLB |
| blender-mcp-test.png | 936,268 B | 1280 × 720 렌더 |
| blender-mcp-viewport.png | 365,053 B | 뷰포트 캡처(첫 실행 시작 화면이 함께 찍힘) |
| blender-mcp-test.attempt1-all-scenes.glb | 21,564 B | T11 실패 증거: 장면 2, 기본 Cube 포함 |
| codex-crate-v01.glb | 55,072 B | Codex 자연어 제작물 |
| codex-crate-v01.png | 572,424 B | 960 × 540 렌더 |

~~~text
dd53a24274c5a078b32dea5aef8036cd92e4392c36669ab48cddc0224a90498a  blender-mcp-test.blend
cc4c89b404b543ab7e9b272fa657612255b7a8c43d6ea701408c85cdbf2e845c  blender-mcp-test.glb
6278eaf82004916faf03143122c5a1ee3c4fda96d7f0f4d9cd78ea8d761b6e92  blender-mcp-test.png
7a48b17614b766e7ddc4307103804efee8bc72d4296561702ec7357264427143  blender-mcp-viewport.png
9d532bba34c3d52268751a048dcafaeb7de07fefb9246207059c1e443a7ea51e  blender-mcp-test.attempt1-all-scenes.glb
1ebb8096226a4e398df03e385b61c042e5885805864d33d0adff94058081a383  codex-crate-v01.glb
b85a516425520583e026b504c7061b480c533dfb69e271cfcb4182e29dbac4b0  codex-crate-v01.png
~~~

양파 자루 시험용 빈 폴더 `C:\Users\hsoh\LifeRoad17-Art\02\onion-sack\{concept,source,work,export,review}`를 만들었다.

## 7. 통합 제작 파이프라인 점검

| 단계 | 상태 | 근거 |
|---|---|---|
| ChatGPT 기준 이미지 생성·저장 | 미확인 | 승인된 이미지가 아직 없다. 저장 위치 `onion-sack\concept\onion-sack-v01.png` |
| Tripo 이미지 업로드 | 승인 대기 | 도구와 스키마 확인. 외부 업로드라 승인 전 실행하지 않음 |
| Image to 3D 생성 | 승인 대기 | 도구와 스키마 확인. 크레딧 사용 |
| 완료 확인 | 연결 성공 | 조회 도구 3종 호출 성공. 실제 생성 작업 추적은 미확인 |
| GLB 내보내기·다운로드 | 승인 대기 | 크레딧은 없으나 플랜별 다운로드 횟수가 차감된다. |
| Blender 가져오기·가공·게임용 GLB | 기능 검증 성공(로컬 모델 기준) | T04~F4, C3. Tripo 원본(고밀도, meshopt 압축 가능)으로는 미확인 |
| Three.js 적용 준비 | 일부 성공 | 검증기와 로더 파싱 성공, 브라우저 게임 카메라 미확인 |

첫 유료 시험의 승인 요청 내용은 [설정 안내 5절](../web/asset-mcp.md#5-양파-한-자루로-첫-제작-시험)에 적었다.

## 8. 발견한 문제와 해결

| 문제 | 원인 | 해결·대응 |
|---|---|---|
| GLB에 다른 장면의 기본 Cube가 포함됨 | glTF 내보내기 `use_active_scene` 기본값이 False라 모든 장면의 선택 오브젝트를 내보낸다. | `use_active_scene=True`와 `use_selection=True`를 함께 지정하고 재가져오기로 개수를 비교한다. |
| 렌더 PNG가 요청 경로에 없음 | `render_viewport_to_path`는 파일명만 받아 `bpy.app.tempdir\blender_mcp\`에 쓴다. Blender 종료 시 삭제된다. | `execute_blender_code`로 작업 폴더에 복사한다. |
| 두 번째 뷰포트 캡처가 이전 화면과 동일 | 테스트용 Blender 창이 최소화되어 다시 그려지지 않았다. `screen.screenshot_area`는 마지막 화면을 읽는다. | 화면 확인은 창을 보이게 둔 상태에서 하고, 검수 이미지는 렌더 도구로 만든다. 잘못된 캡처는 삭제했다. |
| 브리지가 시작되지 않을 수 있음 | 애드온은 Blender의 Online Access가 꺼져 있으면 시작하지 않는다(기본값 꺼짐). | Preferences → System → Online Access를 켠다. |
| 브라우저·curl로 `https://lab.blender.org/` 색인을 받을 수 없음 | 쿼리 없는 요청은 `www.blender.org/lab/`로 이동한다. | Blender의 확장 동기화는 정상 동작한다. |
| `gltf-transform` CLI 실행 실패 | 4.5.1은 Node ≥ 20 필요 | 당시에는 Khronos `gltf-validator`와 Three.js 로더로 대체 검사했다. Node 24로 올린 뒤 실행된다. |
| 기존 안내의 Tripo client ID `studio-codex` | Tripo가 2026-12-02 DCR 방식으로 변경했다(공식 저장소 INSTALL.md). | client ID 없이 URL만 등록한다. |
| 첫 Tripo OAuth 미완료 | `codex mcp add`의 콜백 대기 300초 안에 승인이 없었다. | 사용자가 준비된 시점에 `codex mcp login tripo`를 다시 실행해 성공했다. |
| 다른 Blender 창 | 07:31에 시작한 별도 Blender(애드온 설치 전, 브리지 없음)가 실행 중이었다. | 종료하거나 수정하지 않았다. Windows에서는 `SO_REUSEADDR` 때문에 두 Blender가 같은 포트를 열 수 있어 브리지 Blender는 하나만 둔다(공식 이슈 #63). |

## 9. 재시작과 재연결

- **Blender**: Blender 5.3을 실행하면 약 1초 뒤 브리지가 자동으로 시작된다. `Get-NetTCPConnection -LocalPort 9876 -State Listen`의 소유 프로세스가 작업할 Blender인지 확인한다. 작업 후 Preferences → Add-ons → MCP의 **Stop MCP Server**로 닫는다.
- **Codex**: `codex exec`는 실행마다 설정을 읽는다. TUI와 데스크톱 앱은 이미 열린 세션에 새 서버가 반영되지 않으므로 새 세션을 열거나 앱의 MCP 설정에서 Restart한다. 새 세션의 `/mcp`로 서버와 도구를 확인한다.
- **Tripo**: 액세스 토큰은 약 15분이며 `offline_access`로 갱신된다. 공식 안내상 연결은 30일 유효하고 사용할 때 연장된다. 인증이 풀리면 `codex mcp login tripo`를 실행한다. `codex mcp add`를 다시 실행하면 서버 설정 표가 교체되어 승인 설정이 사라지므로 다시 등록하지 않는다. 연결 해지는 `codex mcp logout tripo`와 Tripo 계정의 Authorized apps에서 한다.

## 10. 미확인 항목

- Tripo 유료 생성, 이미지 업로드, 내보내기·다운로드와 실제 크레딧 차감 · 승인 대기
- `prompt` 설정이 생성 도구를 실제로 막는지에 대한 거부 동작 시험(유료 도구를 호출해야 하므로 실행하지 않음)
- Tripo 원본 GLB의 Blender 가져오기(meshopt 압축 포함)와 고밀도 메시 최적화
- Codex TUI·데스크톱 앱의 `/mcp` 화면과 대화형 승인 창. 검증은 `codex exec`로만 했다.
- 제작한 GLB의 게임 카메라 검수. M0 빈 앱의 브라우저 렌더링과 하위 경로 빌드는 [M0 기록](2026-12-16-m0-baseline.md)에서 확인했다.
- 사용자의 Mac 환경. 기존 macOS 안내는 유지했으나 이번에 실행하지 않았다.
- ~~게임 앱 도구 체인의 Node 조건~~ · 사용자 승인 후 Node 24.24.0 LTS로 올리고 [결정 0001](../decisions/0001-web-app-toolchain.md)의 도구 체인을 설치했다.
- `render_thumbnail_to_path`(GUI에서 전체 해상도로 렌더되는 공식 이슈 #70이 있어 사용하지 않음)
