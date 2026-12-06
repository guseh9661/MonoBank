// 랜덤 이벤트 목록 (메타데이터만. 실제 연출은 events.ts)
export type Tier = 'common' | 'rare' | 'legendary';
export interface EventMeta { id: string; emoji: string; name: string; tier: Tier; desc: string }

export const EVENT_CATALOG: EventMeta[] = [
  { id: 'split', emoji: '🎲', name: '분열', tier: 'common', desc: '주사위가 공중에서 둘로 쪼개져요' },
  { id: 'vanish', emoji: '🫥', name: '실종', tier: 'common', desc: '주사위 하나가 연기와 함께 사라져요' },
  { id: 'giant', emoji: '🦖', name: '거대화', tier: 'common', desc: '집채만 한 주사위, 눈은 두 배' },
  { id: 'tornado', emoji: '🌪️', name: '회오리', tier: 'common', desc: '회오리가 주사위를 휘감아요' },
  { id: 'lightning', emoji: '⚡', name: '번개', tier: 'common', desc: '번개 맞은 주사위는 두 배' },
  { id: 'bowling', emoji: '🎳', name: '볼링', tier: 'common', desc: '볼링공이 굴러와 스트라이크' },
  { id: 'earthquake', emoji: '🫨', name: '지진', tier: 'common', desc: '바닥이 흔들려 다시 굴러가요' },
  { id: 'duck', emoji: '🦆', name: '오리 산책', tier: 'common', desc: '오리가 주사위를 밀고 지나가요' },
  { id: 'cat', emoji: '🐈', name: '고양이', tier: 'common', desc: '고양이가 주사위를 떨어뜨려요' },
  { id: 'hammer', emoji: '🔨', name: '망치', tier: 'common', desc: '망치가 주사위를 뒤집어요' },
  { id: 'shy', emoji: '😳', name: '수줍음', tier: 'common', desc: '부끄러운 주사위가 돌아누워요' },
  { id: 'sneeze', emoji: '🤧', name: '재채기', tier: 'common', desc: '주사위가 에취! 하고 굴러가요' },
  { id: 'magnet', emoji: '🧲', name: '자석', tier: 'rare', desc: '두 주사위가 붙어서 더블이 돼요' },
  { id: 'rewind', emoji: '🔁', name: '되감기', tier: 'rare', desc: '방금 굴림은 없던 일로' },
  { id: 'blackhole', emoji: '🕳️', name: '블랙홀', tier: 'rare', desc: '블랙홀이 삼켰다 뱉어요' },
  { id: 'ghost', emoji: '👻', name: '유령', tier: 'rare', desc: '유령 주사위가 끼어들어요' },
  { id: 'ufo', emoji: '🛸', name: 'UFO', tier: 'rare', desc: '외계인이 주사위를 바꿔치기해요' },
  { id: 'mirror', emoji: '🪞', name: '거울', tier: 'rare', desc: '거울이 주사위를 복제해요' },
  { id: 'battle', emoji: '⚔️', name: '주사위 배틀', tier: 'rare', desc: '이긴 주사위는 두 배' },
  { id: 'snail', emoji: '🐌', name: '달팽이', tier: 'rare', desc: '아주 천천히, +1' },
  { id: 'slot', emoji: '🎰', name: '슬롯머신', tier: 'rare', desc: '터치해서 멈추세요' },
  { id: 'golden', emoji: '👑', name: '황금 주사위', tier: 'legendary', desc: '무조건 6·6' },
  { id: 'rain', emoji: '🌧️', name: '주사위 비', tier: 'legendary', desc: '하늘에서 주사위가 쏟아져요' },
  { id: 'timestop', emoji: '⏸️', name: '시간 정지', tier: 'legendary', desc: '멈춘 시간 속에서 눈을 골라요' },
  { id: 'festival', emoji: '🎆', name: '축제', tier: 'legendary', desc: '그냥 축하합니다' },
];

export const TIER_LABEL: Record<Tier, string> = { common: '일반', rare: '희귀', legendary: '전설' };
