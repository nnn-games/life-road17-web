# AI 오케스트레이터로 Tripo와 Blender 연결하기

[02 MVP 개발 계획](../product/mvp-02.md) · [아트 제작 기준](../assets/production.md) · [에셋 기록 양식](../assets/_template.md) · [환경 검증 기록](../verification/mcp-environment.md)

2026-12-16 · Windows 10 작업 PC에서 설치하고 실제 호출로 검증한 절차다. macOS 명령은 같은 구성을 Mac에 적용할 때의 대응 명령이며 이번에는 실행하지 않았다. **두 서버를 같은 로컬 Codex에 등록한다.** AI가 Tripo에서 모델을 생성하고 결과 파일을 내려받아 Blender에서 가공한다. 게임과 GitHub Pages는 완성한 에셋만 사용한다.

~~~text
제작자 → 로컬 Codex 세션 (CLI·데스크톱 앱이 ~/.codex/config.toml 공유)
              ├─ Streamable HTTP + OAuth(DCR) → Tripo Studio MCP → 모델·작업 ID
              ├─ 로컬 파일 도구 → 승인한 이미지 업로드와 GLB 다운로드
              └─ stdio → Blender Lab MCP → 127.0.0.1:9876 → Blender 애드온
                                                           ↓
                                        작업본 .blend → 배포 후보 .glb
~~~

ChatGPT 이미지 생성 도구는 기준 이미지를 만드는 단계다. 승인된 이미지 한 장을 품목 작업 폴더에 저장해서 잇는다. 두 MCP를 연결해도 원격 서비스가 PC의 파일 경로를 직접 읽거나 결과를 Blender로 자동 전달하지 않는다.

## 1. 준비와 분리

| 항목 | Windows 작업 PC(검증 완료) | Mac(기존 안내, 미검증) |
|---|---|---|
| Blender | 5.3.1 · `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` | 5.3.0 · `/Applications/Blender.app` |
| uv | 0.11.8 · `C:\Users\hsoh\.local\bin\uv.exe` | 0.13.15 · `/opt/homebrew/bin/uv` |
| Codex CLI | 0.177.4 · `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe` | 0.177.3 |
| 도구 위치 | `C:\Users\hsoh\Tools\blender_mcp` | `$HOME/Tools/blender_mcp` |
| 작업 폴더 | `C:\Users\hsoh\LifeRoad17-Art\02\<품목>` | `$HOME/LifeRoad17-Art/02/<품목>` |

