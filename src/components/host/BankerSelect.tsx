'use client';

import { useRef, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import { api } from '@/lib/api';
import { COLORS } from '@/lib/colors';
import { Avatar } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

export function BankerSelect({ session, data }: { session: HostSession; data: RoomData }) {
  const [sel, setSel] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const players = data.players;

  const confirm = async (id: string) => {
    setSaving(true);
    try { await api.setBanker(session.roomId, session.hostToken, id); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); setSaving(false); }
  };

  const roulette = () => {
    if (spinning || players.length === 0) return;
    setSpinning(true);
    const target = Math.floor(Math.random() * players.length);
    const total = players.length * 4 + target; // 4바퀴 + 목표
    let step = 0;
    const tick = () => {
      setSel(players[step % players.length].id);
      if (step >= total) {
        timer.current = setTimeout(() => { setSpinning(false); confirm(players[target].id); }, 900);
        return;
      }
      step++;
      const t = step / total;
      timer.current = setTimeout(tick, 50 + 330 * t * t * t);
    };
    tick();
  };

  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-3xl flex-col justify-center p-6">
      <div className="text-center anim-fade-up">
        <div className="text-[48px]">👑</div>
        <h1 className="mt-2 text-[30px] font-bold">은행장을 정해 주세요</h1>
        <p className="mt-2 text-[16px] text-ink-3">은행장은 월급 지급, 요청 승인, 거래 취소를 맡아요.</p>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
        {players.map((p) => {
          const on = sel === p.id;
          return (
            <button key={p.id} disabled={spinning || saving} onClick={() => setSel(p.id)}
              className={`press relative flex flex-col items-center rounded-[28px] bg-white px-4 py-7 transition-all ${on ? 'ring-4 scale-[1.04]' : ''}`}
              style={{ ['--tw-ring-color' as string]: COLORS[p.color].hex }}>
              {on && <span className="absolute -top-4 text-[32px] anim-pop">👑</span>}
              <Avatar nickname={p.nickname} color={p.color} size={72} />
              <div className="mt-3 text-[22px] font-bold">{p.nickname}</div>
            </button>
          );
        })}
      </div>
      <div className="mx-auto mt-10 flex w-full max-w-md gap-3">
        <Button variant="secondary" className="flex-1" onClick={roulette} disabled={spinning || saving}>🎲 랜덤으로 정하기</Button>
        <Button className="flex-1" disabled={!sel || spinning} loading={saving} onClick={() => sel && confirm(sel)}>은행장으로 정하기</Button>
      </div>
    </main>
  );
}
