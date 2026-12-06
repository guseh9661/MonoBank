'use client';

import { useEffect, useMemo, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { Tx } from '@/lib/types';
import { api } from '@/lib/api';
import { getCategory, catSuffix } from '@/lib/categories';
import { formatGame, formatWon } from '@/lib/money';
import { nameOf } from '@/lib/txText';
import { Avatar } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { TxRow } from './TxRow';
import type { FlowMode } from './Flow';
import { DiceRemote } from './DicePad';
import { StealFlow } from './StealFlow';
import { Screen } from '@/components/ui/Screen';

export function Account({ data, meId, token, openFlow }: {
  data: RoomData; meId: string; token: string; openFlow: (m: FlowMode) => void;
}) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);

  const me = data.playerById.get(meId)!;
  const room = data.room!;
  const balance = data.balances.get(meId) ?? 0;

  const incoming = useMemo(() => data.txs.filter((t) => t.status === 'requested' && t.from_player === meId).reverse(), [data.txs, meId]);
  const outgoing = useMemo(() => data.txs.filter((t) => t.status === 'requested' && t.requested_by === meId && t.to_player === meId).reverse(), [data.txs, meId]);
  const history = useMemo(() => data.txs.filter((t) =>
    (t.status === 'completed' || t.status === 'cancelled') && (t.from_player === meId || t.to_player === meId)).reverse(), [data.txs, meId]);

  const act = async (id: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusyId(id);
    try { await fn(); if (ok) toast({ text: ok }); data.refresh(); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setBusyId(null);
  };

  const salary = () => act('salary', () => api.request(token, null, room.salary, 'salary'),
    room.auto_approve_salary ? undefined : '은행장에게 월급을 요청했어요');

  const [showHistory, setShowHistory] = useState(false);
  const [showSteal, setShowSteal] = useState(false);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 px-4 pb-3">
      {/* 통장 카드 */}
      <section className="shrink-0 rounded-[24px] bg-white px-5 pb-4 pt-4 anim-fade-up">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-ink-3">
          <Avatar nickname={me.nickname} color={me.color} size={22} /> 모노뱅크 입출금 통장
          {me.bankrupt && <span className="ml-auto rounded-full bg-red px-2 py-0.5 text-[12px] font-bold text-white">파산</span>}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <div key={balance} className="tnum text-[30px] font-bold leading-tight anim-pulse">{formatWon(balance)}</div>
          <div className="tnum text-[15px] font-semibold text-sub">{formatGame(balance)}</div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => openFlow('send')} className="press h-12 rounded-2xl bg-blue text-[17px] font-semibold text-white">보내기</button>
          <button onClick={() => openFlow('request')} className="press h-12 rounded-2xl bg-blue-soft text-[17px] font-semibold text-blue-dark">받기</button>
        </div>
      </section>

      {/* 월급 / 훔치기 / 거래 내역 */}
      <div className="grid shrink-0 grid-cols-3 gap-2">
        <button onClick={salary} disabled={busyId === 'salary' || me.bankrupt}
          className="press flex flex-col items-center rounded-[20px] bg-white px-2 py-2.5 disabled:opacity-60">
          <span className="text-[22px] leading-none">💰</span>
          <div className="mt-1 text-[14px] font-bold">월급 받기</div>
          <div className="tnum text-[12px] font-semibold text-blue">+{formatGame(room.salary)}</div>
        </button>
        <button onClick={() => setShowSteal(true)} disabled={me.bankrupt}
          className="press flex flex-col items-center rounded-[20px] bg-white px-2 py-2.5 disabled:opacity-60">
          <span className="text-[22px] leading-none">🦹</span>
          <div className="mt-1 text-[14px] font-bold">훔치기</div>
          <div className="text-[12px] font-semibold text-red">{me.bankrupt ? '파산' : '한탕?'}</div>
        </button>
        <button onClick={() => setShowHistory(true)} className="press flex flex-col items-center rounded-[20px] bg-white px-2 py-2.5">
          <span className="text-[22px] leading-none">🧾</span>
          <div className="mt-1 text-[14px] font-bold">거래 내역</div>
          <div className="text-[12px] text-sub">{outgoing.length ? `보낸 요청 ${outgoing.length}건` : `${history.length}건`}</div>
        </button>
      </div>

      {/* 받은 요청: 맨 앞 1건만, 나머지는 내역 화면에서 */}
      {incoming.length > 0 && (
        <div className="shrink-0">
          <RequestCard t={incoming[0]} data={data} busy={busyId === incoming[0].id}
            onReject={() => act(incoming[0].id, () => api.respond(token, incoming[0].id, false))}
            onAccept={() => act(incoming[0].id, () => api.respond(token, incoming[0].id, true), '보냈어요')} payLabel="보내기" />
          {incoming.length > 1 && (
            <button onClick={() => setShowHistory(true)} className="mt-1 w-full text-center text-[13px] font-semibold text-red">받은 요청 {incoming.length - 1}건 더 보기</button>
          )}
        </div>
      )}

      {/* 주사위 */}
      <DiceRemote data={data} meId={meId} />

      {showHistory && (
        <Screen title="거래 내역" onBack={() => setShowHistory(false)}>
          <div className="space-y-3 px-4 pb-6">
            {incoming.length > 0 && (
              <section className="rounded-[24px] border border-line p-4">
                <div className="mb-1 text-[15px] font-bold">받은 요청 <span className="text-red">{incoming.length}</span></div>
                {incoming.map((t) => <RequestCard key={t.id} t={t} data={data} busy={busyId === t.id} inset
                  onReject={() => act(t.id, () => api.respond(token, t.id, false))}
                  onAccept={() => act(t.id, () => api.respond(token, t.id, true), '보냈어요')} payLabel="보내기" />)}
              </section>
            )}
            {outgoing.length > 0 && (
              <section className="rounded-[24px] border border-line p-4">
                <div className="mb-1 text-[15px] font-bold">보낸 요청</div>
                {outgoing.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 py-2.5">
                    <span className="text-[20px]">{getCategory(t.category).emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{nameOf(t.from_player, data.playerById)}{t.from_player ? '님' : ''}에게 요청 중</div>
                      <div className="tnum text-[13px] text-sub">{catSuffix(t.category)}{formatWon(t.amount)}</div>
                    </div>
                    <button disabled={busyId === t.id} onClick={() => act(t.id, () => api.cancel(token, t.id), '요청을 취소했어요')}
                      className="press h-9 rounded-lg bg-bg px-3 text-[14px] font-semibold text-ink-3">취소</button>
                  </div>
                ))}
              </section>
            )}
            <section className="px-1">
              {history.length === 0 && <div className="py-10 text-center text-[14px] text-sub">아직 거래가 없어요</div>}
              <div className="divide-y divide-[#F2F4F6]">
                {history.slice(0, 100).map((t) => <TxRow key={t.id} t={t} me={meId} m={data.playerById} now={now} />)}
              </div>
            </section>
          </div>
        </Screen>
      )}
      {showSteal && <StealFlow data={data} meId={meId} token={token} onClose={() => setShowSteal(false)} />}
    </div>
  );
}

