// 1장 「모종 심는 가을」 진입점. 설정·저장·소리를 준비하고 제목 화면을 띄운다.
// WebGL2를 쓸 수 있으면 3D 무대(chapter.ts, three.js 포함)를 동적으로 불러오고, 쓸 수 없으면 '글로 하기'로 진행한다.
import { createAudioDirector } from '../audio/index.ts';
import { GAME_CONTEXT_ATTRIBUTES } from '../render/viewport.ts';
import { withCurrent } from '../save/chapter.ts';
import { type SettingsPatch, updateSettings } from '../save/settings.ts';
import { browserStorage } from '../save/storage.ts';
import { createSaveStore } from '../save/store.ts';
import type { Chapter } from './chapter.ts';
import { openHelp, openReality, openSettings } from './panels.ts';
import { parseState, WAYS } from './progress.ts';
import { CHOICE, STORY } from './script.ts';
import { startTextMode } from './textmode.ts';
import { AdventureUi, button, h } from './ui.ts';

const hud = document.querySelector<HTMLElement>('#hud')!;
const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const ui = new AdventureUi(hud);
const { storage, failure } = browserStorage();
const store = createSaveStore({ storage, failure });
let settings = store.loadSettings().settings;
const sound = createAudioDirector({ assetBase: `${import.meta.env.BASE_URL}assets/` });
const osReduce = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)').matches;
const reduced = () => settings.motion === 'reduce' || (settings.motion === 'system' && osReduce.matches);
let chapter: Chapter | null = null;

function apply(): void {
  ui.applySettings(settings, reduced());
  sound.apply(settings.audio);
  chapter?.setReduced(reduced());
}
function change(patch: SettingsPatch): void {
  settings = updateSettings(settings, patch);
  store.saveSettings(settings);
  apply();
}
const toggleSound = () => {
  change({ audio: { enabled: !settings.audio.enabled } });
  ui.toast(settings.audio.enabled ? '소리를 켰다.' : '소리를 껐다. 중요한 소리는 자막으로 보인다.');
};
osReduce.addEventListener('change', apply);
ui.soundButton.addEventListener('click', toggleSound);
ui.setTouch(touch);
sound.onCaption((k) => ui.caption(k));
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));
// 브라우저 자동 재생 정책: 첫 입력에서 소리를 연다. 실패하면 다음 입력에서 다시 시도한다.
let unlocked = false;
let unlocking = false;
const unlock = () => {
  if (unlocked || unlocking) return;
  unlocking = true;
  void sound.unlock().then((ok) => {
    unlocked = ok;
    unlocking = false;
  });
};
addEventListener('pointerdown', unlock, true);
addEventListener('keydown', unlock, true);
apply();

function newSeed(): number {
  const dev = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('seed')) : NaN;
  return Number.isInteger(dev) && dev > 0 ? dev : 1 + Math.floor(Math.random() * 2_000_000_000);
}

// ── 제목 화면 ─────────────────────────────────────────
const title = h('div', { class: 'title' });
document.body.append(title);
let progress = 0;
let state: 'loading' | 'ready' | 'no-webgl' | 'failed' = 'loading';
let stopText: (() => void) | null = null;

function showTitle(): void {
  hud.inert = true;
  title.hidden = false;
  sound.setAmbience('title');
  renderTitle();
}

