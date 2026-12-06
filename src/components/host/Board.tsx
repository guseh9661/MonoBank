'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import { prefStore } from '@/lib/storage';
import type { Player, Tx } from '@/lib/types';
import { formatGame, formatWon } from '@/lib/money';
import { COLORS } from '@/lib/colors';
import { timeAgo } from '@/lib/time';
import { describeForMe } from '@/lib/txText';
import { Avatar } from '@/components/ui/Badge';
import { HostMenu } from './HostMenu';
import { loadDiceSettings, saveDiceSettings, DEFAULT_DICE_SETTINGS, type DiceSettings } from '@/dice/settings';
import type { DiceEngine, Side } from '@/dice/engine';
import type { StageEvent } from '@/components/dice/DiceStage';
import { Facing } from '@/components/dice/sides';
import { playClips } from '@/lib/speak';
import type { StealResult } from '@/lib/types';

const DiceStage = dynamic(() => import('@/components/dice/DiceStage').then((m) => m.DiceStage), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sub">주사위 준비 중…</div>,
});

/** 자리 번호(1~4) 기본 배치: 아래 → 왼쪽 → 위 → 오른쪽 (시계 방향) */
const DEFAULT_SIDES: Side[] = ['S', 'W', 'N', 'E'];
export const SIDE_LABEL: Record<Side, string> = { S: '아래', W: '왼쪽', N: '위', E: '오른쪽' };

export type SeatMap = Record<string, Side>;

/** 플레이어 → 앉은 방향. 저장된 배치가 없거나 어긋나면 자리 번호 순으로 채운다 */
export function useSeatMap(roomId: string, players: Player[]) {
  const [saved, setSaved] = useState<SeatMap>({});
  useEffect(() => { setSaved(prefStore.get(`seats:${roomId}`, {})); }, [roomId]);
  const map = useMemo(() => {
    const m: SeatMap = {};
    const used = new Set<Side>();
    for (const p of players) if (saved[p.id] && !used.has(saved[p.id])) { m[p.id] = saved[p.id]; used.add(saved[p.id]); }
    for (const p of players.slice().sort((a, b) => a.seat - b.seat)) {
      if (m[p.id]) continue;
      const s = [DEFAULT_SIDES[(p.seat - 1) % 4], ...DEFAULT_SIDES].find((x) => !used.has(x))!;
      m[p.id] = s; used.add(s);
    }
    return m;
  }, [players, saved]);
  /** p 를 side 로 옮기고, 원래 거기 있던 사람과 자리를 바꾼다 */
  const move = useCallback((pid: string, side: Side) => {
    const next = { ...map };
    const other = Object.keys(next).find((k) => next[k] === side);
    if (other) next[other] = next[pid];
    next[pid] = side;
    setSaved(next);
    prefStore.set(`seats:${roomId}`, next);
  }, [map, roomId]);
  return { map, move };
}

