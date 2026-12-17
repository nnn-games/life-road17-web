// 일·쉼 놀이 모듈 진입점: 양파 고르기(work)와 원두막의 밤(rest).
// 판정은 놀이 모듈(DOM)이, 3D 반응은 무대가 그린다. 놀이는 성취율(0~1) 또는 건너뛰기만 돌려주고 보상은 규칙 모듈이 계산한다.
// 놀이 DOM은 host 요소 안에만 만들고 dispose에서 모두 지운다.
import type { MinigameFactory, MinigameOptions, MinigameSession, StageSoundSink, WindowAnchors, WindowFeedback } from '../app/contracts.ts';
import type { StoryData } from '../data/types.ts';
import { lrRng } from '../game/rng.ts';
import type { MinigameView, ViewEnv } from './shell.ts';
import { SortView } from './sort-view.ts';
import { StarsView } from './stars-view.ts';

export interface MinigameHost {
  /** 공개 에셋 기준 경로. 예: import.meta.env.BASE_URL + 'assets/' */
  readonly assetBase: string;
  /** 놀이 효과음(sfx.sort.*, sfx.star.*) 요청 통로 */
  readonly sound: StageSoundSink;
  /** 진행을 무대에 알린다(앱 진입점이 무대 windowFeedback에 잇는다). */
  feedback(feedback: WindowFeedback): void;
  /** 3D 무대 기준 위치. null 항목은 고정 배치로 대체한다. */
  getAnchors(): WindowAnchors;
  /**
   * 놀이 안 시작 카드(규칙 한 줄·조작 그림·‘시작’·‘건너뛰기’)를 보일지. 기본 true.
   * 화면(UI)이 같은 시작 카드를 이미 보였다면 false로 두어 바로 시작한다.
   */
  readonly startCard?: boolean;
  /** 항목 순서 난수 시드(개발 실험실·시험용). 없으면 매번 새로 정한다. 본편 난수와 무관하다. */
  readonly seed?: number;
}

/** 놀이 모듈 자체 난수의 시드. 본편 시드·호출 수를 건드리지 않는다. */
function freshSeed(): number {
  try {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0] ?? 0;
  } catch {
    return Math.floor(Math.random() * 0xffffffff) >>> 0;
  }
}

export function createMinigameFactory(host: MinigameHost): MinigameFactory {
  let count = 0;
  const env: ViewEnv = {
    assetBase: host.assetBase,
    sound: host.sound,
    feedback: (f) => host.feedback(f),
    getAnchors: () => host.getAnchors(),
    startCard: host.startCard ?? true,
  };
  const seedFor = (): number => (host.seed !== undefined ? (host.seed + count++) >>> 0 : freshSeed());
  const mount = (view: MinigameView): MinigameSession => {
    view.mount();
    return view.core;
  };
  const opts = (o: MinigameOptions): MinigameOptions => ({ easy: !!o.easy, reducedMotion: !!o.reducedMotion });
  return {
    startWork(el: HTMLElement, story: StoryData, o: MinigameOptions): MinigameSession {
      return mount(new SortView(el, env, story, opts(o), lrRng(seedFor())));
    },
    startRest(el: HTMLElement, story: StoryData, o: MinigameOptions): MinigameSession {
      return mount(new StarsView(el, env, story, opts(o)));
    },
  };
}
