// 02 원고(docs/features/stories/02.md)를 비교 가능한 구조로 읽는다.
// 부수 효과 없는 순수 함수만 둔다. 파일 읽기와 출력은 호출하는 쪽이 맡는다.

const DELTA_TOKEN = /^[+\-−]?\d+$/;
const ROW = /^\| ([ABC]) · (.+?) \| (.+?) \| (.+?) \|$/;
const TAGS = { 돌발: 'random', 고비: 'crisis', 일: 'work' };
const KO_COUNT = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 };

/**
 * "−5 / +5 / 0 / -5" 형식의 변화량을 읽는다. 토큰마다 부호 하나와 숫자만 허용하고 값은 정확히 네 개여야 한다.
 * @param {string} text
 * @returns {number[] | null}
 */
export function parseDelta(text) {
  const tokens = text.split('/').map((x) => x.trim());
  if (tokens.length !== 4 || !tokens.every((t) => DELTA_TOKEN.test(t))) return null;
  return tokens.map((t) => Number(t.replace('−', '-').replace('+', '')));
}

/**
 * 원고를 읽어 이야기 구조와 읽기 문제 목록을 돌려준다.
 * @param {string} source 원고 Markdown
 */
export function parseManuscript(source) {
  const md = source.replace(/\r\n/g, '\n');
  /** @type {{ where: string, field: string, doc: unknown, html: unknown }[]} */
  const issues = [];
  const problem = (where, field, doc) => issues.push({ where, field, doc, html: '' });
  const delta = (where, text) => {
    const d = parseDelta(text);
    if (!d) problem(where, 'delta', text);
    return d;
  };

  const head = md.match(/^# (\d\d) · (.+)$/m);
  const person = md.match(/^\*\*(.+?) · (.+?)\*\*\s+／\s+SDG (\d+) · (.+)$/m);
  const voice = md.match(/## 인물의 목소리\n\n> (.+)\n\n(.+)\n/);
  const resourceRows = [...md.matchAll(/^\| (농가 소득|몸과 일손|이웃 농가|땅의 내일) \| (\d+) \|$/gm)];
  const labels = resourceRows.map((r) => r[1]);
  const hope = md.match(/\*\*(.+?) (\d+) 이상\*\*, 네 자원이 모두 (\d+) 이상/);
  const workDoc = md.match(/\*\*일\*\* · (.+?)에서 「(.+?)」 진행\. (.+?) 보상 자원은 (.+?)\./);
  const restDoc = md.match(/\*\*쉼표\*\* · 「(.+?)」\. (.+)$/m);
  const orderBlock = md.match(/## 사건 순서\n\n((?:\d+\. .+\n)+)/);
  const order = orderBlock
    ? orderBlock[1]
        .trim()
        .split('\n')
        .map((l) => l.replace(/^\d+\. /, ''))
    : [];

  const events = [];
  for (const raw of md.split(/\n### /).slice(1).filter((s) => /^\d\d · /.test(s))) {
    const section = raw.split(/\n## /)[0].trimEnd();
    const heading = section.split('\n')[0];
    const h = heading.match(/^(\d\d) · (.+?)(?: · (돌발|고비|일))?$/);
    const meta = section.match(/\n`(\w+)` · img:(\w+) · (\w+)\n/);
    if (!h || !meta) {
      problem(heading, 'heading', 'unparsed');
      continue;
    }
    const [, id, scene, fx] = meta;
    const where = `${h[1]} ${id}`;
    const paragraphs = section.split(/\n\n+/);
    const text = paragraphs[2]?.trim() ?? '';
    const echo = [];
    const enter = [];
    let postman = null;
    const rows = [];
    for (const p of paragraphs.slice(3)) {
      const lines = p.split('\n');
      if (lines.every((l) => l.startsWith('|'))) {
        rows.push(...lines);
        continue;
      }
      const e = p.match(/^앞선 선택 `(\w+)` 회상 · (.+)$/);
      const y = p.match(/^우체부의 수첩 · (.+)$/);
      const n = p.match(/^진입 시 `(\w+)` 적용 · (.+?) · (.+)$/);
      if (e) echo.push({ if: e[1], text: e[2] });
      else if (y) {
        if (postman !== null) problem(where, 'postman', 'duplicate');
        postman = y[1];
      } else if (n) enter.push({ if: n[1], d: delta(`${where} 진입 ${n[1]}`, n[2]), note: n[3] });
      else problem(where, 'paragraph', p);
    }

    // 표의 모든 데이터 행을 센다. 머리행과 구분행 외의 행은 모두 선택·대체·실패 중 하나로 읽혀야 한다.
    const base = [];
    const alts = [];
    const fails = [];
    let tableRows = 0;
    for (const line of rows) {
      if (/^\| 선택 \| 자원 변화 \| 결과 \|$/.test(line) || /^\|(?:\s*:?-+:?\s*\|)+$/.test(line)) continue;
      tableRows++;
      const m = line.match(ROW);
      if (!m) {
        problem(where, 'unparsed row', line);
        continue;
      }
      const [, letter, labelRaw, deltaRaw, result] = m;
      const i = 'ABC'.indexOf(letter);
      const rw = `${where} ${letter}`;
      if (labelRaw === '실패') {
        fails.push({ i, d: delta(`${rw} 실패`, deltaRaw), r: result });
        continue;
      }
      const alt = labelRaw.match(/^`(\w+)`이면 (.+)$/);
      if (alt) {
        if (alts.some((a) => a.i === i)) problem(rw, 'duplicate row', line);
        alts.push({ i, if: alt[1], l: alt[2], d: delta(`${rw} 대체`, deltaRaw), r: result });
        continue;
      }
      if (base[i]) {
        problem(rw, 'duplicate row', line);
        continue;
      }
      let label = labelRaw;
      const choice = {};
      const set = label.match(/ → `(\w+)`/);
      if (set) [choice.set, label] = [set[1], label.replace(set[0], '')];
      if (/ · 쉼$/.test(label)) [choice.rest, label] = [true, label.replace(/ · 쉼$/, '')];
      if (/ · 인연$/.test(label)) [choice.bond, label] = [true, label.replace(/ · 인연$/, '')];
      const riskTag = label.match(/ · (.+?) · 성공 (\d+)%$/);
      if (riskTag) {
        label = label.replace(riskTag[0], '');
        choice.risk = { p: Number(riskTag[2]) / 100, note: riskTag[1], ok: { d: delta(`${rw} 성공`, deltaRaw), r: result } };
      } else {
        choice.d = delta(rw, deltaRaw);
        choice.r = result;
      }
      base[i] = { l: label, ...choice };
    }
    if (tableRows === 0) problem(where, 'table', 'missing');

    for (const f of fails) {
      const c = base[f.i];
      if (!c?.risk) {
        problem(`${where} ${'ABC'[f.i]}`, 'fail row', 'no risk choice with this letter');
        continue;
      }
      if (c.risk.fail) {
        problem(`${where} ${'ABC'[f.i]}`, 'duplicate row', '실패');
        continue;
      }
      c.risk.fail = { d: f.d, r: f.r };
    }
    for (const a of alts) {
      const c = base[a.i];
      if (!c) problem(`${where} ${'ABC'[a.i]}`, 'alt row', 'no base choice');
      else c.alt = { if: a.if, l: a.l, d: a.d, r: a.r };
    }
    const choices = [0, 1, 2].map((i) => base[i]);
    choices.forEach((c, i) => {
      if (!c) problem(`${where} ${'ABC'[i]}`, 'choice', 'missing');
      else if (c.risk && !c.risk.fail) problem(`${where} ${'ABC'[i]}`, 'fail row', 'missing');
    });

    events.push({
      slot: Number(h[1]),
      id,
      title: h[2],
      tags: h[3] ? [TAGS[h[3]]] : [],
      scene,
      fx,
      text,
      echo,
      postman,
      enter,
      choices,
    });
  }

  // 같은 칸 번호를 가진 사건은 돌발 묶음이다.
  const slots = [];
  for (const ev of events) {
    const k = ev.slot - 1;
    if (slots[k] === undefined) slots[k] = ev.id;
    else slots[k] = [...[].concat(slots[k]), ev.id];
  }

  const endings = {};
  for (const [label, key] of [
    ['희망의 길', 'hope'],
    ['버텨낸 길', 'survive'],
    ['멈춘 길', 'broken'],
    ['숨은 결말', 'secret'],
  ]) {
    const m = md.match(new RegExp(`\\*\\*${label} · (.+?)\\*\\*\\n\\n(.+)\\n`));
    if (!m) problem(`ending ${key}`, 'heading', 'missing');
    endings[key] = { title: m?.[1], text: m?.[2] };
  }
  const epilogueMax = md.match(/조건이 맞는 후일담을 위에서부터 (\S+) 개까지/);
  const letterHead = md.match(/### 소포 · \[(\d\d) (.+?)\]\((\d\d)\.md\)/);
  const letter = md.match(/결말에서 `(\w+)`가 있으면 \*\*(.+?)\*\* 전달/);
  const letterText = md.match(/### 소포 · \[.+?\]\(\d\d\.md\)\n\n.+\n\n> (.+)\n/);
  const reality = md.match(/## 현실 속 이야기\n\n(.+)\n/);
  const question = md.match(/^\*\*수업 질문\*\* · (.+)$/m);

  const doc = {
    number: Number(head?.[1]),
    title: head?.[2],
    character: person?.[1],
    role: person?.[2],
    sdg: { goal: Number(person?.[3]), title: person?.[4] },
    cine: voice?.[1],
    intro: voice?.[2],
    labels,
    start: resourceRows.map((r) => Number(r[2])),
    limit: Number(md.match(/하나라도 (\d+) 이하면 즉시 멈춘다/)?.[1]),
    hope: { idx: labels.indexOf(hope?.[1] ?? ''), min: Number(hope?.[2]), floor: Number(hope?.[3]) },
    secretNeed: [...md.matchAll(/^- .+? \(`(\w+)`\)$/gm)].map((m) => m[1]),
    work: { place: workDoc?.[1], title: workDoc?.[2], how: workDoc?.[3], resource: workDoc?.[4] },
    rest: { title: restDoc?.[1], how: restDoc?.[2] },
    order,
    slots,
    events,
    endings,
    reward: md.match(/^별을 되찾을 때 · (.+)$/m)?.[1],
    epilogue: [...md.matchAll(/^- `(\w+)` · (.+)$/gm)].map((m) => ({ if: m[1], text: m[2] })),
    epilogueMax: KO_COUNT[epilogueMax?.[1] ?? ''] ?? Number.NaN,
    letter: {
      if: letter?.[1],
      item: letter?.[2],
      to: Number(letterHead?.[1]),
      toName: letterHead?.[2],
      text: letterText?.[1],
    },
    reality: { text: reality?.[1], question: question?.[1] },
  };
  return { doc, issues };
}
