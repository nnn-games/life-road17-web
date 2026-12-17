// M0 기준 고정 도구 · 02 원고와 검토용 HTML v13의 STAGES[2]를 대조하고 고정 경로를 재계산한다.
//
// 실행: npm run story:02  (또는 node tools/story-02-baseline.mjs [--json 출력경로])
//
// - 검토용 HTML은 이 도구만 읽는다. 앱 번들과 배포물에는 포함하지 않는다.
// - 시제품의 순수 판정 함수(lrRng, stageRun, choiceView, clampStats, stageEnding) 원문을 격리된 vm 문맥에서 실행한다.
//   DOM·저장소·네트워크에는 접근하지 않는다.
// - 앱 데이터(src/data/story02.ts)와 규칙(src/game)도 원고·HTML과 대조한다. Node가 .ts를 직접 읽지 못하면 미확인으로 남긴다.
// - 불일치가 하나라도 있으면 종료 코드 1을 돌려준다.
// - 부품은 tools/story02/에 있다. 이 파일을 다른 모듈에서 가져오면 아무것도 실행하지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareManuscript, same } from './story02/compare.mjs';
import { ENDING_NAMES, FIXED_INPUTS } from './story02/fixed-inputs.mjs';
import { parseManuscript } from './story02/manuscript.mjs';
import { extractPrototype } from './story02/prototype.mjs';
import { createReplay } from './story02/replay.mjs';
import { parseRouteRows, splitRoute } from './story02/routes.mjs';
import { canonical, compareStoryToPrototype, diffPaths, projectStory } from './story02/story-data.mjs';

export { FIXED_INPUTS } from './story02/fixed-inputs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PATHS = {
  html: 'reference/LifeRoad17_게임_v13.html',
  story: 'docs/features/stories/02.md',
  routes: 'docs/verification/story-routes.md',
};
const STAGE_ID = 2;

/** 원고·HTML·재현표를 대조하고 고정 경로를 재계산한다. 결과 보고서를 돌려준다. */
export function runBaseline({ htmlRaw, md, routesMd }) {
  const { doc, issues: parseIssues } = parseManuscript(md);
  const proto = extractPrototype(htmlRaw, STAGE_ID);
  const { st, work, rest } = proto;
  const { issues: compareIssues, counts, eventRows } = compareManuscript(doc, proto);
  const issues = [...parseIssues, ...compareIssues];
  const replay = createReplay(st, proto.rules);
  const tryReplay = (where, events, route) => {
    try {
      return replay(events, route);
    } catch (error) {
      issues.push({ where, field: 'route', doc: { events, route }, html: error.message });
      return null;
    }
  };

  // ───────── 경로 재계산 (시제품 choose()의 판정 순서와 같다. 일·쉼·소포·인연 보너스는 제외)
  const routeResults = [];
  const routeRows = parseRouteRows(routesMd, '02');
  if (routeRows.length !== 4) issues.push({ where: 'story-routes.md', field: '02 rows', doc: routeRows.length, html: 4 });
  for (const row of routeRows) {
    const r = tryReplay(`route ${row.route}`, row.events, row.route);
    if (!r) continue;
    const ok = r.ending === row.ending && same(r.stats, row.stats);
    routeResults.push({
      source: 'story-routes.md',
      events: row.events.join(' · '),
      route: row.route,
      want: { ending: row.ending, stats: row.stats },
      got: { ending: r.ending, stats: r.stats },
      ok,
    });
    if (!ok) issues.push({ where: `route ${row.route}`, field: 'story-routes', doc: { ending: row.ending, stats: row.stats }, html: { ending: r.ending, stats: r.stats } });
  }
  const coveredBranches = new Set();
  const coveredEndings = new Set();
  for (const t of FIXED_INPUTS) {
    const r = tryReplay(t.id, t.events, t.route);
    if (!r) continue;
    const ok = r.ending === t.ending && same(r.stats, t.stats);
    const branches = r.trace
      .filter((x) => x.alt || x.enter)
      .map((x) => (x.enter ? `${x.n} ${x.id} 진입 ${x.enter}` : `${x.n} ${x.id} ${x.pick} 대체`));
    for (const x of r.trace) {
      if (x.alt) coveredBranches.add(`alt:${x.id}:${x.pick[0]}`);
      if (x.enter) coveredBranches.add(`enter:${x.id}:${x.enter}`);
    }
    coveredEndings.add(r.ending);
    routeResults.push({ source: t.id, events: t.events.join(' · '), route: t.route, want: { ending: t.ending, stats: t.stats }, got: { ending: r.ending, stats: r.stats }, branches, ok });
    if (!ok) issues.push({ where: t.id, field: 'fixed input', doc: t, html: { ending: r.ending, stats: r.stats } });
  }
  const allBranches = Object.values(st.ev).flatMap((ev) => [
    ...ev.c.flatMap((c, i) => (c.alt ? [`alt:${ev.id}:${'ABC'[i]}`] : [])),
    ...(ev.enter ?? []).map((e) => `enter:${ev.id}:${e.if}`),
  ]);
  const missingBranches = allBranches.filter((b) => !coveredBranches.has(b));
  if (missingBranches.length) issues.push({ where: 'FIXED_INPUTS', field: 'branch coverage', doc: [...coveredBranches], html: missingBranches });
  if (coveredEndings.size !== 4) issues.push({ where: 'FIXED_INPUTS', field: 'ending coverage', doc: [...coveredEndings], html: 4 });
  // 수용 기준의 개별 값
  const p1 = tryReplay('P1', ['frost', 'hail'], 'B');
  const checks = [
    { id: 'P1 첫 B 확정', want: [47, 54, 47, 40], got: p1?.stats },
    { id: 'P3 확률 경계', want: 0.45, got: st.ev.harvest.c[1].risk.p },
    { id: '시작값', want: [52, 60, 50, 30], got: st.start },
  ];
  for (const c of checks) if (!same(c.want, c.got)) issues.push({ where: c.id, field: 'value', doc: c.want, html: c.got });

  return {
    report: {
      source: { html: PATHS.html, story: PATHS.story, routes: PATHS.routes },
      counts,
      events: eventRows,
      routes: routeResults,
      checks,
      issues,
      htmlOnly: {
        sound: { key: st.sound.key, ambience: st.sound.ambience },
        art: st.art,
        work: { kind: work.kind, good: work.good, bad: work.bad, L: work.L, R: work.R },
        rest: { kind: rest.kind },
      },
    },
    doc,
    proto,
    replay,
    coverage: { branches: allBranches.length - missingBranches.length, total: allBranches.length, endings: coveredEndings.size },
  };
}

