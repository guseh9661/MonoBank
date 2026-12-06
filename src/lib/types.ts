export type Color = 'R' | 'G' | 'B' | 'Y';
export type RoomStatus = 'lobby' | 'choosing_banker' | 'playing' | 'ended';

export interface Room {
  id: string;
  code: string;
  status: RoomStatus;
  start_money: number;
  salary: number;
  banker_id: string | null;
  auto_approve_salary: boolean;
  created_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  seat: number;
  nickname: string;
  color: Color;
  joined_at: string;
  bankrupt?: boolean;
}

export type TxStatus = 'requested' | 'completed' | 'rejected' | 'cancelled';

export interface Tx {
  id: string;
  room_id: string;
  from_player: string | null; // null = 은행
  to_player: string | null; // null = 은행
  amount: number;
  category: string;
  memo: string | null;
  status: TxStatus;
  requested_by: string | null;
  resolved_by: string | null;
  group_id: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface RejoinRequest {
  id: string;
  room_id: string;
  player_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  created_at: string;
}

/** 훔치기 결과. target = null 이면 은행. 실패면 amount 는 내야 할 돈, paid 는 실제로 낸 돈 */
export interface StealResult { success: boolean; target: string | null; amount: number; paid: number; bankrupt: boolean }

/** 플레이어 상대로 훔칠 수 있는 금액 (schema.sql 의 _steal 과 같아야 함) */
export const STEAL_AMOUNTS = [500000, 1000000, 2000000] as const;
export const STEAL_BANK = { chance: 1, prize: 2000000, fine: 3000000 } as const;
export const STEAL_PLAYER_CHANCE = 3;
