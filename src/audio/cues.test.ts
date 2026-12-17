// 신호표 완전성: 02-audio 4절 신호 ID 전부, 7절 자막 신호 전부, 앱 신호·단계 기본 조합이 표와 맞는지 확인한다.
import DOC from '../../docs/assets/02-audio.md?raw';
import { describe, expect, it } from 'vitest';
import type { AmbienceId, AudioCue, CaptionKey } from '../app/contracts.ts';
import {
  AMBIENCE,
  AUDIO_CUE_ACTIONS,
  CAPTION_KEYS,
  CUES,
  EFFECT_CAPTIONS,
  GROUP_ORDER,
  SCENE_EFFECTS,
  SIGNAL_IDS,
  captionFor,
} from './cues.ts';
import { parseManifest } from './manifest.ts';
import { parseSignalId } from './rules.ts';

function section(title: RegExp): string {
  const lines = DOC.split(/\r?\n/);
  const start = lines.findIndex((l) => title.test(l));
  expect(start, `문서 절 ${title}`).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

const ID_RE = /`((?:mus|amb|sfx|sys)\.[a-z0-9.\-]+)(#[a-z0-9.\-]+)?`/g;

/** 표의 첫 칸에서 신호 ID를 모은다. */
function firstCellIds(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split('\n')) {
    if (!line.startsWith('| `')) continue;
    const cell = line.split('|')[1] ?? '';
    for (const m of cell.matchAll(ID_RE)) out.push(m[1] as string);
  }
  return out;
}

