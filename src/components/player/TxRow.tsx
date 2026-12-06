'use client';

import type { Player, Tx } from '@/lib/types';
import { describeForMe } from '@/lib/txText';
import { catSuffix } from '@/lib/categories';
import { formatGame, formatWon } from '@/lib/money';
import { timeAgo } from '@/lib/time';
import { EmojiCircle } from '@/components/ui/Badge';

export function TxRow({ t, me, m, now }: { t: Tx; me: string; m: Map<string, Player>; now: number }) {
  const d = describeForMe(t, me, m);
  const cancelled = t.status === 'cancelled';
  return (
    <div className={`flex items-center gap-3 py-3 ${cancelled ? 'opacity-45' : ''}`}>
      <EmojiCircle emoji={d.cat.emoji} size={42} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] font-semibold">{d.title}</div>
        <div className="text-[13px] text-sub">{catSuffix(t.category)}{cancelled ? '취소됨' : timeAgo(t.resolved_at ?? t.created_at, now)}</div>
      </div>
      <div className="text-right">
        <div className={`tnum text-[16px] font-bold ${cancelled ? 'line-through' : d.incoming ? 'text-blue' : 'text-ink'}`}>
          {d.incoming ? '+' : '-'}{formatWon(t.amount)}
        </div>
        <div className="tnum text-[12px] text-sub">{formatGame(t.amount)}</div>
      </div>
    </div>
  );
}
