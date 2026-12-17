// 소리 순수 규칙 시험: 덕킹 합성, 동시 재생·50 ms, 장면 토큰 취소, 늦은 로드, 구간·보정, 장면 조합, 묶음.
import { describe, expect, it } from 'vitest';
import { DUCK_CONFIRM, DUCK_SIGNAL, LATE_LIMIT_SECONDS } from './cues.ts';
import type { ManifestEntry } from './manifest.ts';
import { parseManifest, signalUrl } from './manifest.ts';
import {
  DUCK_IDLE,
  EMPTY_MIX,
  PendingQueue,
  SceneTokens,
  VoiceGate,
  calibrationOffset,
  duckStep,
  eagerDecodeIds,
  groupsToKeep,
  keepDecodedIds,
  lateDecision,
  musicTransition,
  parseSignalId,
  pickVariant,
  playWindow,
  regionCandidates,
  resolveMix,
  strongestDuck,
  sweepAt,
  varyParams,
  type DuckSource,
  type GateVoice,
} from './rules.ts';

const src = (key: string, spec: { music: number; amb: number; attack: number; release: number }): DuckSource => ({ key, ...spec });

describe('덕킹 합성', () => {
  it('겹치면 가장 큰 감쇠 하나만 쓴다(더하지 않는다)', () => {
    const s = [src('sig', DUCK_SIGNAL), src('confirm', DUCK_CONFIRM), src('bed', { music: -3, amb: 0, attack: 1, release: 1 })];
    expect(strongestDuck(s, 'music').db).toBe(-6);
    expect(strongestDuck(s, 'amb').db).toBe(-3);
    expect(strongestDuck([], 'music')).toEqual({ db: 0, source: null });
  });

  it('깊어질 때는 새 계기의 공격, 얕아질 때는 앞 계기의 복귀 시간을 쓴다', () => {
    const confirm = src('confirm', DUCK_CONFIRM);
    const sig = src('sig', DUCK_SIGNAL);
    let level = DUCK_IDLE;
    const a = duckStep(level, [confirm], 'music');
    expect(a).toMatchObject({ db: -3, changed: true, time: DUCK_CONFIRM.attack });
    level = a;
    const b = duckStep(level, [confirm, sig], 'music');
    expect(b).toMatchObject({ db: -6, changed: true, time: 0.08, release: 0.6 });
    level = b;
    const c = duckStep(level, [confirm], 'music');
    expect(c).toMatchObject({ db: -3, changed: true, time: 0.6 });
    level = c;
    expect(duckStep(level, [confirm], 'music').changed).toBe(false);
    const d = duckStep(level, [], 'music');
    expect(d).toMatchObject({ db: 0, changed: true, time: DUCK_CONFIRM.release });
  });

  it('양의 값은 0으로 본다(덕킹은 키우지 않는다)', () => {
    expect(strongestDuck([src('x', { music: 3, amb: 2, attack: 0.1, release: 0.1 })], 'music').db).toBe(0);
  });
});

