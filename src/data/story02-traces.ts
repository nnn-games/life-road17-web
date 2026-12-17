// 02 무대에 남는 흔적. 확정한 선택에서 다시 그릴 소품·상태의 ID다.
//
// 신규 설계다(docs/product/stage-02-3d.md의 '남는 흔적', docs/scenes/diorama.md의 '확정 후 드러날 단서').
// 원고 수치와 무관하며 규칙 판정에 쓰지 않는다. 같은 판의 선택 기록에서 재구성하고 비용을 다시 청구하지 않는다.
import type { ChoiceIndex } from './types.ts';

export interface TraceRule {
  /** 렌더러가 소품·상태로 그릴 안정 ID */
  readonly id: string;
  readonly eventId: string;
  readonly index: ChoiceIndex;
  /**
   * 적용 조건. base는 대체되지 않은 문구, alt는 조건부 대체가 적용된 문구, ok·fail은 확률 결과다.
   * 생략하면 그 선택 칸이면 언제나 남는다.
   */
  readonly when?: 'base' | 'alt' | 'ok' | 'fail';
  /** 흔적 설명(지난 이야기·대체 텍스트) */
  readonly label: string;
}

export const STORY02_TRACES: readonly TraceRule[] = [
  { id: 'trace.fertilizer-empty-sacks', eventId: 'plant', index: 0, label: '창고 앞에 쌓인 빈 비료 포대' },
  { id: 'trace.compost-heap', eventId: 'plant', index: 1, label: '볏짚 섞인 퇴비 더미' },
  { id: 'trace.neighbor-window-closed', eventId: 'plant', index: 1, label: '닫힌 옆집 창문' },
  { id: 'trace.barley-rows', eventId: 'plant', index: 2, label: '보리로 덮은 세 이랑' },
  { id: 'trace.ledger-contract-stamp', eventId: 'price', index: 0, label: '장부의 계약 도장' },
  { id: 'trace.ledger-customer-addresses', eventId: 'price', index: 1, label: '공책에 옮겨 적은 단골 주소' },
  { id: 'trace.ledger-blank-price', eventId: 'price', index: 2, label: '비워 둔 장부의 가격 칸' },
  { id: 'trace.weeded-rows', eventId: 'hands', index: 0, label: '일꾼들이 말끔히 맨 이랑' },
  { id: 'trace.blistered-hands', eventId: 'hands', index: 1, label: '물집 잡힌 손' },
  { id: 'trace.pumasi-boot-prints', eventId: 'hands', index: 2, label: '품앗이로 겹친 장화 자국' },
  { id: 'trace.fleece-own-field', eventId: 'frost', index: 0, label: '우리 밭에 덮은 부직포' },
  { id: 'trace.frost-bitten-tips', eventId: 'frost', index: 1, label: '허옇게 언 잎끝' },
  { id: 'trace.fleece-four-fields', eventId: 'frost', index: 2, label: '이웃 밭까지 덮은 부직포' },
  { id: 'trace.well-pump', eventId: 'drought', index: 0, label: '새로 판 관정' },
  { id: 'trace.drip-hose-full', eventId: 'drought', index: 1, when: 'base', label: '이랑마다 깐 물방울 호스' },
  { id: 'trace.drip-hose-half', eventId: 'drought', index: 1, when: 'alt', label: '절반만 깐 물방울 호스' },
  { id: 'trace.water-schedule', eventId: 'drought', index: 2, label: '저수지 물 순서표' },
  { id: 'trace.youth-nametags', eventId: 'young', index: 0, label: '두 이랑에 꽂힌 청년의 이름표' },
  { id: 'trace.wage-envelope', eventId: 'young', index: 2, label: '청년에게 준 품삯 봉투' },
  { id: 'trace.trimmed-leaves', eventId: 'hail', index: 0, label: '잘라 낸 찢긴 잎' },
  { id: 'trace.claim-papers', eventId: 'hail', index: 1, label: '재해 보상 서류' },
  { id: 'trace.damage-map', eventId: 'hail', index: 2, label: '이웃 피해를 적은 지도' },
  { id: 'trace.sprayer', eventId: 'blight', index: 0, label: '분무기와 조용해진 밭가' },
  { id: 'trace.blight-sacks-seven', eventId: 'blight', index: 1, when: 'base', label: '병든 포기를 담은 자루 일곱 개' },
  { id: 'trace.blight-sacks-three', eventId: 'blight', index: 1, when: 'alt', label: '병든 포기를 담은 자루 세 개' },
  { id: 'trace.early-harvest', eventId: 'blight', index: 2, label: '보름 일찍 거둔 이랑' },
  { id: 'trace.coop-sorter', eventId: 'sorting', index: 0, label: '마을 이름이 적힌 공동 선별기' },
  { id: 'trace.private-crates', eventId: 'sorting', index: 1, label: '창고의 개인 상자' },
  { id: 'trace.meeting-board', eventId: 'sorting', index: 2, label: '농가 열두 집의 이름을 적은 칠판' },
  { id: 'trace.plowed-under-rows', eventId: 'harvest', index: 0, label: '양파를 묻고 갈아엎은 이랑' },
  { id: 'trace.storage-opened', eventId: 'harvest', index: 1, when: 'ok', label: '가을에 연 저장고' },
  { id: 'trace.storage-power-bills', eventId: 'harvest', index: 1, when: 'fail', label: '쌓인 저장고 전기요금 고지서' },
  { id: 'trace.processing-pots', eventId: 'harvest', index: 2, label: '마당에 건 큰 솥 두 개' },
  { id: 'trace.boundary-stakes', eventId: 'solar', index: 0, label: '밭 절반의 경계 말뚝' },
  { id: 'trace.returned-card', eventId: 'solar', index: 1, label: '돌려준 업체 명함' },
  { id: 'trace.notice-board-note', eventId: 'solar', index: 2, when: 'base', label: '마을 회관 게시판의 쪽지' },
  { id: 'trace.youth-notebook', eventId: 'solar', index: 2, when: 'alt', label: '밭의 쉰 해를 받아 적는 청년의 수첩' },
  { id: 'trace.seed-envelopes', eventId: 'seed', index: 0, label: '날짜를 적은 토종 씨앗 봉투' },
  { id: 'trace.seed-company-boxes', eventId: 'seed', index: 1, label: '씨앗 회사 상자' },
  { id: 'trace.entrusted-rows', eventId: 'seed', index: 2, label: '이웃에게 맡긴 세 이랑과 진료 예약표' },
];
