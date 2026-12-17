// 앱 데이터(src/data/story02.ts)를 원고 구조와 같은 모양으로 바꾸고, 원고에 없는 항목을 시제품과 대조한다.
// 부수 효과 없는 순수 함수만 둔다. Vitest와 npm run story:02가 함께 쓴다.

/** 원고 파서(manuscript.mjs)의 doc과 같은 모양으로 바꾼다. 원고에 없는 항목(표정·일 세부·인터뷰 등)은 뺀다. */
export function projectStory(story) {
  const byId = new Map(story.events.map((e) => [e.id, e]));
  const title = (id) => byId.get(id)?.title;
  const choice = (c) => {
    const out = { l: c.l };
    if (c.set) out.set = c.set;
    if (c.rest) out.rest = true;
    if (c.bond) out.bond = true;
    if (c.risk) {
      out.risk = {
        p: c.risk.p,
        note: c.risk.note,
        ok: { d: [...c.risk.ok.d], r: c.risk.ok.r },
        fail: { d: [...c.risk.fail.d], r: c.risk.fail.r },
      };
    } else {
      out.d = [...c.d];
      out.r = c.r;
    }
    if (c.alt) out.alt = { if: c.alt.if, l: c.alt.l, d: [...c.alt.d], r: c.alt.r };
    return out;
  };
  return {
    number: story.id,
    title: story.title,
    character: story.character,
    role: story.role,
    sdg: { goal: story.sdg.goal, title: story.sdg.title },
    cine: story.intro.cine,
    intro: story.intro.text,
    labels: [...story.labels],
    start: [...story.start],
    limit: story.limit,
    hope: { idx: story.hope.idx, min: story.hope.min, floor: story.hope.floor },
    secretNeed: [...story.secretNeed],
    work: {
      place: title(story.work.eventId),
      title: story.work.title,
      how: story.work.how,
      resource: story.labels[story.work.resourceIdx],
    },
    rest: { title: story.rest.title, how: story.rest.how },
    order: story.slots.map((s) => (typeof s === 'string' ? title(s) : s.map(title).join(' 또는 '))),
    slots: story.slots.map((s) => (typeof s === 'string' ? s : [...s])),
    events: story.events.map((e) => ({
      slot: e.slot,
      id: e.id,
      title: e.title,
      tags: [...e.tags],
      scene: e.scene,
      fx: e.fx,
      text: e.text,
      echo: e.echo.map((x) => ({ if: x.if, text: x.text })),
      postman: e.postman,
      enter: e.enter.map((x) => ({ if: x.if, d: [...x.d], note: x.note })),
      choices: e.choices.map(choice),
    })),
    endings: Object.fromEntries(['hope', 'survive', 'broken', 'secret'].map((k) => [k, { ...story.endings[k] }])),
    reward: story.reward,
    epilogue: story.epilogue.map((x) => ({ if: x.if, text: x.text })),
    epilogueMax: story.epilogueMax,
    letter: story.letter ? { ...story.letter } : null,
    reality: { text: story.reality.text, question: story.reality.question },
  };
}

/** 키 순서와 undefined 값을 무시한 비교용 문자열 */
export function canonical(value) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .filter((k) => v[k] !== undefined)
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

/** 두 값이 다른 경로 목록(최대 limit개). 보고용이다. */
export function diffPaths(a, b, path = '', out = [], limit = 20) {
  if (out.length >= limit) return out;
  if (canonical(a) === canonical(b)) return out;
  const objA = a && typeof a === 'object';
  const objB = b && typeof b === 'object';
  if (!objA || !objB || Array.isArray(a) !== Array.isArray(b)) {
    out.push({ path: path || '(root)', a, b });
    return out;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out, limit);
  return out;
}

/**
 * 원고에 없어 HTML에서 옮겨 적은 항목을 시제품과 대조한다.
 * @param {any} story src/data/story02.ts의 STORY02
 * @param {ReturnType<import('./prototype.mjs').extractPrototype>} proto
 */
export function compareStoryToPrototype(story, proto) {
  const issues = [];
  const check = (field, data, html) => {
    if (canonical(data) !== canonical(html)) issues.push({ where: 'src/data/story02.ts', field, doc: data, html });
  };
  const { st, work, rest, interview } = proto;
  check('intro.voice', story.intro.voice, proto.voice);
  check('intro.roleCard', story.intro.roleCard, proto.roleCard);
  check('sdg.title', story.sdg.title, proto.goalTitle);
  check('sdg.kGoal', story.sdg.kGoal, proto.kGoal);
  check('id', story.id, st.id);
  check('mood', Object.fromEntries(story.events.map((e) => [e.id, e.mood])), proto.mood);
  check(
    'work',
    {
      eventId: story.work.eventId,
      kind: story.work.kind,
      resourceIdx: story.work.resourceIdx,
      title: story.work.title,
      how: story.work.how,
      good: story.work.good,
      bad: story.work.bad,
      left: story.work.left,
      right: story.work.right,
    },
    { eventId: work.ev, kind: work.kind, resourceIdx: work.idx, title: work.title, how: work.how, good: work.good, bad: work.bad, left: work.L, right: work.R },
  );
  check('work.items/seconds', [story.work.items, story.work.secondsPerItem.easy, story.work.secondsPerItem.normal], proto.sortParams);
  check('work.goodChance', [story.work.goodChance], proto.sortGoodChance);
  check('rest', { kind: story.rest.kind, title: story.rest.title, how: story.rest.how }, rest);
  check('rest.stars', [story.rest.stars], proto.starsParams);
  check('rest.score', [story.rest.minAccuracy, story.rest.missPenalty], proto.starsScore);
  check('reality.interview', story.reality.interview, interview?.interview);
  check('reality.ksdg', story.reality.ksdg, interview?.ksdg);
  check('reality.notice', story.reality.notice, proto.atlasNotice);
  check('reality.interviewSource', story.reality.interviewSource, proto.interviewSource);
  return issues;
}
