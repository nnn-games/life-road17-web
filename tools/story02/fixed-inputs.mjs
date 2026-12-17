// 02 고정 시험 입력(M0). 4번 서리·가뭄 × 6번 우박·병해의 네 조합이다.
// 각 경로는 두 돌발 사건의 조건부 결과나 진입 효과를 거친다. 네 경로를 합치면 조건부 대체 6개와
// 진입 효과 2개, 네 결말을 모두 지난다. 선택 뒤 +는 확률 성공, −는 실패다. 미니게임은 끈 상태로 계산한다.

export const FIXED_INPUTS = Object.freeze([
  { id: 'T02-FH', events: ['frost', 'hail'], route: 'AACCAAAACA', ending: '숨은 결말', stats: [28, 44, 74, 52] },
  { id: 'T02-FB', events: ['frost', 'blight'], route: 'BBCCBBACAA', ending: '희망의 길', stats: [32, 33, 62, 71] },
  { id: 'T02-DH', events: ['drought', 'hail'], route: 'BAABAABAAB', ending: '버텨낸 길', stats: [57, 51, 34, 35] },
  { id: 'T02-DB', events: ['drought', 'blight'], route: 'BAABABAB−', ending: '멈춘 길', stats: [6, 46, 53, 59] },
]);

/** 원고·재현표의 결말 이름과 규칙 모듈의 결말 종류 */
export const ENDING_NAMES = Object.freeze({
  hope: '희망의 길',
  survive: '버텨낸 길',
  broken: '멈춘 길',
  secret: '숨은 결말',
});
