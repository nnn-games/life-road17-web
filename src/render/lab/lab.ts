// 무대 실험실(lab.html, 개발 서버 전용). 실제 규칙(newRun·confirmChoice·buildRunView)으로 만든 보기를 무대에 넣어
// 사건 진입·미리보기·확정·창·결말과 환경·카메라를 한 화면에서 확인한다. 배포 빌드에는 들어가지 않는다(vite build 입력은 index.html뿐).
// 사용법은 docs/web/02-render.md '실험실' 절.
import { Timer } from 'three';
import type { ConfirmPresentation, StageEventView, StageSoundSink } from '../../app/contracts.ts';
import type { EndingKind } from '../../data/types.ts';
import { buildRunView, confirmChoice, deriveTraces, newRun } from '../../game/index.ts';
import type { EndingResult, RunState } from '../../game/types.ts';
import { createStageDirector, type RenderableStageDirector, type StageInsets } from '../index.ts';
import { CAMERA_PRESETS, type CameraPresetId, ENV_PRESETS, type EnvPresetId } from '../presets.ts';
import { createGameRenderer } from '../renderer.ts';
import { clampDelta, pixelRatioFor } from '../viewport.ts';

const SLOT_EVENTS: readonly (string | readonly string[])[] = ['plant', 'price', 'hands', ['frost', 'drought'], 'young', ['hail', 'blight'], 'sorting', 'harvest', 'solar', 'seed'];
const ALL_EVENTS = SLOT_EVENTS.flatMap((s) => (typeof s === 'string' ? [s] : [...s]));

const INSET_PRESETS: Readonly<Record<string, StageInsets>> = {
  none: { top: 0, right: 0, bottom: 0, left: 0 },
  // 게임 화면과 비슷한 여백: 넓은 화면은 오른쪽 글 패널, 좁은 화면은 아래 글 패널
  desktop: { top: 56, right: 400, bottom: 24, left: 0 },
  mobile: { top: 48, right: 0, bottom: 360, left: 0 },
};

interface LabState {
  run: RunState;
  eventId: string;
  view: StageEventView | null;
}

const params = new URLSearchParams(location.search);
const sounds: { id: string; t: number }[] = [];
const soundSink: StageSoundSink = {
  signal: (id) => {
    sounds.push({ id, t: performance.now() });
    if (sounds.length > 200) sounds.shift();
  },
  sceneAmbience: (id) => sounds.push({ id: `amb:${id}`, t: performance.now() }),
  sceneMusic: (id) => sounds.push({ id: `mus:${id}`, t: performance.now() }),
  sceneEffect: (id) => sounds.push({ id: `fx:${id}`, t: performance.now() }),
  clearScene: () => {},
};

function parseDelay(s: string | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of (s ?? '').split(',').filter(Boolean)) {
    const [id, ms] = part.split(':');
    if (id && ms && /^\d+$/.test(ms)) out[id] = Number(ms);
  }
  return out;
}

/** 사건 eventId까지 choices(앞 사건들의 A=0·B=1·C=2)로 진행한 판 */
function runTo(eventId: string, choices: readonly number[], seed: number): RunState {
  const slotIndex = SLOT_EVENTS.findIndex((s) => (typeof s === 'string' ? s === eventId : s.includes(eventId)));
  const forced = SLOT_EVENTS.filter((s) => typeof s !== 'string').map((s, i) => {
    const group = s as readonly string[];
    const at = SLOT_EVENTS.indexOf(s);
    return at === slotIndex ? eventId : (params.get('random')?.split(',')[i] ?? group[0]!);
  });
  let state = newRun(seed, { events: forced });
  for (let i = 0; i < Math.max(0, slotIndex); i++) {
    const r = confirmChoice(state, choices[i] ?? i % 3, { minigames: false });
    if (!r.ok) break;
    state = r.state;
    if (state.ending) break;
  }
  return state;
}