/**
 * 앱 데이터·규칙을 원고와 시제품에 대조한다. 앱 모듈은 .ts라서 Node의 타입 제거 기능이 필요하다.
 * @returns {Promise<{ status: 'checked', issues: object[], lines: string[], summary: object } | { status: 'skipped', reason: string }>}
 */
export async function checkAppModules({ doc, proto, replay }) {
  let data;
  let game;
  try {
    data = await import(pathToFileURL(resolve(ROOT, 'src/data/story02.ts')).href);
    game = await import(pathToFileURL(resolve(ROOT, 'src/game/index.ts')).href);
  } catch (error) {
    return { status: 'skipped', reason: `${error.code ?? error.name}: ${error.message.split('\n')[0]}` };
  }
  const { STORY02 } = data;
  const issues = [];
  const lines = [];

  // 1. 원고 항목과 HTML 전용 항목
  const projected = projectStory(STORY02);
  for (const d of canonical(projected) === canonical(doc) ? [] : diffPaths(projected, doc)) {
    issues.push({ where: 'src/data/story02.ts', field: `원고 ${d.path}`, doc: d.b, html: d.a });
  }
  const htmlOnly = compareStoryToPrototype(STORY02, proto);
  issues.push(...htmlOnly);

  // 2. 난수와 돌발 배정: 같은 시드에서 시제품 lrRng·stageRun과 같은 값
  const { lrRng, stageRun } = proto.rules;
  let rngMismatch = 0;
  let assignMismatch = 0;
  const seeds = 500;
  for (let i = 0; i < seeds; i++) {
    const seed = (Math.imul(i + 1, 2654435761) >>> 0) ^ 0x5bd1e995;
    const s = seed >>> 0;
    const a = lrRng(s);
    const b = game.lrRng(s);
    for (let k = 0; k < 8; k++) if (a() !== b()) rngMismatch++;
    const want = stageRun(proto.st, lrRng(s)).map((e) => Object.keys(proto.st.ev).find((k) => proto.st.ev[k] === e));
    if (!same(game.newRun(s).events, want)) assignMismatch++;
  }
  if (rngMismatch) issues.push({ where: 'src/game/rng.ts', field: 'lrRng', doc: 0, html: rngMismatch });
  if (assignMismatch) issues.push({ where: 'src/game/rules.ts', field: 'newRun events', doc: 0, html: assignMismatch });

  // 3. 판정: 고정 경로와 무작위 경로를 앱 규칙과 시제품 판정 함수로 각각 계산해 비교
  const playApp = (events, route) => {
    let s = game.newRun(1, { events });
    for (const p of splitRoute(route)) {
      const r = game.confirmChoice(s, p.index, { minigames: false, draw: p.outcome ? () => (p.outcome === 'ok' ? 0 : 0.999999) : undefined });
      if (!r.ok) throw new Error(`${route}: ${r.reason}`);
      s = r.state;
    }
    return { stats: [...s.stats], ending: s.ending ? ENDING_NAMES[s.ending.kind] : '진행 중' };
  };
  let fixedMismatch = 0;
  for (const t of FIXED_INPUTS) {
    const got = playApp(t.events, t.route);
    if (got.ending !== t.ending || !same(got.stats, t.stats)) {
      fixedMismatch++;
      issues.push({ where: `src/game ${t.id}`, field: 'fixed input', doc: t, html: got });
    }
  }
  const fuzz = 3000;
  let fuzzMismatch = 0;
  const pick = lrRng(0x02020202);
  for (let i = 0; i < fuzz; i++) {
    const seed = (pick() * 4294967296) >>> 0;
    let s = game.newRun(seed);
    let route = '';
    while (!s.ending) {
      const index = Math.floor(pick() * 3);
      const r = game.confirmChoice(s, index, { minigames: false });
      if (!r.ok) throw new Error(r.reason);
      route += 'ABC'[index] + (r.outcome.risk ? (r.outcome.risk.success ? '+' : '−') : '');
      s = r.state;
    }
    const events = game.assignedRandomEvents(s);
    const want = replay(events, route);
    if (want.ending !== ENDING_NAMES[s.ending.kind] || !same(want.stats, [...s.stats])) {
      fuzzMismatch++;
      if (fuzzMismatch <= 5) issues.push({ where: `src/game seed ${seed}`, field: 'fuzz route', doc: { events, route, ending: want.ending, stats: want.stats }, html: { ending: s.ending.kind, stats: s.stats } });
    }
  }

  lines.push(`${issues.length ? '불일치' : '일치'} · src/data/story02.ts · 원고 항목 ${diffPaths(projected, doc).length ? '불일치' : '일치'}, HTML 전용 항목 ${htmlOnly.length ? `불일치 ${htmlOnly.length}` : '일치'}(소개 카드·표정·일·쉼·인터뷰·K-SDGs)`);
  lines.push(`${rngMismatch + assignMismatch ? '불일치' : '일치'} · src/game 난수·돌발 배정 · 시드 ${seeds}개`);
  lines.push(`${fixedMismatch + fuzzMismatch ? '불일치' : '일치'} · src/game 판정 · 고정 입력 ${FIXED_INPUTS.length}개, 무작위 경로 ${fuzz}개(불일치 ${fuzzMismatch})`);
  return { status: 'checked', issues, lines, summary: { storyData: issues.length, seeds, fuzz, fuzzMismatch, fixedMismatch, rngMismatch, assignMismatch } };
}

