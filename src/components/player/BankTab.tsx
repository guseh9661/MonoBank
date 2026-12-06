'use client';

import { useEffect, useMemo, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { Tx } from '@/lib/types';
import { api } from '@/lib/api';
import { getCategory } from '@/lib/categories';
import { formatGame, formatWon } from '@/lib/money';
import { nameOf } from '@/lib/txText';
import { timeAgo } from '@/lib/time';
import { Avatar, NameBadge } from '@/components/ui/Badge';
import { Dialog, Sheet } from '@/components/ui/Screen';
import { Toggle } from '@/components/ui/Toggle';
import { useToast } from '@/components/ui/Toast';
import { RequestCard } from './Account';
import type { FlowMode } from './Flow';

export function BankTab({ data, meId, token, openFlow }: {
  data: RoomData; meId: string; token: string; openFlow: (m: FlowMode) => void;
}) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTx, setCancelTx] = useState<Tx | null>(null);
  const [handover, setHandover] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const room = data.room!;

  const pending = useMemo(() => data.txs.filter((t) => t.status === 'requested' && !t.from_player).reverse(), [data.txs]);
  const recent = useMemo(() => data.txs.filter((t) => t.status === 'completed' || t.status === 'cancelled').slice(-50).reverse(), [data.txs]);
  const vault = useMemo(() => {
    let out = 0, inn = 0;
    for (const t of data.txs) {
      if (t.status !== 'completed') continue;
      if (!t.from_player) out += t.amount;
      if (!t.to_player) inn += t.amount;
    }
    return { out, inn };
  }, [data.txs]);

  const act = async (id: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusyId(id);
    try { await fn(); if (ok) toast({ text: ok }); data.refresh(); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setBusyId(null);
  };

  return (
    <div className="space-y-3 px-4 pb-6">
      <section className="rounded-[28px] bg-ink p-6 text-white anim-fade-up">
        <div className="text-[15px] font-semibold text-white/60">🏦 모노은행 금고</div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div><div className="text-[13px] text-white/50">지급한 돈</div><div className="tnum mt-1 text-[20px] font-bold">{formatWon(vault.out)}</div></div>
          <div><div className="text-[13px] text-white/50">받은 돈</div><div className="tnum mt-1 text-[20px] font-bold">{formatWon(vault.inn)}</div></div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button onClick={() => openFlow('bankPay')} className="press h-[52px] rounded-2xl bg-blue text-[17px] font-semibold">지급하기</button>
          <button onClick={() => openFlow('bankCharge')} className="press h-[52px] rounded-2xl bg-white/12 text-[17px] font-semibold">청구하기</button>
        </div>
      </section>

      {data.rejoins.length > 0 && (
        <section className="rounded-[24px] bg-white p-5">
          <div className="mb-2 text-[15px] font-bold">재입장 요청</div>
          {data.rejoins.map((r) => {
            const p = data.playerById.get(r.player_id);
            if (!p) return null;
            return (
              <div key={r.id} className="flex items-center gap-3 py-2">
                <Avatar nickname={p.nickname} color={p.color} size={40} />
                <div className="flex-1 text-[15px] font-semibold">{p.nickname}님이 새 기기로 들어오려 해요</div>
                <button disabled={busyId === r.id} onClick={() => act(r.id, () => api.respondRejoin(r.id, false, { token }))} className="press h-9 rounded-lg bg-bg px-3 text-[14px] font-semibold text-ink-3">거절</button>
                <button disabled={busyId === r.id} onClick={() => act(r.id, () => api.respondRejoin(r.id, true, { token }), '재입장을 승인했어요')} className="press h-9 rounded-lg bg-blue px-3 text-[14px] font-semibold text-white">승인</button>
              </div>
            );
          })}
        </section>
      )}

      <section className="rounded-[24px] bg-white p-5">
        <div className="mb-1 text-[15px] font-bold">승인 대기 {pending.length > 0 && <span className="text-red">{pending.length}</span>}</div>
        {pending.length === 0 && <div className="py-4 text-center text-[14px] text-sub">기다리는 요청이 없어요</div>}
        {pending.map((t) => (
          <RequestCard key={t.id} t={t} data={data} busy={busyId === t.id} inset payLabel="승인"
            onReject={() => act(t.id, () => api.respond(token, t.id, false))}
            onAccept={() => act(t.id, () => api.respond(token, t.id, true), '승인했어요')} />
        ))}
      </section>

      <section className="rounded-[24px] bg-white p-5">
        <div className="flex items-center justify-between py-1">
          <div>
            <div className="text-[16px] font-semibold">월급 자동 승인</div>
            <div className="text-[13px] text-sub">{formatGame(room.salary)} 월급 요청은 바로 입금돼요</div>
          </div>
          <Toggle on={room.auto_approve_salary} disabled={busyId === 'auto'}
            onChange={(v) => act('auto', () => api.setAutoApprove(token, v))} />
        </div>
        <button onClick={() => setHandover(true)} className="press mt-3 flex h-12 w-full items-center justify-between text-[16px] font-semibold">
          👑 은행장 넘기기
          <svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#B0B8C1" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </section>

      <section className="rounded-[24px] bg-white px-5 pb-2 pt-5">
        <div className="text-[15px] font-bold">전체 거래 · 잘못된 거래는 취소할 수 있어요</div>
        <div className="divide-y divide-[#F2F4F6]">
          {recent.map((t) => {
            const cancelled = t.status === 'cancelled';
            return (
              <div key={t.id} className={`flex items-center gap-3 py-3 ${cancelled ? 'opacity-45' : ''}`}>
                <span className="text-[20px]">{getCategory(t.category).emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{nameOf(t.from_player, data.playerById)} → {nameOf(t.to_player, data.playerById)}</div>
                  <div className="tnum text-[13px] text-sub">{formatWon(t.amount)} · {cancelled ? '취소됨' : timeAgo(t.resolved_at ?? t.created_at, now)}</div>
                </div>
                {!cancelled && (
                  <button onClick={() => setCancelTx(t)} className="press h-9 rounded-lg bg-[#FFEEEE] px-3 text-[14px] font-semibold text-red">취소</button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <Dialog open={!!cancelTx} danger confirmText="거래 취소" loading={busyId === cancelTx?.id}
        title="이 거래를 취소할까요?"
        body={cancelTx && <>{nameOf(cancelTx.from_player, data.playerById)} → {nameOf(cancelTx.to_player, data.playerById)} <b className="tnum">{formatWon(cancelTx.amount)}</b><br />돈이 원래대로 돌아가요.</>}
        onCancel={() => setCancelTx(null)}
        onConfirm={async () => { if (cancelTx) await act(cancelTx.id, () => api.cancel(token, cancelTx.id), '거래를 취소했어요'); setCancelTx(null); }} />

      <Sheet open={handover} onClose={() => setHandover(false)} title="누구에게 은행장을 넘길까요?">
        <div className="grid grid-cols-2 gap-2 pb-3">
          {data.players.filter((p) => p.id !== meId).map((p) => (
            <button key={p.id} onClick={() => { setHandover(false); act('handover', () => api.transferBanker(token, p.id), `${p.nickname}님이 은행장이 됐어요`); }}
              className="press flex h-16 items-center justify-center rounded-2xl bg-bg">
              <NameBadge nickname={p.nickname} color={p.color} size="lg" />
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