export function Board({ code, session, data }: { code: string; session: HostSession; data: RoomData }) {
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState<DiceSettings>(DEFAULT_DICE_SETTINGS);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setSettings(loadDiceSettings()); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const updateSettings = (s: DiceSettings) => { setSettings(s); saveDiceSettings(s); };

  const room = data.room!;
  const seats = useSeatMap(room.id, data.players);

  const rank = useMemo(() => {
    const sorted = data.players.slice().sort((a, b) => (data.balances.get(b.id) ?? 0) - (data.balances.get(a.id) ?? 0) || a.seat - b.seat);
    return new Map(sorted.map((p, i) => [p.id, i + 1]));
  }, [data.players, data.balances]);


  // ---------- 폰에서 원격으로 주사위 던지기 ----------
  const engine = useRef<DiceEngine | null>(null);
  const thrower = useRef<string | null>(null);
  /** 폰으로 굴린 사람 (전광판 강조). 태블릿에서 직접 굴리면 누구인지 따지지 않는다 */
  const [roller, setRoller] = useState<{ id: string; rolling: boolean } | null>(null);
  const { send, listen } = data;
  const [steal, setSteal] = useState<(StealAlertData & { k: number }) | null>(null);
  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => {
    if (!steal) return;
    const t = setTimeout(() => setSteal(null), 9000);
    return () => clearTimeout(t);
  }, [steal]);
  const seatsRef = useRef(seats.map);
  useEffect(() => { seatsRef.current = seats.map; }, [seats.map]);

  useEffect(() => {
    const offThrow = listen('dice:throw', (p) => {
      const by = String(p.by ?? '');
      const e = engine.current;
      if (!e) return;
      const side = seatsRef.current[by] ?? 'S';
      thrower.current = by || null;
      const ok = e.rollFrom(side, {
        dx: Number(p.dx) || 0, dy: Number(p.dy) || 0, dt: Number(p.dt) || 200, xn: Number(p.xn ?? 0.5),
      });
      if (!ok) send('dice:busy', { to: by });
    });
    const offTap = listen('dice:tap', (p) => engine.current?.remoteTap(p.die == null ? null : Number(p.die)));
    const offAsk = listen('dice:ask', () => send('dice:idle', { busy: !!engine.current?.busy }));
    const offSteal = listen('steal:result', (p) => {
      const r = p as unknown as StealAlertData;
      if (!r.by) return;
      setSteal({ ...r, k: Date.now() });
      if (settingsRef.current.voice) {
        const bank = r.target == null;
        void playClips([r.success ? (bank ? 'bank-ok' : 'steal-ok') : (bank ? 'bank-fail' : 'steal-fail'), ...(r.bankrupt ? ['bankrupt'] : [])]);
      }
    });
    return () => { offThrow(); offTap(); offAsk(); offSteal(); };
  }, [listen, send]);

  const onStage = useCallback((ev: StageEvent) => {
    if (ev.type === 'start') {
      const by = thrower.current;
      thrower.current = null;
      setRoller(by ? { id: by, rolling: true } : null);
      send('dice:start', { side: ev.side, by });
    } else if (ev.type === 'result') {
      setRoller((x) => (x ? { ...x, rolling: false } : x));
      const r = ev.result;
      send('dice:result', {
        dice: r.dice.map((d) => ({ face: d.face, tag: d.tag ?? null, ghost: !!d.ghost, zero: !!d.zero })),
        sum: r.sum, doubles: r.doubles, bonus: r.bonus, narration: r.narration,
        event: r.event ? { name: r.event.name, emoji: r.event.emoji } : null,
      });
    } else {
      send('dice:hint', { text: ev.text });
    }
  }, [send]);

  const bySide = useMemo(() => {
    const m: Partial<Record<Side, Player>> = {};
    for (const p of data.players) m[seats.map[p.id]] = p;
    return m;
  }, [data.players, seats.map]);

  const panel = (side: Side) => {
    const p = bySide[side];
    return (
      <div className="relative min-h-0 min-w-0" style={{ containerType: 'size' }}>
        <Facing side={side} className="@container">
          {p ? <PlayerPanel p={p} rank={rank.get(p.id) ?? 0} data={data} now={now}
            roller={roller?.id === p.id ? (roller.rolling ? 'rolling' : 'done') : null}
            jailed={!!steal && !steal.success && steal.by === p.id}
            banker={room.banker_id === p.id} online={data.online.has(p.id)} />
            : <div className="flex h-full items-center justify-center rounded-[22px] border-2 border-dashed border-line text-[14px] text-sub">빈 자리</div>}
        </Facing>
      </div>
    );
  };

  return (
    <main className="grid h-dvh gap-2 overflow-hidden p-2"
      style={{
        gridTemplateColumns: 'var(--t) minmax(0,1fr) var(--t)',
        gridTemplateRows: 'var(--t) minmax(0,1fr) var(--t)',
        ['--t' as string]: 'clamp(104px, 15vmin, 150px)',
      }}>
      <div className="col-span-3 grid">{panel('N')}</div>
      {panel('W')}
      <section className="relative min-h-0 overflow-hidden rounded-[28px] bg-white">
        <DiceStage settings={settings} rotate onEvent={onStage} onReady={(e) => { engine.current = e; }}
          onToggleSound={() => updateSettings({ ...settings, sound: !settings.sound })} />
        {steal && <StealAlert key={steal.k} r={steal} data={data} onClose={() => setSteal(null)} />}
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <button onClick={() => setMenu(true)} className="press flex h-10 w-10 items-center justify-center rounded-full bg-bg" aria-label="설정">
            <svg width="20" height="20" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="#4E5968" /><circle cx="12" cy="12" r="2" fill="#4E5968" /><circle cx="19" cy="12" r="2" fill="#4E5968" /></svg>
          </button>
          <div className="tnum flex items-center gap-1.5 rounded-full bg-bg px-3 py-1.5 text-[12px] font-semibold text-sub">
            <span className={`h-2 w-2 rounded-full ${data.connected ? 'bg-green' : 'bg-red animate-pulse'}`} />
            방 {code}
          </div>
        </div>
      </section>
      {panel('E')}
      <div className="col-span-3 grid">{panel('S')}</div>

      <HostMenu open={menu} onClose={() => setMenu(false)} session={session} data={data} settings={settings} onSettings={updateSettings}
        seats={seats.map} onMoveSeat={seats.move} />
    </main>
  );
}

