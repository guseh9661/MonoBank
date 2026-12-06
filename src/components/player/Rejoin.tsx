'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { Player } from '@/lib/types';
import { api, getRejoin } from '@/lib/api';
import { newToken } from '@/lib/storage';
import { Avatar } from '@/components/ui/Badge';
import { Button, Spinner } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

export function Rejoin({ data, onRejoined }: { data: RoomData; onRejoined: (playerId: string, token: string) => void }) {
  const [sel, setSel] = useState<Player | null>(null);
  const [waiting, setWaiting] = useState<{ reqId: string; token: string; player: Player } | null>(null);
  const [rejected, setRejected] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const doneRef = useRef(false);
  const room = data.room!;

  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(async () => {
      if (doneRef.current) return;
      try {
        const id = await api.whoami(room.id, waiting.token);
        if (id) { doneRef.current = true; onRejoined(id, waiting.token); return; }
        const r = await getRejoin(waiting.reqId);
        if (r && (r.status === 'rejected' || r.status === 'cancelled')) { setRejected(true); setWaiting(null); }
      } catch { /* 다음 주기에 재시도 */ }
    }, 2000);
    return () => clearInterval(t);
  }, [waiting, room.id, onRejoined]);

  const request = async () => {
    if (!sel) return;
    setBusy(true);
    try {
      const token = newToken();
      const r = await api.requestRejoin(room.id, sel.id, token);
      setRejected(false);
      setWaiting({ reqId: r.id, token, player: sel });
    } catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setBusy(false);
  };

  if (waiting) {
    return (
      <main className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col items-center justify-center px-6 text-center">
        <Avatar nickname={waiting.player.nickname} color={waiting.player.color} size={72} />
        <div className="mt-8"><Spinner size={28} /></div>
        <h1 className="mt-5 text-[22px] font-bold">승인을 기다리고 있어요</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-3">태블릿이나 은행장 휴대폰에서<br />재입장을 승인해 주세요.</p>
        <button onClick={() => setWaiting(null)} className="mt-8 h-12 px-6 font-semibold text-sub">취소</button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col px-6 pt-12 safe-bottom">
      <div className="text-[15px] font-semibold text-blue">방 {room.code} · 게임 진행 중</div>
      <h1 className="mt-1 text-[26px] font-bold leading-snug">다시 들어오셨나요?<br />누구인지 골라 주세요</h1>
      <p className="mt-2 text-[15px] text-ink-3">새로 들어올 수는 없고, 기존 플레이어만 재입장할 수 있어요.</p>
      {rejected && <div className="mt-4 rounded-xl bg-[#FFEEEE] px-4 py-3 text-[14px] font-medium text-red">재입장이 거절됐어요.</div>}
      <div className="mt-6 space-y-2">
        {data.players.map((p) => {
          const online = data.online.has(p.id);
          const on = sel?.id === p.id;
          return (
            <button key={p.id} disabled={online} onClick={() => setSel(p)}
              className={`press flex w-full items-center gap-4 rounded-2xl bg-white p-4 text-left ring-2 transition disabled:opacity-40 ${on ? 'ring-blue' : 'ring-transparent'}`}>
              <Avatar nickname={p.nickname} color={p.color} size={44} />
              <div className="flex-1 text-[18px] font-bold">{p.nickname}</div>
              <span className={`text-[13px] font-semibold ${online ? 'text-green' : 'text-sub'}`}>{online ? '접속 중' : '연결 끊김'}</span>
            </button>
          );
        })}
      </div>
      <div className="flex-1" />
      <Button full disabled={!sel} loading={busy} onClick={request}>{sel ? `${sel.nickname}(으)로 재입장 요청` : '플레이어를 선택하세요'}</Button>
    </main>
  );
}
