'use client';

import { useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { Player } from '@/lib/types';
import { api } from '@/lib/api';
import { categoriesFor, type Direction } from '@/lib/categories';
import { formatGame, formatWon } from '@/lib/money';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AmountPad } from '@/components/AmountPad';
import { useToast } from '@/components/ui/Toast';

export type FlowMode = 'send' | 'request' | 'bankPay' | 'bankCharge';
type Target = { kind: 'player'; p: Player } | { kind: 'bank' } | { kind: 'all' };

const TITLES: Record<FlowMode, string> = {
  send: '송금하기', request: '요청하기', bankPay: '은행 지급', bankCharge: '은행 청구',
};

export function Flow({ mode, data, meId, token, onClose }: {
  mode: FlowMode; data: RoomData; meId: string; token: string; onClose: () => void;
}) {
  const [step, setStep] = useState<'target' | 'amount' | 'confirm' | 'done'>('target');
  const [target, setTarget] = useState<Target | null>(null);
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState('etc');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const balance = data.balances.get(meId) ?? 0;
  const others = data.players.filter((p) => p.id !== meId);
  const isBankMode = mode === 'bankPay' || mode === 'bankCharge';
  const candidates = isBankMode ? data.players : others;
  const nOthers = others.length;

  const dir: Direction =
    mode === 'bankPay' ? 'fromBank'
      : mode === 'bankCharge' ? 'toBank'
        : target?.kind === 'bank' ? (mode === 'send' ? 'toBank' : 'fromBank') : 'p2p';
  const cats = categoriesFor(dir);

  const name = (t: Target | null) => (!t ? '' : t.kind === 'bank' ? '은행' : t.kind === 'all' ? '모두' : t.p.nickname);
  const chooseTarget = (t: Target) => {
    setTarget(t);
    const d: Direction = mode === 'bankPay' ? 'fromBank' : mode === 'bankCharge' ? 'toBank'
      : t.kind === 'bank' ? (mode === 'send' ? 'toBank' : 'fromBank') : 'p2p';
    const def = d === 'p2p' ? 'rent' : d === 'toBank' ? 'property' : 'event';
    setCategory(categoriesFor(d).some((c) => c.id === def) ? def : 'etc');
    setStep('amount');
  };

  const back = () => {
    if (step === 'target' || step === 'done') onClose();
    else if (step === 'amount') setStep('target');
    else setStep('amount');
  };

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      if (mode === 'send') {
        if (target.kind === 'all') await api.transferAll(token, amount, category);
        else await api.transfer(token, target.kind === 'bank' ? null : target.p.id, amount, category);
      } else if (mode === 'request') {
        if (target.kind === 'all') await api.requestAll(token, amount, category);
        else await api.request(token, target.kind === 'bank' ? null : target.p.id, amount, category);
      } else if (mode === 'bankPay' && target.kind === 'player') {
        await api.bankPay(token, target.p.id, amount, category);
      } else if (mode === 'bankCharge' && target.kind === 'player') {
        await api.bankCharge(token, target.p.id, amount, category);
      }
      if (navigator.vibrate) navigator.vibrate(30);
      setStep('done');
      data.refresh();
    } catch (e) {
      toast({ text: (e as Error).message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  // ---------- 받는 사람 ----------
  if (step === 'target') {
    const q = mode === 'send' ? '누구에게 보낼까요?' : mode === 'request' ? '누구에게 요청할까요?'
      : mode === 'bankPay' ? '누구에게 지급할까요?' : '누구에게 청구할까요?';
    return (
      <Screen title={TITLES[mode]} onBack={back}>
        <div className="px-6 pt-2 text-[22px] font-bold">{q}</div>
        <div className="mt-5 px-3">
          {candidates.map((p) => (
            <TargetRow key={p.id} onClick={() => chooseTarget({ kind: 'player', p })}
              icon={<Avatar nickname={p.nickname} color={p.color} size={48} />}
              title={p.id === meId ? `${p.nickname} (나)` : p.nickname}
              sub={p.id === data.room?.banker_id ? '👑 은행장' : undefined} />
          ))}
          {!isBankMode && (
            <>
              <TargetRow onClick={() => chooseTarget({ kind: 'bank' })} icon={<Avatar bank size={48} />}
                title="은행" sub={mode === 'send' ? '땅값, 세금, 벌금 등' : '은행장이 승인하면 입금돼요'} />
              <TargetRow onClick={() => chooseTarget({ kind: 'all' })}
                icon={<span className="flex h-12 w-12 items-center justify-center rounded-full bg-bg text-[22px]">👥</span>}
                title={mode === 'send' ? '모두에게 보내기' : '모두에게 요청하기'} sub={`${nOthers}명에게 같은 금액`} />
            </>
          )}
        </div>
      </Screen>
    );
  }

  // ---------- 금액 ----------
  if (step === 'amount') {
    const payer = mode === 'send';
    const max = payer ? (target?.kind === 'all' ? Math.floor(balance / Math.max(1, nOthers)) : balance) : undefined;
    const title =
      mode === 'send' ? (target?.kind === 'all' ? '1인당 보낼 금액' : target?.kind === 'bank' ? '은행에 낼 금액' : `${name(target)}님께 보낼 금액`)
        : mode === 'request' ? (target?.kind === 'all' ? '1인당 요청할 금액' : target?.kind === 'bank' ? '은행에 요청할 금액' : `${name(target)}님께 요청할 금액`)
          : mode === 'bankPay' ? `${name(target)}님께 지급할 금액` : `${name(target)}님께 청구할 금액`;
    return (
      <Screen title={TITLES[mode]} onBack={back}>
        <AmountPad title={title} initialWon={amount || undefined}
          hint={payer ? <>내 잔액 <b className="tnum text-ink-3">{formatWon(balance)}</b></> : undefined}
          maxWon={max} onConfirm={(w) => { setAmount(w); setStep('confirm'); }} />
      </Screen>
    );
  }

  // ---------- 확인 ----------
  if (step === 'confirm' && target) {
    const all = target.kind === 'all';
    const verb = mode === 'send' ? '보낼까요?' : mode === 'request' ? '요청할까요?' : mode === 'bankPay' ? '지급할까요?' : '청구할까요?';
    const who = all ? `${nOthers}명에게 각각` : target.kind === 'bank' ? '은행에' : `${name(target)}님께`;
    return (
      <Screen title={TITLES[mode]} onBack={back}
        footer={<Button full loading={busy} onClick={submit}>{mode === 'send' ? '보내기' : mode === 'request' ? '요청 보내기' : mode === 'bankPay' ? '지급하기' : '청구하기'}</Button>}>
        <div className="flex flex-col items-center px-6 pt-8 text-center">
          {target.kind === 'player' ? <Avatar nickname={target.p.nickname} color={target.p.color} size={64} />
            : target.kind === 'bank' ? <Avatar bank size={64} />
              : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-bg text-[30px]">👥</span>}
          <div className="mt-5 text-[24px] font-bold leading-snug">
            {who}<br /><span className="tnum">{formatWon(amount)}</span>을<br />{verb}
          </div>
          <div className="tnum mt-2 text-[16px] font-semibold text-sub">
            {formatGame(amount)}{all && ` × ${nOthers} = ${formatWon(amount * nOthers)}`}
          </div>
          {mode === 'request' && target.kind === 'bank' && (
            <div className="mt-3 rounded-xl bg-bg px-4 py-2 text-[14px] text-ink-3">은행장이 승인하면 입금돼요</div>
          )}
          {mode === 'bankCharge' && (
            <div className="mt-3 rounded-xl bg-bg px-4 py-2 text-[14px] text-ink-3">{name(target)}님이 승인하면 금고로 들어와요</div>
          )}
        </div>
        <div className="mt-10 px-6">
          <div className="mb-3 text-[14px] font-semibold text-ink-3">분류</div>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <button key={c.id} onClick={() => setCategory(c.id)}
                className={`press h-10 rounded-full px-4 text-[15px] font-semibold ${category === c.id ? 'bg-ink text-white' : 'bg-bg text-ink-3'}`}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        </div>
      </Screen>
    );
  }

  // ---------- 완료 ----------
  const doneText = mode === 'send' ? '보냈어요' : mode === 'request' ? '요청했어요' : mode === 'bankPay' ? '지급했어요' : '청구했어요';
  return (
    <Screen onBack={onClose} footer={<Button full onClick={onClose}>확인</Button>}>
      <div className="flex h-full flex-col items-center justify-center px-6 pb-16 text-center">
        <svg width="88" height="88" viewBox="0 0 88 88" className="anim-pop">
          <circle cx="44" cy="44" r="40" fill="#3182F6" />
          <path d="M27 45l12 12 23-25" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray="60" strokeDashoffset="60" style={{ animation: 'draw .45s .25s ease forwards' }} />
        </svg>
        <div className="mt-6 text-[24px] font-bold">
          {target?.kind === 'all' ? `${nOthers}명에게` : target?.kind === 'bank' ? '은행에' : `${name(target)}님께`}<br />
          <span className="tnum">{formatWon(amount)}</span> {doneText}
        </div>
        <div className="tnum mt-2 text-[16px] text-sub">{formatGame(amount)}</div>
      </div>
    </Screen>
  );
}

function TargetRow({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="press flex w-full items-center gap-4 rounded-2xl px-3 py-3 text-left active:bg-bg">
      {icon}
      <div className="flex-1">
        <div className="text-[17px] font-semibold">{title}</div>
        {sub && <div className="text-[14px] text-sub">{sub}</div>}
      </div>
      <svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#B0B8C1" strokeWidth="2.2" strokeLinecap="round" /></svg>
    </button>
  );
}