export function RequestCard({ t, data, busy, onAccept, onReject, payLabel, inset }: {
  t: Tx; data: RoomData; busy: boolean; onAccept: () => void; onReject: () => void; payLabel: string; inset?: boolean;
}) {
  const requester = t.requested_by ? data.playerById.get(t.requested_by) : null;
  const cat = getCategory(t.category);
  const toBank = !t.to_player;
  return (
    <div className={`rounded-2xl p-3.5 anim-fade-up ${inset ? 'my-2 bg-bg' : 'bg-white ring-2 ring-red/30'}`}>
      <div className="flex items-center gap-3">
        {requester ? <Avatar nickname={requester.nickname} color={requester.color} size={40} /> : <Avatar bank size={40} />}
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold leading-snug">
            {requester?.nickname ?? '은행'}님이 {toBank && t.from_player ? '은행 금고로 ' : ''}<span className="tnum">{formatWon(t.amount)}</span>을 요청했어요
          </div>
          <div className="tnum text-[13px] text-sub">{cat.label && `${cat.emoji} ${cat.label} · `}{formatGame(t.amount)}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button disabled={busy} onClick={onReject} className="press h-11 rounded-xl bg-bg text-[15px] font-semibold text-ink-3">거절</button>
        <button disabled={busy} onClick={onAccept} className="press h-11 rounded-xl bg-blue text-[15px] font-semibold text-white">{busy ? '…' : payLabel}</button>
      </div>
    </div>
  );
}