function PlayerPanel({ p, rank, data, now, banker, online, roller, jailed }: {
  p: Player; rank: number; data: RoomData; now: number; banker: boolean; online: boolean;
  /** 방금 훔치다 걸려서 무인도로 가야 하는 사람 */
  jailed?: boolean;
  /** 이 사람이 폰으로 주사위를 굴렸으면 강조 */
  roller: 'rolling' | 'done' | null;
}) {
  const balance = data.balances.get(p.id) ?? 0;
  const prev = useRef(balance);
  const [delta, setDelta] = useState<{ v: number; k: number } | null>(null);
  useEffect(() => {
    const d = balance - prev.current;
    prev.current = balance;
    if (d === 0) return;
    setDelta({ v: d, k: Date.now() });
    const t = setTimeout(() => setDelta(null), 2600);
    return () => clearTimeout(t);
  }, [balance]);

  const recent = useMemo(() => {
    const out: Tx[] = [];
    for (let i = data.txs.length - 1; i >= 0 && out.length < 2; i--) {
      const t = data.txs[i];
      if ((t.status === 'completed' || t.status === 'cancelled') && (t.from_player === p.id || t.to_player === p.id)) out.push(t);
    }
    return out;
  }, [data.txs, p.id]);

  const color = p.color === 'Y' ? '#C99700' : COLORS[p.color].hex;
  return (
    <div className="relative flex h-full items-center gap-4 overflow-hidden rounded-[22px] px-5 transition-[background-color,box-shadow] duration-300"
      style={{
        background: jailed ? '#FFF1F1' : roller ? COLORS[p.color].soft : p.bankrupt ? '#F2F4F6' : '#fff',
        boxShadow: jailed ? 'inset 0 0 0 4px #F04452, inset 0 -8px 0 #F04452' : roller
          ? `inset 0 0 0 4px ${COLORS[p.color].hex}, inset 0 -8px 0 ${COLORS[p.color].hex}`
          : `inset 0 -5px 0 ${COLORS[p.color].hex}`,
      }}>
      {jailed && <span className="absolute right-3 top-2 text-[22px]" style={{ animation: 'pulse .7s ease infinite' }}>🚨</span>}
      {roller && !jailed && (
        <span className="absolute right-3 top-2 text-[22px]" style={roller === 'rolling' ? { animation: 'pulse .7s ease infinite' } : undefined}>🎲</span>
      )}
      <div className="relative shrink-0">
        <Avatar nickname={p.nickname} color={p.color} size={52} />
        <span className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white ${online ? 'bg-green' : 'bg-[#D1D6DB]'}`} />
      </div>
      <div className="min-w-0 shrink-0">
        <div className="flex items-center gap-1 text-[20px] font-bold leading-tight">
          <span style={{ color }}>{p.nickname}</span>
          {banker && <span className="text-[17px]" title="은행장">👑</span>}
        </div>
        <div className="text-[13px] font-semibold text-sub">
          {jailed ? <span className="font-bold text-red">🏝️ 무인도로!</span> : p.bankrupt ? <span className="font-bold text-red">💸 파산</span> : rank === 1 ? '🥇 1위' : `${rank}위`}
        </div>
      </div>
      <div className="min-w-0 flex-1 text-right">
        <div key={balance} className="tnum truncate text-[30px] font-extrabold leading-tight anim-pulse">{formatWon(balance)}</div>
        <div className="tnum text-[14px] font-semibold text-sub">{formatGame(balance)}</div>
      </div>
      {recent.length > 0 && (
        <div className="hidden w-[34%] min-w-0 shrink-0 border-l border-line pl-4 @min-[560px]:block">
          {recent.map((t) => <MiniTx key={t.id} t={t} me={p.id} data={data} now={now} />)}
        </div>
      )}
      {delta && (
        <div key={delta.k} className={`tnum pointer-events-none absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full px-3 py-0.5 text-[15px] font-bold anim-fade-up ${delta.v > 0 ? 'bg-blue-soft text-blue' : 'bg-[#FFEEEE] text-red'}`}>
          {delta.v > 0 ? '+' : ''}{formatWon(delta.v)}
        </div>
      )}
    </div>
  );
}

function MiniTx({ t, me, data, now }: { t: Tx; me: string; data: RoomData; now: number }) {
  const d = describeForMe(t, me, data.playerById);
  const cancelled = t.status === 'cancelled';
  return (
    <div className={`flex items-center gap-2 py-0.5 text-[13px] ${cancelled ? 'opacity-45' : ''}`}>
      <span className="min-w-0 flex-1 truncate text-ink-3">{d.title}</span>
      <span className={`tnum shrink-0 font-bold ${cancelled ? 'line-through' : d.incoming ? 'text-blue' : 'text-ink'}`}>
        {d.incoming ? '+' : '-'}{formatWon(t.amount)}
      </span>
      <span className="shrink-0 text-[11px] text-sub">{timeAgo(t.resolved_at ?? t.created_at, now)}</span>
    </div>
  );
}

type StealAlertData = StealResult & { by: string };

/** 훔치기 결과를 판 가운데에 네 방향으로 크게 띄운다 */
function StealAlert({ r, data, onClose }: { r: StealAlertData; data: RoomData; onClose: () => void }) {
  const thief = data.playerById.get(r.by)?.nickname ?? '누군가';
  const bank = r.target == null;
  const victim = bank ? '은행' : `${data.playerById.get(r.target!)?.nickname ?? '누군가'}님`;
  const title = r.success ? (bank ? '💰 은행 털기 성공!' : '🦹 훔치기 성공!') : '🚨 딱 걸렸다!';
  const line1 = r.success
    ? `${thief}님이 ${victim}에게서 ${formatWon(r.amount)}을 훔쳤어요`
    : `${thief}님이 ${victim}${bank ? '을 털다' : '의 돈을 훔치다'} 걸렸어요`;
  const line2 = r.success ? null
    : `${bank ? '벌금' : '배상금'} ${formatWon(r.paid)} · 🏝️ 무인도로 이동!${r.bankrupt ? ' · 💸 파산' : ''}`;
  return (
    <button onClick={onClose} className={`absolute inset-0 z-10 anim-pop ${r.success ? 'bg-[#0B3B2A]/88' : 'bg-[#4A0D12]/88'}`}
      style={{ containerType: 'size' }} aria-label="닫기">
      <div className="absolute inset-0 flex items-center justify-center text-[72px]" style={{ animation: 'pulse .8s ease infinite' }}>
        {r.success ? (bank ? '💰' : '🦹') : '🚨'}
      </div>
      {(['S', 'W', 'N', 'E'] as Side[]).map((sd) => (
        <Facing key={sd} side={sd}>
          <div className="absolute inset-x-0 bottom-3 flex flex-col items-center px-14 text-center text-white">
            <div className="text-[22px] font-black">{title}</div>
            <div className="mt-0.5 text-[13px] font-semibold opacity-90">{line1}</div>
            {line2 && <div className="mt-1 rounded-full bg-white/15 px-3 py-0.5 text-[13px] font-bold">{line2}</div>}
          </div>
        </Facing>
      ))}
    </button>
  );
}