Blender Lab 애드온은 Blender 5.1 이상, 서버는 Python 3.10 이상을 요구한다. [Blender Lab 설치 안내](https://www.blender.org/lab/mcp-server/)와 [서버 소스](https://projects.blender.org/lab/blender_mcp)를 기준으로 한다. Windows에서는 PATH 1순위 `codex`가 위 codex.exe인지 `where.exe codex`로 확인한다. npm의 구버전 셔림이 뒤에 있을 수 있다.

**실행 권한 주의**. 애드온은 모델이 작성한 Python을 Blender 권한으로 실행한다. 공식 안내는 격리된 환경을 권장한다. 새 파일이나 새 장면에서 시작하고 다른 작업물을 열어 둔 세션에는 연결하지 않는다. 브리지는 `localhost`(IPv4 127.0.0.1)에만 열리며 포트를 외부에 공개하지 않는다. Windows에서는 `SO_REUSEADDR` 때문에 두 Blender가 같은 포트를 열 수 있으므로 **브리지를 연 Blender는 하나만 둔다**([이슈 #63](https://projects.blender.org/lab/blender_mcp/issues/63)).

작업 폴더는 저장소 바깥에 둔다. Windows PowerShell은 중괄호 확장이 없으므로 아래처럼 만든다.

~~~powershell
foreach ($d in 'concept','source','work','export','review') { New-Item -ItemType Directory -Force "$HOME\LifeRoad17-Art\02\onion-sack\$d" | Out-Null }
~~~

~~~sh
mkdir -p "$HOME/Tools" "$HOME/LifeRoad17-Art/02/onion-sack"/{concept,source,work,export,review}   # macOS
~~~

## 2. Blender Lab 로컬 MCP

### 2-1. Blender 쪽 애드온

공식 배포처는 Blender Lab 확장 저장소 `https://lab.blender.org/`이며 애드온 ID는 `mcp`다. 2026-12-16 기준 1.0.3이고 main 소스의 애드온 코드와 같다. 저장소로 설치하면 업데이트 알림을 받는다. Install from Disk로 설치한 사본은 업데이트를 받지 않는다.

- **화면에서 설치**: Lab 페이지의 Add-on 링크를 Blender 창으로 드래그한다. 첫 드래그로 저장소를 추가하고 두 번째로 애드온을 설치한다.
- **명령행 설치(Windows에서 검증)**: 아래 세 줄은 저장소 추가, 동기화 후 설치·활성화, Online Access 저장이다. 애드온은 **Online Access가 꺼져 있으면 브리지를 시작하지 않는다**(Blender 기본값은 꺼짐).

~~~powershell
$B = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
& $B --online-mode -c extension repo-add --name "Blender Lab" --url https://lab.blender.org/ blender_lab
& $B --online-mode -c extension install -s -e mcp
& $B -b --python-expr "import bpy; bpy.context.preferences.system.use_online_access=True; bpy.ops.wm.save_userpref()"
~~~

macOS에서는 `$B`를 `/Applications/Blender.app/Contents/MacOS/Blender`로 바꾼다. 설치된 모듈명은 `bl_ext.blender_lab.mcp`다. Preferences → Add-ons → **MCP**(Blender Lab)에서 Host `localhost`, Port `9876`, Auto Start를 확인한다. Auto Start가 켜져 있으면 Blender 실행 약 1초 뒤 브리지가 열린다. 끈 경우 **Start MCP Bridge Server**를 누르고 **Server is running**을 확인한다. 아래 명령으로 포트를 연 프로세스가 작업할 Blender인지 확인한다.

~~~powershell
Get-NetTCPConnection -LocalPort 9876 -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess
~~~

~~~sh
lsof -nP -iTCP:9876 -sTCP:LISTEN   # macOS
~~~

화면 없는 작업은 `blender --online-mode -b 파일.blend -c blender_mcp --port 9876`으로 브리지를 연다. 이때는 스크린샷과 뷰 이동 도구를 쓸 수 없다.

### 2-2. Codex가 실행할 서버

[Blender Lab의 stdio 설정](https://projects.blender.org/lab/blender_mcp/wiki/Setup)을 사용한다. 공식 저장소의 mcp 하위 폴더를 지정하고 검증한 커밋으로 고정한다. 커밋은 서버 원본을 고정하며 의존성 전체를 고정하지는 않는다. 처음 실행하면 uv가 `mcp\.venv`에 전용 Python 환경을 만들고 로컬 `uv.lock`을 남긴다.

~~~powershell
git clone https://projects.blender.org/lab/blender_mcp.git "$HOME\Tools\blender_mcp"
git -C "$HOME\Tools\blender_mcp" checkout --detach dbbf836ad4b1025f14a2b3b504c43903f39e0b04
uv --directory "$HOME\Tools\blender_mcp\mcp" run blender-mcp --help
codex mcp add blender -- "C:\Users\hsoh\.local\bin\uv.exe" --directory "C:\Users\hsoh\Tools\blender_mcp\mcp" run blender-mcp
~~~

~~~sh
codex mcp add blender -- "$(command -v uv)" --directory "$HOME/Tools/blender_mcp/mcp" run blender-mcp   # macOS
~~~

Windows에서는 확장자까지 쓴 절대 경로를 쓴다. 등록 후 `~/.codex/config.toml`의 해당 표에 시간 제한을 추가한다. uv 기동과 렌더가 기본값보다 길어질 수 있다.

~~~toml
[mcp_servers.blender]
command = 'C:\Users\hsoh\.local\bin\uv.exe'
args = ["--directory", 'C:\Users\hsoh\Tools\blender_mcp\mcp', "run", "blender-mcp"]
startup_timeout_sec = 60
tool_timeout_sec = 300
~~~

**같은 이름으로 `codex mcp add`를 다시 실행하지 않는다.** 표 전체가 교체되어 수동으로 넣은 키가 사라진다. stdio 프로세스는 Codex가 실행하므로 따로 띄워 두지 않는다. 포트를 바꾸려면 애드온 포트와 `[mcp_servers.blender.env]`의 `BLENDER_MCP_PORT`를 함께 바꾼다. 서버의 `--port` 옵션은 HTTP 전송용이며 애드온 포트와 별개다.

## 3. Tripo Studio 원격 MCP

[Tripo Studio 공식 안내](https://www.tripo3d.ai/product-doc/studio/mcp/mcp-guide)와 [공식 저장소 INSTALL.md](https://github.com/Tripo-Developer/Tripo-Studio-MCP/blob/main/INSTALL.md)를 따른다. Studio **개인** 계정의 OAuth와 크레딧을 쓰는 구성이다. 2026-12-02부터 **동적 클라이언트 등록(DCR)**을 쓰므로 API 키, client ID, 고정 콜백 포트가 필요 없다. 예전 `--oauth-client-id studio-codex` 등록이 남아 있으면 `codex mcp remove tripo` 후 다시 등록한다.

1. Studio의 Membership에서 플랜과 잔여 크레딧을 확인한다. MCP에는 잔액 조회 도구가 없다.
2. 등록하면 Codex가 바로 브라우저 인증을 시작하고 300초 동안 콜백을 기다린다. 사람이 브라우저 앞에 있을 때 실행한다.

~~~sh
codex mcp add tripo --url https://msapi.tripo3d.ai/mcp
~~~

3. 시간이 지났거나 브라우저가 열리지 않았으면 아래 명령을 실행한다. 브라우저에서 계정과 권한(View my assets, Download my files, Upload materials, Create or modify assets, View tasks, Cancel tasks)을 검토하고 승인한다. DCR 클라이언트는 처음 승인할 때 "isn't a verified third party" 경고와 `127.0.0.1` 콜백을 보여 준다. CLI에 성공 메시지가 나온 뒤 브라우저를 닫는다. 만료된 예전 인증 탭에서 승인하면 Codex가 토큰을 받지 못한다.

~~~sh
codex mcp login tripo
codex mcp list    # tripo 행의 Auth가 OAuth인지 확인
~~~

4. 크레딧 보호를 위해 모든 Tripo 도구에 사람 승인을 요구하고, 서버가 `readOnlyHint`로 표시한 조회 도구만 승인 없이 허용한다. 생성 작업의 진행 조회가 매번 승인 창을 띄우지 않게 하기 위해서다. 아래는 이 PC에 적용한 설정의 일부다. 전체 16개 목록은 [검증 기록 4절](../verification/mcp-environment.md#4-실제-사용-가능한-mcp-도구)에 있다.

~~~toml
[mcp_servers.tripo]
url = "https://msapi.tripo3d.ai/mcp"
default_tools_approval_mode = "prompt"

[mcp_servers.tripo.tools.tripo_get_model_task_progress]
approval_mode = "approve"
# tripo_get_*, tripo_list_* 조회 도구 16개를 같은 형식으로 둔다.
~~~

Windows에서 토큰은 Codex가 `~/.codex/secrets/mcp_oauth.age`에 암호화해 저장한다. 액세스 토큰은 약 15분이고 자동 갱신되며 연결은 30일간 유효하다. 해지는 `codex mcp logout tripo`와 Tripo 계정의 Authorized apps에서 한다.

### CLI 대신 설정 화면을 쓰는 경우

동일한 서버를 두 번 등록하지 않는다. GUI가 경로 변수를 확장하지 않으면 절대 경로를 넣는다.

| 이름 | 전송 | 설정 |
|---|---|---|
| blender | stdio | Windows: 실행 파일 `C:\Users\hsoh\.local\bin\uv.exe` · 인자 `--directory`, `C:\Users\hsoh\Tools\blender_mcp\mcp`, `run`, `blender-mcp`. macOS: `/opt/homebrew/bin/uv` · `/Users/nnnceo/Tools/blender_mcp/mcp` |
| tripo | Streamable HTTP | URL `https://msapi.tripo3d.ai/mcp` · OAuth 브라우저 로그인. client ID는 비워 둔다. |

### Gemini Antigravity

앱·IDE·CLI(`agy`)는 `~/.gemini/config/mcp_config.json`을 함께 쓴다. 2026-12-16 Windows PC에서 CLI 1.5.31로 아래와 같이 등록했다. 변경 전 파일은 같은 폴더의 `mcp_config.json.pre-mcp-20261216.bak`이다. 원격 서버 키는 `serverUrl`이고, Blender 항목에는 `timeoutSeconds: 300`을 직접 추가했다.

~~~powershell
agy mcp add blender C:\Users\hsoh\.local\bin\uv.exe --% --directory C:\Users\hsoh\Tools\blender_mcp\mcp run blender-mcp
agy mcp add tripo https://msapi.tripo3d.ai/mcp
agy mcp list
~~~

Tripo 인증은 Codex와 별개다. 터미널에서 `agy`를 열고 `/mcp`에서 `tripo`를 선택해 브라우저 로그인을 승인한다. `agy mcp list`의 `enabled`는 설정 상태이며 연결 성공을 뜻하지 않는다. 확인 결과: `blender` 도구 26개 로드 확인(도구 호출은 미확인), `tripo` 로그인 대기.

## 4. 생성 없이 연결부터 확인

새 Codex 세션에서 `/mcp`로 두 서버를 확인한 뒤 아래와 같이 지시한다. 등록 목록 확인과 실제 호출 성공을 구분한다.

> 이번에는 연결 점검만 한다. Blender의 get_blendfile_summary_path_info와 get_objects_summary로 현재 작업 파일명과 오브젝트 수만 알려 줘. Tripo의 tripo_list_active_model_tasks로 진행 중인 작업 수만 확인해 줘. 파일 수정, 코드 실행 도구, 이미지 업로드, 신규 생성, 내보내기와 작업 취소는 하지 마.

- **Blender 성공** · 실제로 열린 파일과 오브젝트 수가 일치한다. 빈 장면이어도 조회가 성공하면 된다.
- **Tripo 성공** · OAuth 오류 없이 목록 응답이 온다. 작업 0건도 정상이다.
- **호스트 성공** · 작업 폴더의 승인된 파일을 읽을 수 있고 결과를 저장할 위치가 있다.

스크립트로 증거를 남길 때는 비대화형 실행의 JSONL을 쓴다. `codex exec`는 승인 요청을 즉시 거부하므로 승인이 필요한 도구는 그 실행에서만 `-c mcp_servers.<서버>.tools.<도구>.approval_mode=approve`로 허용한다. 판정 기준은 `type=item.completed`, `item.type=mcp_tool_call`, `status=completed`, `error=null`이다. 결과 로그에는 개인 자산 정보가 들어갈 수 있으므로 개수만 요약하고 원본 로그는 지운다.

~~~sh
codex exec --json --ephemeral -s read-only -c mcp_optional_startup_grace_ms=0 "위 점검 지시" < /dev/null > probe.jsonl
~~~

Codex와 별개로 프로토콜을 확인할 때는 `C:\Users\hsoh\Tools\mcp-verify\mcp_stdio_client.py list`를 쓴다. Tripo의 원시 도구 목록은 같은 폴더의 `codex_mcp_inventory.py tripo`가 Codex에 저장된 인증으로 조회한다. 토큰은 Codex 밖으로 나오지 않는다.

## 5. 양파 한 자루로 첫 제작 시험

### 작업 지시서

| 필드 | 예시 |
|---|---|
| 에셋 ID와 용도 | s02-onion-sack · 7번 선별장과 양파 발송 후일담 |
| 기준 이미지 | concept/onion-sack-v01.png · ChatGPT에서 만든 단일 물체, 로고와 글자 없음, PNG·JPEG·WebP 20 MiB 미만 |
| 형태 | 손잡이 매듭과 양파 윤곽이 비스듬한 게임 카메라에서 보이도록 한다. 시험 높이 0.55m, 바닥 중앙 원점 |
| 원본과 납품 | source/tripo-v01.glb → work/onion-sack-v01.blend → export/s02-onion-sack-v01.glb |
| 허용 범위 | 승인된 이미지 1장, 모델 1개. 생성 비용 상한과 내보내기 허용 여부는 실제 승인값을 기록한다. 미승인 상태에서는 조회만 한다. |

### 승인 요청에 적을 항목

유료 생성 전에 아래 표를 채워 사용자에게 승인받는다. 크레딧은 공식 [credit-rules](https://github.com/Tripo-Developer/Tripo-Studio-MCP/blob/main/skills/tripo-studio-mcp/references/credit-rules.md)의 참고값이며 실제 청구는 Studio의 Usage History로 확인한다. MCP에서는 무료 체험과 무료 재시도가 없고 재시도는 새 작업으로 청구된다.

| 항목 | 기본안 | 플랜이 Basic인 경우 |
|---|---|---|
| 업로드 | `tripo_create_image_upload_grant` 후 HTTPS PUT으로 승인된 이미지 1장. 생성 크레딧 없음 | 같음 |
| 생성 | `tripo_image_to_model`: `family=hd`, `model_version=v3.5-20261108`, `texture=true`, `texture_quality=standard`(2K), `pbr=false`, `face_limit` 약 10,000 | `model_version=v2.5-20250123`, `face_limit` 20,000(v2.5 최솟값) |
| 예상 크레딧 | 모델 30 + 텍스처 10, 약 40 | 모델 15 + 텍스처 10, 약 25 |
| 내보내기 | `tripo_export_model`(`format=glb`, `texture_size=2048`) → `tripo_get_model_export`. 크레딧 없음, 플랜별 다운로드 횟수 차감 | Basic은 HD v2.5 모델만 월 15개까지 내보낼 수 있다. |
| 산출물 | 원본 GLB 1개, Blender 작업본, 게임용 GLB 1개, 검수 이미지 | 같음 |

HD v3.5의 기본 면 수 상한은 2,000,000이므로 `face_limit`를 생략하지 않는다.

### AI가 실행할 순서

1. **준비**. 기준 이미지와 외부 전송 허용 범위를 확인한다. 검토용 HTML·PDF, 인터뷰, 다른 파일은 보내지 않는다. 비용 범위가 불명확하면 생성 전에 위 표를 제시하고 멈춘다.
2. **이미지 전달**. `tripo_create_image_upload_grant`로 받은 주소에 지정된 헤더로 PUT한다. 응답의 업로드 주소와 헤더는 기록하지 않는다. PUT을 실행할 수 없는 호스트만 `tripo_upload_image`를 쓴다. 공개 이미지 호스팅에 임의로 올리지 않는다.
3. **생성**. `tripo_image_to_model`을 한 번 요청한다. 품목·버전에 대응하는 `idempotency_key`(예: `s02-onion-sack-v01`)를 쓴다. 작업 ID를 즉시 기록하고 `tripo_get_model_task_progress`와 `tripo_get_model_task`로 상태를 조회한다. 응답이 끊겼으면 `tripo_get_model_task_by_idempotency_key`로 찾고 새로 제출하지 않는다.
4. **원본 확보**. `tripo_get_model_asset`은 미리보기와 메타데이터만 준다. 모델 파일은 `tripo_export_model`을 실행하고 완료된 작업의 `export_id`로 `tripo_get_model_export`의 단기 다운로드 주소를 받는다. 주소가 만료되면 다시 조회한다. 주소·토큰은 기록하지 않는다. 원본을 source에 보존하고 크기와 해시를 기록한다. 내보낸 GLB는 피벗이 하단 중앙이며 `EXT_meshopt_compression`을 쓸 수 있다.
5. **가공**. Blender에서 새 장면을 만들고 그 장면에서만 작업한다. `get_objects_summary`로 다른 작업물이 없는지 확인한다. 필요하면 `get_python_api_docs`로 현재 버전의 가져오기·내보내기 인자를 확인한다. 가져온 모델을 전용 컬렉션으로 묶고 치수·바닥·축·법선·재질·텍스처를 정리한다. 고밀도 메시는 Decimate 등으로 게임 예산에 맞춘다. 다른 컬렉션을 지우지 않는다.
6. **검수와 반출**. `get_object_detail_summary`와 `get_blendfile_summary_missing_files`로 치수와 누락 파일을 점검한다. 렌더 도구는 지정한 경로의 파일명만 써서 Blender 임시 폴더에 저장하므로 review 폴더로 복사한다. 작업본을 새 이름으로 저장하고, 대상 메시만 선택해 `export_scene.gltf(export_format='GLB', use_selection=True, use_active_scene=True)`로 내보낸다. `use_active_scene`을 빼면 다른 장면에서 선택된 오브젝트까지 들어간다. 기존 파일은 덮어쓰지 않는다.
7. **게임 확인**. 새 장면에 다시 가져와 오브젝트 수, 삼각형, 재질, 크기, 바닥 높이를 원본과 비교한다. 파일은 glTF 검증기와 Three.js 로더로도 검사하고, 앱이 생기면 실제 게임 카메라에서 확인한다. 합격한 GLB만 앱에 넣고 [에셋 기록](../assets/_template.md)에 남긴다. 불합격이면 Blender 수정과 Tripo 재생성 중 무엇이 필요한지 분리한다.

### 제작 지시 예시

> 02의 s02-onion-sack 작업 지시서를 읽고 승인된 작업만 진행해 줘. 승인된 이미지 한 장으로 단일 모델을 만들어 원본을 보존해 줘. 중복 제출이나 추가 유료 후처리는 하지 마. Blender에 가져온 뒤 변경할 객체, 크기, 내보낼 경로를 먼저 확인하고 지정 폴더에만 새 버전으로 저장해 줘. 결과에는 작업 ID, 사용 크레딧 확인 여부, 높이, 삼각형 수, 재질 수, GLB 크기, 누락 파일, 게임 카메라 확인 여부를 적어 줘.

## 6. 실패 대응과 종료

| 증상 | 확인 순서 |
|---|---|
| Blender 도구가 없거나 프로세스가 종료됨 | uv 절대 경로, mcp 하위 폴더, 도움말 실행, `startup_timeout_sec`, Codex 프로필과 새 세션을 확인한다. |
| 도구는 있으나 조회 실패 | 애드온의 실행 표시, Online Access, 포트 점유 프로세스를 확인한다. 다른 Blender가 응답하면 작업을 중단하고 대상 파일을 다시 확인한다. |
| 스크린샷이 이전 화면과 같음 | Blender 창이 최소화되어 다시 그려지지 않은 상태다. 창을 보이게 두거나 렌더 도구를 쓴다. |
| 내보낸 GLB에 엉뚱한 오브젝트가 있음 | `use_active_scene=True`를 지정했는지, 재가져오기 개수가 원본과 같은지 확인한다. |
| Tripo 인증 실패 | `codex mcp list`의 Auth 열, 계정과 URL을 확인한다. 필요하면 `codex mcp logout tripo` 후 `codex mcp login tripo`를 실행한다. |
| Tripo 도구가 0개 | Windows에서 OAuth 후 도구 목록이 끊긴 사례가 있다([이슈 #57](https://github.com/Tripo-Developer/Tripo-Studio-MCP/issues/57)). VPN·프록시·백신의 HTTPS 검사를 확인한다. |
| 생성 결과가 안 보임 | 작업 ID로 조회하고 완료된 파일을 내려받는다. MCP 결과는 Studio 웹 자산 화면에 자동으로 보이지 않는다. |
| `codex exec`에서 도구 호출이 취소됨 | 비대화형 실행은 승인 요청을 거부한다. 해당 실행에서만 도구별 `approval_mode=approve`를 준다. |
| Blender에서 정상인데 게임은 회색 또는 너무 큼 | 모델 재생성 전에 텍스처 포함 여부, 축과 단위, meshopt·Draco 디코더, 배포 파일 경로를 점검한다. |

작업 후 Blender 애드온의 **Stop MCP Server**로 브리지를 닫는다. 연결을 폐기할 때만 Tripo 로그아웃 후 `codex mcp remove tripo`, `codex mcp remove blender`를 사용한다. 계정의 연결 권한도 Studio의 Authorized apps에서 확인한다. 사용자 설정·인증 정보·도구 설치 폴더는 게임 저장소와 배포물에서 분리한다.

## 확인 범위

2026-12-16 Windows 작업 PC에서 확인한 결과다. 테스트별 근거는 [환경 검증 기록](../verification/mcp-environment.md)에 있다.

| 범위 | 상태 |
|---|---|
| Blender 애드온·서버 설치, Codex 등록, 실제 도구 호출, 상자 제작·GLB 내보내기·재가져오기 | 기능 검증 성공 |
| Codex 자연어 지시로 장면 분석과 상자 제작·내보내기 | 기능 검증 성공 |
| Tripo 등록, OAuth, 도구 40개 조회, 무과금 목록 조회 | 연결 성공 |
| Tripo 이미지 업로드, 모델 생성, 내보내기와 통합 제작 | 승인 대기 |
| Mac 환경, Codex TUI·데스크톱 앱 화면, 브라우저 게임 카메라 | 미확인 |
