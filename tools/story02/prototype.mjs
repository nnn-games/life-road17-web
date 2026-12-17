// 검토용 HTML v13에서 02의 데이터 리터럴과 순수 판정 함수를 꺼낸다.
// 리터럴과 함수 원문은 격리된 vm 문맥에서만 평가한다. DOM·저장소·네트워크에는 접근하지 않는다.
// 이 모듈은 가져오기만으로는 아무 일도 하지 않는다.
import vm from 'node:vm';

/** 내장 이미지(data URI)를 걷어 내 코드 부분만 남긴다. 50MB 원본을 수백 KB로 줄인다. */
export function stripDataUris(htmlRaw) {
  return htmlRaw.replace(/data:[a-z/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'DATAURI');
}

/** `marker` 바로 뒤의 객체·배열 리터럴 원문을 문자열·괄호 깊이를 따라 잘라 낸다. */
export function literalAfter(html, marker) {
  const start = html.indexOf(marker);
  if (start < 0) throw new Error(`HTML에서 ${marker}를 찾지 못했습니다.`);
  const j = start + marker.length;
  const open = html[j];
  const close = open === '{' ? '}' : open === '[' ? ']' : null;
  if (!close) throw new Error(`${marker} 뒤가 객체·배열이 아닙니다.`);
  let depth = 0;
  let quote = null;
  for (let k = j; k < html.length; k++) {
    const ch = html[k];
    if (quote) {
      if (ch === '\\') k++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return html.slice(j, k + 1);
  }
  throw new Error(`${marker} 리터럴이 끝나지 않습니다.`);
}

export const evalLiteral = (lit) => vm.runInNewContext(`(${lit})`, Object.create(null), { timeout: 2000 });

/** 한 줄로 작성된 `function name(...)` 원문을 돌려준다. */
export function functionSource(html, name) {
  const i = html.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`HTML에서 function ${name}를 찾지 못했습니다.`);
  return html.slice(i, html.indexOf('\n', i));
}

/** 미니게임 코드에서 숫자 매개변수를 읽는다. 찾지 못하면 null. */
function numbersIn(html, pattern) {
  const m = html.match(pattern);
  return m ? m.slice(1).map(Number) : null;
}

/**
 * HTML에서 한 인물의 데이터와 판정 함수를 꺼낸다.
 * @param {string} htmlRaw 원본 HTML(내장 이미지 포함 가능)
 * @param {number} stageId 인물 번호(02는 2)
 */
export function extractPrototype(htmlRaw, stageId) {
  const html = stripDataUris(htmlRaw);
  const STAGES = evalLiteral(literalAfter(html, 'const STAGES='));
  const WORK = evalLiteral(literalAfter(html, 'const WORK='));
  const REST = evalLiteral(literalAfter(html, 'const REST='));
  const INTERVIEWS = evalLiteral(literalAfter(html, 'const INTERVIEWS='));
  const EVMOOD = evalLiteral(literalAfter(html, 'const EVMOOD='));
  const VOICES = evalLiteral(literalAfter(html, 'const VOICES='));
  const ROLES = evalLiteral(literalAfter(html, 'const ROLES='));
  const FULL = evalLiteral(literalAfter(html, 'const FULL='));
  const KGOALS = evalLiteral(literalAfter(html, 'const KGOALS='));
  const st = STAGES[stageId];
  if (!st) throw new Error(`STAGES[${stageId}]가 없습니다.`);
  for (const k in st.ev) st.ev[k].id = k; // 시제품도 시작할 때 같은 방식으로 id를 붙인다.

  const rules = vm.createContext(Object.create(null));
  for (const name of ['lrRng', 'stageRun', 'choiceView', 'clampStats', 'stageEnding']) {
    vm.runInContext(functionSource(html, name), rules);
  }
  const atlasNotice = html.match(/<p class="small">(게임의 사건과 수치는 [^<]+)<\/p>/)?.[1] ?? null;
  const interviewSource = html.match(/<h2>현실 속 이야기<\/h2><h3>([^<]+)<\/h3>/)?.[1] ?? null;
  return {
    st,
    work: WORK[stageId],
    rest: REST[stageId],
    interview: INTERVIEWS[stageId] ?? null,
    mood: EVMOOD[String(stageId)] ?? null,
    voice: VOICES[stageId - 1],
    roleCard: ROLES[stageId - 1],
    goalTitle: FULL[stageId - 1],
    kGoal: KGOALS[stageId - 1],
    atlasNotice,
    interviewSource,
    // 양파 고르기(sort)와 별 잇기(stars)의 고정 수치
    sortParams: numbersIn(html, /sort\(sp,api\)\{const N=(\d+),T=api\.easy\?([\d.]+):([\d.]+);/),
    sortGoodChance: numbersIn(html, /cur=Math\.random\(\)<([\d.]+)\?\['g',pick\(sp\.good\)\]/),
    starsParams: numbersIn(html, /stars\(sp,api\)\{const N=(\d+),pts=\[\]/),
    starsScore: numbersIn(html.slice(html.indexOf('stars(sp,api){')), /api\.finish\(Math\.max\(([\d.]+),1-miss\*([\d.]+)\)\)/),
    rules: {
      lrRng: rules.lrRng,
      stageRun: rules.stageRun,
      choiceView: rules.choiceView,
      clampStats: rules.clampStats,
      stageEnding: rules.stageEnding,
    },
  };
}
