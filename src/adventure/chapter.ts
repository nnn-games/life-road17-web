// 1장 「모종 심는 가을」 진행 제어. 3D 무대(world.ts)와 글자 층(ui.ts)을 진행 규칙(progress.ts)에 잇는다.
// - 무엇을 할 수 있는지는 progress.ts가, 네 자원의 판정은 규칙 모듈(confirmChoice)이, 저장은 SaveStore가 맡는다.
// - 처음 밭에 손을 대는 순간(확정) confirmChoice를 부르고 저장한다. 그 뒤로는 이정표마다 진행을 저장한다.
// - 이 파일은 연출 순서와 입력만 다룬다. 대사는 script.ts에 있다.
import { Group, Mesh, MeshBasicMaterial, type Object3D, OctahedronGeometry, Vector3 } from 'three';
import type { AudioDirector } from '../app/contracts.ts';
import type { ChoiceIndex } from '../data/types.ts';
import { hintFor } from '../game/hints.ts';
import { confirmChoice, newRun } from '../game/rules.ts';
import type { ChoiceView, RunState } from '../game/types.ts';
import { SHED_LAMP_AT } from '../render/farm.ts';
import { PartsBuilder } from '../render/geom.ts';
import { barleyShape, rowZ } from '../render/onions.ts';
import { ease, lerp, type Run } from '../render/timeline.ts';
import { type ChapterRecord, finishChapter, withCurrent } from '../save/chapter.ts';
import type { Settings, SettingsPatch } from '../save/settings.ts';
import type { SaveStore } from '../save/store.ts';
import { hintChip } from '../ui/format.ts';
import { NpcActor } from './actor.ts';
import { openHelp, openLog, openReality, openSettings } from './panels.ts';
import * as P from './progress.ts';
import { CHOICE, DRAFT, hopeLine, LABELS, type Line, NAMES, neighborTalk, NEXT_NOTE, RULES, START, STORY, UI } from './script.ts';
import { type AdventureUi, button, h, statTable } from './ui.ts';
import { createWorld, type Point, type World } from './world.ts';

export interface ChapterHost {
  readonly canvas: HTMLCanvasElement;
  readonly ui: AdventureUi;
  readonly sound: AudioDirector;
  readonly store: SaveStore;
  readonly touch: boolean;
  settings(): Settings;
  reduced(): boolean;
  change(patch: SettingsPatch): void;
  toggleSound(): void;
  toTitle(): void;
}

export interface StartOptions {
  readonly seed: number;
  /** 이어 하기면 저장해 둔 진행 */
  readonly resume: P.ChapterState | null;
  /** 다시 하기: 별·도입·장부 안내를 줄인다. */
  readonly brief: boolean;
}

export interface Chapter {
  readonly world: World;
  start(o: StartOptions): void;
  halt(): Promise<void>;
  setReduced(on: boolean): void;
}

const ASSETS = [
  'sky.dusk', 'kit-farm', 'kit-farm-deco', 'kit-onion-plants', 'kit-villagers', 'ch.park', 'ch.postman', 'bld.shed', 'prop.fertilizer', 'prop.compost', 'npc.neighbor',
  'tex.soil', 'tex.kit-paint', 'tex.paper',
];

type Carry = P.Item | 'fork';
interface Thing {
  readonly id: string;
  readonly at: () => Vector3;
  readonly label: () => string;
  readonly on: () => boolean;
  readonly act: () => Promise<void>;
  /** 꾹 누를 시간(초). 쉬운 조작이면 0 */
  readonly hold: () => number;
  /** 길 안내 표식을 띄우는지 */
  readonly goal: () => boolean;
  /** 눌러 걸어가 도착했을 때 저절로 해도 되는지(내려놓기처럼 되돌리는 일은 단추로만) */
  readonly auto?: () => boolean;
  readonly radius?: number;
  readonly markY: number;
}

const v = (x: number, z: number, y = 0) => new Vector3(x, y, z);
const HOLD_AT: Readonly<Record<Carry, readonly [number, number, number]>> = {
  fertilizer: [-0.17, 1.4, -0.06],
  compost: [0, 1.02, -0.2],
  fork: [0.32, 0.95, 0.16],
  barley: [0.3, 0.72, 0.2],
  tray: [0, 0.85, 0.36],
};
const TAKE_AT: Readonly<Record<P.Way, Vector3>> = { fertilizer: v(-4.4, -0.65), compost: v(1.1, -1.9), barley: v(2.9, 0.15) };
const spotZ = (rows: readonly number[]) => rowZ(rows[0]!) + (rows.length > 1 ? 0.25 : 0);
const TEND_X: Readonly<Record<P.Way, readonly number[]>> = { fertilizer: [-1.7, 0.2, -1.2, 1.2], compost: [-1.7, 0.2, -1.2, 1.2], barley: [-1.2, 0.4, -0.6] };
const TEND_AT: Readonly<Record<P.Way, readonly Vector3[]>> = {
  fertilizer: P.TEND_ROWS.fertilizer.map((rows, i) => v(TEND_X.fertilizer[i]!, spotZ(rows))),
  compost: P.TEND_ROWS.compost.map((rows, i) => v(TEND_X.compost[i]!, spotZ(rows))),
  barley: P.TEND_ROWS.barley.map((rows, i) => v(TEND_X.barley[i]!, spotZ(rows))),
};
const PLANT_AT: Readonly<Record<P.Way, readonly Vector3[]>> = {
  fertilizer: P.PLANT_ROWS.fertilizer.map((rows, i) => v(i ? 1 : -0.8, rowZ(rows[0]!) + 0.5)),
  compost: P.PLANT_ROWS.compost.map((rows, i) => v(i ? 1 : -0.8, rowZ(rows[0]!) + 0.5)),
  barley: P.PLANT_ROWS.barley.map((rows, i) => v(i ? 1 : -0.8, rowZ(rows[0]!) + 0.5)),
};
const TEND_HOLD: Readonly<Record<P.Way, number>> = { fertilizer: 0.6, compost: 1.2, barley: 1.0 };
const MIX_HOLD = 1.8;
const PLANT_HOLD = 1.0;
/** 퇴비 더미: 처음 → 섞은 뒤 → 네 자리를 낸 뒤(1.0 = 다음 사건 흔적 compostScaleOfSlot(2)) */
const HEAP_START = 0.8;
const HEAP_MIXED = 1.25;
const HEAP_STEP = (HEAP_MIXED - 1) / P.TEND_ROWS.compost.length;
const NEIGHBOR_AT = v(3.2, -1.85);
const POSTMAN_STOP = v(2.2, 3.62);
const LEDGER_AT = v(-3.3, -1.15);

const MOVE: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const ACT = ['KeyE', 'Space', 'Enter', 'NumpadEnter'];

