// 시제품 choose()와 같은 판정 순서로 고정 경로를 다시 계산한다. 일·쉼·소포·인연 보너스는 넣지 않는다.
// 판정 함수(choiceView, clampStats, stageEnding)는 HTML 원문에서 꺼낸 것을 주입받는다.
import { assignSlots, splitRoute } from './routes.mjs';

const KO = { 'Hopeful Road': '희망의 길', 'Surviving Road': '버텨낸 길', 'Broken Road': '멈춘 길' };

/**
 * @param {object} st 시제품 STAGES[n]
 * @param {{ choiceView: Function, clampStats: Function, stageEnding: Function }} rules 시제품 판정 함수
 */
export function createReplay(st, rules) {
  const { choiceView, clampStats, stageEnding } = rules;
  const total = st.slots.length;
  return function replay(events, route) {
    const run = assignSlots(st.slots, events).map((id) => st.ev[id]);
    if (run.some((e) => !e)) throw new Error(`돌발 배정이 올바르지 않습니다: ${events.join(',')}`);
    const picks = splitRoute(route);
    let stats = [...st.start];
    const flags = {};
    let step = 0;
    let end = '';
    const trace = [];
    for (const { letter, mark, index, outcome } of picks) {
      if (end) throw new Error(`${step}번째 선택에서 이미 끝난 경로입니다: ${route}`);
      const ev = run[step];
      const c = ev.c[index];
      const v = choiceView(c, flags);
      let d = v.d;
      if (v.risk) {
        if (!outcome) throw new Error(`${step + 1}번째 확률 선택의 성공·실패가 없습니다: ${route}`);
        d = outcome === 'ok' ? v.risk.ok.d : v.risk.fail.d;
      } else if (outcome) throw new Error(`${step + 1}번째는 확률 선택이 아닙니다: ${route}`);
      stats = clampStats(stats, d);
      if (c.set) flags[c.set] = 1;
      trace.push({ n: step + 1, id: ev.id, pick: letter + mark, alt: !!v.changed, d, after: [...stats] });
      step++;
      if (step < total && !stageEnding(st, stats, false)) {
        for (const e of run[step].enter ?? []) {
          if (!flags[e.if]) continue;
          stats = clampStats(stats, e.d);
          trace.push({ n: step + 1, id: run[step].id, enter: e.if, d: e.d, after: [...stats] });
        }
      }
      end = stageEnding(st, stats, step === total);
    }
    const secret = end === 'Hopeful Road' && st.endings.secret.need.every((f) => flags[f]);
    return { stats, step, ending: end ? (secret ? '숨은 결말' : KO[end]) : '진행 중', flags: Object.keys(flags), trace };
  };
}
