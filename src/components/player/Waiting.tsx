'use client';

import type { RoomData } from '@/lib/useRoom';
import { Avatar, NameBadge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Button';

export function Waiting({ data, meId }: { data: RoomData; meId: string }) {
  const me = data.playerById.get(meId);
  const choosing = data.room?.status === 'choosing_banker';
  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col items-center justify-center px-6 text-center">
      {me && <NameBadge nickname={me.nickname} color={me.color} size="xl" />}
      <div className="mt-8"><Spinner size={30} /></div>
      <h1 className="mt-5 text-[22px] font-bold">{choosing ? '태블릿에서 은행장을 정하고 있어요' : '친구들을 기다리고 있어요'}</h1>
      <p className="mt-2 text-[15px] text-ink-3">{choosing ? '은행장이 정해지면 시작 자금이 입금돼요.' : `4명이 모이면 시작해요 (${data.players.length}/4)`}</p>
      <div className="mt-8 flex gap-3">
        {[1, 2, 3, 4].map((s) => {
          const p = data.players.find((x) => x.seat === s);
          return p ? <div key={s} className="anim-pop"><Avatar nickname={p.nickname} color={p.color} size={48} /></div>
            : <div key={s} className="h-12 w-12 rounded-full border-2 border-dashed border-line" />;
        })}
      </div>
    </main>
  );
}