export async function createChapter(host: ChapterHost, onProgress: (k: number) => void): Promise<Chapter> {
  const { ui, sound, store } = host;
  const world = createWorld(host.canvas, sound);
  const { farm, park, loader, assets, env } = world;

  // ── 불러오기와 무대 꾸미기 ──────────────────────────
  let loaded = 0;
  await Promise.all(ASSETS.map((id) => loader.preload([id]).finally(() => onProgress(++loaded / ASSETS.length))));
  world.materials.setKitPaint(loader.getTexture('tex.kit-paint'));
  assets.reindex();
  farm.build(loader.getTexture('tex.soil'), null, loader.getTexture('tex.paper'));
  park.build();
  const fertilizer = assets.instance('prop.fertilizer');
  fertilizer.position.set(-4.7, 0, -1.25);
  fertilizer.rotation.y = 0.3;
  // 1번 흔적(traces/plant.ts)과 같은 자리: 창고 앞 (−4.6, −1.2), 18°
  const emptySacks = assets.instance('trace.fertilizer-empty-sacks');
  emptySacks.position.set(-4.6, 0, -1.2);
  emptySacks.rotation.y = (18 * Math.PI) / 180;
  const heap = assets.instance('prop.compost');
  heap.position.set(1.2, 0, -2.6);
  heap.rotation.y = (-10 * Math.PI) / 180;
  // 섞을 볏짚 단과 깻묵 자루
  const mixings = (() => {
    const b = new PartsBuilder();
    b.box([0.72, 0.36, 0.46], [0, 0.18, 0], '#cdaa58', { round: 0.05 });
    b.box([0.66, 0.04, 0.47], [0, 0.25, 0], '#a7843c');
    b.box([0.44, 0.3, 0.3], [0.62, 0.15, 0.12], '#7a5a3c', { round: 0.09 });
    const m = new Mesh(b.build(), world.materials.kit);
    m.castShadow = true;
    m.position.set(0.15, 0, -2.85);
    m.rotation.y = 0.2;
    return m;
  })();
  const basket = assets.instance('prop.barley-basket');
  basket.position.set(3.35, 0, 0.05);
  const neighbor = new NpcActor(loader, 'npc.neighbor', () => assets.instance('npc.neighbor-1'));
  const postman = assets.instance('ch.postman');
  const markers = new Group();
  world.scene.add(fertilizer, emptySacks, heap, mixings, basket, neighbor.root, postman, markers);
  const fork = world.makeLoad('fork');
  // 퇴비 더미 모형에 쇠스랑이 꽂혀 있어, 손에 든 쇠스랑은 들 때만 보인다.
  const forkRest = () => fork.removeFromParent();
  env.set('env.dusk');
  env.setLamp(new Vector3(...SHED_LAMP_AT));

  // ── 진행 상태 ───────────────────────────────────────
  let s: P.ChapterState = P.INITIAL;
  let game: RunState = newRun(1);
  let seed = 1;
  let before: readonly number[] = START;
  let record: ChapterRecord = store.loadChapter().record;
  let playing = false;
  let busy = false;
  let carried: Object3D | null = null;
  let activeRun: Run | null = null;
  let saveWarned = false;
  const picked = new Set<P.Way>();
  let star: { x: number; y: number; b: number } | null = null;

  const easy = () => host.settings().minigames !== 'normal';
  const reduced = () => host.reduced();
  const choiceIndex = (w: P.Way) => P.WAY_INDEX[w] as ChoiceIndex;

  // ── 말 ──────────────────────────────────────────────
  const tmp = new Vector3();
  const over = (o: Object3D | (() => Vector3), hgt: number) => (): Point => {
    const p = typeof o === 'function' ? o() : o.position;
    return world.project(tmp.set(p.x, p.y + hgt, p.z));
  };
  const parkHead = over(park.root, 1.85);
  const think = (text: string) => ui.say('think', NAMES.park, text, parkHead);
  const say = (text: string) => ui.say('talk', NAMES.park, text, parkHead);
  const neighborSays = (text: string) => {
    neighbor.play('talk', 0.25);
    return ui.say('talk', NAMES.neighbor, text, over(neighbor.root, 1.72));
  };
  const postmanSays = (text: string) => ui.say('talk', NAMES.postman, text, over(postman, 1.75));
  const narrate = (text: string) => ui.say('narrate', null, text, null);
  async function lines(ls: readonly Line[]): Promise<void> {
    for (const [who, text] of ls) await (who === 'neighbor' ? neighborSays(text) : who === 'park' ? say(text) : think(text));
  }

  /** 연출 묶음. 시작하면 화면 위아래 띠가 내려오고, Esc·건너뛰기로 끝 상태까지 바로 간다. */
  async function scene(fn: (run: Run) => Promise<void>): Promise<void> {
    const run = world.timeline.begin('scene');
    activeRun = run;
    ui.cine(true);
    ui.setSkippable(skipScene);
    try {
      await fn(run);
    } finally {
      ui.skipping = false;
      ui.setSkippable(null);
      run.finish();
      if (activeRun === run) activeRun = null;
      ui.cine(false);
      world.free();
    }
  }
  function skipScene(): void {
    if (!activeRun) return;
    ui.skipping = true;
    activeRun.skip();
    ui.hush();
  }
  /** 연출 묶음 밖의 짧은 기다림 */
  async function delay(sec: number): Promise<void> {
    const r = world.timeline.begin('delay');
    await r.wait(sec);
    r.finish();
  }
  /** 움직임 줄이기에서는 끝 상태로 바로 놓는다. */
  const tw = (run: Run, sec: number, apply: (k: number) => void, e = ease.inOut) => (reduced() ? (apply(1), Promise.resolve()) : run.tween(sec, apply, e));

  function circles(): (readonly [number, number, number])[] {
    const c: (readonly [number, number, number])[] = [[1.2, -2.6, 0.5], [2.8, -3.3, 0.35]];
    if (mixings.visible) c.push([0.35, -2.8, 0.42]);
    if (fertilizer.visible) c.push([-4.7, -1.25, 0.4]);
    if (neighbor.visible) c.push([neighbor.position.x, neighbor.position.z, 0.35]);
    if (postman.visible) c.push([postman.position.x, postman.position.z, 0.35]);
    return c;
  }

  /** 대화 자리까지 걸어가 서로 바라본다. */
  async function meet(run: Run, o: Object3D, mark: Vector3, az: number): Promise<void> {
    if (park.position.distanceTo(mark) > 0.15) {
      const path = world.findPath(park.position, mark, circles());
      if (reduced()) park.position.copy(mark);
      else await park.walk(path, run, { speed: 2.2 });
    }
    await park.face(o.position, run, 0.25);
    if (o === neighbor.root) await neighbor.face(park.position, run, 0.35);
    world.frameOn(tmp.copy(park.position).lerp(o.position, 0.5).setY(1.1), az, 4.6, 11);
  }

  // ── 들기·내려놓기 ───────────────────────────────────
  function visualOf(item: P.Item | null): Carry | null {
    if (item === 'compost' && !s.mixed) return 'fork';
    return item;
  }
  function carry(item: Carry | null): void {
    if (carried) {
      carried.removeFromParent();
      if (carried === fork) forkRest();
    }
    carried = null;
    basket.visible = item !== 'barley';
    if (item) {
      carried = world.makeLoad(item);
      carried.position.set(...HOLD_AT[item]);
      carried.rotation.set(0, 0, item === 'fork' ? -0.12 : 0);
      park.root.add(carried);
    }
    refreshHands();
  }
  function hintText(w: P.Way): string {
    const c = CHOICE[w];
    const view: ChoiceView = { index: choiceIndex(w), label: c.label, changed: false, altIf: null, d: c.d, r: c.result, risk: null, set: null, rest: false } as ChoiceView;
    const chips = hintFor(view, host.settings().hints).map((x) => hintChip(x, LABELS).text);
    return chips.length ? `예감 · ${chips.join(' · ')}` : '';
  }
  function refreshHands(): void {
    const item = visualOf(s.carrying);
    if (!item) return ui.hands('');
    const name = item === 'fork' ? UI.item.fork : UI.item[item];
    const w = s.carrying && s.carrying !== 'tray' && !P.committed(s) ? s.carrying : null;
    ui.hands(name, w ? hintText(w) : '');
  }

  function refreshGoal(): void {
    const w = s.way;
    let g = '';
    switch (s.phase) {
      case 'look':
        g = UI.goal.soil;
        break;
      case 'choose':
        if (!P.committed(s)) g = s.carrying && w ? UI.goal.carry[w] : UI.goal.choose;
        else if (w === 'compost') g = s.carrying ? UI.goal.compostSpread : UI.goal.compostLoad;
        else if (w) g = s.carrying ? UI.goal.more[w] : UI.goal.again[w];
        break;
      case 'plant':
        g = s.carrying === 'tray' ? UI.goal.plant : s.planted.length ? UI.goal.trayMore : UI.goal.tray;
        break;
      case 'postman':
        g = UI.goal.postman;
        break;
      case 'ledger':
        g = UI.goal.ledger;
        break;
      case 'done':
        g = '';
    }
    ui.goal(g);
    if (s.phase === 'choose' && !P.committed(s) && s.carrying) ui.help(host.touch ? `${UI.commitNote} 내려놓기는 ‘할 일’에서.` : `${UI.commitNote} (Q 내려놓기)`);
    else if (walked > 3 || s.phase !== 'look') ui.help('');
  }

  function dispatch(a: P.ChapterAction): boolean {
    const n = P.reduce(s, a);
    if (!n) return false;
    s = n;
    return true;
  }

  function save(): void {
    if (!P.committed(s) || s.phase === 'done') return;
    record = withCurrent(record, { seed, progress: { ...s, carrying: null }, at: Date.now() });
    const r = store.saveChapter(record);
    if (!r.ok && !saveWarned) {
      saveWarned = true;
      ui.toast('이 브라우저에는 저장할 수 없어, 창을 닫으면 이번 진행이 사라진다.', 4200);
    }
  }

  // ── 무대 되돌리기·다시 그리기 ───────────────────────
  function resetWorld(): void {
    farm.reset();
    world.clearScatter();
    fertilizer.visible = true;
    fertilizer.scale.set(1, 1, 1);
    emptySacks.visible = false;
    heap.scale.setScalar(HEAP_START);
    mixings.visible = true;
    carry(null);
    forkRest();
    basket.visible = true;
    neighbor.visible = true;
    neighbor.position.copy(NEIGHBOR_AT);
    neighbor.root.rotation.y = -0.5;
    neighbor.play('idle', 0);
    postman.visible = false;
    postman.position.set(7.5, 0, POSTMAN_STOP.z);
    postman.rotation.y = -Math.PI / 2;
    park.place(-0.6, 1.5, 20);
    park.play('idle', 0);
    void park.pose('stand', null);
    env.set('env.dusk');
    world.free();
    world.snap();
    picked.clear();
    star = null;
    world.sky.setStar(0, 0, 0, 1);
  }

  const traysPerSpot = () => Math.ceil(farm.seedlingTrays.length / P.PLANT_ROWS.fertilizer.length);
  /** 밭일 한 자리의 흔적. run이 null이면 바로 놓는다(이어 하기). */
  async function tendMark(w: P.Way, spot: number, done: number, run: Run | null): Promise<void> {
    const rows = P.TEND_ROWS[w][spot]!;
    if (w === 'barley') {
      farm.onions.setShape('barley', barleyShape('short'));
      farm.setSoil(Object.fromEntries(rows.map((r) => [r, 'wet'])));
      rows.forEach((r) => world.scatter(rowZ(r), 'cover', seed + r * 7));
      await farm.onions.sweep(Object.fromEntries(rows.map((r) => [r, 'barley'])), run, 1.0);
      return;
    }
    farm.setSoil(Object.fromEntries(rows.map((r) => [r, w === 'fertilizer' ? 'buried' : 'rich'])));
    rows.forEach((r) => world.scatter(rowZ(r), w, seed + r * 7));
    if (w === 'fertilizer') fertilizer.scale.y = Math.max(0.2, 1 - 0.2 * done);
    else heap.scale.setScalar(HEAP_MIXED - HEAP_STEP * done);
  }
  /** 둑에 남은 모종 상자: 심은 몫과 손에 든 몫을 뺀다. */
  function showTrays(used: number): void {
    farm.seedlingTrays.forEach((t, n) => (t.visible = n >= used * traysPerSpot()));
  }
  async function plantMark(w: P.Way, spot: number, done: number, run: Run | null): Promise<void> {
    showTrays(done);
    await farm.onions.sweep(Object.fromEntries(P.PLANT_ROWS[w][spot]!.map((r) => [r, 'seedling'])), run, 1.6);
  }

  /** 저장해 둔 진행의 세계 상태를 그대로 놓는다. */
  async function applyWorld(st: P.ChapterState): Promise<void> {
    const w = st.way!;
    if (st.mixed) {
      mixings.visible = false;
      heap.scale.setScalar(HEAP_MIXED);
    }
    for (let i = 0; i < st.tended.length; i++) await tendMark(w, st.tended[i]!, i + 1, null);
    if (st.tended.length === P.TEND_ROWS[w].length && w === 'fertilizer') {
      fertilizer.visible = false;
      emptySacks.visible = true;
    }
    if (st.windowShut) {
      neighbor.visible = false;
      await farm.setWindowClosed(true, null);
    }
    for (let i = 0; i < st.planted.length; i++) await plantMark(w, st.planted[i]!, i + 1, null);
    if (st.phase === 'postman' || st.phase === 'ledger') env.set('env.dusk-deep');
    if (st.phase === 'postman') {
      postman.visible = true;
      postman.position.copy(POSTMAN_STOP);
    }
  }

  // ── 행동 ────────────────────────────────────────────
  async function touchSoil(): Promise<void> {
    await scene(async (run) => {
      world.frameOn(tmp.copy(park.position).setY(0.7), world.view.az, 4.4, 16);
      await park.pose('crouch', run, 0.4);
      world.puff(tmp.copy(park.position).setY(0.35), '#6d4d46', 14, 0.3, 0.6);
      sound.signal('sfx.weed.pull', { gainDb: -4 });
      await think(STORY.event[2]!);
      await think(STORY.event[3]!);
      await park.pose('stand', run, 0.35);
      await think(STORY.event[4]!);
      dispatch({ type: 'touch-soil' });
      // 고를 수 있는 세 가지를 같은 무게로 한 번씩 비춘다.
      await think(DRAFT.tour);
      for (const w of P.WAYS) {
        const at = TAKE_AT[w];
        world.frameOn(tmp.copy(at).setY(0.9), w === 'fertilizer' ? 30 : w === 'compost' ? 4 : -14, 4.8, 15);
        await run.wait(reduced() ? 0 : 0.7);
        await ui.say('talk', `${CHOICE[w].mark} · ${DRAFT.tourWhere[w]}`, CHOICE[w].label, over(() => at, 1.5));
      }
    });
    refreshGoal();
    save();
  }

  async function inspect(clue: P.Clue, look: Vector3, az: number): Promise<void> {
    await scene(async (run) => {
      await park.face(look, run, 0.25);
      world.frameOn(tmp.copy(park.position).lerp(look, 0.55).setY(1.1), az, 4.6, 14);
      for (const l of DRAFT.clue[clue]) await think(l);
    });
    dispatch({ type: 'inspect', clue });
  }

  async function talkNeighbor(): Promise<void> {
    const carrying = s.carrying && s.carrying !== 'tray' ? s.carrying : null;
    await scene(async (run) => {
      await meet(run, neighbor.root, v(2.25, -1.75), -6);
      await lines(neighborTalk(carrying, s.talks, P.committed(s) ? s.way : null));
    });
    dispatch({ type: 'talk-neighbor' });
  }

  async function putBack(): Promise<void> {
    if (!dispatch({ type: 'put-back' })) return;
    carry(null);
    sound.cue('cancel');
    await think(DRAFT.putBack);
    refreshGoal();
  }

  async function pick(w: P.Way): Promise<void> {
    if (s.carrying && s.carrying !== w && P.can(s, { type: 'put-back' })) {
      dispatch({ type: 'put-back' });
      carry(null);
    }
    if (!dispatch({ type: 'pick', way: w })) return;
    park.play('work', 0.15, { timeScale: 1.4 });
    await delay(reduced() ? 0 : 0.5);
    park.play('idle', 0.2);
    carry(visualOf(s.carrying));
    // 들기·내려놓기·확정은 UI 신호로 알린다(소리 명세 e01: 작업 효과음은 밭일에서만).
    if (!P.committed(s)) {
      sound.cue('preview');
      if (!picked.has(w)) {
        picked.add(w);
        await think(DRAFT.pick[w]);
      }
    }
    refreshGoal();
  }

  /** 되돌릴 수 없는 첫 일 앞에서 한 번 묻고, 정하면 규칙 판정과 저장을 한다. */
  async function commit(w: P.Way): Promise<boolean> {
    const c = CHOICE[w];
    const hint = hintText(w);
    const ok = await ui.confirm(DRAFT.confirmAsk(c.label), [h('p', { class: 'choice' }, `${c.mark} · ${c.label}`), hint ? h('p', { class: 'meta' }, hint) : null, UI.commitNote], DRAFT.confirmYes, DRAFT.confirmNo);
    if (!ok) return false;
    const out = confirmChoice(game, choiceIndex(w), { minigames: false });
    if (!out.ok) {
      console.error(out);
      ui.toast('이 선택을 정하지 못했다. 다시 해 보세요.');
      return false;
    }
    before = [...game.stats];
    game = out.state;
    sound.cue('confirm');
    ui.announce(`올해의 방법을 정했다: ${c.label}`);
    return true;
  }

  async function mix(): Promise<void> {
    if (!P.committed(s) && !(await commit('compost'))) return;
    if (!dispatch({ type: 'mix' })) return;
    carry(null);
    save();
    await scene(async (run) => {
      world.frameOn(v(0.9, -2.5, 0.9), 8, 4.8, 16);
      await think(DRAFT.decided);
      park.play('work', 0.2, { timeScale: 1.2 });
      for (let i = 0; i < 3; i++) {
        if (run.live) sound.signal('sfx.fork', { gainDb: -4 });
        if (run.live) world.puff(v(1.0, -2.45, 0.5), i % 2 ? '#8d6a3a' : '#c9a85a', 18, 0.7, 1.1, 0.03);
        await run.wait(0.55);
      }
      mixings.visible = false;
      const from = heap.scale.x;
      await tw(run, 0.9, (k) => heap.scale.setScalar(lerp(from, HEAP_MIXED, k)));
      park.play('idle', 0.25);
      await think(DRAFT.mixed);
    });
    refreshGoal();
  }

  async function tend(spot: number): Promise<void> {
    const w = s.way!;
    if (!P.committed(s)) {
      if (!(await commit(w))) return;
      void think(DRAFT.decided);
    }
    const shutBefore = s.windowShut;
    if (!dispatch({ type: 'tend', spot })) return;
    refreshGoal();
    const done = s.tended.length;
    // 소리 명세 e01.a 포대 내려놓기 + 알갱이, e01.b 쇠스랑질, e01.c 보리 뿌리기
    if (w === 'fertilizer') sound.signal('sfx.sack.drop', { gainDb: -6 });
    sound.signal(w === 'fertilizer' ? 'sfx.granule' : w === 'compost' ? 'sfx.fork' : 'sfx.seed.sow#sow', { gainDb: -3, delay: w === 'fertilizer' ? 0.25 : 0 });
    const z = spotZ(P.TEND_ROWS[w][spot]!);
    const color = w === 'fertilizer' ? '#fffdf4' : w === 'compost' ? '#4a3021' : '#ecd68c';
    for (let n = 0; n < 5; n++) world.puff(v(-2.6 + n * 1.3, z, 0.5), color, 22, 1.4);
    const run = world.timeline.begin('tend');
    await tendMark(w, spot, done, reduced() ? null : run);
    run.finish();
    if (!s.carrying) carry(null);
    save();
    if (w === 'compost' && done === P.COMPOST_SPOTS_PER_LOAD) await stretchWith(DRAFT.compostHalf);
    if (!shutBefore && s.windowShut) await windowShuts();
    if (s.phase === 'plant') await tendedAll(w);
    refreshGoal();
  }

  async function windowShuts(): Promise<void> {
    await scene(async (run) => {
      world.frameOn(v(3.7, -2.4, 1.25), -20, 5.4, 10);
      await run.wait(0.8);
      await neighbor.face(park.position, run, 0.3);
      await neighborSays(DRAFT.neighborSmell);
      // 집 문 쪽으로 돌아서 몇 걸음 들어간 뒤 사라진다.
      const door = v(3.75, -2.55);
      await neighbor.face(door, run, 0.35);
      const from = neighbor.position.clone();
      await tw(run, 0.9, (k) => neighbor.position.lerpVectors(from, door, k), ease.inOut);
      neighbor.visible = false;
      await run.wait(0.3);
      sound.signal('sfx.window.shut');
      await farm.setWindowClosed(true, run, 0.6);
      await run.wait(0.5);
      world.frameOn(tmp.copy(park.position).setY(1.1));
      await think(DRAFT.windowThought);
    });
  }

  async function tendedAll(w: P.Way): Promise<void> {
    carry(null);
    if (w === 'fertilizer') {
      fertilizer.visible = false;
      emptySacks.visible = true;
      sound.signal('sfx.sack.drop', { gainDb: -8 });
    }
    if (w === 'compost') await stretchWith(DRAFT.tended[w]);
    else await think(DRAFT.tended[w]);
  }

  /** 혼잣말과 함께 허리를 편다(퇴비 길의 몸의 비용). 움직임 줄이기에서는 말만 한다. */
  async function stretchWith(line: string): Promise<void> {
    const run = world.timeline.begin('stretch');
    try {
      await Promise.all([think(line), park.stretch(reduced() ? null : run)]);
    } finally {
      run.finish();
    }
  }

  async function takeTray(): Promise<void> {
    if (!dispatch({ type: 'take-tray' })) return;
    sound.signal('sfx.box.fold', { gainDb: -8 });
    showTrays(s.planted.length + 1);
    carry('tray');
    refreshGoal();
  }

  async function plant(spot: number): Promise<void> {
    const w = s.way!;
    if (!dispatch({ type: 'plant', spot })) return;
    carry(null);
    sound.signal('sfx.seed.sow#plant');
    const run = world.timeline.begin('plant');
    await plantMark(w, spot, s.planted.length, reduced() ? null : run);
    run.finish();
    save();
    if (s.phase === 'postman') await postmanComes();
    refreshGoal();
  }

  async function postmanComes(): Promise<void> {
    await scene(async (run) => {
      void env.to('env.dusk-deep', run, 3);
      world.frameOn(v(0, 0.1, 0.9), 14, 10.5, 24);
      await think(DRAFT.planted);
      sound.cue('postman');
      postman.visible = true;
      world.frameOn(v(2.6, 2.9, 1.15), 10, 6.6, 12);
      await tw(run, 3.2, (k) => postman.position.set(lerp(7.5, POSTMAN_STOP.x, k), 0, POSTMAN_STOP.z), ease.out);
      await postmanSays(DRAFT.postmanCall);
    });
  }

  async function takeLetter(): Promise<void> {
    await scene(async (run) => {
      await meet(run, postman, v(0.75, 3.45), 8);
      sound.signal('sfx.paper.flutter');
      await say(DRAFT.thanks);
      dispatch({ type: 'take-letter' });
      save();
      sound.signal('sfx.bike#depart');
      const leave = world.timeline.begin('postman-leave');
      const from = postman.position.x;
      postman.rotation.y = Math.PI / 2;
      void tw(leave, 3.5, (k) => (postman.position.x = lerp(from, 8.5, k)), ease.in).then(() => {
        postman.visible = false;
        leave.finish();
      });
      for (const l of DRAFT.letter) await think(l);
    });
    refreshGoal();
  }

  async function writeLedger(): Promise<void> {
    await scene(async (run) => {
      await park.face(LEDGER_AT, run, 0.25);
      world.frameOn(v(-3.3, -1.2, 0.8), 14, 4.4, 20);
      sound.signal('sfx.pen#long');
      // 장부의 수확 예상 칸. 보리 길은 세 이랑의 칸을 보리로 고쳐 적는다(원고 C 결과 ‘수확 예상 칸이 줄었다’).
      const rows = 8;
      const changed = s.way === 'barley' ? P.TEND_ROWS.barley.flat().length : 0;
      await ui.ledgerPage(rows, changed, (sec) => run.wait(reduced() ? Math.min(sec, 0.4) : sec));
    });
    dispatch({ type: 'write-ledger' });
    const w = s.way!;
    const after = [...game.stats] as [number, number, number, number];
    record = withCurrent(finishChapter(record, w, after, Date.now(), seed), null);
    store.saveChapter(record);
    ui.goal('');
    ui.hands('');
    showDiary(w, after);
  }

  // ── 일기·장부 ───────────────────────────────────────
  function hopeNotes(stats: readonly number[]): HTMLElement[] {
    const out: HTMLElement[] = [];
    out.push(h('p', null, hopeLine(stats)));
    const low = stats.flatMap((x, i) => (i !== RULES.hopeIdx && x <= RULES.floor ? [`${LABELS[i]} ${x}`] : []));
    if (low.length) out.push(h('p', null, `${low.join(', ')} — 희망에 필요한 최소선 ${RULES.floor}에 닿았다.`));
    return out;
  }

  function triedTable(): HTMLElement | null {
    const tried = P.WAYS.filter((w) => record.ways[w]);
    if (tried.length < 2) return null;
    return h(
      'table',
      { class: 'stats' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, '살아 본 저녁'), ...LABELS.map((l) => h('th', { scope: 'col' }, l)))),
      h('tbody', null, ...tried.map((w) => h('tr', null, h('th', { scope: 'row' }, `${CHOICE[w].mark} · ${CHOICE[w].label}`), ...record.ways[w]!.stats.map((x) => h('td', null, String(x)))))),
    );
  }

  function showDiary(w: P.Way, after: readonly number[]): void {
    const c = CHOICE[w];
    sound.signal('sfx.calendar.flip', { gainDb: -6 });
    const tried = triedTable();
    const untried = P.WAYS.filter((x) => !record.ways[x]);
    ui.open('diary', '모종 심은 날', [
      h('p', { class: 'meta' }, `${STORY.chapter.no} / ${STORY.chapter.of} · ${STORY.chapter.title}`),
      h('p', { class: 'choice' }, `${c.mark} · ${c.label}`),
      h('p', { class: 'result' }, c.result),
      h('h3', null, '장부'),
      statTable(LABELS, before, after, { idx: RULES.hopeIdx, note: '희망 자원' }),
      ...hopeNotes(after),
      h('p', null, h('i', null, DRAFT.diary[w])),
      tried ? h('h3', null, '다른 저녁과 견주어 보기') : null,
      tried,
      h('p', null, `이번에 고르지 않은 방법: ${P.WAYS.filter((x) => x !== w).map((x) => `${CHOICE[x].mark} ${CHOICE[x].label}`).join(' · ')}`),
      h('p', { class: 'meta' }, untried.length ? `아직 살아 보지 않은 방법이 ${untried.length}가지 있다. 다른 방법으로 다시 살아 볼 수 있다.` : '세 가지 방법을 모두 살아 보았다.'),
      h('p', { class: 'meta' }, NEXT_NOTE),
      h(
        'div',
        { class: 'row' },
        button('다른 방법으로 다시 살아 보기', () => restart(), 'primary'),
        button('이야기 밖으로', () => openReality(ui, P.WAYS.filter((x) => record.ways[x]))),
        button('제목으로', () => host.toTitle()),
      ),
    ]);
  }

  function openLedger(onClose?: () => void): void {
    const c = s.way && P.committed(s) ? CHOICE[s.way] : null;
    const close = ui.open('ledger', '장부', [
      c ? h('p', { class: 'choice' }, `올해의 방법 · ${c.mark} ${c.label}`) : h('p', { class: 'meta' }, '올해 밭에 무엇을 먹일지는 아직 정하지 않았다.'),
      statTable(LABELS, null, game.stats, { idx: RULES.hopeIdx, note: '희망 자원' }),
      h('h3', null, RULES.heading),
      ...RULES.lines.map((l) => h('p', null, l)),
      h('div', { class: 'row' }, button('덮는다', () => close(), 'primary')),
    ], { closable: true, onClose, enter: () => close() });
  }

  function pause(on: boolean): void {
    world.paused = on;
    sound.setPaused(on);
  }

  function openMenu(): void {
    if (ui.modalOpen) return;
    pause(true);
    const resume = () => pause(false);
    const close = ui.open('menu', '메뉴', [
      h(
        'ul',
        { class: 'list' },
        h('li', null, button('계속하기', () => close(), 'primary')),
        h('li', null, button('장부 보기', () => openLedger())),
        h('li', null, button('지난 이야기 (L)', () => openLog(ui))),
        h('li', null, button('설정', () => openSettings(ui, host.settings, host.change))),
        h('li', null, button('조작 안내', () => openHelp(ui, host.touch))),
        h('li', null, button('이야기 밖으로', () => openReality(ui, P.WAYS.filter((x) => record.ways[x])))),
        h('li', null, button('처음부터 다시', () => void askRestart(close))),
        h('li', null, button('제목으로', () => (close(), host.toTitle()))),
      ),
      h('p', { class: 'meta' }, P.committed(s) ? '진행은 밭일을 할 때마다 저장된다. 제목에서 이어 할 수 있다.' : '밭에 처음 손을 대면 그때부터 진행이 저장된다.'),
    ], { closable: true, onClose: resume });
  }

  async function askRestart(closeMenu: () => void): Promise<void> {
    const ok = await ui.confirm('처음부터 다시 할까?', ['이번 저녁의 진행은 지워진다. 끝까지 살아 본 저녁의 기록은 남는다.'], '처음부터', '그만두기');
    if (!ok) return;
    closeMenu();
    restart();
  }

  function restart(): void {
    record = withCurrent(record, null);
    store.saveChapter(record);
    void halt().then(() => begin({ seed: newSeed(), resume: null, brief: true }));
  }

  // ── 할 일 목록(키보드·화면 읽기용 대체 경로) ─────────
  let closeActions: (() => void) | null = null;
  function openActions(): void {
    if (ui.modalOpen || busy || activeRun || !playing) return;
    const avail = things.filter((t) => t.on());
    const items: HTMLElement[] = [];
    if (P.can(s, { type: 'put-back' })) items.push(h('li', null, button(`${UI.act.putBack} (Q)`, () => (close(), void perform(drop)))));
    for (const t of avail) items.push(h('li', null, button(t.label(), () => (close(), go(t)))));
    const close = ui.open('actions', '지금 할 수 있는 일', [
      ui.goalText ? h('p', { class: 'meta' }, `할 일: ${ui.goalText}`) : null,
      h('ul', { class: 'list' }, ...items),
      h('p', { class: 'meta' }, '고르면 그곳까지 걸어가서 한다. 꾹 누르는 밭일도 한 번에 한다.'),
      h('div', { class: 'row' }, button('닫기', () => close())),
    ], { closable: true, onClose: () => (closeActions = null) });
    closeActions = close;
  }

  // ── 상호작용 대상 ───────────────────────────────────
  const exploring = () => s.carrying === null && (s.phase === 'look' || s.phase === 'choose');
  const holdFor = (sec: number) => () => (easy() ? 0 : sec);
  const none = () => 0;
  const drop: Thing = { id: 'drop', at: () => park.position, label: () => UI.act.putBack, on: () => false, act: putBack, hold: none, goal: () => false, markY: 0 };

  const takeThing = (w: P.Way): Thing => ({
    id: w,
    at: () => TAKE_AT[w],
    markY: w === 'barley' ? 0.9 : 1.4,
    label: () => {
      if (P.committed(s)) return UI.act.load;
      if (s.carrying === w) return w === 'compost' ? UI.act.mix : UI.act.putBack;
      return s.carrying ? `내려놓고 ${UI.act.pick[w]}` : UI.act.pick[w];
    },
    on: () => {
      if (s.phase !== 'choose') return false;
      if (P.committed(s)) return w === 'compost' && P.can(s, { type: 'pick', way: 'compost' });
      return true;
    },
    act: () => {
      if (P.committed(s)) return pick(w);
      if (s.carrying === w) return w === 'compost' ? mix() : putBack();
      return pick(w);
    },
    hold: () => (w === 'compost' && s.carrying === 'compost' && !s.mixed && !easy() ? MIX_HOLD : 0),
    auto: () => !(s.carrying === w && !P.committed(s)),
    goal: () => (P.committed(s) ? true : s.carrying === null || (w === 'compost' && s.carrying === 'compost')),
  });

  const things: readonly Thing[] = [
    { id: 'soil', at: () => TEND_AT.fertilizer[1]!, label: () => UI.act.soil, on: () => s.phase === 'look', act: touchSoil, hold: none, goal: () => true, markY: 0.75 },
    { id: 'sheet', at: () => v(-4.35, -1.75), label: () => UI.act.sheet, on: () => exploring() && !s.seen.includes('sheet'), act: () => inspect('sheet', v(-3.8, -2), 8), hold: none, goal: () => false, markY: 0 },
    {
      id: 'ledger', at: () => LEDGER_AT, markY: 1.2,
      label: () => (s.phase === 'ledger' ? UI.act.ledgerWrite : UI.act.ledgerPeek),
      on: () => s.phase === 'ledger' || (exploring() && !s.seen.includes('ledger')),
      act: () => (s.phase === 'ledger' ? writeLedger() : inspect('ledger', v(-3.5, -1.6), 10)),
      hold: none,
      goal: () => s.phase === 'ledger',
    },
    { id: 'cold', at: () => v(-1.5, -2.2), label: () => UI.act.cold, on: () => exploring() && !s.seen.includes('cold'), act: () => inspect('cold', v(-1.5, -3), 12), hold: none, goal: () => false, markY: 0 },
    { id: 'hut', at: () => v(3.7, 1.15), label: () => UI.act.hut, on: () => exploring() && !s.seen.includes('hut'), act: () => inspect('hut', v(4.8, 0.1), -20), hold: none, goal: () => false, markY: 0 },
    {
      id: 'neighbor', at: () => v(3.0, -1.5), radius: 1.1, markY: 0,
      label: () => (s.carrying && s.carrying !== 'tray' ? UI.act.neighborShow : UI.act.neighbor),
      on: () => neighbor.visible && P.can(s, { type: 'talk-neighbor' }),
      act: talkNeighbor,
      hold: none,
      goal: () => false,
    },
    ...P.WAYS.map(takeThing),
    ...[0, 1, 2, 3].map((i): Thing => ({
      id: `tend-${i}`,
      at: () => TEND_AT[s.way ?? 'fertilizer'][i] ?? TEND_AT.fertilizer[0]!,
      markY: 0.75,
      label: () => (s.way ? UI.act.tend[s.way] : ''),
      on: () => s.way !== null && P.can(s, { type: 'tend', spot: i }),
      act: () => tend(i),
      hold: () => (easy() || !s.way ? 0 : TEND_HOLD[s.way]),
      goal: () => true,
    })),
    { id: 'tray', at: () => v(-2, 2.3), radius: 1.6, label: () => UI.act.tray, on: () => P.can(s, { type: 'take-tray' }), act: takeTray, hold: none, goal: () => true, markY: 0.9 },
    ...[0, 1].map((i): Thing => ({
      id: `plant-${i}`,
      at: () => PLANT_AT[s.way ?? 'fertilizer'][i]!,
      markY: 0.75,
      label: () => UI.act.plant,
      on: () => P.can(s, { type: 'plant', spot: i }),
      act: () => plant(i),
      hold: holdFor(PLANT_HOLD),
      goal: () => true,
    })),
    { id: 'postman', at: () => v(1.5, 3.25), radius: 1.4, label: () => UI.act.letter, on: () => postman.visible && P.can(s, { type: 'take-letter' }), act: takeLetter, hold: none, goal: () => true, markY: 2 },
  ];

  // ── 입력 ────────────────────────────────────────────
  const keys = new Set<string>();
  let ctrlAz: number | null = null;
  let path: Vector3[] = [];
  let goThing: Thing | null = null;
  let listMode = false;
  let stuck = 0;
  let holding = false;
  let holdPointer: number | null = null;
  let held = 0;
  let near: Thing | null = null;
  /** 방금 한 대상. 그 자리를 벗어나야 다시 할 수 있다(연타로 내려놓고 다시 들거나 같은 대화를 되풀이하지 않게). */
  let spent: Thing | null = null;
  let walked = 0;
  /** 대사를 넘긴 직후의 입력은 행동·걷기로 흘려보내지 않는다. */
  const settling = () => performance.now() - ui.lastAdvanceAt < 320;

  function go(t: Thing): void {
    goThing = t;
    listMode = true;
    if (spent === t) spent = null;
    if (near === t || Math.hypot(t.at().x - park.position.x, t.at().z - park.position.z) < (t.radius ?? 0.95)) {
      void perform(t);
      return;
    }
    path = world.findPath(park.position, t.at(), circles());
    stuck = 0;
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!playing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (ui.modalOpen) return;
    const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (activeRun) skipScene();
      else if (!busy) openMenu();
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      openActions();
      return;
    }
    if (e.repeat && !(e.code in MOVE)) return;
    if (e.code === 'KeyL') return openLog(ui);
    if (e.code === 'KeyM') return host.toggleSound();
    if (e.code === 'KeyQ') {
      if (!busy && P.can(s, { type: 'put-back' })) void perform(drop);
      return;
    }
    if (e.code in MOVE) {
      e.preventDefault();
      keys.add(e.code);
      path = [];
      goThing = null;
      return;
    }
    if (ACT.includes(e.code) && !(onButton && (e.code === 'Space' || e.code === 'Enter'))) {
      e.preventDefault();
      if (ui.next()) return;
      if (busy || !near || settling()) return;
      if (near.hold() > 0) holding = true;
      else void perform(near);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (ACT.includes(e.code) && holdPointer === null) holding = false;
  };
  const onBlur = () => {
    keys.clear();
    holding = false;
    holdPointer = null;
  };
  const release = (e: PointerEvent) => {
    if (e.pointerId === holdPointer) {
      holding = false;
      holdPointer = null;
    }
  };
  const onCanvasDown = (e: PointerEvent) => {
    if (!playing || e.button !== 0 || !e.isPrimary || ui.modalOpen) return;
    if (ui.next() || busy || s.phase === 'done' || settling()) return;
    const r = host.canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    // 누른 곳에서 가장 가까운 물건(마우스 32 px·펜 40 px·손가락 48 px 안). 그 밖이면 땅으로 걷기만 한다.
    // 이미 그 앞이면 바로 하거나 꾹 누르기를 시작한다.
    let best = e.pointerType === 'touch' ? 48 : e.pointerType === 'pen' ? 40 : 32;
    let target: Thing | null = null;
    for (const t of things) {
      if (!t.on()) continue;
      const a = t.at();
      const p = world.project(tmp.set(a.x, 0.6, a.z));
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < best) {
        best = d;
        target = t;
      }
    }
    if (target && target === near) {
      if (target.auto && !target.auto()) return;
      if (target.hold() > 0) {
        holding = true;
        holdPointer = e.pointerId;
      } else void perform(target);
      return;
    }
    goThing = target;
    listMode = false;
    const to = target ? target.at() : world.groundAt(px, py);
    path = to ? world.findPath(park.position, to, circles()) : [];
    stuck = 0;
  };
  const onPromptDown = (e: PointerEvent) => {
    e.preventDefault();
    if (!playing || ui.next() || busy || !near || settling()) return;
    if (near.hold() > 0) {
      holding = true;
      holdPointer = e.pointerId;
    } else void perform(near);
  };
  const noMenu = (e: Event) => e.preventDefault();
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', onBlur);
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  host.canvas.addEventListener('pointerdown', onCanvasDown);
  ui.prompt.addEventListener('pointerdown', onPromptDown);
  ui.prompt.addEventListener('contextmenu', noMenu);
  ui.prompt.tabIndex = -1;
  ui.listButton.addEventListener('click', () => openActions());
  ui.menuButton.addEventListener('click', () => playing && !busy && openMenu());

  async function perform(t: Thing): Promise<void> {
    if (busy || !playing) return;
    busy = true;
    spent = t;
    // 걸어가는 동안 다시 연 할 일 목록은 행동이 시작되면 닫는다.
    closeActions?.();
    holding = false;
    holdPointer = null;
    held = 0;
    path = [];
    goThing = null;
    park.play('idle', 0.2);
    try {
      await t.act();
    } catch (err) {
      console.error(err);
      ui.toast('이 행동을 마치지 못했다. 다시 해 보세요.');
    } finally {
      busy = false;
      refreshGoal();
    }
  }

  // ── 프레임 ──────────────────────────────────────────
  const dir = new Vector3();
  const prevPos = new Vector3();
  let walking = false;
  let stepIn = 0;
  let workAnim = false;

  function updateWalk(dt: number): void {
    let x = 0;
    let y = 0;
    for (const k of keys) {
      x += MOVE[k]![0];
      y += MOVE[k]![1];
    }
    dir.set(0, 0, 0);
    if (x || y) {
      // 누르기 시작한 때의 카메라 방위로 조작 기준을 묶는다(걷는 동안 카메라가 돌아도 방향이 휘지 않게).
      ctrlAz ??= world.view.az;
      const a = (ctrlAz * Math.PI) / 180;
      dir.set(x * Math.cos(a) - y * Math.sin(a), 0, -x * Math.sin(a) - y * Math.cos(a)).normalize();
    } else {
      ctrlAz = null;
      if (path.length) {
        dir.copy(path[0]!).sub(park.position).setY(0);
        const arrived = path.length === 1 && goThing !== null && near === goThing && dir.length() < 0.35;
        if (arrived || dir.length() < 0.08 || stuck > 0.6) {
          path.shift();
          if (arrived || stuck > 0.6) path = [];
          stuck = 0;
          dir.set(0, 0, 0);
          const t = goThing;
          if (!path.length) {
            goThing = null;
            if (t && near === t && (listMode || (t.hold() === 0 && (!t.auto || t.auto())))) void perform(t);
          }
        } else dir.normalize();
      }
    }
    const blocked = holding && near !== null && near.hold() > 0;
    const moving = dir.lengthSq() > 0 && !blocked && !busy && !ui.talking && !ui.modalOpen;
    if (moving) {
      // 짐의 무게와 쌓인 피로가 걸음으로 느껴진다.
      const tired = s.way === 'compost' && s.mixed ? s.tended.length * 0.04 : 0;
      const item = visualOf(s.carrying);
      const k = item === 'compost' ? 0.72 : item === 'fertilizer' ? 0.85 : item === 'tray' || item === 'fork' ? 0.92 : 1;
      const speed = 2.35 * (k - tired);
      prevPos.copy(park.position);
      park.position.addScaledVector(dir, speed * dt);
      world.collide(park.position, circles());
      stuck = prevPos.distanceTo(park.position) < speed * dt * 0.25 ? stuck + dt : 0;
      const want = Math.atan2(dir.x, dir.z) - park.root.rotation.y;
      park.root.rotation.y += Math.atan2(Math.sin(want), Math.cos(want)) * Math.min(1, dt * 11);
      park.play('walk', 0.18, { timeScale: speed / 1.1 });
      stepIn -= dt;
      if (stepIn <= 0) {
        stepIn = 0.85 / speed;
        sound.signal('sfx.step.soil', { gainDb: -8 });
      }
      walked += speed * dt;
    } else if (walking && !busy) park.play('idle', 0.22);
    walking = moving;
    const bank = park.position.z > 2.45 && park.position.z < 3.2 ? 0.18 : 0;
    park.position.y += (bank - park.position.y) * Math.min(1, dt * 12);
  }

  function updateThings(dt: number): void {
    near = null;
    if (spent && !busy) {
      const a = spent.at();
      if (Math.hypot(a.x - park.position.x, a.z - park.position.z) > (spent.radius ?? 0.95) + 0.15) spent = null;
    }
    if (!busy && playing && !activeRun) {
      let best = Infinity;
      for (const t of things) {
        // 방금 한 대상 중 되돌리는 일(내려놓기)과 이웃 대화만 자리를 벗어났다 와야 다시 된다.
        if ((t === spent && (t.id === 'neighbor' || (t.auto !== undefined && !t.auto()))) || !t.on()) continue;
        const a = t.at();
        const d = Math.hypot(a.x - park.position.x, a.z - park.position.z);
        if (d < (t.radius ?? 0.95) && d < best) {
          best = d;
          near = t;
        }
      }
    }
    const t = near;
    if (t && holding && !ui.modalOpen) {
      held += dt;
      if (t.hold() > 0 && !workAnim) {
        workAnim = true;
        park.play('work', 0.15, { timeScale: 1.5 });
      }
      if (held >= t.hold()) {
        workAnim = false;
        void perform(t);
      }
    } else {
      if (workAnim && !busy) park.play('idle', 0.2);
      workAnim = false;
      held = 0;
    }
    if (walked > 3 && s.phase === 'look') ui.help('');
  }

  const markerGeo = new OctahedronGeometry(0.09);
  const markerMat = new MeshBasicMaterial({ color: '#ffd27a', toneMapped: false });
  for (let i = 0; i < things.length; i++) markers.add(new Mesh(markerGeo, markerMat));
  let time = 0;
  function updateMarkers(): void {
    const still = reduced();
    things.forEach((t, i) => {
      const m = markers.children[i]!;
      m.visible = playing && !busy && !activeRun && t.on() && t.goal();
      if (!m.visible) return;
      const a = t.at();
      m.position.set(a.x, t.markY + (still ? 0 : Math.sin(time * 2.4 + i) * 0.06), a.z);
      m.rotation.y = still ? 0.6 : time * 1.6;
    });
  }

  function late(dt: number): void {
    ui.update(dt, world.width, world.height);
    const t = near;
    const label = t && !busy && !ui.talking && !ui.modalOpen ? t.label() : null;
    const foot = t ? world.project(tmp.set(park.position.x, -0.15, park.position.z)) : null;
    const hold = t ? t.hold() : 0;
    ui.showPrompt(label && hold > 0 ? `꾹 눌러 ${label}` : label, foot, hold > 0 ? Math.min(1, held / hold) : 0, world.width, world.height);
    if (star) {
      const pr = world.renderer.getPixelRatio();
      const H = world.height * pr;
      world.sky.setStar(star.x * world.width * pr, star.y * H, star.b, Math.max(10, H * 0.03));
    }
  }

  // 확정 연출에서 처음 쓰는 재질(짚·알갱이·빈 포대·우체부)을 미리 컴파일해 첫 밭일 순간의 끊김을 막는다.
  resetWorld();
  farm.onions.setShape('barley', barleyShape('short'));
  farm.onions.set({ 1: 'barley', 5: 'seedling' });
  for (const k of ['compost', 'fertilizer', 'cover'] as const) world.scatter(rowZ(8), k, 1);
  const load = world.makeLoad('compost');
  world.scene.add(load);
  await world.precompile([emptySacks, postman, fork, load]).catch((e: unknown) => console.warn('[adventure] precompile', e));
  load.removeFromParent();
  resetWorld();

  // ── 시작·멈춤 ───────────────────────────────────────
  function newSeed(): number {
    const dev = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('seed')) : NaN;
    return Number.isInteger(dev) && dev > 0 ? dev : 1 + Math.floor(Math.random() * 2_000_000_000);
  }

  async function intro(brief: boolean): Promise<void> {
    await scene(async (run) => {
      if (!brief) {
        sound.setAmbience('intro');
        ui.fade(true);
        world.frameOn(v(-0.5, 1, 0), 34, 17, 16);
        world.snap();
        star = { x: 0.72, y: 0.8, b: 0 };
        sound.signal('sfx.star.rise', { pan: 0.4, delay: 0.1 });
        const sky = star;
        void tw(run, 2.2, (k) => ((sky.y = 0.8 + 0.08 * k), (sky.b = k)), ease.out);
        await run.wait(0.4);
        ui.fade(false);
        await narrate(STORY.cine);
        world.frameOn(tmp.copy(park.position).setY(1), 20, 5.6, 14);
        await think(STORY.intro[0]!);
        await think(STORY.intro[1]!);
        world.frameOn(v(0, 0.1, 0.6), 14, 10.5, 22);
        await think(STORY.intro[2]!);
        const sheet = farm.node('sign.price-sheet');
        const at = sheet ? sheet.getWorldPosition(new Vector3()) : v(-4.3, -1.9, 1.6);
        world.frameOn(at, 12, 3.6, 8);
        await think(STORY.intro[3]!);
        await think(STORY.intro[4]!);
      } else {
        ui.fade(false);
      }
    });
    star = null;
    world.sky.setStar(0, 0, 0, 1);
    if (!brief && playing) await rulesPage();
    if (!playing) return;
    sound.setAmbience('dusk');
    await scene(async (run) => {
      world.frameOn(v(-0.4, 0.2, 1), 16, 11, 20);
      await ui.card(`첫째 이야기 · ${STORY.chapter.no} / ${STORY.chapter.of}`, STORY.chapter.title, `${STORY.character} · ${STORY.role}`, () => run.wait(reduced() ? 1.2 : 2.6));
      await narrate(STORY.event[0]!);
      world.frameOn(v(-2, 2.6, 0.6), 4, 5.4, 18);
      await narrate(STORY.event[1]!);
      world.frameOn(tmp.copy(park.position).setY(1), 20, 5.6, 14);
      await think(DRAFT.arrive[0]!);
    });
  }

  function rulesPage(): Promise<void> {
    return new Promise((resolve) => {
      const close = ui.open('rules', `${STORY.character}의 장부 · ${RULES.heading}`, [
        statTable(LABELS, null, START, { idx: RULES.hopeIdx, note: '희망 자원' }),
        ...RULES.lines.map((l) => h('p', null, l)),
        h('p', { class: 'meta' }, '장부는 메뉴(Esc · ☰)에서 언제든 다시 볼 수 있다.'),
        h('div', { class: 'row' }, button('장부를 덮는다', () => close(), 'primary')),
      ], { closable: true, onClose: resolve, enter: () => close() });
    });
  }

  async function begin(o: StartOptions): Promise<void> {
    resetWorld();
    seed = o.seed;
    game = newRun(seed);
    before = [...game.stats];
    s = P.INITIAL;
    ui.log.length = 0;
    walked = 0;
    if (o.resume?.way) {
      const out = confirmChoice(game, choiceIndex(o.resume.way), { minigames: false });
      if (out.ok) {
        game = out.state;
        s = o.resume;
        picked.add(o.resume.way);
        await applyWorld(s);
      }
    }
    playing = true;
    world.startLoop(
      (dt) => {
        time += dt;
        updateThings(dt);
        updateWalk(dt);
        neighbor.update(dt);
        updateMarkers();
      },
      late,
    );
    ui.cine(false);
    if (s !== P.INITIAL) {
      sound.setAmbience('dusk');
      ui.fade(false);
      ui.toast(`지난 저녁에 이어서 · ${s.way ? `${CHOICE[s.way].mark} ${CHOICE[s.way].label}` : ''}`, 3200);
      if (s.phase === 'postman') ui.help('');
      refreshHands();
      refreshGoal();
      return;
    }
    busy = true;
    try {
      await intro(o.brief);
    } finally {
      busy = false;
    }
    if (!playing) return;
    refreshGoal();
    ui.help(host.touch ? '가고 싶은 곳이나 물건을 눌러 걷는다 · 오른쪽 위 ‘할 일’' : 'WASD·방향키 또는 클릭으로 걷기 · E 행동 · Tab 할 일 · Esc 메뉴');
  }

  async function halt(): Promise<void> {
    playing = false;
    skipScene();
    ui.hush();
    ui.closeAll();
    keys.clear();
    holding = false;
    path = [];
    // 건너뛴 연출의 남은 이어짐이 끝나도록 한 번 비운다.
    await new Promise((r) => setTimeout(r, 30));
    world.timeline.skipAll();
    world.renderer.setAnimationLoop(null);
    busy = false;
    activeRun = null;
    ui.cine(false);
    ui.goal('');
    ui.hands('');
    ui.help('');
  }

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __adv: {
        info: () => ({
          phase: s.phase, way: s.way, carrying: s.carrying, mixed: s.mixed, tended: s.tended.length, planted: s.planted.length, windowShut: s.windowShut,
          busy, moving: path.length > 0, talking: ui.talking, modal: ui.modalOpen, scene: !!activeRun, near: near?.id ?? null, pos: park.position.toArray(), stats: [...game.stats], step: game.step, seed,
          neighborReal: neighbor.real, fallbacks: [...assets.fallbacks], lean: park.leaning,
        }),
        me: () => world.project(new Vector3(park.position.x, 0.6, park.position.z)),
        // 측정용: 마지막 프레임의 드로 콜·삼각형과 GPU 리소스 수
        gl: () => ({ ...world.renderer.info.render, ...world.renderer.info.memory, programs: world.renderer.info.programs?.length ?? 0 }),
        // 증거용 같은 구도(도입의 밭 전경). 카메라만 옮기고 게임 상태는 바꾸지 않는다.
        overview: () => {
          world.frameOn(v(0, 0.1, 0.6), 14, 10.5, 22);
          world.snap();
        },
        things: () => things.filter((t) => t.on()).map((t) => ({ id: t.id, hold: t.hold(), goal: t.goal(), ...world.project(new Vector3(t.at().x, 0.6, t.at().z)) })),
      },
    });
  }

  return {
    world,
    start: (o) => void begin(o),
    halt,
    setReduced: (on) => world.setReducedMotion(on),
  };
}
