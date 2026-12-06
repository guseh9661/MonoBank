'use client';

import { useCallback, useEffect, useState } from 'react';
import { isConfigured } from '@/lib/supabase';
import { api } from '@/lib/api';
import { playerStore } from '@/lib/storage';
import { useRoom } from '@/lib/useRoom';
import { useWakeLock } from '@/lib/useWakeLock';
import type { Room } from '@/lib/types';
import { FullLoading, FullMessage } from '@/components/ui/States';
import { NameBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { JoinForm } from './JoinForm';
import { Waiting } from './Waiting';
import { Rejoin } from './Rejoin';
import { Account } from './Account';
import { BankTab } from './BankTab';
import { Flow, type FlowMode } from './Flow';
import { DicePad } from './DicePad';
import { useNotifications } from './useNotifications';
import { formatGame, formatWon } from '@/lib/money';
import { Avatar } from '@/components/ui/Badge';

type Me = { playerId: string; token: string };

export function PlayerApp({ code }: { code: string }) {
  const [room0, setRoom0] = useState<Room | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [lost, setLost] = useState(false);

  // 1) 방 찾기 + 저장된 토큰으로 자동 재입장
  useEffect(() => {
    if (!isConfigured) { setRoom0(null); return; }
    (async () => {
      try {
        const r = await api.findRoom(code);
        setRoom0(r);
        if (!r) return;
        const s = playerStore.get(code);
        if (s && s.roomId === r.id) {
          const id = await api.whoami(r.id, s.token);
          if (id) { setMe({ playerId: id, token: s.token }); return; }
          playerStore.clear(code);
        }
        setMe(null);
      } catch {
        setRoom0(null);
      }
    })();
  }, [code]);

  const data = useRoom(room0?.id ?? null, me?.playerId ?? null);
  useNotifications(data, me?.playerId ?? null);
  useWakeLock(!!me);

  const enter = useCallback((playerId: string, token: string) => {
    if (!room0) return;
    playerStore.set(code, { roomId: room0.id, playerId, token });
    setLost(false);
    setMe({ playerId, token });
  }, [code, room0]);

  // 2) 다른 기기로 재입장되었거나 강퇴되었는지 주기적으로 확인
  useEffect(() => {
    if (!me || !room0) return;
    const check = async () => {
      try {
        const id = await api.whoami(room0.id, me.token);
        if (!id) { playerStore.clear(code); setLost(true); setMe(null); }
      } catch { /* 오프라인 */ }
    };
    const t = setInterval(check, 30000);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [me, room0, code]);

  if (!isConfigured) return <FullMessage emoji="⚙️" title="서버 설정이 필요해요" body="Supabase 환경 변수를 설정해 주세요." />;
  if (room0 === undefined || (room0 && me === undefined)) return <FullLoading text="방을 찾는 중" />;
  if (room0 === null) return <FullMessage emoji="🫥" title="방을 찾을 수 없어요" body={`방 번호 ${code}를 확인해 주세요.`} />;
  if (data.loading && !data.room) return <FullLoading text="연결하는 중" />;
  const room = data.room ?? room0;

  if (room.status === 'ended') return <EndedView data={data} />;

  if (!me) {
    if (room.status === 'lobby') {
      return (
        <>
          {lost && <div className="fixed inset-x-0 top-0 z-10 bg-[#FFF6DE] px-4 py-3 text-center text-[14px] font-medium text-[#8A6100]">방에서 나오게 됐어요. 다시 입장해 주세요.</div>}
          <JoinForm code={code} data={data} onJoined={enter} />
        </>
      );
    }
    return <Rejoin data={data} onRejoined={enter} />;
  }

  if (room.status === 'lobby' || room.status === 'choosing_banker') return <Waiting data={data} meId={me.playerId} />;
  if (!data.playerById.get(me.playerId)) return <FullLoading text="연결하는 중" />;
  return <Main data={data} me={me} />;
}

function Main({ data, me }: { data: ReturnType<typeof useRoom>; me: Me }) {
  const [tab, setTab] = useState<'account' | 'bank'>('account');
  const [flow, setFlow] = useState<FlowMode | null>(null);
  const [dice, setDice] = useState(false);
  const player = data.playerById.get(me.playerId)!;
  const isBanker = data.room?.banker_id === me.playerId;
  const bankBadge = isBanker
    ? data.txs.filter((t) => t.status === 'requested' && !t.from_player).length + data.rejoins.length : 0;
  useEffect(() => { if (!isBanker) setTab('account'); }, [isBanker]);

  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-bg/90 px-5 pb-3 pt-[max(14px,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex-1 text-[19px] font-bold">모노뱅크</div>
        <button onClick={() => setDice(true)} className="press flex h-9 items-center gap-1 rounded-full bg-white px-3 text-[14px] font-bold text-ink-3 shadow-sm" aria-label="주사위 던지기">🎲 주사위</button>
        {!data.connected && <span className="rounded-full bg-[#FFEEEE] px-2 py-1 text-[12px] font-semibold text-red">연결 중…</span>}
        <NameBadge nickname={player.nickname} color={player.color} crown={isBanker} />
      </header>

      <div className={isBanker ? 'pb-28' : 'pb-6'}>
        {tab === 'account'
          ? <Account data={data} meId={me.playerId} token={me.token} openFlow={setFlow} />
          : <BankTab data={data} meId={me.playerId} token={me.token} openFlow={setFlow} />}
      </div>

      {isBanker && (
        <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-lg border-t border-line bg-white/95 backdrop-blur safe-bottom">
          {([['account', '내 계좌', '💳'], ['bank', '은행', '🏦']] as const).map(([k, label, emoji]) => (
            <button key={k} onClick={() => setTab(k)} className="relative flex flex-1 flex-col items-center gap-0.5 pt-2.5">
              <span className={`text-[22px] ${tab === k ? '' : 'grayscale opacity-50'}`}>{emoji}</span>
              <span className={`text-[12px] font-semibold ${tab === k ? 'text-ink' : 'text-sub'}`}>{label}</span>
              {k === 'bank' && bankBadge > 0 && (
                <span className="absolute right-[calc(50%-24px)] top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red px-1.5 text-[11px] font-bold text-white">{bankBadge}</span>
              )}
            </button>
          ))}
        </nav>
      )}

      {dice && <DicePad data={data} meId={me.playerId} onClose={() => setDice(false)} />}
      {flow && <Flow mode={flow} data={data} meId={me.playerId} token={me.token} onClose={() => setFlow(null)} />}
    </div>
  );
}

function EndedView({ data }: { data: ReturnType<typeof useRoom> }) {
  const ranked = data.players.slice().sort((a, b) => (data.balances.get(b.id) ?? 0) - (data.balances.get(a.id) ?? 0));
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 safe-bottom">
      <div className="text-center"><div className="text-[52px] anim-pop">🏆</div><h1 className="mt-2 text-[24px] font-bold">게임이 끝났어요</h1></div>
      <div className="mt-6 space-y-2">
        {ranked.map((p, i) => (
          <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white p-4">
            <span className="w-7 text-center text-[20px]">{['🥇', '🥈', '🥉', '4'][i]}</span>
            <Avatar nickname={p.nickname} color={p.color} size={40} />
            <span className="flex-1 text-[17px] font-bold">{p.nickname}</span>
            <div className="text-right"><div className="tnum font-bold">{formatWon(data.balances.get(p.id) ?? 0)}</div><div className="tnum text-[12px] text-sub">{formatGame(data.balances.get(p.id) ?? 0)}</div></div>
          </div>
        ))}
      </div>
      <Button full variant="gray" className="mt-6" onClick={() => (window.location.href = '/')}>처음으로</Button>
    </main>
  );
}
