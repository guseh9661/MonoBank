import { getCategory } from './categories';
import type { Player, Tx } from './types';

export const nameOf = (id: string | null, m: Map<string, Player>) => (id ? m.get(id)?.nickname ?? '알 수 없음' : '은행');

/** 내 입장에서 본 거래 한 줄 설명 */
export function describeForMe(t: Tx, me: string, m: Map<string, Player>) {
  const cat = getCategory(t.category);
  const incoming = t.to_player === me;
  const other = incoming ? t.from_player : t.to_player;
  const otherName = nameOf(other, m);
  let title: string;
  if (t.category === 'start') title = '시작 자금';
  else if (t.category === 'salary' && incoming) title = '월급 입금';
  else if (t.category === 'steal') title = incoming ? (other ? `${otherName}님 돈 훔치기 성공` : '은행 털기 성공') : `${otherName}님이 훔쳐 감`;
  else if (t.category === 'steal_fine') title = incoming ? `${otherName}님 훔치기 실패 배상금` : other ? `${otherName}님께 배상` : '은행 털기 벌금';
  else if (incoming) title = other ? `${otherName}님에게서 입금` : `은행에서 입금`;
  else title = other ? `${otherName}님께 보냄` : '은행에 납부';
  return { cat, incoming, title, otherId: other };
}
