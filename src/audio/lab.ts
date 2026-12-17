// 소리 실험실(개발 전용, audio-lab.html). 빌드 입력이 아니므로 배포 산출물에 들어가지 않는다.
// 공개 계약(AudioDirector)만으로 신호·반복음·채널 음량·덕킹·먹먹함·숨김·일시정지를 확인하고,
// 브라우저 검사용으로 window.__audioLab에 연출자와 상태 보기를 둔다(이 페이지에서만).
import type { AmbienceId, AudioCue, CaptionKey } from '../app/contracts.ts';
import { DEFAULT_SETTINGS, type AudioSettings } from '../save/settings.ts';
import { AMBIENCE, AUDIO_CUE_ACTIONS, CUES, NONE_ID, SCENE_EFFECTS, SIGNAL_IDS } from './cues.ts';
import { createDirector, type AudioDirectorImpl } from './director.ts';
import { parseManifest, type AudioManifest } from './manifest.ts';

const bundled = import.meta.glob<unknown>('./manifest.json', { eager: true, import: 'default' });

interface LabHandle {
  readonly director: AudioDirectorImpl;
  readonly manifest: AudioManifest;
  readonly captions: { readonly key: CaptionKey; readonly t: number }[];
  state(): ReturnType<AudioDirectorImpl['getDebugState']>;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};

const button = (label: string, onClick: () => void, attrs: Record<string, string> = {}): HTMLButtonElement => {
  const b = el('button', { type: 'button', ...attrs }, label);
  b.addEventListener('click', onClick);
  return b;
};

async function loadManifest(): Promise<{ manifest: AudioManifest; problems: string[]; source: string }> {
  const url = new URLSearchParams(location.search).get('manifest');
  if (url) {
    try {
      const res = await fetch(url);
      const raw: unknown = await res.json();
      return { ...parseManifest(raw), source: url };
    } catch (error) {
      console.warn('[audio-lab] 목록을 읽지 못했습니다', error);
      return { ...parseManifest(undefined), source: `${url}(실패)` };
    }
  }
  return { ...parseManifest(bundled['./manifest.json']), source: bundled['./manifest.json'] ? 'src/audio/manifest.json' : '(없음)' };
}

