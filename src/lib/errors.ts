const MESSAGES: Record<string, string> = {
  INVALID_TOKEN: '접속 정보가 올바르지 않아요. 다시 입장해 주세요.',
  ROOM_NOT_FOUND: '방을 찾을 수 없어요.',
  GAME_ALREADY_STARTED: '이미 시작된 게임이에요.',
  INVALID_NICKNAME: '닉네임은 1~3글자로 정해 주세요.',
  INVALID_COLOR: '말 색을 선택해 주세요.',
  NICKNAME_TAKEN: '이미 사용 중인 닉네임이에요.',
  COLOR_TAKEN: '방금 다른 사람이 이 색을 골랐어요.',
  ROOM_FULL: '방이 가득 찼어요.',
  NOT_HOST: '태블릿(방장)만 할 수 있어요.',
  NOT_BANKER: '은행장만 할 수 있어요.',
  INVALID_STATE: '지금은 할 수 없는 작업이에요.',
  PLAYER_NOT_FOUND: '플레이어를 찾을 수 없어요.',
  INVALID_AMOUNT: '금액을 확인해 주세요.',
  INVALID_TARGET: '받는 사람을 확인해 주세요.',
  INSUFFICIENT_FUNDS: '잔액이 부족해요.',
  TX_NOT_FOUND: '거래를 찾을 수 없어요.',
  ALREADY_RESOLVED: '이미 처리된 요청이에요.',
  NOT_ALLOWED: '권한이 없어요.',
  REQUEST_NOT_FOUND: '요청을 찾을 수 없어요.',
  BANKRUPT: '파산해서 할 수 없어요.',
  NO_ROOM_CODE: '방 번호를 만들지 못했어요. 다시 시도해 주세요.',
};

export function toKoreanError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  for (const code of Object.keys(MESSAGES)) if (msg.includes(code)) return MESSAGES[code];
  if (/fetch|network|Failed/i.test(msg)) return '네트워크 연결을 확인해 주세요.';
  return '문제가 생겼어요. 다시 시도해 주세요.';
}
