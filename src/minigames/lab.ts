// 놀이 실험실(개발 서버 전용, 저장소 루트 minigame-lab.html). 배포 번들에 들어가지 않는다(index.html 진입점에서 가져오지 않음).
// 앱과 같은 층 구성(.lr-minigame-layer > .lr-minigame > .lr-minigame__host)에 가짜 무대·기준 위치·소리를 붙여 놀이를 띄운다.
// 브라우저 검증 스크립트는 window.__mgLab으로 소리·무대 알림·결과를 읽는다.
import '../styles.css';
import type { MinigameSession, SoundSignalOptions, WindowAnchors, WindowFeedback } from '../app/contracts.ts';
import { getStory } from '../data/index.ts';
import type { MinigameResult } from '../game/windows.ts';
import { createMinigameFactory } from './index.ts';

interface LabLog {
  readonly sounds: { id: string; opts?: SoundSignalOptions; t: number }[];
  readonly feedback: (WindowFeedback & { t: number })[];
  readonly results: MinigameResult[];
  readonly errors: string[];
  session: MinigameSession | null;
  disposed: boolean;
  /** window keydown·pointerdown 리스너 수, 대기 중인 requestAnimationFrame 수 */
  readonly listeners: { keydown: number; pointerdown: number; raf: number };
  anchors: WindowAnchors | null;
  /** 메뉴가 놀이를 덮은 상태 흉내(inert) */
  setInert(inert: boolean): void;
  /** 화면의 ‘놀이 건너뛰기’처럼 앱이 결과 없이 정리하는 경우 */
  disposeSession(): void;
  skip(): void;
}

declare global {
  interface Window {
    __mgLab?: LabLog;
  }
}

if (!import.meta.env.DEV) throw new Error('놀이 실험실은 개발 서버에서만 연다.');

// 정리 확인용: window에 붙은 keydown·pointerdown 리스너 수와 예약된 프레임 수를 센다.
const listenerCount = { keydown: 0, pointerdown: 0, raf: 0 };
{
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  window.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
    if (type === 'keydown' || type === 'pointerdown') listenerCount[type]++;
    add(type, fn, o);
  }) as typeof window.addEventListener;
  window.removeEventListener = ((type: string, fn: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => {
    if (type === 'keydown' || type === 'pointerdown') listenerCount[type]--;
    remove(type, fn, o);
  }) as typeof window.removeEventListener;
  const raf = window.requestAnimationFrame.bind(window);
  const caf = window.cancelAnimationFrame.bind(window);
  const pending = new Set<number>();
  window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    const id = raf((t) => {
      pending.delete(id);
      cb(t);
    });
    pending.add(id);
    listenerCount.raf = pending.size;
    return id;
  };
  window.cancelAnimationFrame = (id: number): void => {
    pending.delete(id);
    listenerCount.raf = pending.size;
    caf(id);
  };
  Object.defineProperty(listenerCount, 'rafNow', { get: () => pending.size, enumerable: true });
}

const q = new URLSearchParams(window.location.search);
const game = q.get('game') === 'rest' ? 'rest' : 'work';
const easy = q.get('easy') === '1';
const reducedMotion = q.get('rm') === '1';
const withStage = q.get('stage') !== '0';
const seed = Number.parseInt(q.get('seed') ?? '7', 10);
const startCard = q.get('card') !== '0';
const topInset = Number.parseInt(q.get('top') ?? '56', 10);
const textSize = q.get('text');
if (textSize === 'l' || textSize === 'xl') document.documentElement.dataset.lrTextSize = textSize;

const assetBase = `${import.meta.env.BASE_URL}assets/`;
const root = document.getElementById('app') as HTMLElement;
root.classList.add('lr-app');
root.style.setProperty('--lr-inset-top', `${topInset}px`);
root.style.setProperty('--lr-paper-img', `url("${assetBase}images/ui/ui.paper-panel.webp")`);

// ───── 가짜 무대(3D 대신 그림). 앱의 .lr-stage 자리
const stage = document.createElement('div');
stage.className = 'lab-stage';
const style = document.createElement('style');
style.textContent = `
.lab-stage{position:absolute;inset:0;overflow:hidden;background:#2a1f16}
.lab-stage--work{background:linear-gradient(180deg,#5a4634 0%,#6e5640 55%,#4a3a2b 56%,#3b2e22 100%)}
.lab-stage--rest{background:#0d0f18 url("${assetBase}images/sky/sky.hut-night.webp") center 35%/cover no-repeat}
.lab-stage--plain{background:radial-gradient(ellipse at 50% 30%,#3a2c22,#1d1610 70%)}
.lab-prop{position:absolute;transform:translate(-50%,-50%);box-shadow:0 10px 20px rgb(0 0 0/.4)}
.lab-table{width:46%;height:16%;background:#7c5a35;border:4px solid #3e2a1b;border-radius:10px}
.lab-sack{width:9%;aspect-ratio:.85;background:#c99a5c;border:4px solid #4a3220;border-radius:38% 38% 46% 46%/22% 22% 64% 64%}
.lab-crate{width:10%;aspect-ratio:1.5;background:repeating-linear-gradient(180deg,#a9773f 0 22%,#6e4a26 22% 26%);border:4px solid #4a3220;border-radius:4px}
.lab-hut{position:absolute;left:50%;bottom:0;width:34%;height:30%;transform:translateX(-50%);background:#0a0c14;clip-path:polygon(0 30%,50% 0,100% 30%,92% 30%,92% 100%,8% 100%,8% 30%)}
.lab-hud{position:absolute;left:0;right:0;top:0;z-index:5;display:flex;align-items:center;padding:0 1rem;background:rgb(62 42 27/.92);color:#f8efdd;font-weight:700}
.lab-result{position:absolute;left:.5rem;bottom:.5rem;z-index:9;max-width:60%;padding:.4rem .7rem;border-radius:.5rem;background:#fffaf0;color:#2d2219;font:14px/1.4 monospace}
`;
document.head.append(style);

