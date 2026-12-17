// 선택 경로 문자열의 형식 검사와 결말 재현표 읽기. 부수 효과 없는 순수 함수만 둔다.

/** 한 글자 선택(A·B·C)과 확률 선택 뒤의 성공(+)·실패(−, -) 표시만 허용한다. */
export const ROUTE_PATTERN = /^(?:[ABC][+−-]?)+$/;

/** 경로를 [선택 글자, 결과 표시] 목록으로 나눈다. 형식이 맞지 않으면 예외. */
export function splitRoute(route) {
  if (typeof route !== 'string' || !ROUTE_PATTERN.test(route)) {
    throw new Error(`선택 경로 형식이 올바르지 않습니다: ${JSON.stringify(route)}`);
  }
  return [...route.matchAll(/([ABC])([+−-])?/g)].map(([, letter, mark]) => ({
    index: 'ABC'.indexOf(letter),
    letter,
    mark: mark ?? '',
    outcome: mark === undefined ? null : mark === '+' ? 'ok' : 'fail',
  }));
}

/** 이야기의 돌발 묶음(배열 칸)을 칸 순서대로 돌려준다. */
export function randomGroups(slots) {
  return slots.flatMap((s, i) => (Array.isArray(s) ? [{ slot: i + 1, ids: s }] : []));
}

/**
 * 돌발 배정이 묶음 순서와 맞는지 확인한다. 02에서는 첫째가 4번(서리·가뭄), 둘째가 6번(우박·병해) 묶음이어야 한다.
 * @returns {string | null} 문제 설명 또는 null
 */
export function checkAssignment(slots, events) {
  const groups = randomGroups(slots);
  if (!Array.isArray(events) || events.length !== groups.length) {
    return `돌발 배정은 ${groups.length}개여야 합니다: ${JSON.stringify(events)}`;
  }
  for (let k = 0; k < groups.length; k++) {
    if (!groups[k].ids.includes(events[k])) {
      return `${k + 1}번째 돌발 배정 ${events[k]}는 ${groups[k].slot}번 묶음(${groups[k].ids.join('·')})에 없습니다.`;
    }
  }
  return null;
}

/** 돌발 배정을 반영한 사건 ID 열 개 */
export function assignSlots(slots, events) {
  const problem = checkAssignment(slots, events);
  if (problem) throw new Error(problem);
  let k = 0;
  return slots.map((s) => (Array.isArray(s) ? events[k++] : s));
}

/**
 * 결말 재현표(docs/verification/story-routes.md)에서 한 인물의 행을 읽는다.
 * @param {string} source 재현표 Markdown
 * @param {string} number 두 자리 인물 번호
 */
export function parseRouteRows(source, number) {
  const md = source.replace(/\r\n/g, '\n');
  const row = new RegExp(
    `^\\| \\[${number}\\]\\(.+?\\) \\| (.+?) \\| (\\w+) · (\\w+) \\| (\\S+) \\| (\\d+) \\/ (\\d+) \\/ (\\d+) \\/ (\\d+) \\|$`,
    'gm',
  );
  return [...md.matchAll(row)].map(([, ending, e1, e2, route, ...nums]) => ({
    ending,
    events: [e1, e2],
    route,
    stats: nums.map(Number),
  }));
}
