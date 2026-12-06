export type Direction = 'p2p' | 'toBank' | 'fromBank';

export interface Category {
  id: string;
  label: string;
  emoji: string;
  dirs: Direction[];
}

export const CATEGORIES: Category[] = [
  { id: 'rent', label: '임대료', emoji: '🏠', dirs: ['p2p'] },
  { id: 'trade', label: '부동산 거래', emoji: '🤝', dirs: ['p2p'] },
  { id: 'salary', label: '월급', emoji: '💰', dirs: ['fromBank'] },
  { id: 'start', label: '시작 자금', emoji: '🎉', dirs: [] },
  { id: 'property', label: '부동산 구매', emoji: '🏘️', dirs: ['toBank'] },
  { id: 'build', label: '건물 건설', emoji: '🏗️', dirs: ['toBank'] },
  { id: 'tax', label: '공과금', emoji: '🧾', dirs: ['toBank'] },
  { id: 'fine', label: '벌금', emoji: '🚔', dirs: ['toBank'] },
  { id: 'event', label: '이벤트', emoji: '🎁', dirs: ['fromBank', 'toBank', 'p2p'] },
  { id: 'loan', label: '담보 대출', emoji: '🏦', dirs: ['fromBank'] },
  { id: 'repay', label: '대출 상환', emoji: '💳', dirs: ['toBank'] },
  { id: 'sale', label: '부동산 매각', emoji: '🏷️', dirs: ['fromBank'] },
  { id: 'steal', label: '훔치기', emoji: '🦹', dirs: [] },
  { id: 'steal_fine', label: '훔치기 벌금', emoji: '🚨', dirs: [] },
  { id: 'etc', label: '', emoji: '💸', dirs: ['p2p', 'toBank', 'fromBank'] },
];

const MAP = new Map(CATEGORIES.map((c) => [c.id, c]));
export const getCategory = (id: string): Category => MAP.get(id) ?? MAP.get('etc')!;
/** 표시용 라벨 뒤에 붙일 ' · ' 구분 포함 문자열. 분류가 없으면 빈 문자열 */
export const catSuffix = (id: string) => { const l = getCategory(id).label; return l ? `${l} · ` : ''; };
export const categoriesFor = (dir: Direction) => CATEGORIES.filter((c) => c.dirs.includes(dir));
