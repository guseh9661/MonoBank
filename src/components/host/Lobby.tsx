'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import { api } from '@/lib/api';
import { COLORS } from '@/lib/colors';
import { formatGame } from '@/lib/money';
import { Avatar } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import type { Player } from '@/lib/types';

export function Lobby({ code, session, data }: { code: string; session: HostSession; data: RoomData }) {
  const [qr, setQr] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [kick, setKick] = useState<Player | null>(null);
  const toast = useToast();

  useEffect(() => {
    const u = `${window.location.origin}/join/${code}`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 720, margin: 1, color: { dark: '#191F28', light: '#FFFFFF' } }).then(setQr);
  }, [code]);

  const seats = [1, 2, 3, 4].map((s) => data.players.find((p) => p.seat === s) ?? null);
  const joined = data.players.length;

  const doKick = async () => {
    if (!kick) return;
    try { await api.kick(session.roomId, session.hostToken, kick.id); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setKick(null);
  };

  return (
    <main className="flex h-dvh overflow-hidden flex-col items-center justify-center gap-8 p-6 lg:flex-row lg:gap-12">
      <section className="flex flex-col items-center rounded-[32px] bg-white p-8 shadow-[0_2px_16px_rgba(0,0,0,.04)] anim-fade-up">
        <div className="text-[15px] font-semibold text-blue">스마트폰 카메라로 찍어 주세요</div>
        <div className="mt-4 flex h-[min(56vw,340px)] w-[min(56vw,340px)] items-center justify-center rounded-3xl bg-white">
          {qr ? <img src={qr} alt="입장 QR 코드" className="h-full w-full" /> : <div className="text-sub">QR 만드는 중…</div>}
        </div>
        <div className="mt-5 text-[14px] font-medium text-sub">방 번호</div>
        <div className="tnum text-[48px] font-bold tracking-[0.25em] leading-none mt-1 pl-[0.25em]">{code}</div>
        <div className="mt-3 max-w-[340px] truncate text-[13px] text-sub">{url}</div>
      </section>

      <section className="w-full max-w-md anim-fade-up" style={{ animationDelay: '.08s' }}>
        <h1 className="text-[28px] font-bold leading-snug">
          친구들이 들어오고 있어요
          <span className="ml-2 tnum text-blue">{joined}/4</span>
        </h1>
        <p className="mt-2 text-[16px] text-ink-3">
          4명이 모두 들어오면 은행장을 정해요. 시작 자금은 1인당 {formatGame(data.room!.start_money)}이에요.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {seats.map((p, i) => (
            <div key={p?.id ?? `empty-${i}`}
              className={`relative flex h-[120px] flex-col items-center justify-center rounded-[24px] ${p ? 'bg-white anim-pop' : 'border-2 border-dashed border-line'}`}>
              {p ? (
                <>
                  <Avatar nickname={p.nickname} color={p.color} size={52} />
                  <div className="mt-2 text-[19px] font-bold" style={{ color: p.color === 'Y' ? '#C99700' : COLORS[p.color].hex }}>{p.nickname}</div>
                  <button onClick={() => setKick(p)} aria-label="내보내기"
                    className="press absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-[#B0B8C1] active:bg-bg">✕</button>
                </>
              ) : (
                <div className="text-[15px] font-medium text-[#B0B8C1]">기다리는 중…</div>
              )}
            </div>
          ))}
        </div>
      </section>

      <Dialog open={!!kick} title={`${kick?.nickname}님을 내보낼까요?`} body="내보낸 사람은 다시 QR로 입장할 수 있어요."
        confirmText="내보내기" danger onConfirm={doKick} onCancel={() => setKick(null)} />
    </main>
  );
}
