// 무대 모듈 진입점. 앱(src/app/start.ts)은 이 파일의 팩토리만 가져온다.
// 구현은 director.ts(StageDirectorImpl), 연출 모듈 작성법은 docs/web/02-render.md에 있다.
import type { WebGLRenderer } from 'three';
import type { StageDirector, StageSoundSink, WindowAnchors, WindowFeedback } from '../app/contracts.ts';
import { StageDirectorImpl } from './director.ts';
import type { AssetDebugOptions } from './loader.ts';

/** 앱이 만든 렌더러와 캔버스. 렌더러 수명은 앱이 소유한다. */
export interface StageHost {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  /** 공개 에셋 기준 경로. 예: import.meta.env.BASE_URL + 'assets/' */
  readonly assetBase: string;
  /** 연출 시간표의 소리 신호 통로(docs/scenes/02-staging.md 7절). 소리가 없어도 진행은 같다. */
  readonly sound: StageSoundSink;
  /** 개발 시험용: 에셋 실패·지연 흉내(lab.html). 배포 앱은 넘기지 않는다. */
  readonly debug?: AssetDebugOptions;
}

/** 시험·평가용 무대 상태(상태를 바꾸지 않는다). 앱은 개발 빌드에서만 노출한다. */
export interface StageDebugState {
  /** 현재 무대(main-farm, stage.market 등) */
  readonly stage: string;
  /** 현재 환경 프리셋(env.dusk 등) */
  readonly env: string;
  /** 현재 카메라 프리셋 */
  readonly camera: string;
  /** 진입·확정·결말 연출 중인지 */
  readonly busy: boolean;
  /** 로드에 성공한 에셋 ID */
  readonly loaded: readonly string[];
  /** 실패해 대체 도형으로 그린 에셋 ID */
  readonly fallbacks: readonly string[];
  /** 지금 무대에 그려진 흔적 ID */
  readonly traces: readonly string[];
  /** 현재 사건 ID */
  readonly event?: string | null;
  /** 진행 중 연출 종류(enter·confirm·ending·intro·window) */
  readonly phase?: string | null;
  /** 마지막 사건 진입의 전환(cut·season·revisit·stage-in·stage-out·stage-swap·continue·none) */
  readonly transition?: string;
  readonly preview?: string | null;
  readonly interactive?: boolean;
  readonly reducedMotion?: boolean;
  readonly contextLost?: boolean;
  /** 키트에서 온 주 무대 노드(나머지는 기본 도형) */
  readonly kitNodes?: readonly string[];
}

/** 화면 가장자리에서 UI가 덮는 영역(CSS px). 무대는 이 영역을 뺀 곳에 세 대상과 인물을 맞춘다. */
export interface StageInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** 선택 대상의 화면 위치(CSS px, 캔버스 왼쪽 위 기준). UI가 A·B·C 표식을 소품 위에 둘 때 쓴다. */
export interface TargetScreenPosition {
  readonly targetId: string;
  readonly x: number;
  readonly y: number;
  /** 대상 투영 경계 상자 크기(CSS px). 평가의 최소 변 측정(AR2·E7)에 쓴다. */
  readonly width: number;
  readonly height: number;
  /** 다른 물체·UI 여백에 가린 비율 추정(0~1) */
  readonly occluded: number;
  /** 화면 안에 있고 다른 물체에 완전히 가리지 않았는지 */
  readonly visible: boolean;
  /** 투영 경계 상자(CSS px, 캔버스 왼쪽 위 기준) */
  readonly rect?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

/** 앱 루프는 update(dt) 뒤 render()를 부른다. */
export interface RenderableStageDirector extends StageDirector {
  render(): void;
  /** UI 배치가 바뀔 때마다 앱이 호출한다. */
  setInsets(insets: StageInsets): void;
  /** 현재 사건의 대상 위치. 사건이 없으면 빈 배열 */
  getTargetScreenPositions(): readonly TargetScreenPosition[];
  getDebugState(): StageDebugState;
  /** 일·쉼 놀이의 진행을 3D 반응으로 그린다(showWindow로 연 창에서만). */
  windowFeedback(feedback: WindowFeedback): void;
  /** 놀이 DOM이 맞춰 그릴 기준 위치(뷰포트 CSS px) */
  getWindowAnchors(): WindowAnchors;
}

/**
 * 실제 무대 연출자. 생성 때 WebGL 자원을 만들고 load()에서 L0·L1 묶음을 받는다.
 * 모든 Promise는 reject하지 않고 dispose되면 곧 resolve한다.
 */
export function createStageDirector(host: StageHost): RenderableStageDirector {
  return new StageDirectorImpl(host);
}
