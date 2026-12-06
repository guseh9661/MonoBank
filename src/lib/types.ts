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