describe('신호표와 02-audio 4절', () => {
  const docIds = firstCellIds(section(/^## 4\. 신호 목록/));

  it('4절 표의 신호 ID가 하나도 빠짐없이 신호표에 있다', () => {
    expect(docIds.length).toBeGreaterThan(70);
    const missing = docIds.filter((id) => !(id in CUES));
    expect(missing).toEqual([]);
  });

  it('신호표에는 4절에 없는 신호가 없다(지연 보정 sys.calibrate만 5절)', () => {
    const extra = SIGNAL_IDS.filter((id) => !docIds.includes(id) && id !== 'sys.calibrate');
    expect(extra).toEqual([]);
    expect(DOC).toContain('sys.calibrate');
  });

  it('신호마다 채널·종류·묶음이 명세와 맞는 값이다', () => {
    for (const [id, c] of Object.entries(CUES)) {
      if (id.startsWith('mus.')) expect(c.channel, id).toBe('music');
      else if (id.startsWith('amb.')) expect(c.channel, id).toBe('amb');
      else if (id.startsWith('sfx.ui.')) expect(c.channel, id).toBe('ui');
      else if (id.startsWith('sfx.')) expect(c.channel, id).toBe('sfx');
      expect(GROUP_ORDER, id).toContain(c.group);
      if (c.kind === 'pack') expect(c.regions?.length ?? 0, id).toBeGreaterThan(0);
      for (const name of Object.keys(c.sweep ?? {})) expect(['main', ...(c.regions ?? [])], `${id} sweep ${name}`).toContain(name);
      for (const name of Object.keys(c.captions ?? {})) {
        if (name === '*' || name === 'main') continue;
        expect(c.regions ?? [], `${id} caption ${name}`).toContain(name);
      }
    }
  });

  it('4절이 반복으로 표시한 음악·환경 바탕은 반복 파일로 둔다', () => {
    for (const id of ['mus.furrow', 'mus.crisis', 'mus.rest', 'amb.farm.dusk', 'amb.frogs', 'amb.office', 'sfx.cooler.hum', 'sfx.door.rattle']) {
      expect(CUES[id]?.kind, id).toBe('loop');
    }
    for (const id of ['mus.ending.hope', 'mus.ending.survive', 'mus.ending.broken', 'mus.ending.secret', 'amb.hail']) {
      expect(CUES[id]?.kind, id).toBe('once');
    }
  });

  it('**단일** 바탕은 이중 위상을 쓰지 않고 나머지 반복 바탕은 이중 위상이다', () => {
    for (const id of ['amb.frost-night', 'amb.sort-shed', 'amb.office']) expect(CUES[id]?.bed?.dual, id).toBe(false);
    for (const id of ['amb.farm.dusk', 'amb.farm.cold', 'amb.dry', 'amb.warm', 'amb.frogs', 'amb.bright', 'amb.market', 'amb.hut-night']) {
      expect(CUES[id]?.bed?.dual, id).toBe(true);
    }
  });

  it('6절 9의 동시 재생 수: 걸음 2, 말뚝 4, 나머지 3', () => {
    expect(CUES['sfx.step.soil']?.maxVoices).toBe(2);
    expect(CUES['sfx.step.wood']?.maxVoices).toBe(2);
    expect(CUES['sfx.stake.hit']?.maxVoices).toBe(4);
    const others = Object.entries(CUES).filter(([id]) => !['sfx.step.soil', 'sfx.step.wood', 'sfx.stake.hit'].includes(id));
    for (const [id, c] of others) expect(c.maxVoices, id).toBeUndefined();
  });

  it('신호음 셋은 음악 −6·환경 −3 dB 덕킹을 건다', () => {
    for (const id of ['sfx.phone.ring', 'sfx.postman.motif', 'sfx.star.rise']) {
      expect(CUES[id]?.duck, id).toMatchObject({ music: -6, amb: -3, attack: 0.08, release: 0.6 });
    }
  });

  it('산발음은 실제 구간 이름을 가리킨다', () => {
    for (const c of Object.values(CUES)) {
      for (const s of c.bed?.spots ?? []) {
        const ref = parseSignalId(s.id);
        const target = CUES[ref.base];
        expect(target, s.id).toBeDefined();
        const names = target?.regions ?? [];
        const want = ref.region ?? 'main';
        expect(names.some((n) => n === want || n.startsWith(`${want}.`)), s.id).toBe(true);
        expect(s.min).toBeLessThan(s.max);
      }
    }
  });

  it('G0은 6절 8의 첫 묶음(보정·UI·별·furrow·저녁 바탕·산발음·걸음·1번 효과음)이다', () => {
    const g0 = SIGNAL_IDS.filter((id) => CUES[id]?.group === 'G0');
    for (const id of [
      'sys.calibrate',
      'sfx.ui.preview',
      'sfx.ui.confirm',
      'sfx.ui.cancel',
      'sfx.star.rise',
      'mus.furrow',
      'amb.farm.dusk',
      'amb.spot.birds',
      'amb.spot.dog',
      'sfx.step.soil',
      'sfx.step.wood',
      'sfx.sack.drop',
      'sfx.granule',
      'sfx.fork',
      'sfx.window.shut',
      'sfx.seed.sow',
    ]) {
      expect(g0, id).toContain(id);
    }
    expect(g0).toHaveLength(16);
    // 결말 음악 넷은 압축 상태로만 받고 정해진 하나만 디코딩한다.
    for (const id of ['mus.ending.hope', 'mus.ending.survive', 'mus.ending.broken', 'mus.ending.secret']) expect(CUES[id]?.decode).toBe('on-demand');
  });
});

describe('7절 자막', () => {
  /** 7절 표의 소리 → 신호표가 내는 자막 */
  const EXPECTED: readonly (readonly [string, CaptionKey])[] = [
    ['sfx.hail.roof', 'hail-roof'],
    ['effect:hail-muffle', 'hail-muffle'],
    ['sfx.phone.ring', 'phone-ring'],
    ['sfx.phone.ring#notify', 'phone-notify'],
    ['sfx.postman.motif', 'postman-horn'],
    ['sfx.window.shut', 'window-shut'],
    ['sfx.drill#far', 'drill-far'],
    ['effect:frogs-off', 'frogs-stop'],
    ['sfx.store.door', 'store-door'],
    ['sfx.cooler.hum', 'cooler-hum'],
    ['sfx.door.rattle', 'door-rattle'],
    ['mus.crisis', 'crisis-music'],
  ];

  const produce = (src: string): CaptionKey | null => {
    if (src.startsWith('effect:')) return EFFECT_CAPTIONS[src.slice(7) as keyof typeof EFFECT_CAPTIONS] ?? null;
    if (src.startsWith('mus.')) return CUES[src]?.captions?.['*'] ?? null;
    return captionFor(src);
  };

  it('7절 표가 든 소리를 모두 기대 표가 다룬다', () => {
    const md = section(/^## 7\. 중요한 소리의 자막/);
    const docIds = new Set<string>();
    for (const line of md.split('\n')) {
      if (!line.startsWith('| `')) continue;
      const cell = line.split('|')[1] ?? '';
      let last = '';
      for (const m of cell.matchAll(/`([^`]+)`/g)) {
        const tok = m[1] as string;
        if (tok.startsWith('#')) docIds.add(`${last}${tok}`);
        else {
          last = tok.split('#')[0] as string;
          docIds.add(tok);
        }
      }
    }
    const covered = new Set(EXPECTED.map(([s]) => s));
    // `amb.frogs` 끊김은 장면 효과 frogs-off, 먹먹함은 hail-muffle이 낸다.
    const alias: Record<string, string> = { 'amb.frogs': 'effect:frogs-off' };
    for (const id of docIds) expect(covered.has(alias[id] ?? id), id).toBe(true);
    expect(md).toContain('먹먹함');
  });

  it('신호마다 정해진 자막 키를 낸다', () => {
    for (const [src, key] of EXPECTED) expect(produce(src), src).toBe(key);
  });

  it('모든 CaptionKey를 어떤 신호나 효과가 낸다', () => {
    const produced = new Set(EXPECTED.map(([s]) => produce(s)));
    for (const key of Object.keys(CAPTION_KEYS)) expect(produced.has(key as CaptionKey), key).toBe(true);
  });

  it('미리보기·결말 흔적의 냉각기, 드릴 작동, 개구리 부재에는 자막이 없다', () => {
    expect(captionFor('sfx.cooler.hum#preview')).toBeNull();
    expect(captionFor('sfx.drill#run')).toBeNull();
    expect(EFFECT_CAPTIONS['frogs-absent']).toBeUndefined();
    expect(EFFECT_CAPTIONS['cooler-bed']).toBeUndefined();
  });
});

describe('단계 기본 조합과 앱 신호', () => {
  it('모든 AmbienceId가 실제 바탕·음악을 가리킨다', () => {
    const ids: AmbienceId[] = ['dusk', 'cold', 'dry', 'rain', 'warm', 'bright', 'title', 'intro', 'night', 'ending-hope', 'ending-survive', 'ending-broken', 'silence'];
    for (const id of ids) {
      const def = AMBIENCE[id];
      expect(def, id).toBeDefined();
      if (def.bed) expect(CUES[def.bed]?.channel, `${id} bed`).toBe('amb');
      if (def.music) expect(CUES[def.music]?.channel, `${id} music`).toBe('music');
      for (const l of def.layers ?? []) expect(CUES[l.id], `${id} layer`).toBeDefined();
    }
    expect(AMBIENCE.title.silent).toBe(true);
    expect(AMBIENCE.silence.silent).toBe(true);
    // 3절: 우박 사건의 끝 상태는 amb.after-hail이고 6번이 끝날 때까지 음악이 없다.
    expect(AMBIENCE.rain).toMatchObject({ bed: 'amb.after-hail', music: null });
    expect(AMBIENCE.night).toMatchObject({ bed: 'amb.hut-night', music: 'mus.rest' });
    expect(AMBIENCE['ending-broken']).toMatchObject({ bed: 'amb.wind-gust', music: 'mus.ending.broken' });
  });

  it('mus.furrow는 밭 사건 다섯 fx에서 같은 음악이라 끊지 않는다', () => {
    for (const id of ['dusk', 'cold', 'dry', 'warm', 'bright'] as const) expect(AMBIENCE[id].music).toBe('mus.furrow');
  });

  it('앱 신호는 알려진 신호만 내고 선택을 평가하는 소리를 붙이지 않는다', () => {
    const cues = Object.keys(AUDIO_CUE_ACTIONS) as AudioCue[];
    expect(cues).toHaveLength(14);
    for (const c of cues) {
      const a = AUDIO_CUE_ACTIONS[c];
      if (a?.signal) expect(CUES[parseSignalId(a.signal).base], c).toBeDefined();
      for (const [sid] of a?.sequence ?? []) expect(CUES[parseSignalId(sid).base], `${c} ${sid}`).toBeDefined();
      if (a?.music) expect(CUES[a.music]?.channel, c).toBe('music');
    }
    for (const c of ['stat-change', 'risk-reveal', 'enter-cost', 'reward', 'focus'] as const) expect(AUDIO_CUE_ACTIONS[c], c).toBeNull();
  });

  it('장면 효과 목록이 계약 주석의 효과를 모두 포함한다', () => {
    for (const id of ['hail-muffle', 'frogs-off', 'frogs-on', 'cooler-bed', 'confirm-duck', 'confirm-duck-end']) expect(SCENE_EFFECTS).toContain(id);
  });
});

describe('제작 도구가 만든 manifest.json(있을 때)', () => {
  const bundled = import.meta.glob<unknown>('./manifest.json', { eager: true, import: 'default' });
  const raw = bundled['./manifest.json'];

  it.runIf(raw !== undefined)('목록 형식이 맞고 모든 신호가 신호표에 있으며 구간 이름이 같다', () => {
    const { manifest, problems } = parseManifest(raw);
    expect(problems).toEqual([]);
    for (const [id, e] of Object.entries(manifest.signals)) {
      const c = CUES[id];
      expect(c, id).toBeDefined();
      if (!c) continue;
      if (c.kind === 'loop') expect(e.loop, id).not.toBeNull();
      if (c.kind === 'pack') expect(Object.keys(e.regions).sort(), id).toEqual([...(c.regions ?? [])].sort());
    }
  });
});