describe('동시 재생과 50 ms 제한', () => {
  const v = (vid: number, cue: string, started: number, stealable = true, channel: GateVoice['channel'] = 'sfx'): GateVoice => ({ vid, cue, channel, started, stealable });

  it('같은 신호를 50 ms 안에 다시 내지 않는다', () => {
    const gate = new VoiceGate();
    expect(gate.check([], 'sfx.hoe', 'sfx.hoe', 'sfx', 1.0, 3, 12).ok).toBe(true);
    gate.note('sfx.hoe', 1.0);
    expect(gate.check([], 'sfx.hoe', 'sfx.hoe', 'sfx', 1.049, 3, 12)).toEqual({ ok: false, reason: 'too-soon' });
    expect(gate.check([], 'sfx.hoe', 'sfx.hoe', 'sfx', 1.05, 3, 12).ok).toBe(true);
    // 구간이 다르면 다른 신호다(별 잇기 음 1→2).
    gate.note('sfx.star.link#1', 2.0);
    expect(gate.check([], 'sfx.star.link#2', 'sfx.star.link', 'sfx', 2.01, 3, 12).ok).toBe(true);
  });

  it('신호별 상한을 넘으면 가장 오래된 것을 빼앗는다(걸음 2)', () => {
    const gate = new VoiceGate();
    const active = [v(1, 'sfx.step.soil', 0.1), v(2, 'sfx.step.soil', 0.5)];
    expect(gate.check(active, 'sfx.step.soil', 'sfx.step.soil', 'sfx', 1, 2, 12)).toEqual({ ok: true, steal: [1] });
    expect(gate.check(active, 'sfx.stake.hit', 'sfx.stake.hit', 'sfx', 1, 4, 12)).toEqual({ ok: true, steal: [] });
  });

  it('채널 상한(sfx 12)을 넘으면 원샷을 빼앗고, 빼앗을 것이 없으면 거절한다', () => {
    const gate = new VoiceGate();
    const twelve = Array.from({ length: 12 }, (_, i) => v(i + 1, `c${i}`, i));
    expect(gate.check(twelve, 'new', 'new', 'sfx', 20, 3, 12)).toEqual({ ok: true, steal: [1] });
    const plan = Array.from({ length: 8 }, (_, i) => v(i + 1, `bed${i}`, i, false, 'amb'));
    expect(gate.check(plan, 'amb.spot.dog', 'amb.spot.dog', 'amb', 20, 3, 8)).toEqual({ ok: false, reason: 'channel-full' });
    const cueFull = [v(1, 'x', 0, false), v(2, 'x', 1, false), v(3, 'x', 2, false)];
    expect(gate.check(cueFull, 'x', 'x', 'sfx', 5, 3, 12)).toEqual({ ok: false, reason: 'cue-full' });
  });

  it('신호별 빼앗기와 채널 빼앗기를 함께 셈한다', () => {
    const gate = new VoiceGate();
    const active = [v(1, 'a', 0), v(2, 'a', 1), v(3, 'a', 2), v(4, 'b', 3)];
    expect(gate.check(active, 'a', 'a', 'sfx', 9, 3, 4)).toEqual({ ok: true, steal: [1] });
  });
});

describe('장면 토큰과 예약', () => {
  it('clearScene에 해당하는 dropScene은 장면 원샷 예약만 지운다', () => {
    const tokens = new SceneTokens();
    const q = new PendingQueue<string>();
    q.add('phone', 2.0, tokens.current);
    q.add('ui', 1.0, null);
    q.add('bike', 1.5, tokens.current);
    expect(q.nextDue).toBe(1.0);
    tokens.next();
    expect(tokens.isCurrent(1)).toBe(false);
    expect(tokens.isCurrent(null)).toBe(true);
    expect(q.dropScene()).toBe(2);
    expect(q.takeDue(10).map((p) => p.value)).toEqual(['ui']);
    expect(q.size).toBe(0);
  });

  it('도래한 항목을 시각 순서로 꺼내고 미리 보기 창을 지킨다', () => {
    const q = new PendingQueue<string>();
    q.add('c', 3, 1);
    q.add('a', 1, 1);
    q.add('b', 2, 1);
    q.add('a2', 1, 1);
    expect(q.takeDue(0.9).length).toBe(0);
    expect(q.takeDue(0.98, 0.03).map((p) => p.value)).toEqual(['a', 'a2']);
    expect(q.takeDue(2.5).map((p) => p.value)).toEqual(['b']);
    expect(q.dropWhere((p) => p.value === 'c')).toBe(1);
    expect(q.nextDue).toBeNull();
  });
});

describe('늦은 로드', () => {
  it('신호 시각보다 150 ms 넘게 늦으면 원샷을 건너뛴다', () => {
    expect(LATE_LIMIT_SECONDS).toBe(0.15);
    expect(lateDecision(10, 10)).toBe('play');
    expect(lateDecision(10, 10.15)).toBe('play');
    expect(lateDecision(10, 10.151)).toBe('skip');
    expect(lateDecision(10, 9.9)).toBe('play');
  });
});

