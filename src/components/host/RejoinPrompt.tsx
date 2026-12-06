'use client';

import { useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import { api } from '@/lib/api';
import { Avatar } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

export function RejoinPrompt({ session, data }: { session: HostSession; data: RoomData }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const req = data.rejoins[0];
  if (!req) return null;
  const p = data.playerById.get(req.player_id);
  if (!p) return null;

  const respond = async (accept: boolean) => {
    setBusy(true);
    try { await api.respondRejoin(req.id, accept, { hostToken: session.hostToken }); await data.refresh(); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/40 anim-fade-in" />
      <div className="relative w-full max-w-sm rounded-[28px] bg-white p-7 text-center anim-pop">
        <Avatar nickname={p.nickname} color={p.color} size={64} />
        <div className="mt-4 text-[21px] font-bold leading-snug">{p.nickname}님이<br />다시 들어오려고 해요</div>
        <div className="mt-2 text-[15px] text-ink-3">새 기기에서 재입장을 요청했어요. 본인이 맞나요?</div>
        <div className="mt-6 flex gap-2">
          <button disabled={busy} onClick={() => respond(false)} className="press h-12 flex-1 rounded-xl bg-bg font-semibold text-ink-3">거절</button>
          <button disabled={busy} onClick={() => respond(true)} className="press h-12 flex-1 rounded-xl bg-blue font-semibold text-white">승인</button>
        </div>
      </div>
    </div>
  );
}
