'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from './supabase';
import { api } from './api';
import type { Player, RejoinRequest, Room, Tx } from './types';

function upsert<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((x) => x.id === row.id);
  if (i === -1) return [...list, row];
  const next = list.slice();
  next[i] = row;
  return next;
}

export interface RoomData {
  room: Room | null;
  players: Player[];
  txs: Tx[];
  rejoins: RejoinRequest[];
  online: Set<string>;
  loading: boolean;
  error: string | null;
  connected: boolean;
  refresh: () => Promise<void>;
  balances: Map<string, number>;
  playerById: Map<string, Player>;
  /** 방 채널로 일회성 메시지(주사위 원격 조작 등)를 보낸다. DB 에 남지 않음 */
  send: (event: string, payload: Record<string, unknown>) => void;
  /** 방 채널 메시지 구독. 해제 함수를 돌려준다 */
  listen: (event: string, cb: (payload: Record<string, unknown>) => void) => () => void;
}

/**
 * 방 하나의 상태를 실시간으로 구독한다.
 * presenceKey: 'host' (태블릿), 플레이어 id (폰), null (관찰만)
 */
export function useRoom(roomId: string | null, presenceKey: string | null): RoomData {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [rejoins, setRejoins] = useState<RejoinRequest[]>([]);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const chRef = useRef<RealtimeChannel | null>(null);
  const listeners = useRef(new Map<string, Set<(p: Record<string, unknown>) => void>>());

  const refresh = useCallback(async () => {
    if (!roomId) return;
    try {
      const d = await api.loadAll(roomId);
      setRoom(d.room);
      setPlayers(d.players);
      setTxs(d.txs);
      setRejoins(d.rejoins);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    refresh();
    const client = sb();
    const ch = client.channel(`room:${roomId}`, {
      config: {
        presence: { key: presenceKey ?? `watch-${Math.random().toString(36).slice(2)}` },
        broadcast: { self: false },
      },
    });
    const f = `room_id=eq.${roomId}`;
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, (p) => {
      if (p.eventType !== 'DELETE') setRoom(p.new as Room);
    })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'players', filter: f }, (p) =>
        setPlayers((l) => upsert(l, p.new as Player).sort((a, b) => a.seat - b.seat)))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'players', filter: f }, (p) =>
        setPlayers((l) => upsert(l, p.new as Player).sort((a, b) => a.seat - b.seat)))
      // DELETE 이벤트는 필터가 적용되지 않으므로 받으면 다시 불러온다
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'players' }, (p) => {
        const id = (p.old as { id?: string })?.id;
        if (id) setPlayers((l) => l.filter((x) => x.id !== id));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: f }, (p) => {
        if (p.eventType !== 'DELETE') setTxs((l) => upsert(l, p.new as Tx));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rejoin_requests', filter: f }, (p) => {
        if (p.eventType === 'DELETE') return;
        const r = p.new as RejoinRequest;
        setRejoins((l) => (r.status === 'pending' ? upsert(l, r) : l.filter((x) => x.id !== r.id)));
      })
      .on('broadcast', { event: '*' }, (msg) => {
        const set = listeners.current.get(msg.event);
        if (set) for (const cb of set) cb((msg.payload ?? {}) as Record<string, unknown>);
      })
      .on('presence', { event: 'sync' }, () => {
        setOnline(new Set(Object.keys(ch.presenceState())));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnected(true);
          if (presenceKey) await ch.track({ at: Date.now() });
          refresh(); // 구독 사이에 놓친 변경을 메운다
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnected(false);
        }
      });
    chRef.current = ch;

    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onVis);
    const timer = setInterval(refresh, 20000); // 안전망
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onVis);
      clearInterval(timer);
      client.removeChannel(ch);
      chRef.current = null;
    };
  }, [roomId, presenceKey, refresh]);

  const txsSorted = useMemo(
    () => txs.slice().sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [txs],
  );

  const balances = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of players) m.set(p.id, 0);
    for (const t of txsSorted) {
      if (t.status !== 'completed') continue;
      if (t.to_player) m.set(t.to_player, (m.get(t.to_player) ?? 0) + t.amount);
      if (t.from_player) m.set(t.from_player, (m.get(t.from_player) ?? 0) - t.amount);
    }
    return m;
  }, [players, txsSorted]);

  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const send = useCallback((event: string, payload: Record<string, unknown>) => {
    chRef.current?.send({ type: 'broadcast', event, payload });
  }, []);
  const listen = useCallback((event: string, cb: (p: Record<string, unknown>) => void) => {
    const m = listeners.current;
    if (!m.has(event)) m.set(event, new Set());
    m.get(event)!.add(cb);
    return () => { m.get(event)?.delete(cb); };
  }, []);

  return {
    room, players, txs: txsSorted, rejoins, online, loading, error, connected, refresh, balances, playerById, send, listen,
  };
}