const props: Record<string, HTMLElement> = {};
if (!withStage) stage.classList.add('lab-stage--plain');
else if (game === 'work') {
  stage.classList.add('lab-stage--work');
  const add = (cls: string, x: number, y: number) => {
    const n = document.createElement('div');
    n.className = `lab-prop ${cls}`;
    n.style.left = `${x}%`;
    n.style.top = `${y}%`;
    stage.append(n);
    return n;
  };
  props.table = add('lab-table', 50, 48);
  props.sack = add('lab-sack', 25, 76);
  props.crate = add('lab-crate', 75, 77);
} else {
  stage.classList.add('lab-stage--rest');
  const hut = document.createElement('div');
  hut.className = 'lab-hut';
  stage.append(hut);
}

const hud = document.createElement('div');
hud.className = 'lab-hud';
hud.style.height = `${topInset}px`;
hud.textContent = '상단 막대 자리(가짜)';
hud.hidden = topInset <= 0;

// 앱과 같은 놀이 층
const layer = document.createElement('div');
layer.className = 'lr-minigame-layer';
const region = document.createElement('div');
region.className = 'lr-minigame';
const host = document.createElement('div');
host.className = 'lr-minigame__host';
host.tabIndex = -1;
const uiSkip = document.createElement('button');
uiSkip.type = 'button';
uiSkip.className = 'lr-btn lr-btn--quiet lr-minigame__skip';
uiSkip.textContent = '놀이 건너뛰기';
uiSkip.dataset.lab = 'ui-skip';
region.append(host, uiSkip);
layer.append(region);
root.append(stage, layer, hud);

const center = (n: HTMLElement | undefined) => {
  if (!n) return null;
  const r = n.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const getAnchors = (): WindowAnchors => {
  if (!withStage) return { sack: null, crate: null, table: null, sky: null };
  if (game === 'work') {
    const s = center(props.sack);
    const sack = s ? { x: s.x, y: s.y - 10 } : null;
    return { sack, crate: center(props.crate), table: center(props.table), sky: null };
  }
  const r = stage.getBoundingClientRect();
  const top = r.top + topInset;
  return { sack: null, crate: null, table: null, sky: { x: r.left + r.width * 0.06, y: top, width: r.width * 0.88, height: (r.height - topInset) * 0.62 } };
};

const t0 = performance.now();
const log: LabLog = {
  sounds: [],
  feedback: [],
  results: [],
  errors: [],
  session: null,
  disposed: false,
  listeners: listenerCount,
  anchors: null,
  setInert(inert) {
    layer.inert = inert;
  },
  disposeSession() {
    log.session?.dispose();
    log.disposed = true;
  },
  skip() {
    log.session?.skip();
  },
};
window.__mgLab = log;
window.addEventListener('error', (e) => log.errors.push(String(e.message)));

const factory = createMinigameFactory({
  assetBase,
  seed,
  startCard,
  sound: {
    signal: (id, opts) => log.sounds.push({ id, opts, t: performance.now() - t0 }),
    sceneAmbience: () => {},
    sceneMusic: () => {},
    sceneEffect: () => {},
    clearScene: () => {},
  },
  feedback: (f) => log.feedback.push({ ...f, t: performance.now() - t0 }),
  getAnchors: () => (log.anchors = getAnchors()),
});

const story = getStory(2);
(log as { baseline?: { keydown: number; pointerdown: number } }).baseline = { keydown: listenerCount.keydown, pointerdown: listenerCount.pointerdown };
const session = game === 'work' ? factory.startWork(host, story, { easy, reducedMotion }) : factory.startRest(host, story, { easy, reducedMotion });
log.session = session;
session.onFinish((r) => {
  log.results.push(r);
  const out = document.createElement('p');
  out.className = 'lab-result';
  out.dataset.lab = 'result';
  out.textContent = `결과: ${JSON.stringify(r)}`;
  root.append(out);
  // 앱처럼 다음 프레임쯤 놀이를 정리한다.
  window.setTimeout(() => log.disposeSession(), 50);
});
uiSkip.addEventListener('click', () => {
  // 화면의 ‘놀이 건너뛰기’: 앱이 바로 work/finish(skipped)로 끝내고 놀이를 정리한다.
  log.results.push({ skipped: true });
  log.disposeSession();
});