function eventViewOf(state: RunState, resumed: boolean): StageEventView | null {
  const rv = buildRunView(state);
  const ev = rv.event;
  if (!ev) return null;
  return {
    run: rv,
    previous: { eventId: null, window: null },
    resumed,
    eventId: ev.id,
    slot: ev.slot,
    scene: ev.scene,
    fx: ev.fx,
    mood: ev.mood,
    crisis: ev.crisis,
    random: ev.random,
    targets: ev.choices.map((c) => ({ targetId: c.targetId, index: c.index, label: c.label, changed: c.changed })),
    traces: rv.traces,
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}

function start(): void {
  const host = document.getElementById('stage')!;
  const canvas = document.createElement('canvas');
  host.append(canvas);
  const created = createGameRenderer(canvas);
  if (!created.ok) {
    host.textContent = `WebGL을 쓸 수 없습니다: ${created.reason}`;
    return;
  }
  const renderer = created.value;
  const stage: RenderableStageDirector = createStageDirector({
    renderer,
    canvas,
    assetBase: import.meta.env.BASE_URL + 'assets/',
    sound: soundSink,
    debug: { fail: (params.get('fail') ?? '').split(',').filter(Boolean), delay: parseDelay(params.get('delay')) },
  });

  let insetKey = params.get('insets') ?? 'none';
  let reduced = params.get('rm') === '1';
  let seed = Number(params.get('seed') ?? '7') >>> 0;
  let state: LabState | null = null;
  let pickLog: string[] = [];

  // ───── 표식(A·B·C): 게임 UI처럼 대상 위치에 둔다(확인용)
  const markers = el('div', { style: 'position:fixed;inset:0;pointer-events:none;z-index:5' });
  document.body.append(markers);
  const drawMarkers = () => {
    markers.replaceChildren();
    if (params.get('markers') === '0') return;
    for (const [i, t] of stage.getTargetScreenPositions().entries()) {
      const m = el(
        'div',
        {
          'data-choice': t.targetId,
          style: `position:absolute;left:${t.x - 18}px;top:${t.y - 18}px;width:36px;height:36px;border-radius:50%;` +
            `background:${t.visible ? '#fbf3e2' : '#d9a0a0'};border:2px solid #4a3428;color:#4a3428;font:600 16px/32px system-ui;text-align:center;box-shadow:0 1px 3px #0004`,
        },
        'ABC'[i] ?? '?',
      );
      markers.append(m);
    }
  };

  // ───── 조작판
  const panel = el('div', {
    id: 'lab-panel',
    style: 'position:fixed;left:8px;top:8px;z-index:10;background:#fbf3e2ee;border:1px solid #4a3428;border-radius:8px;padding:8px;max-width:250px;max-height:calc(100vh - 16px);overflow:auto;color:#2c201a',
  });
  const status = el('pre', { style: 'white-space:pre-wrap;font:11px/1.3 ui-monospace,monospace;margin:6px 0 0' });
  const evSel = el('select', { id: 'lab-event' }, ...ALL_EVENTS.map((id) => el('option', { value: id }, id)));
  evSel.value = params.get('event') ?? 'plant';
  const choicesIn = el('input', { id: 'lab-choices', value: params.get('choices') ?? '', placeholder: '앞 선택 예: 0,2,1', size: '10' });
  const envSel = el('select', { id: 'lab-env' }, el('option', { value: '' }, '(사건 기본)'), ...Object.keys(ENV_PRESETS).map((id) => el('option', { value: id }, id)));
  const camSel = el('select', { id: 'lab-cam' }, el('option', { value: '' }, '(사건 기본)'), ...Object.keys(CAMERA_PRESETS).map((id) => el('option', { value: id }, id)));
  const insetSel = el('select', { id: 'lab-insets' }, ...Object.keys(INSET_PRESETS).map((id) => el('option', { value: id }, id)));
  insetSel.value = insetKey;
  const rmBox = el('input', { type: 'checkbox', id: 'lab-rm' });
  rmBox.checked = reduced;
  const btn = (label: string, fn: () => void, id?: string) => {
    const b = el('button', { type: 'button', ...(id ? { id } : {}), style: 'margin:2px;font-size:12px' }, label);
    b.addEventListener('click', fn);
    return b;
  };

  const api = {
    stage,
    renderer,
    sounds,
    picks: () => pickLog,
    get state() {
      return state;
    },
    title: () => stage.showTitle(),
    intro: () => stage.showIntro(),
    /** 사건 진입. choices는 앞 사건들의 선택 */
    async go(eventId = evSel.value, choices: readonly number[] = parseChoices(), opts: { instant?: boolean; resumed?: boolean } = {}) {
      const run = runTo(eventId, choices, seed);
      const view = eventViewOf(run, !!opts.resumed);
      state = { run, eventId, view };
      if (!view) return;
      stage.setInteractive(false);
      await stage.setEvent(view, { instant: !!opts.instant || reduced || !!opts.resumed });
      stage.setInteractive(true);
    },
    preview(index: number | null) {
      const t = state?.view?.targets.find((x) => x.index === index);
      stage.previewChoice(t ? t.targetId : null);
    },
    async confirm(index: number) {
      if (!state?.view) return;
      const before = state.run;
      const r = confirmChoice(before, index, { minigames: false });
      if (!r.ok) return;
      const targetId = state.view.targets.find((x) => x.index === index)?.targetId ?? '';
      const tracesAdded = deriveTraces(r.state).filter((tr) => tr.n === r.outcome.n);
      const p: ConfirmPresentation = { targetId, outcome: r.outcome, tracesAdded, reducedMotion: reduced };
      stage.setInteractive(false);
      await stage.playConfirm(p);
      state = { ...state, run: r.state };
    },
    /** 다음 사건으로(확정 뒤) */
    async next() {
      if (!state) return;
      const view = eventViewOf(state.run, false);
      if (!view) return;
      state = { ...state, eventId: view.eventId, view: { ...view, previous: { eventId: state.eventId, window: null } } };
      await stage.setEvent(state.view!, { instant: reduced });
      stage.setInteractive(true);
    },
    window: (kind: 'work' | 'rest' | null) => stage.showWindow(kind === 'work' ? { kind: 'work', eventId: 'sorting' } : kind === 'rest' ? { kind: 'rest' } : null),
    async ending(kind: EndingKind = 'hope') {
      const run = state?.run ?? runTo('seed', [0, 0, 0, 0, 0, 0, 0, 0, 0], seed);
      const base = kind === 'secret' ? 'hope' : kind === 'hope' || kind === 'survive' ? kind : 'broken';
      const ending: EndingResult = {
        kind,
        base,
        step: run.step,
        stats: run.stats,
        limitHit: [],
        belowFloor: [],
        hopeGap: 0,
        epilogue: [],
        parcel: null,
      };
      await stage.showEnding(ending, deriveTraces(run), { instant: reduced });
    },
    skip: () => stage.skipStaging(),
    env(id: EnvPresetId | null, cam: CameraPresetId | null = null) {
      (stage as unknown as { setLook(e: EnvPresetId | null, c: CameraPresetId | null): void }).setLook(id, cam);
    },
    reduced(on: boolean) {
      reduced = on;
      rmBox.checked = on;
      stage.setReducedMotion(on);
    },
    insets(key: string) {
      insetKey = key in INSET_PRESETS ? key : 'none';
      insetSel.value = insetKey;
      stage.setInsets(INSET_PRESETS[insetKey]!);
    },
    hidePanel(hide = true) {
      panel.style.display = hide ? 'none' : '';
    },
    seed(n: number) {
      seed = n >>> 0;
    },
    debug: () => stage.getDebugState(),
    targets: () => stage.getTargetScreenPositions(),
    info: () => (stage as unknown as { info(): unknown }).info(),
    /** n프레임 동안 프레임 간격·렌더 시간을 잰다. */
    async perf(frames = 240) {
      const gaps: number[] = [];
      const renders: number[] = [];
      let last = performance.now();
      probe = (render) => {
        const now = performance.now();
        gaps.push(now - last);
        renders.push(render);
        last = now;
      };
      await new Promise<void>((resolve) => {
        const check = () => (gaps.length >= frames ? resolve() : requestAnimationFrame(check));
        requestAnimationFrame(check);
      });
      probe = null;
      const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] ?? 0;
      return { frames: gaps.length, intervalP50: q(gaps.slice(1), 0.5), intervalP95: q(gaps.slice(1), 0.95), renderP95: q(renders, 0.95), info: api.info() };
    },
  };
  const parseChoices = (): number[] =>
    choicesIn.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (/^[abcABC]$/.test(s) ? 'abc'.indexOf(s.toLowerCase()) : Number(s)))
      .filter((n) => n === 0 || n === 1 || n === 2);

  panel.append(
    el('strong', {}, '무대 실험실'),
    el('div', {}, '사건 ', evSel, ' 앞 선택 ', choicesIn),
    el('div', {}, btn('타이틀', api.title, 'lab-title'), btn('도입', api.intro, 'lab-intro'), btn('진입', () => void api.go(), 'lab-go'), btn('복원 진입', () => void api.go(evSel.value, parseChoices(), { resumed: true }), 'lab-resume'), btn('다음', () => void api.next(), 'lab-next')),
    el('div', {}, '미리보기 ', btn('A', () => api.preview(0), 'lab-pa'), btn('B', () => api.preview(1), 'lab-pb'), btn('C', () => api.preview(2), 'lab-pc'), btn('해제', () => api.preview(null), 'lab-px')),
    el('div', {}, '확정 ', btn('A', () => void api.confirm(0), 'lab-ca'), btn('B', () => void api.confirm(1), 'lab-cb'), btn('C', () => void api.confirm(2), 'lab-cc'), btn('건너뛰기', api.skip, 'lab-skip')),
    el('div', {}, '창 ', btn('일', () => api.window('work'), 'lab-work'), btn('쉼', () => api.window('rest'), 'lab-rest'), btn('닫기', () => api.window(null), 'lab-wclose')),
    el('div', {}, '결말 ', ...(['hope', 'survive', 'broken', 'secret'] as const).map((k) => btn(k, () => void api.ending(k), `lab-end-${k}`))),
    el('div', {}, '환경 ', envSel),
    el('div', {}, '카메라 ', camSel),
    el('div', {}, '여백 ', insetSel, ' ', el('label', {}, rmBox, '움직임 줄이기')),
    status,
  );
  document.body.append(panel);
  envSel.addEventListener('change', () => api.env((envSel.value || null) as EnvPresetId | null));
  camSel.addEventListener('change', () => api.env(null, (camSel.value || null) as CameraPresetId | null));
  insetSel.addEventListener('change', () => api.insets(insetSel.value));
  rmBox.addEventListener('change', () => api.reduced(rmBox.checked));
  stage.onPick((id) => {
    pickLog = [...pickLog.slice(-20), id];
    const t = state?.view?.targets.find((x) => x.targetId === id);
    if (t) api.preview(t.index);
  });
  stage.onHover(() => {});

  // ───── 크기·루프
  const resize = () => {
    renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio));
    stage.resize(host.clientWidth, host.clientHeight);
    stage.render();
  };
  new ResizeObserver(resize).observe(host);
  resize();
  stage.setReducedMotion(reduced);
  stage.setInsets(INSET_PRESETS[insetKey]!);
  let probe: ((renderMs: number) => void) | null = null;
  const timer = new Timer();
  timer.connect(document);
  let statusAt = 0;
  renderer.setAnimationLoop((t) => {
    timer.update(t);
    stage.update(clampDelta(timer.getDelta()));
    const r0 = performance.now();
    stage.render();
    probe?.(performance.now() - r0);
    if (t - statusAt > 250) {
      statusAt = t;
      drawMarkers();
      const d = stage.getDebugState();
      const info = api.info() as { calls: number; triangles: number };
      status.textContent = `${d.stage} · ${d.env} · ${d.camera}\nbusy ${d.busy} · ${d.event ?? '-'} · ${d.transition ?? ''}\ncalls ${info.calls} · tris ${info.triangles}\nfallbacks ${d.fallbacks.join(', ') || '-'}\ntraces ${d.traces.join(', ') || '-'}`;
    }
  });

  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__lab = api;
  void stage.load().then(() => {
    const auto = params.get('auto');
    if (auto === 'title') api.title();
    else if (auto === 'intro') api.intro();
    else if (auto === 'event') void api.go(evSel.value, parseChoices(), { instant: params.get('instant') === '1' });
  });
}

start();