async function main(): Promise<void> {
  const root = document.getElementById('lab');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const assetBase = params.get('base') ?? `${import.meta.env.BASE_URL}assets/`;
  const { manifest, problems, source } = await loadManifest();
  const director = createDirector({ assetBase, manifest, manifestProblems: problems });
  let settings: AudioSettings = { ...DEFAULT_SETTINGS.audio };
  director.apply(settings);
  const captions: { key: CaptionKey; t: number }[] = [];
  const t0 = performance.now();
  const handle: LabHandle = { director, manifest, captions, state: () => director.getDebugState() };
  (window as unknown as { __audioLab?: LabHandle }).__audioLab = handle;

  // 앱과 같이 첫 입력에서 잠금을 푼다(캡처 단계, 제스처 안에서 동기 호출).
  let unlocked = false;
  const onGesture = (): void => {
    if (unlocked) return;
    void director.unlock().then((ok) => {
      unlocked = ok;
      if (ok) for (const t of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(t, onGesture, true);
    });
  };
  for (const t of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(t, onGesture, true);
  document.addEventListener('visibilitychange', () => director.setHidden(document.visibilityState === 'hidden'));
  window.addEventListener('pagehide', () => director.setHidden(true));
  director.setAmbience('title');

  root.append(el('h1', {}, '소리 실험실 · src/audio(개발 전용)'));
  root.append(el('p', { class: 'muted' }, `목록: ${source} · 신호 ${Object.keys(manifest.signals).length}개 · 에셋 기준 ${assetBase}`));
  const status = el('div', { id: 'status' });
  root.append(status);

  const grid = el('div', { class: 'grid' });
  const left = el('div');
  const right = el('div');
  grid.append(left, right);
  root.append(grid);

  // ── 설정
  left.append(el('h2', {}, '설정(apply)'));
  const settingsRow = el('div', { class: 'row' });
  const enabled = el('input', { type: 'checkbox', id: 'set-enabled' });
  enabled.checked = settings.enabled;
  enabled.addEventListener('change', () => {
    settings = { ...settings, enabled: enabled.checked };
    director.apply(settings);
  });
  const enabledLabel = el('label', { for: 'set-enabled' }, ' 켬');
  enabledLabel.prepend(enabled);
  settingsRow.append(enabledLabel);
  for (const key of ['master', 'music', 'ambience', 'effects'] as const) {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.01', id: `set-${key}` });
    input.value = String(settings[key]);
    const out = el('span', { class: 'muted' }, settings[key].toFixed(2));
    input.addEventListener('input', () => {
      settings = { ...settings, [key]: Number(input.value) };
      out.textContent = Number(input.value).toFixed(2);
      director.apply(settings);
    });
    const lab = el('label', {}, `${key} `);
    lab.append(input, out);
    settingsRow.append(lab);
  }
  left.append(settingsRow);

  // ── 숨김·멈춤
  left.append(el('h2', {}, '숨김·메뉴 멈춤'));
  const toggles = el('div', { class: 'row' });
  let hidden = false;
  let paused = false;
  const hideBtn = button('탭 숨김 setHidden', () => {
    hidden = !hidden;
    hideBtn.setAttribute('aria-pressed', String(hidden));
    director.setHidden(hidden);
  }, { id: 'btn-hidden', 'aria-pressed': 'false' });
  const pauseBtn = button('메뉴 setPaused', () => {
    paused = !paused;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    director.setPaused(paused);
  }, { id: 'btn-paused', 'aria-pressed': 'false' });
  toggles.append(hideBtn, pauseBtn, button('clearScene', () => director.clearScene(), { id: 'btn-clear' }));
  left.append(toggles);

  // ── 단계 기본 환경
  left.append(el('h2', {}, '단계 기본 setAmbience'));
  const ambRow = el('div', { class: 'row' });
  for (const id of Object.keys(AMBIENCE) as AmbienceId[]) ambRow.append(button(id, () => director.setAmbience(id), { 'data-ambience': id }));
  left.append(ambRow);

  // ── 장면 덮어쓰기·효과
  left.append(el('h2', {}, '장면 sceneAmbience · sceneMusic · sceneEffect'));
  const sceneRow = el('div', { class: 'row' });
  const ambSel = el('select', { id: 'scene-amb' });
  const musSel = el('select', { id: 'scene-mus' });
  for (const [sel, ids] of [
    [ambSel, SIGNAL_IDS.filter((id) => CUES[id]?.channel === 'amb' && CUES[id]?.kind !== 'pack')],
    [musSel, SIGNAL_IDS.filter((id) => CUES[id]?.channel === 'music')],
  ] as const) {
    sel.append(el('option', { value: '' }, '(null: 단계 기본)'), el('option', { value: NONE_ID }, 'none'));
    for (const id of ids) sel.append(el('option', { value: id }, id));
  }
  const fade = el('input', { type: 'number', step: '0.1', min: '0', value: '1', id: 'scene-fade', style: 'width:4em' });
  sceneRow.append(
    ambSel,
    button('적용', () => director.sceneAmbience(ambSel.value || null, { fadeSeconds: Number(fade.value) }), { id: 'btn-scene-amb' }),
    musSel,
    button('적용', () => director.sceneMusic(musSel.value || null, { fadeSeconds: Number(fade.value) }), { id: 'btn-scene-mus' }),
    el('span', { class: 'muted' }, '페이드 s'),
    fade,
  );
  left.append(sceneRow);
  const fxRow = el('div', { class: 'row' });
  for (const id of SCENE_EFFECTS) fxRow.append(button(id, () => director.sceneEffect(id), { 'data-effect': id }));
  fxRow.append(
    button('우박 순서', () => {
      director.setAmbience('rain');
      director.sceneAmbience('amb.bright', { fadeSeconds: 1 });
      director.sceneMusic('mus.furrow');
      setTimeout(() => {
        director.sceneAmbience('amb.hail', { fadeSeconds: 0.3 });
        director.sceneMusic(NONE_ID, { fadeSeconds: 0.8 });
        director.signal('sfx.hail.roof', { pan: -0.4 });
      }, 1000);
      setTimeout(() => director.sceneEffect('hail-muffle'), 6000);
    }, { id: 'btn-hail' }),
  );
  left.append(fxRow);

  // ── 앱 신호
  left.append(el('h2', {}, '앱 신호 cue'));
  const cueRow = el('div', { class: 'row' });
  for (const id of Object.keys(AUDIO_CUE_ACTIONS) as AudioCue[]) {
    const silent = AUDIO_CUE_ACTIONS[id] === null;
    cueRow.append(button(silent ? `${id}(무음)` : id, () => director.cue(id), { 'data-cue': id }));
  }
  left.append(cueRow);

  // ── 신호 목록
  left.append(el('h2', {}, '신호 목록(signal) · 반복음 3회'));
  const table = el('table');
  for (const id of SIGNAL_IDS) {
    const cue = CUES[id];
    if (!cue) continue;
    const entry = manifest.signals[id];
    const tr = el('tr');
    tr.append(el('td', { class: 'id' }, id));
    tr.append(el('td', { class: 'muted' }, `${cue.channel} · ${cue.kind} · ${cue.group}${entry ? ` · ${entry.duration.toFixed(2)} s` : ' · (목록 없음)'}`));
    const td = el('td');
    if (cue.playable !== false) {
      td.append(button('▶', () => director.signal(id), { 'data-signal': id }));
      const names = entry ? Object.keys(entry.regions) : [...(cue.regions ?? [])];
      const bases = [...new Set(names.map((n) => n.split('.')[0] as string))].filter((n) => n !== 'main');
      for (const b of bases) td.append(button(`#${b}`, () => director.signal(`${id}#${b}`), { 'data-signal': `${id}#${b}` }));
      for (const v of Object.keys(cue.signalLoop?.virtual ?? {})) td.append(button(`#${v}`, () => director.signal(`${id}#${v}`), { 'data-signal': `${id}#${v}` }));
      if (cue.kind === 'loop') {
        td.append(
          button('3회', () => {
            const L = entry?.loop ? entry.loop.end - entry.loop.start : 8;
            const ms = Math.round(L * 3 * 1000) + 300;
            if (cue.channel === 'music') {
              director.sceneMusic(id, { fadeSeconds: 0.05 });
              setTimeout(() => director.sceneMusic(null, { fadeSeconds: 0.3 }), ms);
            } else if (cue.channel === 'amb') {
              director.sceneAmbience(id, { fadeSeconds: 0.05 });
              setTimeout(() => director.sceneAmbience(null, { fadeSeconds: 0.3 }), ms);
            } else {
              director.signal(id);
              setTimeout(() => director.clearScene(), ms);
            }
          }, { 'data-loop3': id }),
        );
      }
    }
    tr.append(td);
    table.append(tr);
  }
  left.append(table);

  // ── 자막·상태
  right.append(el('h2', {}, '자막(onCaption)'));
  const capBox = el('div', { id: 'captions', 'aria-live': 'polite' });
  right.append(capBox);
  director.onCaption((key) => {
    captions.push({ key, t: Math.round(performance.now() - t0) });
    capBox.textContent = captions.slice(-6).map((c) => `${(c.t / 1000).toFixed(1)}s ${c.key}`).join('\n');
  });
  right.append(el('h2', {}, '상태(getDebugState)'));
  const debug = el('div', { id: 'debug' });
  right.append(debug);
  const refresh = (): void => {
    const s = director.getDebugState();
    status.textContent = `context ${s.state} · 만든 수 ${s.contexts} · 소스 ${s.activeSources} · 예약 ${s.pending} · 노드 ${s.nodes} · 묶음 ${s.hint} · PCM ${(s.loader.pcmBytes / 1048576).toFixed(1)} MB · 받은 ${(s.loader.fetchedBytes / 1024).toFixed(0)} kB`;
    debug.textContent = JSON.stringify(
      { ...s, voices: s.voices.map((v) => `${v.vid} ${v.channel}/${v.role} ${v.id}${v.stopping ? ' 멈추는 중' : ''}${v.frozen ? ' 멈춤' : ''} @${v.position?.toFixed(2) ?? '-'}`) },
      null,
      1,
    );
  };
  setInterval(refresh, 250);
  refresh();
}

void main();