const entry = (regions: Record<string, { start: number; end: number }>, duration = 4): ManifestEntry => ({
  file: 'x.mp3',
  hash: 'abcdef01',
  bytes: 100,
  channels: 1,
  duration,
  loop: null,
  regions,
});

describe('구간 선택과 지연 보정', () => {
  const pack = entry({ 'main.1': { start: 0, end: 0.33 }, 'main.2': { start: 0.53, end: 0.86 }, soft: { start: 1.06, end: 1.49 } });

  it('구간 없이 부르면 main.*, #이름이면 그 이름(또는 이름.*)', () => {
    expect(regionCandidates(pack, null)).toEqual(['main.1', 'main.2']);
    expect(regionCandidates(pack, 'soft')).toEqual(['soft']);
    expect(regionCandidates(pack, 'nope')).toEqual([]);
    const named = entry({ sow: { start: 0, end: 1.1 }, plant: { start: 1.3, end: 2.4 } });
    expect(regionCandidates(named, null)).toEqual(['sow']);
    expect(regionCandidates(entry({}), null)).toEqual([]);
  });

  it('변형을 무작위로 고르되 바로 앞 변형을 피한다', () => {
    expect(pickVariant(['a', 'b'], 'a', () => 0.99)).toBe('b');
    expect(pickVariant(['a', 'b', 'c'], 'b', () => 0)).toBe('a');
    expect(pickVariant(['a'], 'a', () => 0.5)).toBe('a');
    expect(pickVariant([], undefined, () => 0)).toBeUndefined();
  });

  it('구간 시작에 디코더 지연 d를 더하고 길이는 구간 길이다', () => {
    const w = playWindow(pack, 'soft', 0.012, () => 0);
    expect(w?.region).toBe('soft');
    expect(w?.offset).toBeCloseTo(1.072, 6);
    expect(w?.duration).toBeCloseTo(0.43, 6);
    expect(playWindow(pack, 'missing', 0, () => 0)).toBeNull();
    const once = entry({});
    expect(playWindow(once, null, 0.02, () => 0)).toEqual({ offset: 0.02, duration: null, region: null });
    expect(playWindow(once, 'far', 0, () => 0)).toBeNull();
    expect(playWindow(once, null, -0.01, () => 0)?.offset).toBe(0);
  });

  it('보정 파일의 충격 위치로 d를 잰다(±80 ms 밖이거나 충격이 없으면 0)', () => {
    const sr = 48000;
    const make = (at: number): Float32Array => {
      const x = new Float32Array(sr * 0.3);
      x[Math.round(at * sr)] = 0.5;
      return x;
    };
    expect(calibrationOffset(make(0.1), sr)).toBeCloseTo(0, 6);
    expect(calibrationOffset(make(0.125), sr)).toBeCloseTo(0.025, 4);
    expect(calibrationOffset(make(0.2), sr)).toBe(0);
    expect(calibrationOffset(new Float32Array(100), sr)).toBe(0);
  });

  it('흔들림은 속도 ±3%, 음량 ±1.5 dB 안이다', () => {
    for (const r of [0, 0.25, 0.5, 0.999]) {
      const p = varyParams(() => r);
      expect(Math.abs(p.rate - 1)).toBeLessThanOrEqual(0.03 + 1e-12);
      expect(Math.abs(p.gainDb)).toBeLessThanOrEqual(1.5 + 1e-12);
    }
  });

  it('팬 경로를 선형으로 보간한다', () => {
    expect(sweepAt([-0.6, 0.6], 0.5)).toBeCloseTo(0);
    expect(sweepAt([-0.6, 0.6, -0.6], 0.5)).toBeCloseTo(0.6);
    expect(sweepAt([0.3], 0.7)).toBe(0.3);
  });

  it('신호 ID의 구간을 나눈다', () => {
    expect(parseSignalId('sfx.drill#far')).toEqual({ base: 'sfx.drill', region: 'far' });
    expect(parseSignalId('sfx.coin')).toEqual({ base: 'sfx.coin', region: null });
    expect(parseSignalId('sfx.coin#')).toEqual({ base: 'sfx.coin', region: null });
  });
});

