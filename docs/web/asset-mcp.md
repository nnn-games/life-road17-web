# AI 오케스트레이터로 Tripo와 Blender 연결하기

[02 MVP 개발 계획](../product/mvp-02.md) · [아트 제작 기준](../assets/production.md) · [에셋 기록 양식](../assets/_template.md)

2026-12-16 · macOS와 Codex CLI를 기준으로 작성한 설정 안내다. **두 서버를 같은 로컬 AI 클라이언트에 등록한다.** AI가 Tripo에서 모델을 생성하고 결과 파일을 내려받아 Blender에서 가공한다. 게임과 GitHub Pages는 완성한 에셋만 사용한다.

~~~text
제작자 → 로컬 Codex 세션
              ├─ Streamable HTTP + OAuth → Tripo Studio MCP → 모델·작업 ID
              ├─ 로컬 파일 도구 → 승인한 이미지 업로드와 GLB 다운로드
              └─ stdio → Blender Lab MCP → localhost:9876 → Blender 애드온
                                                           ↓
                                        작업본 .blend → 배포 후보 .glb
~~~

ChatGPT 이미지 생성 도구는 기준 이미지를 만드는 단계다. 같은 세션에서 이미지 생성이 가능하면 그 결과를 파일로 저장한다. 별도 ChatGPT에서 생성한 경우 승인된 이미지 한 장을 작업 폴더에 저장해서 잇는다. 두 MCP를 연결해도 원격 서비스가 Mac의 파일 경로를 직접 읽거나 결과를 Blender로 자동 전달하지 않는다.

## 1. 준비와 분리

