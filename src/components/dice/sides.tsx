import type { Side } from '@/dice/engine';

/** 자리별 회전 각도 (그 자리에 앉은 사람이 똑바로 읽도록) */
export const SIDE_DEG: Record<Side, number> = { S: 0, W: 90, N: 180, E: -90 };

/** 부모 크기 안에서 side 쪽에 앉은 사람이 읽기 좋게 돌려 놓는 박스. 부모에 container-type:size 필요 */
export function Facing({ side, className = '', children }: { side: Side; className?: string; children: React.ReactNode }) {
  const sideways = side === 'W' || side === 'E';
  return (
    <div className={`absolute left-1/2 top-1/2 ${className}`}
      style={{
        width: sideways ? '100cqh' : '100cqw', height: sideways ? '100cqw' : '100cqh',
        transform: `translate(-50%, -50%) rotate(${SIDE_DEG[side]}deg)`,
      }}>
      {children}
    </div>
  );
}