describe('장면 조합(3절)', () => {
  it('단계 기본: 밭 저녁은 바탕·furrow, 병해는 개구리 층 0 dB, 8번은 −8 dB', () => {
    expect(resolveMix({ ...EMPTY_MIX, base: 'dusk' })).toMatchObject({ bed: 'amb.farm.dusk', layers: [], music: 'mus.furrow' });
    expect(resolveMix({ ...EMPTY_MIX, base: 'warm' }).layers).toEqual([{ id: 'amb.frogs', gainDb: 0 }]);
    expect(resolveMix({ ...EMPTY_MIX, base: 'bright' }).layers).toEqual([{ id: 'amb.frogs', gainDb: -8 }]);
  });

  it('개구리 끄기·부재는 층을 뺀다', () => {
    expect(resolveMix({ ...EMPTY_MIX, base: 'warm', frogs: 'off' }).layers).toEqual([]);
    expect(resolveMix({ ...EMPTY_MIX, base: 'bright', frogs: 'absent' }).layers).toEqual([]);
  });

  it('장면 덮어쓰기: 소형 무대 바탕은 층을 대신하고, none은 비운다', () => {
    const m = resolveMix({ ...EMPTY_MIX, base: 'warm', sceneAmb: 'amb.meeting' });
    expect(m).toMatchObject({ bed: 'amb.meeting', layers: [], music: 'mus.furrow' });
    expect(m.ducks.map((d) => [d.key, d.music])).toEqual([['bed:amb.meeting', -3]]);
    expect(resolveMix({ ...EMPTY_MIX, base: 'rain', sceneAmb: 'amb.hail', sceneMus: 'none' })).toMatchObject({ bed: 'amb.hail', music: null });
    expect(resolveMix({ ...EMPTY_MIX, base: 'dusk', sceneAmb: 'none' }).bed).toBeNull();
  });

  it('고비·결말 음악은 환경을 −6 dB 낮추고, 서리 밤 바탕은 음악을 −6 dB 낮춘다', () => {
    const crisis = resolveMix({ ...EMPTY_MIX, base: 'bright', cueMusic: 'mus.crisis' });
    expect(crisis.music).toBe('mus.crisis');
    expect(crisis.ducks.find((d) => d.key === 'music:mus.crisis')?.amb).toBe(-6);
    expect(resolveMix({ ...EMPTY_MIX, base: 'ending-hope' }).ducks.find((d) => d.key.startsWith('music:'))?.amb).toBe(-6);
    expect(resolveMix({ ...EMPTY_MIX, base: 'cold', sceneAmb: 'amb.frost-night' }).ducks[0]).toMatchObject({ music: -6, amb: 0 });
  });

  it('장면 음악이 앱 신호 음악보다 앞서고, 확정 덕킹은 음악 −3 dB', () => {
    const m = resolveMix({ ...EMPTY_MIX, base: 'bright', cueMusic: 'mus.crisis', sceneMus: 'mus.furrow', confirmDuck: true });
    expect(m.music).toBe('mus.furrow');
    expect(m.ducks.find((d) => d.key === 'confirm')).toMatchObject({ music: -3, amb: 0 });
  });

  it('타이틀·현실 속 이야기는 덮어쓰기·냉각기와 무관하게 모두 비운다', () => {
    for (const base of ['title', 'silence'] as const) {
      expect(resolveMix({ ...EMPTY_MIX, base, sceneAmb: 'amb.office', sceneMus: 'mus.rest', cooler: true })).toMatchObject({ bed: null, layers: [], music: null });
    }
    expect(resolveMix(EMPTY_MIX)).toMatchObject({ bed: null, music: null });
  });

  it('결말 흔적 냉각기 바탕은 −12 dB 층이다', () => {
    expect(resolveMix({ ...EMPTY_MIX, base: 'ending-survive', cooler: true }).layers).toEqual([{ id: 'sfx.cooler.hum', gainDb: -12 }]);
  });

  it('음악 전환: 고비·결말은 앞 음악이 줄어든 뒤 들어오고, furrow는 2.0 s 페이드인', () => {
    expect(musicTransition('mus.crisis', true, null, 1)).toEqual({ fadeOut: 1.5, startDelay: 1.5, fadeIn: 0.6 });
    expect(musicTransition('mus.ending.hope', true, null, 2)).toEqual({ fadeOut: 2, startDelay: 2, fadeIn: 0.05 });
    expect(musicTransition('mus.ending.hope', false, null, 2).startDelay).toBe(0);
    expect(musicTransition('mus.furrow', true, null, 1)).toEqual({ fadeOut: 1, startDelay: 0, fadeIn: 2 });
    expect(musicTransition(null, true, 0.8, 1)).toEqual({ fadeOut: 0.8, startDelay: 0, fadeIn: 0.8 });
  });
});

