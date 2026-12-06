'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import type { Player, Tx } from '@/lib/types';
import { formatGame, formatWon } from '@/lib/money';
import { getCategory } from '@/lib/categories';
import { COLORS } from '@/lib/colors';
import { timeAgo } from '@/lib/time';
import { Avatar } from '@/components/ui/Badge';
import { HostMenu } from './HostMenu';
import { loadDiceSettings, saveDiceSettings, DEFAULT_DICE_SETTINGS, type DiceSettings } from '@/dice/settings';

const DiceStage = dynamic(() => import('@/components/dice/DiceStage').then((m) => m.DiceStage), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sub">주사위 준비 중…</div>,
});

export function Board({ code, session, data }: { code: string; session: HostSession; data: RoomData }) {
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState<DiceSettings>(DEFAULT_DICE_SETTINGS);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setSettings(loadDiceSettings()); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const updateSettings = (s: DiceSettings) => { setSettings(s); saveDiceSettings(s); };

  const room = data.room!;
  const ranked = useMemo(
    () => data.players.slice().sort((a, b) => (data.balances.get(b.id) ?? 0) - (data.balances.get(a.id) ?? 0) || a.seat - b.seat),
    [data.players, data.balances],
  );
  const feed = useMemo(
    () => data.txs.filter((t) => t.status === 'completed' || t.status === 'cancelled').slice(-40).reverse(),
    [data.txs],
  );
  const vault = useMemo(() => {
    let out = 0, inn = 0;
    for (const t of data.txs) {
      if (t.status !== 'completed') continue;
      if (!t.from_player) out += t.amount;
      if (!t.to_player) inn += t.amount;
    }
    return { out, inn };
  }, [data.txs]);

  return (
    <main className="flex h-dvh flex-col gap-3 p-3 lg:grid lg:grid-cols-[minmax(360px,0.8fr)_1.2fr] lg:gap-4 lg:p-4">
      <section className="flex min-h-0 flex-col gap-3 lg:h-full">
        <header className="flex items-center gap-3 rounded-[24px] bg-white px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue text-[20px]">🎩</div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[17px] font-bold">
              모노뱅크 객장
              <span className={`h-2 w-2 rounded-full ${data.connected ? 'bg-green' : 'bg-red animate-pulse'}`} title={data.connected ? '연결됨' : '연결 끊김'} />
            </div>
            <div className="tnum truncate text-[13px] text-sub">방 {code} · 은행 지급 {formatGame(vault.out)} · 수납 {formatGame(vault.inn)}</div>
          </div>
          <button onClick={() => setMenu(true)} className="press flex h-10 w-10 items-center justify-center rounded-full bg-bg" aria-label="설정">
            <svg width="20" height="20" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="#4E5968" /><circle cx="12" cy="12" r="2" fill="#4E5968" /><circle cx="19" cy="12" r="2" fill="#4E5968" /></svg>
          </button>
        </header>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {ranked.map((p, i) => (
            <PlayerRow key={p.id} p={p} rank={i + 1} balance={data.balances.get(p.id) ?? 0}
              banker={room.banker_id === p.id} online={data.online.has(p.id)} />
          ))}
        </div>

        <div className="hidden min-h-0 flex-1 flex-col rounded-[24px] bg-white lg:flex">
          <div className="px-5 pb-2 pt-4 text-[15px] font-bold">실시간 거래</div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            {feed.length === 0 && <div className="py-10 text-center text-[14px] text-sub">아직 거래가 없어요</div>}
            {feed.map((t) => <FeedItem key={t.id} t={t} m={data.playerById} now={now} />)}
          </div>
        </div>
      </section>

      <section className="relative min-h-[360px] flex-1 overflow-hidden rounded-[28px] bg-white lg:h-full">
        <DiceStage settings={settings} onToggleSound={() => updateSettings({ ...settings, sound: !settings.sound })} />
      </section>

      <HostMenu open={menu} onClose={() => setMenu(false)} session={session} data={data} settings={settings} onSettings={updateSettings} />
    </main>
  );
}

function PlayerRow({ p, rank, balance, banker, online }: { p: Player; rank: number; balance: number; banker: boolean; online: boolean }) {
  const prev = useRef(balance);
  const [delta, setDelta] = useState<{ v: number; k: number } | null>(null);
  useEffect(() => {
    const d = balance - prev.current;
    prev.current = balance;
    if (d === 0) return;
    setDelta({ v: d, k: Date.now() });
    const t = setTimeout(() => setDelta(null), 2400);
    return () => clearTimeout(t);
  }, [balance]);

  return (
    <div className="relative flex items-center gap-3 rounded-[22px] bg-white px-4 py-3.5 transition-all lg:px-5">
      <div className="hidden w-5 text-center text-[15px] font-bold text-sub lg:block">{rank}</div>
      <div className="relative">
        <Avatar nickname={p.nickname} color={p.color} size={42} />
        <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${online ? 'bg-green' : 'bg-[#D1D6DB]'}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[16px] font-bold">
          <span style={{ color: p.color === 'Y' ? '#C99700' : COLORS[p.color].hex }}>{p.nickname}</span>
          {banker && <span className="text-[14px]" title="은행장">👑</span>}
        </div>
        <div className="tnum text-[12px] text-sub">{formatGame(balance)}</div>
      </div>
      <div key={balance} className="tnum text-right text-[18px] font-bold anim-pulse lg:text-[21px]">{formatWon(balance)}</div>
      {delta && (
        <div key={delta.k} className={`tnum pointer-events-none absolute right-4 -top-2 rounded-full px-2 py-0.5 text-[13px] font-bold anim-fade-up ${delta.v > 0 ? 'bg-blue-soft text-blue' : 'bg-[#FFEEEE] text-red'}`}>
          {delta.v > 0 ? '+' : ''}{formatWon(delta.v)}
        </div>
      )}
    </div>
  );
}

function FeedItem({ t, m, now }: { t: Tx; m: Map<string, Player>; now: number }) {
  const cat = getCategory(t.category);
  const from = t.from_player ? m.get(t.from_player) : null;
  const to = t.to_player ? m.get(t.to_player) : null;
  const Name = ({ p }: { p: Player | null | undefined }) =>
    p ? <span className="font-bold" style={{ color: p.color === 'Y' ? '#C99700' : COLORS[p.color].hex }}>{p.nickname}</span>
      : <span className="font-bold text-ink">은행</span>;
  const cancelled = t.status === 'cancelled';
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-2 py-2.5 anim-slide-in ${cancelled ? 'opacity-50' : ''}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bg text-[19px]">{cat.emoji}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px]"><Name p={from} /> <span className="text-sub">→</span> <Name p={to} /></div>
        <div className="text-[12px] text-sub">{cat.label} · {cancelled ? '취소됨' : timeAgo(t.resolved_at ?? t.created_at, now)}</div>
      </div>
      <div className={`tnum text-[15px] font-bold ${cancelled ? 'line-through' : ''}`}>{formatWon(t.amount)}</div>
    </div>
  );
}