async function main() {
  const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
  const { report, coverage, doc, proto, replay } = runBaseline({ htmlRaw: read(PATHS.html), md: read(PATHS.story), routesMd: read(PATHS.routes) });
  const app = await checkAppModules({ doc, proto, replay });
  if (app.status === 'checked') report.issues.push(...app.issues);
  report.app = app.status === 'checked' ? { status: app.status, ...app.summary } : app;

  const jsonIndex = process.argv.indexOf('--json');
  if (jsonIndex > 0 && process.argv[jsonIndex + 1]) writeFileSync(process.argv[jsonIndex + 1], JSON.stringify(report, null, 2));

  const { counts, routes, checks, issues } = report;
  console.log(`02 데이터 대조 · 사건 ${counts.events}, 기본 선택 ${counts.choices}, 조건부 대체 ${counts.alts}, 진입 효과 ${counts.enters}, 회상 ${counts.echoes}, 우체부 ${counts.yun}, 고비 ${counts.crisis}, 확률 선택 ${counts.risk}`);
  for (const r of routes) {
    console.log(`${r.ok ? '일치' : '불일치'} · ${r.source} · ${r.events} · ${r.route} → ${r.got.ending} ${r.got.stats.join('/')}${r.branches ? ` · ${r.branches.join(', ')}` : ''}`);
  }
  for (const c of checks) console.log(`${same(c.want, c.got) ? '일치' : '불일치'} · ${c.id} · ${JSON.stringify(c.got)}`);
  console.log(`고정 입력 범위 · 분기 ${coverage.branches}/${coverage.total} · 결말 ${coverage.endings}/4`);
  if (app.status === 'checked') for (const line of app.lines) console.log(line);
  else console.log(`미확인 · src/data·src/game 대조 · 이 Node에서 .ts를 직접 읽지 못했습니다(${app.reason}). Node 22.18 이상 또는 24에서 다시 실행하세요.`);
  if (issues.length) {
    for (const i of issues) console.error('불일치', JSON.stringify(i));
    console.error(`불일치 ${issues.length}건`);
    process.exitCode = 1;
  } else {
    console.log('불일치 0건');
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
const selfPath = fileURLToPath(import.meta.url);
if (process.platform === 'win32' ? invokedPath.toLowerCase() === selfPath.toLowerCase() : invokedPath === selfPath) {
  await main();
}
