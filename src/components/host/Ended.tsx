'use client';

import Link from 'next/link';
import type { RoomData } from '@/lib/useRoom';
import { formatGame, formatWon } from '@/lib/money';
import { Avatar } from '@/components/ui/Badge';

export function Ended({ data }: { data: RoomData }) {
  const ranked = data.players.slice().sort((a, b) => (data.balances.get(b.id) ?? 0) - (data.balances.get(a.id) ?? 0));
  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-lg flex-col justify-center p-6">
      <div className="text-center"><div className="text-[56px] anim-pop">🏆</div><h1 className="mt-2 text-[28px] font-bold">게임이 끝났어요</h1></div>
      <div className="mt-8 space-y-3">
        {ranked.map((p, i) => (
          <div key={p.id} className="flex items-center gap-4 rounded-[24px] bg-white p-5 anim-fade-up" style={{ animationDelay: `${i * 0.08}s` }}>
            <div className="w-8 text-center text-[22px] font-bold text-sub">{['🥇', '🥈', '🥉', '4'][i]}</div>
            <Avatar nickname={p.nickname} color={p.color} size={48} />
            <div className="flex-1 text-[19px] font-bold">{p.nickname}</div>
            <div className="text-right">
              <div className="tnum text-[19px] font-bold">{formatWon(data.balances.get(p.id) ?? 0)}</div>
              <div className="tnum text-[13px] text-sub">{formatGame(data.balances.get(p.id) ?? 0)}</div>
            </div>
          </div>
        ))}
      </div>
      <Link href="/" className="press mt-8 block h-14 rounded-2xl bg-blue text-center leading-[56px] text-[17px] font-semibold text-white">새 게임 만들기</Link>
    </main>
  );
}