describe('불러오기 묶음', () => {
  it('지금 묶음과 다음 묶음을 둔다', () => {
    expect([...groupsToKeep(0)]).toEqual(['G0', 'G1']);
    expect([...groupsToKeep(5)]).toEqual(['G5']);
  });

  it('미리 디코딩은 원샷·구간 묶음만(음악·큰 바탕·보정 파일 제외)', () => {
    const ids = eagerDecodeIds(new Set(['G0']));
    expect(ids).toContain('sfx.window.shut');
    expect(ids).toContain('amb.spot.birds');
    expect(ids).not.toContain('mus.furrow');
    expect(ids).not.toContain('amb.farm.dusk');
    expect(ids).not.toContain('sys.calibrate');
    // 공용 묶음은 어느 묶음에서나 둔다.
    expect(eagerDecodeIds(new Set(['G4']))).toContain('sfx.ui.preview');
    expect(keepDecodedIds(4).has('mus.furrow')).toBe(true);
    expect(keepDecodedIds(4).has('sfx.window.shut')).toBe(false);
  });
});

describe('소리 목록 형식', () => {
  it('잘못된 항목만 빼고 이유를 남긴다', () => {
    const { manifest, problems } = parseManifest({
      version: 1,
      signals: {
        'sfx.coin': { file: 'sfx.coin.mp3', hash: '0123abcd', bytes: 4000, channels: 1, duration: 0.5, loop: null, regions: {} },
        'mus.furrow': { file: 'mus.furrow.mp3', hash: '89abcdef', bytes: 9, channels: 2, duration: 40.508, loop: { start: 0.25, end: 40.258 }, regions: {} },
        'sfx.bad': { file: '../x.mp3', hash: 'zz', channels: 1, duration: 1 },
        'sfx.drill': { file: 'sfx.drill.mp3', hash: '0123abcd', channels: 1, duration: 3.4, loop: null, regions: { far: { start: 0, end: 0.93 }, run: { start: 2, end: 1 } } },
      },
    });
    expect(Object.keys(manifest.signals).sort()).toEqual(['mus.furrow', 'sfx.coin', 'sfx.drill']);
    expect(Object.keys(manifest.signals['sfx.drill']?.regions ?? {})).toEqual(['far']);
    expect(problems).toEqual(['sfx.bad: file', 'sfx.drill#run: 구간']);
    expect(parseManifest(undefined)).toEqual({ manifest: { version: 1, signals: {} }, problems: [] });
    expect(parseManifest({ version: 2, signals: {} }).problems).toHaveLength(1);
  });

  it('요청 URL은 assetBase + audio/ + 파일 + ?v=해시', () => {
    const e = entry({});
    expect(signalUrl('./assets/', e)).toBe('./assets/audio/x.mp3?v=abcdef01');
    expect(signalUrl('/base/assets', e)).toBe('/base/assets/audio/x.mp3?v=abcdef01');
  });
});