이 Mac에서 확인한 버전은 Blender 5.3.0, uv 0.13.15, Codex CLI 0.177.3이다. Blender 실행 파일은 앱 번들에 있다. Blender Lab은 Blender 5.1 이상을 요구하며 확인한 서버 소스의 Python 조건은 3.10 이상이다. [Blender Lab 설치 안내](https://www.blender.org/lab/mcp-server/)와 [서버 소스](https://projects.blender.org/lab/blender_mcp)를 기준으로 한다.

**실행 권한 주의**. Blender Lab 애드온은 모델이 작성한 Python을 Blender 권한으로 실행할 수 있다. 민감한 자료에 접근할 수 없는 작업 전용 계정이나 격리된 환경에서 새 파일로 시작한다. 다른 작업물을 열어 둔 세션에는 연결하지 않는다. 브리지는 로컬에서만 열고 외부에 포트를 공개하지 않는다. [Blender Lab 보안 안내](https://www.blender.org/lab/mcp-server/)

아래 명령은 설정할 때 실행할 예시다. 게임 저장소 루트에서 도구 위치와 기존 등록 여부를 확인한다. 사용자 계정별 Codex 설정을 사용하므로 실제 제작에 쓰는 터미널과 프로필을 맞춘다.

~~~sh
git rev-parse --show-toplevel
command -v codex
codex --version
command -v uv
uv --version
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' /Applications/Blender.app/Contents/Info.plist
codex mcp list
~~~

이미 blender 또는 tripo가 있으면 먼저 해당 이름으로 `codex mcp get blender` 또는 `codex mcp get tripo`를 실행해 종류와 경로만 비교한다. 같은 이름의 다른 연결은 덮어쓰지 않는다. 아래 명령은 두 이름이 비어 있는 경우다. 출력에 민감한 정보가 있으면 채팅이나 저장소에 복사하지 않는다.

~~~sh
mkdir -p "$HOME/Tools" "$HOME/LifeRoad17-Art/02/onion-sack"/{concept,source,work,export,review}
~~~

작업 폴더는 저장소 바깥에 둔다. AI 클라이언트에서 작업 위치 접근이 제한되면 이 품목 폴더만 추가 작업 경로로 지정한다. Codex CLI의 경우 저장소 루트에서 `codex --add-dir "$HOME/LifeRoad17-Art/02/onion-sack"`로 새 세션을 시작하는 방식이다. 외부 업로드 권한은 별도로 관리한다.

## 2. Blender Lab 로컬 MCP

### 2-1. Blender 쪽 애드온

1. [Blender Lab MCP Server](https://www.blender.org/lab/mcp-server/)의 Add-on에서 설치 파일을 받는다. Blender의 Edit → Preferences → Add-ons에서 오른쪽 메뉴의 Install from Disk로 내려받은 파일을 선택한다. 공식 페이지에서 드래그 설치를 택하면 첫 드래그로 저장소를 추가하고 두 번째로 애드온을 설치한다.
2. Add-ons에서 이름 **MCP**, 제작자 **Blender Lab**을 확인하고 활성화한다. 설정을 펼쳐 Host는 localhost, Port는 9876으로 둔다. 자동 시작을 원하지 않으면 Auto Start를 끈다. 이미 실행 중이면 중복 시작하지 않는다.
3. 새 작업 파일을 연 뒤 **Start MCP Bridge Server**를 누른다. **Server is running** 표시를 확인한다. 터미널에서 아래 명령으로 같은 포트를 연 앱이 Blender인지 확인한다.

~~~sh
lsof -nP -iTCP:9876 -sTCP:LISTEN
~~~

### 2-2. Codex가 실행할 서버

[Blender Lab의 stdio 설정](https://projects.blender.org/lab/blender_mcp/wiki/Setup)을 사용한다. 같은 이름의 다른 패키지를 잘못 실행하지 않도록 공식 저장소의 mcp 하위 폴더를 지정한다. 아래는 빈 설치 경로에서 한 번만 실행한다. 확인한 커밋은 서버 원본을 고정하며 의존성 전체를 고정하지는 않는다.

~~~sh
git clone https://projects.blender.org/lab/blender_mcp.git "$HOME/Tools/blender_mcp"
git -C "$HOME/Tools/blender_mcp" checkout --detach dbbf836ad4b1025f14a2b3b504c43903f39e0b04
uv --directory "$HOME/Tools/blender_mcp/mcp" run blender-mcp --help
~~~

처음 실행하면 uv가 도구 전용 Python 환경과 의존성을 준비한다. 도움말에서 기본 전송 방식 stdio를 확인한 뒤 등록한다. 명령이 실패하면 다음 줄로 진행하기 전에 설치 경로와 Python 환경을 확인한다.

~~~sh
codex mcp add blender -- "$(command -v uv)" --directory "$HOME/Tools/blender_mcp/mcp" run blender-mcp
codex mcp get blender
~~~

별도로 stdio 프로세스를 계속 띄워 놓을 필요는 없다. Codex가 실행한다. 애드온이 실행 중인 Blender는 열어 둔다. 다른 앱과 포트가 겹치면 애드온 포트와 서버 프로세스의 BLENDER_MCP_PORT를 함께 변경한다. 예를 들어 최초 등록 시 `codex mcp add blender --env BLENDER_MCP_PORT=9877 -- "$(command -v uv)" --directory "$HOME/Tools/blender_mcp/mcp" run blender-mcp`를 사용한다. 서버의 HTTP용 --port 옵션은 애드온 연결 포트와 별개다.

## 3. Tripo Studio 원격 MCP

[Tripo Studio 공식 연결 안내](https://www.tripo3d.ai/product-doc/studio/mcp/mcp-guide)의 Codex 터미널 절차를 따른다. Studio 계정의 OAuth와 크레딧을 쓰는 구성이다. 개발자 API 키와 로컬 Tripo 애드온은 이 경로에 필요하지 않다.

1. 사용할 Studio 계정과 잔여 크레딧을 확인한다. Studio의 Tools → MCP에서 연결 안내와 사용 권한을 검토한다.
2. 아래 명령으로 공식 원격 서버를 등록한다. 등록 중 브라우저 인증까지 끝났으면 별도 로그인은 생략한다.

~~~sh
codex mcp add tripo --url https://msapi.tripo3d.ai/mcp
~~~

3. 아직 인증되지 않았으면 아래 명령으로 브라우저를 열고 올바른 계정의 접근 범위를 검토해 승인한다. 브라우저를 닫기 전에 CLI의 인증 완료를 확인한다.

~~~sh
codex mcp login tripo
codex mcp get tripo
codex mcp list
~~~

4. 새 Codex 세션에서 `/mcp`를 열고 두 서버와 도구를 확인한다. 다른 앱의 내장 세션은 별도 설정 저장소를 쓸 수 있다. 목록이 다르면 실제 사용할 호스트에 같은 URL과 로컬 실행 인자를 등록한다. 원격 전용 클라이언트에서는 Mac의 stdio 프로세스를 시작할 수 없으므로 로컬 제작 세션을 사용한다. [OpenAI MCP 연결 안내](https://developers.openai.com/codex/mcp/)

### CLI 대신 설정 화면을 쓰는 경우

동일한 서버를 두 번 등록하지 않는다. GUI가 경로 변수를 확장하지 않으면 절대 경로를 넣는다. 아래 경로는 현재 Mac 계정의 예시다.

| 이름 | 전송 | 설정 |
|---|---|---|
| blender | stdio | 실행 파일 `/opt/homebrew/bin/uv` · 인자 4개를 차례로 `--directory`, `/Users/nnnceo/Tools/blender_mcp/mcp`, `run`, `blender-mcp` |
| tripo | Streamable HTTP | URL `https://msapi.tripo3d.ai/mcp` · OAuth 브라우저 로그인. 클라이언트 ID를 요구하는 Codex용 설정은 공식 안내의 `studio-codex` 사용 |

## 4. 생성 없이 연결부터 확인

AI에게 아래와 같이 지시한다. 등록 목록 확인과 실제 호출 성공을 구분한다.

> 이번에는 연결 점검만 한다. Blender의 get_blendfile_summary_path_info와 get_objects_summary로 현재 작업 파일명과 오브젝트 수만 알려 줘. Tripo의 tripo_list_active_model_tasks로 진행 중인 작업 수만 확인해 줘. 파일 수정, 코드 실행 도구, 이미지 업로드, 신규 생성, 내보내기와 작업 취소는 하지 마.

- **Blender 성공** · 실제로 열린 파일과 오브젝트 수가 일치한다. 빈 장면이어도 조회가 성공하면 된다.
- **Tripo 성공** · OAuth 오류 없이 목록 응답이 온다. 작업 0건도 정상이다. 도구가 보이지 않으면 서버의 실제 도구 목록과 [Tripo 공식 도구표](https://www.tripo3d.ai/product-doc/studio/mcp/mcp-guide)를 먼저 맞춘다.
- **호스트 성공** · 작업 폴더의 승인된 파일을 읽을 수 있고 결과를 저장할 위치가 있다. 이 세 항목을 각각 기록한다.

## 5. 양파 한 자루로 첫 제작 시험

### 작업 지시서

| 필드 | 예시 |
|---|---|
| 에셋 ID와 용도 | s02-onion-sack · 7번 선별장과 양파 발송 후일담 |
| 기준 이미지 | concept/onion-sack-v01.png · ChatGPT에서 만든 단일 물체, 로고와 글자 없음 |
| 형태 | 손잡이 매듭과 양파 윤곽이 비스듬한 게임 카메라에서 보이도록 한다. 시험 높이 0.55m, 바닥 중앙 원점 |
| 원본과 납품 | source/tripo-v01.glb → work/onion-sack-v01.blend → export/s02-onion-sack-v01.glb |
| 허용 범위 | 승인된 이미지 1장, 모델 1개. 생성 비용 상한과 내보내기 허용 여부는 실제 승인값을 기록한다. 미승인 상태에서는 조회만 한다. |

### AI가 실행할 순서

1. **준비**. 기준 이미지와 외부 전송 허용 범위를 확인한다. 검토용 HTML·PDF, 인터뷰, 다른 파일은 보내지 않는다. 비용 범위가 불명확하면 생성 전에 필요한 작업과 비용을 제시한다. [Tripo의 비용 안내](https://www.tripo3d.ai/product-doc/studio/mcp/mcp-guide)에 따르면 단계별 작업과 재시도는 크레딧을 쓸 수 있다.
2. **이미지 전달**. 연결된 도구의 입력 스키마를 확인한다. 로컬 이미지는 tripo_create_image_upload_grant로 업로드 권한을 받아 응답이 지정한 방식으로 전송한다. 원격 입력에는 전송 결과의 이미지 참조를 사용한다. 공개 이미지 호스팅에 임의로 올리지 않는다.
3. **생성**. tripo_image_to_model을 한 번 요청한다. 가능하면 품목·버전에 대응하는 중복 방지 키를 쓴다. 작업 ID를 즉시 기록하고 tripo_get_model_task_progress와 tripo_get_model_task로 상태를 조회한다. 요청이 끊겼으면 기존 ID 또는 tripo_get_model_task_by_idempotency_key로 확인하고 중복 과금을 피한다.
4. **원본 확보**. 완료된 모델 ID로 tripo_get_model_asset을 조회한다. 원하는 GLB가 있으면 그 파일을 사용한다. 변환이 필요하면 허용된 비용 안에서 tripo_export_model을 호출하고 tripo_get_model_export로 확인한다. 임시 다운로드 주소가 만료되면 다시 조회한다. 주소·토큰은 기록에 넣지 않는다. 원본을 source에 보존하고 크기와 해시를 기록한다.
5. **가공**. Blender에서 새 작업본을 연다. get_objects_summary로 다른 작업물이 없는지 확인한다. get_python_api_docs로 현재 버전의 가져오기·내보내기 인자를 확인하고 execute_blender_code에 전달할 변경 범위를 검토한다. GLB를 가져와 전용 컬렉션으로 묶고 치수·바닥·축·법선·재질·텍스처를 정리한다. 묶음 전체의 비율을 유지한다. 다른 컬렉션을 지우지 않는다.
6. **검수와 반출**. get_object_detail_summary와 get_blendfile_summary_missing_files로 치수와 누락 파일을 점검한다. 카메라 각도에서 만든 검수 이미지를 review에 둔다. 작업본을 새 이름으로 저장하고 대상 메시만 선택해 GLB로 내보낸다. 원본, 검수용 조명·카메라, 불필요한 오브젝트를 제외한다.
7. **게임 확인**. 새 장면에 다시 가져와 크기와 접지, 재질을 확인한 뒤 Three.js 실제 로더와 게임 카메라에서도 검사한다. 합격한 GLB만 앱에 넣고 ID·사용 장면·원본 위치·작업 버전·사용량·검수 결과를 [에셋 기록](../assets/_template.md)에 남긴다. 불합격이면 Blender 수정과 Tripo 재생성 중 무엇이 필요한지 분리한다.

### 제작 지시 예시

> 02의 s02-onion-sack 작업 지시서를 읽고 승인된 작업만 진행해 줘. 승인된 이미지 한 장으로 단일 모델을 만들어 원본을 보존해 줘. 중복 제출이나 추가 유료 후처리는 하지 마. Blender에 가져온 뒤 변경할 객체, 크기, 내보낼 경로를 먼저 확인하고 지정 폴더에만 새 버전으로 저장해 줘. 결과에는 작업 ID, 사용 크레딧 확인 여부, 높이, 삼각형 수, 재질 수, GLB 크기, 누락 파일, 게임 카메라 확인 여부를 적어 줘.

## 6. 실패 대응과 종료

| 증상 | 확인 순서 |
|---|---|
| Blender 도구가 없거나 프로세스가 종료됨 | uv 절대 경로, mcp 하위 폴더, 도움말 실행, Codex 프로필과 새 세션을 확인한다. |
| 도구는 있으나 조회 실패 | 애드온의 실행 표시와 포트 점유 앱을 확인한다. 다른 Blender 인스턴스가 응답하면 작업을 중단하고 대상 파일을 다시 확인한다. |
| Tripo 인증 실패 | 계정과 URL을 확인한다. 필요한 경우 `codex mcp logout tripo` 후 다시 로그인한다. |
| 생성 결과가 안 보임 | 작업 ID로 조회하고 완료된 파일을 내려받는다. MCP 결과가 Studio 화면에 자동으로 보일 것이라고 가정하지 않는다. |
| Blender에서 정상인데 게임은 회색 또는 너무 큼 | 모델 재생성 전에 텍스처 포함 여부, 축과 단위, 압축 디코더, 배포 파일 경로를 점검한다. |

작업 후 Blender 애드온의 **Stop MCP Server**로 브리지를 닫는다. 연결을 폐기할 때만 Tripo 로그아웃 후 `codex mcp remove tripo`, `codex mcp remove blender`를 사용한다. 계정의 연결 권한도 Studio에서 확인한다. 사용자 설정·인증 정보·도구 설치 폴더는 게임 저장소와 배포물에서 분리한다.

## 확인 범위

설치 명령을 작성하기 위해 로컬 CLI 도움말, Blender 앱 버전, Blender Lab 공식 소스와 설치 위키, Tripo Studio 공식 가이드를 대조했다. 실제 애드온 설치, 계정 인증, MCP 호출, 모델 생성과 웹 로딩은 수행 전이다.
