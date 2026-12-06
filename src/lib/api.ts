import { sb } from './supabase';
import { toKoreanError } from './errors';
import type { Player, RejoinRequest, Room, StealResult, Tx } from './types';

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new Error(toKoreanError(error));
  return data as T;
}

export const api = {
  async findRoom(code: string): Promise<Room | null> {
    const { data, error } = await sb()
      .from('rooms').select('*').eq('code', code).neq('status', 'ended')
      .order('created_at', { ascending: false }).limit(1);
    if (error) throw new Error(toKoreanError(error));
    return (data?.[0] as Room) ?? null;
  },
  async getRoomById(id: string): Promise<Room | null> {
    const { data, error } = await sb().from('rooms').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(toKoreanError(error));
    return data as Room | null;
  },
  async loadAll(roomId: string) {
    const client = sb();
    const [r, p, t, j] = await Promise.all([
      client.from('rooms').select('*').eq('id', roomId).maybeSingle(),
      client.from('players').select('*').eq('room_id', roomId).order('seat'),
      client.from('transactions').select('*').eq('room_id', roomId).order('created_at'),
      client.from('rejoin_requests').select('*').eq('room_id', roomId).eq('status', 'pending'),
    ]);
    const err = r.error || p.error || t.error || j.error;
    if (err) throw new Error(toKoreanError(err));
    return {
      room: r.data as Room | null,
      players: (p.data ?? []) as Player[],
      txs: (t.data ?? []) as Tx[],
      rejoins: (j.data ?? []) as RejoinRequest[],
    };
  },

  createRoom: (hostToken: string) => rpc<Room>('create_room', { p_host_token: hostToken }),
  checkHost: (roomId: string, hostToken: string) =>
    rpc<boolean>('check_host', { p_room_id: roomId, p_host_token: hostToken }),
  joinRoom: (code: string, nickname: string, color: string, token: string) =>
    rpc<Player>('join_room', { p_code: code, p_nickname: nickname, p_color: color, p_token: token }),
  whoami: (roomId: string, token: string) => rpc<string | null>('whoami', { p_room_id: roomId, p_token: token }),
  kick: (roomId: string, hostToken: string, playerId: string) =>
    rpc<void>('kick_player', { p_room_id: roomId, p_host_token: hostToken, p_player_id: playerId }),
  setBanker: (roomId: string, hostToken: string, playerId: string) =>
    rpc<Room>('set_banker', { p_room_id: roomId, p_host_token: hostToken, p_player_id: playerId }),
  transferBanker: (token: string, playerId: string) =>
    rpc<Room>('transfer_banker', { p_token: token, p_player_id: playerId }),
  endRoom: (roomId: string, hostToken: string) =>
    rpc<void>('end_room', { p_room_id: roomId, p_host_token: hostToken }),

  steal: (token: string, target: string | null, amount: number | null) =>
    rpc<StealResult>('steal', { p_token: token, p_target: target, p_amount: amount }),
  transfer: (token: string, to: string | null, amount: number, category: string) =>
    rpc<Tx>('transfer', { p_token: token, p_to: to, p_amount: amount, p_category: category }),
  transferAll: (token: string, amount: number, category: string) =>
    rpc<Tx[]>('transfer_all', { p_token: token, p_amount: amount, p_category: category }),
  request: (token: string, from: string | null, amount: number, category: string) =>
    rpc<Tx>('request_money', { p_token: token, p_from: from, p_amount: amount, p_category: category }),
  requestAll: (token: string, amount: number, category: string) =>
    rpc<Tx[]>('request_all', { p_token: token, p_amount: amount, p_category: category }),
  respond: (token: string, txId: string, accept: boolean) =>
    rpc<Tx>('respond_request', { p_token: token, p_tx_id: txId, p_accept: accept }),
  bankPay: (token: string, to: string, amount: number, category: string) =>
    rpc<Tx>('bank_pay', { p_token: token, p_to: to, p_amount: amount, p_category: category }),
  bankCharge: (token: string, from: string, amount: number, category: string) =>
    rpc<Tx>('bank_charge', { p_token: token, p_from: from, p_amount: amount, p_category: category }),
  cancel: (token: string, txId: string) => rpc<Tx>('cancel_transaction', { p_token: token, p_tx_id: txId }),
  setAutoApprove: (token: string, on: boolean) => rpc<Room>('set_auto_approve', { p_token: token, p_on: on }),

  requestRejoin: (roomId: string, playerId: string, newToken: string) =>
    rpc<RejoinRequest>('request_rejoin', { p_room_id: roomId, p_player_id: playerId, p_new_token: newToken }),
  respondRejoin: (requestId: string, accept: boolean, auth: { hostToken?: string; token?: string }) =>
    rpc<RejoinRequest>('respond_rejoin', {
      p_request_id: requestId, p_accept: accept,
      p_host_token: auth.hostToken ?? null, p_token: auth.token ?? null,
    }),
};

export async function getRejoin(id: string) {
  const { data } = await sb().from('rejoin_requests').select('*').eq('id', id).maybeSingle();
  return data as RejoinRequest | null;
}