function renderTitle(): void {
  const record = store.loadChapter().record;
  const resume = record.current ? parseState(record.current.progress) : null;
  const ready = state === 'ready';
  const bar = h('i');
  bar.style.width = `${Math.round((ready ? 1 : progress) * 100)}%`;
  const start = button('새로 시작하기', () => void startNew(), 'primary');
  start.disabled = !ready;
  const cont = resume ? button(`이어 하기 · ${CHOICE[resume.way!].mark} ${CHOICE[resume.way!].label}`, () => begin(resume, record.current!.seed)) : null;
  if (cont) cont.disabled = !ready;
  const note =
    state === 'loading' ? `밭을 준비하는 중… ${Math.round(progress * 100)}%`
    : state === 'no-webgl' ? '이 기기에서는 3D 화면을 열 수 없다. ‘글로 하기’로 같은 이야기를 진행할 수 있다.'
    : state === 'failed' ? '3D 장면을 불러오지 못했다. 새로 고치거나 ‘글로 하기’로 진행할 수 있다.'
    : store.status().mode === 'temporary' ? '이 브라우저에는 저장할 수 없어, 창을 닫으면 진행이 사라진다.'
    : '';
  const tried = WAYS.filter((w) => record.ways[w]);
  title.replaceChildren(
    h(
      'div',
      { class: 'inner' },
      h('p', { class: 'sdg' }, `SDG ${STORY.sdg.goal} · ${STORY.sdg.title}`),
      h('h1', null, STORY.title),
      h('p', { class: 'sub' }, `첫째 이야기 · ${STORY.chapter.title}`),
      h('p', { class: 'who' }, `${STORY.character} · ${STORY.roleCard}`),
      h('div', { class: 'load', role: 'progressbar', 'aria-label': '불러오기', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round((ready ? 1 : progress) * 100)) }, bar),
      h(
        'div',
        { class: 'menu' },
        state === 'no-webgl' || state === 'failed' ? null : start,
        cont,
        button('글로 하기', () => textMode(), state === 'no-webgl' || state === 'failed' ? 'primary' : ''),
        button('설정', () => openSettings(ui, () => settings, change)),
        button('조작 안내', () => openHelp(ui, touch)),
        tried.length ? button('이야기 밖으로', () => openReality(ui, tried)) : null,
      ),
      note ? h('p', { class: 'note', role: 'status' }, note) : null,
      tried.length ? h('p', { class: 'tried' }, `살아 본 저녁 · ${tried.map((w) => `${CHOICE[w].mark} ${CHOICE[w].label}`).join(' · ')}`) : null,
    ),
  );
  if (ready) (cont ?? start).focus();
}

async function startNew(): Promise<void> {
  const record = store.loadChapter().record;
  if (record.current) {
    const ok = await ui.confirm('처음부터 시작할까?', ['이어 하던 저녁의 진행은 지워진다. 끝까지 살아 본 저녁의 기록은 남는다.'], '처음부터', '그만두기');
    if (!ok) return;
    store.saveChapter(withCurrent(record, null));
  }
  begin(null, newSeed());
}

function begin(resume: ReturnType<typeof parseState>, seed: number): void {
  if (!chapter) return;
  title.hidden = true;
  hud.inert = false;
  const tried = WAYS.some((w) => store.loadChapter().record.ways[w]);
  chapter.start({ seed, resume, brief: tried && !resume });
}

async function toTitle(): Promise<void> {
  await chapter?.halt();
  ui.closeAll();
  showTitle();
}

function textMode(): void {
  title.hidden = true;
  stopText = startTextMode(document.body, {
    ui,
    store,
    settings: () => settings,
    seed: newSeed,
    onExit: () => {
      stopText?.();
      stopText = null;
      showTitle();
    },
  });
}

/** WebGL2 확인. three를 불러오기 전에 같은 캔버스·같은 속성으로 만든다(src/app/start.ts와 같은 방식). */
function probeWebGL2(): boolean {
  try {
    return !!canvas.getContext('webgl2', GAME_CONTEXT_ATTRIBUTES);
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  showTitle();
  // adventure.html의 불러오기 안내를 걷는다(여기까지 왔으면 제목 화면이 안내를 맡는다).
  document.getElementById('boot')?.remove();
  if (!probeWebGL2()) {
    state = 'no-webgl';
    renderTitle();
    return;
  }
  try {
    const mod = await import('./chapter.ts');
    chapter = await mod.createChapter(
      { canvas, ui, sound, store, touch, settings: () => settings, reduced, change, toggleSound, toTitle: () => void toTitle() },
      (k) => {
        progress = k;
        if (!title.hidden) renderTitle();
      },
    );
    chapter.world.onContextLost((lost) => (lost ? ui.toast('화면을 다시 그리는 중이다…', 60_000) : ui.toast('화면을 되찾았다.')));
    chapter.setReduced(reduced());
    state = 'ready';
  } catch (e) {
    console.error(e);
    state = 'failed';
  }
  if (!title.hidden) renderTitle();
}

void boot();
