// 원고 구조(manuscript.mjs)와 시제품 STAGES[n]·WORK·REST를 항목별로 대조한다. 부수 효과 없는 순수 함수다.

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CHOICE_KEYS = ['l', 'set', 'd', 'r', 'rest', 'bond', 'risk', 'alt'];
const EVENT_KEYS = ['t', 'text', 'scene', 'fx', 'c', 'echo', 'yun', 'enter', 'crisis', 'id'];
const asFlag = (v) => (v ? 1 : undefined);

/**
 * @param {ReturnType<import('./manuscript.mjs').parseManuscript>['doc']} doc 원고 구조
 * @param {{ st: any, work: any, rest: any }} proto 시제품 데이터
 */
export function compareManuscript(doc, proto) {
  const { st, work, rest } = proto;
  const issues = [];
  const check = (where, field, docValue, data) => {
    if (!same(docValue, data)) issues.push({ where, field, doc: docValue, html: data });
  };

  check('stage', 'title', doc.title, st.title);
  check('stage', 'role', doc.role, st.role);
  check('stage', 'labels', doc.labels, st.labels);
  check('stage', 'start', doc.start, st.start);
  check('stage', 'hope', doc.hope, st.hope);
  check('stage', 'limit', doc.limit, st.limit);
  check('stage', 'secret.need', doc.secretNeed, st.endings.secret.need);
  check('stage', 'cine.intro', doc.cine, st.cine.intro.replace(/\n/g, ' '));
  check('stage', 'intro', doc.intro, st.intro);
  const slotTitles = st.slots.map((s) => (Array.isArray(s) ? s.map((k) => st.ev[k].t).join(' 또는 ') : st.ev[s].t));
  check('stage', 'slots', doc.order, slotTitles);
  check('stage', 'slot groups', doc.slots, st.slots);

  const counts = { events: 0, choices: 0, alts: 0, enters: 0, echoes: 0, yun: 0, crisis: 0, risk: 0, sets: 0, rest: 0, bond: 0 };
  const eventRows = [];
  for (const e of doc.events) {
    const ev = st.ev[e.id];
    const tag = { random: '돌발', crisis: '고비', work: '일' }[e.tags[0]] ?? '';
    if (!ev) {
      issues.push({ where: `${String(e.slot).padStart(2, '0')} · ${e.title}`, field: 'id', doc: e.id, html: 'missing' });
      continue;
    }
    const w = `${String(e.slot).padStart(2, '0')} ${e.id}`;
    const slot = st.slots.findIndex((s) => (Array.isArray(s) ? s.includes(e.id) : s === e.id));
    counts.events++;
    check(w, 't', e.title, ev.t);
    check(w, 'scene', `img:${e.scene}`, ev.scene);
    check(w, 'fx', e.fx, ev.fx);
    check(w, 'slot', e.slot, slot + 1);
    check(w, 'tag 돌발', e.tags.includes('random'), Array.isArray(st.slots[slot]));
    check(w, 'tag 고비', e.tags.includes('crisis'), !!ev.crisis);
    check(w, 'tag 일', e.tags.includes('work'), work?.ev === e.id);
    check(w, 'text', e.text, ev.text);
    check(w, 'echo', e.echo, ev.echo ?? []);
    check(w, 'yun', e.postman === null ? null : { text: e.postman }, ev.yun ?? null);
    check(w, 'enter', e.enter, ev.enter ?? []);
    check(w, 'choice count', e.choices.filter(Boolean).length, ev.c.length);
    ev.c.forEach((c, i) => {
      const d = e.choices[i] ?? {};
      const cw = `${w} ${'ABC'[i]}`;
      counts.choices++;
      check(cw, 'l', d.l, c.l);
      check(cw, 'set', d.set, c.set);
      check(cw, 'rest', asFlag(d.rest), c.rest);
      check(cw, 'bond', asFlag(d.bond), c.bond);
      if (c.set) counts.sets++;
      if (c.rest) counts.rest++;
      if (c.bond) counts.bond++;
      if (c.risk) {
        counts.risk++;
        check(cw, 'risk', d.risk, c.risk);
      } else {
        check(cw, 'd', d.d, c.d);
        check(cw, 'r', d.r, c.r);
      }
      // 원고의 대체 행 수는 데이터의 대체 유무(0 또는 1)와 같아야 한다.
      check(cw, 'alt count', d.alt ? 1 : 0, c.alt ? 1 : 0);
      if (c.alt) {
        counts.alts++;
        const a = d.alt ?? {};
        check(cw, 'alt', { if: a.if, l: a.l, d: a.d, r: a.r }, { if: c.alt.if, l: c.alt.l ?? c.l, d: c.alt.d, r: c.alt.r });
        const extra = Object.keys(c.alt).filter((k) => !['if', 'l', 'd', 'r'].includes(k));
        if (extra.length) issues.push({ where: cw, field: 'alt keys', doc: [], html: extra });
      }
      const extra = Object.keys(c).filter((k) => !CHOICE_KEYS.includes(k));
      if (extra.length) issues.push({ where: cw, field: 'choice keys', doc: [], html: extra });
    });
    const extraEv = Object.keys(ev).filter((k) => !EVENT_KEYS.includes(k));
    if (extraEv.length) issues.push({ where: w, field: 'event keys', doc: [], html: extraEv });
    counts.echoes += ev.echo?.length ?? 0;
    counts.enters += ev.enter?.length ?? 0;
    if (ev.yun) counts.yun++;
    if (ev.crisis) counts.crisis++;
    eventRows.push({
      slot: slot + 1,
      id: e.id,
      title: ev.t,
      tag,
      scene: ev.scene,
      fx: ev.fx,
      sets: ev.c.map((c) => c.set).filter(Boolean),
      alts: ev.c.filter((c) => c.alt).length,
      enters: ev.enter?.length ?? 0,
      echoes: ev.echo?.length ?? 0,
      yun: !!ev.yun,
      risk: ev.c.some((c) => c.risk),
    });
  }
  check('stage', 'event ids', doc.events.map((e) => e.id).sort(), Object.keys(st.ev).sort());

  for (const key of ['hope', 'survive', 'broken', 'secret']) {
    check(`ending ${key}`, 'title', doc.endings[key].title, st.endings[key].title);
    check(`ending ${key}`, 'text', doc.endings[key].text, st.endings[key].text);
  }
  check('stage', 'cine.reward', doc.reward, st.cine.reward.replace(/\n/g, ' '));
  check('stage', 'epilogue', doc.epilogue, st.endings.epilogue);
  check('letter', 'if/item/to', { if: doc.letter.if, item: doc.letter.item, to: doc.letter.to }, { if: st.letter.if, item: st.letter.item, to: st.letter.to });
  check('letter', 'text', doc.letter.text, st.letter.text);
  check('stage', 'atlas', doc.reality.text, st.atlas);
  const workEvent = doc.events.find((e) => e.tags.includes('work'));
  check('work', 'title/how/reward', [doc.work.title, doc.work.how, doc.work.resource], [work.title, work.how, st.labels[work.idx]]);
  check('work', 'event', workEvent?.id, work.ev);
  check('work', 'place', doc.work.place, workEvent?.title);
  check('rest', 'title/how', [doc.rest.title, doc.rest.how], [rest.title, rest.how]);
  return { issues, counts, eventRows };
}
