'use client';

import { useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import { STEAL_AMOUNTS, STEAL_BANK, STEAL_PLAYER_CHANCE, type Player, type StealResult } from '@/lib/types';
import { api } from '@/lib/api';
import { formatGame, formatWon } from '@/lib/money';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

type Target = { kind: 'player'; p: Player } | { kind: 'bank' };

/** 태블릿과 다른 폰에 알리는 훔치기 결과 */
export interface StealBroadcast extends StealResult { by: string }

export function StealFlow({ data, meId, token, onClose }: {
  data: RoomData; meId: string; token: string; onClose: () => void;
}) {
  const [step, setStep] = useState<'target' | 'amount' | 'rolling' | 'done'>('target');
  const [target, setTarget] = useState<Target | null>(null);
  const [amount, setAmount] = useState<number>(STEAL_AMOUNTS[1]);
  const [res, setRes] = useState<StealResult | null>(null);
  const toast = useToast();

  const balance = data.balances.get(meId) ?? 0;
  const others = data.players.filter((p) => p.id !== meId);
  const fineOf = (a: number) => (a * 3) / 2;

  const go = async (t: Target, a: number | null) => {
    setStep('rolling');
    const started = Date.now();
    try {
      const r = await api.steal(token, t.kind === 'bank' ? null : t.p.id, a);
      // 두근두근 연출: 최소 2초는 기다린다
      await new Promise((ok) => setTimeout(ok, Math.max(0, 2200 - (Date.now() - started))));
      setRes(r);
      setStep('done');
      data.send('steal:result', { ...r, by: meId } satisfies StealBroadcast as unknown as Record<string, unknown>);
      if (navigator.vibrate) navigator.vibrate(r.success ? [60, 40, 60, 40, 120] : [400]);
      data.refresh();
    } catch (e) {
      toast({ text: (e as Error).message, tone: 'error' });
      setStep(t.kind === 'bank' ? 'target' : 'amount');
    }
  };

  const back = () => {
    if (step === 'amount') setStep('target');
    else if (step !== 'rolling') onClose();
  };

  if (step === 'target') {
    return (
      <Screen title="훔치기" onBack={back}>
        <div className="px-6 pt-2 text-[22px] font-bold">누구의 돈을 훔칠까요?</div>
        <div className="mx-6 mt-2 rounded-xl bg-[#FFF1F1] px-3.5 py-2.5 text-[13px] leading-snug text-[#B42318]">
          걸리면 벌금을 내고 <b>무인도(감옥)</b>로 가야 해요. 낼 돈이 모자라면 파산이에요.
        </div>
        <div className="mt-4 px-3">
          {others.map((p) => (
            <Row key={p.id} onClick={() => { setTarget({ kind: 'player', p }); setStep('amount'); }}
              icon={<Avatar nickname={p.nickname} color={p.color} size={48} />}
              title={p.nickname} sub={`성공 확률 ${STEAL_PLAYER_CHANCE}% · 실패하면 1.5배를 모두에게 배상`} />
          ))}
          <Row onClick={() => { setTarget({ kind: 'bank' }); setStep('amount'); }} icon={<Avatar bank size={48} />}
            title={`은행 털기 · ${formatGame(STEAL_BANK.prize)}`} sub={`성공 확률 ${STEAL_BANK.chance}% · 실패하면 벌금 ${formatGame(STEAL_BANK.fine)}`} danger />
        </div>
      </Screen>
    );
  }

  if (step === 'amount' && target?.kind === 'bank') {
    return (
      <Screen title="훔치기" onBack={back}
        footer={<Button full onClick={() => go(target, null)}>🏦 은행 털기</Button>}>
        <div className="flex flex-col items-center px-6 pt-4 text-center">
          <Avatar bank size={56} />
          <div className="mt-3 text-[22px] font-bold">정말 은행을 털까요?</div>
          <div className="mt-5 w-full rounded-2xl bg-bg px-4 py-3 text-left text-[14px] leading-relaxed text-ink-3">
            <div>🎯 성공 ({STEAL_BANK.chance}%): <b className="text-green">+{formatWon(STEAL_BANK.prize)}</b></div>
            <div>🚨 실패: 벌금 <b className="text-red">-{formatWon(STEAL_BANK.fine)}</b>을 은행에 내고 무인도행</div>
            {balance < STEAL_BANK.fine && <div className="mt-1 font-semibold text-red">지금 잔액({formatWon(balance)})으로는 실패하면 파산이에요!</div>}
          </div>
        </div>
      </Screen>
    );
  }

  if (step === 'amount' && target?.kind === 'player') {
    const fine = fineOf(amount);
    return (
      <Screen title="훔치기" onBack={back}
        footer={<Button full onClick={() => go(target, amount)}>🦹 {formatGame(amount)} 훔치기</Button>}>
        <div className="flex flex-col items-center px-6 pt-4 text-center">
          <Avatar nickname={target.p.nickname} color={target.p.color} size={56} />
          <div className="mt-3 text-[22px] font-bold">{target.p.nickname}님에게서 얼마를 훔칠까요?</div>
          <div className="mt-5 grid w-full grid-cols-3 gap-2">
            {STEAL_AMOUNTS.map((a) => (
              <button key={a} onClick={() => setAmount(a)}
                className={`press h-16 rounded-2xl text-[20px] font-extrabold ${a === amount ? 'bg-ink text-white' : 'bg-bg text-ink'}`}>{formatGame(a)}</button>
            ))}
          </div>
          <div className="mt-5 w-full rounded-2xl bg-bg px-4 py-3 text-left text-[14px] leading-relaxed text-ink-3">
            <div>🎯 성공 ({STEAL_PLAYER_CHANCE}%): <b className="text-green">+{formatWon(amount)}</b></div>
            <div>🚨 실패: <b className="text-red">-{formatWon(fine)}</b>을 나머지 {others.length}명에게 나눠 주고 무인도행</div>
            {balance < fine && <div className="mt-1 font-semibold text-red">지금 잔액({formatWon(balance)})으로는 실패하면 파산이에요!</div>}
          </div>
        </div>
      </Screen>
    );
  }

  if (step === 'rolling') {
    return (
      <Screen title="훔치기">
        <div className="flex h-full flex-col items-center justify-center pb-16 text-center">
          <div className="text-[64px]" style={{ animation: 'pulse .5s ease infinite' }}>🦹</div>
          <div className="mt-4 text-[22px] font-bold">몰래 손을 뻗는 중…</div>
          <div className="mt-1 text-[15px] text-sub">두근두근</div>
        </div>
      </Screen>
    );
  }

  // 결과
  const r = res!;
  const bank = r.target === null;
  const victim = r.target ? data.playerById.get(r.target)?.nickname : null;
  return (
    <Screen onBack={onClose} footer={<Button full onClick={onClose}>확인</Button>}>
      <div className={`flex h-full flex-col items-center justify-center px-6 pb-16 text-center anim-pop`}>
        {r.success ? (
          <>
            <div className="text-[72px]">{bank ? '💰' : '🦹'}</div>
            <div className="mt-3 text-[28px] font-black text-green">훔치기 성공!</div>
            <div className="mt-2 text-[18px] font-semibold">
              {bank ? '은행' : `${victim}님`}에게서 <span className="tnum">{formatWon(r.amount)}</span>을 훔쳤어요
            </div>
          </>
        ) : (
          <>
            <div className="text-[72px]">🚨</div>
            <div className="mt-3 text-[28px] font-black text-red">딱 걸렸어요!</div>
            <div className="mt-2 text-[17px] font-semibold leading-snug">
              {bank ? '은행에 벌금' : `나머지 플레이어에게 배상금`} <span className="tnum">{formatWon(r.paid)}</span>을 냈어요
            </div>
            <div className="mt-5 w-full rounded-2xl bg-ink px-5 py-4 text-white">
              <div className="text-[34px]">🏝️</div>
              <div className="mt-1 text-[20px] font-extrabold">지금 바로 무인도(감옥)로 이동하세요</div>
            </div>
            {r.bankrupt && (
              <div className="mt-3 w-full rounded-2xl bg-red px-5 py-3 text-[18px] font-extrabold text-white">💸 낼 돈이 모자라 파산했어요</div>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}

function Row({ icon, title, sub, onClick, danger }: { icon: React.ReactNode; title: string; sub?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="press flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left">
      {icon}
      <div className="min-w-0 flex-1">
        <div className={`text-[17px] font-semibold ${danger ? 'text-red' : ''}`}>{title}</div>
        {sub && <div className="text-[13px] text-sub">{sub}</div>}
      </div>
      <svg width="8" height="14" viewBox="0 0 8 14" className="text-[#C9CED6]"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
    </button>
  );
}
