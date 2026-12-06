# 🎩 모노뱅크

모노폴리 **일렉트로닉 뱅킹**판의 카드와 단말기를 대신하는 웹 서비스예요.
가운데 놓는 **태블릿 1대**는 은행 객장 전광판과 3D 주사위가 되고, **스마트폰 4대**는 각자의 모바일 뱅킹 앱이 돼요.

- **스택**: Next.js 16 (App Router) · Supabase (Postgres + Realtime) · Three.js + cannon-es · Tailwind CSS 4
- **배포**: GitHub → Vercel

---

## 주요 기능

**태블릿 (방장)**
- 방 만들기 → QR 코드와 4자리 방 번호 표시, 입장하는 사람 실시간 표시
- 4명이 모이면 자동으로 은행장 선택 화면 (직접 선택 / 룰렛)
- 전광판: 잔액 순위, 접속 상태, 금액 변동 표시, 실시간 거래 내역
- 3D 물리 주사위: 스와이프로 던지기, 더블 표시, 깜짝 이벤트 25종, 나레이션 자막, 이벤트 도감
- 재입장 승인, 은행장 변경, 게임 종료 후 최종 순위

**스마트폰 (플레이어)**
- 닉네임(3글자)과 말 색(빨강·초록·파랑·노랑) 선택. 고른 색이 닉네임 색이 돼요
- 토스 스타일 계좌 화면: 송금, 요청, 월급 받기, 받은 요청 승인, 거래 내역
- 금액은 **보드게임 단위(K/M)로 입력**하고, 화면에는 **원화로 크게 + 게임 단위로 작게** 표시
  - `+1` `+10` `+100` 으로 숫자를 만들고 `K` 또는 `M` 을 눌러 단위를 정해요
- 입금, 요청, 거절, 취소 알림 (토스트 + 진동)
- **은행장 탭**: 금고 현황, 지급, 청구, 승인 대기함, 월급 자동 승인, 거래 취소, 재입장 승인, 은행장 넘기기

**데이터 유지와 재입장**
- 모든 상태는 Supabase DB에 저장돼요. 잔액은 거래 장부에서 계산하기 때문에 기기가 끊겨도 숫자가 어긋나지 않아요.
- 새로고침하거나 화면이 꺼져도 자동으로 다시 들어와요 (브라우저에 토큰 저장).
- 폰을 바꿨다면 "누구세요?" 화면에서 자기 이름을 고르고, 태블릿이나 은행장이 승인하면 들어올 수 있어요.
- 게임이 시작되면 새로운 사람은 들어올 수 없어요.

---

## 1. Supabase 준비 (5분)

1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만들어요. 리전은 서울(Northeast Asia)을 추천해요.
2. 왼쪽 메뉴 **SQL Editor** → **New query** → `supabase/schema.sql` 내용을 전부 붙여 넣고 **Run**.
   - 테이블, 보안 정책, RPC 함수, 실시간 구독 설정이 한 번에 만들어져요.
   - 여러 번 실행해도 안전해요.
3. **Project Settings → API** (또는 상단 **Connect** 버튼)에서 아래 두 값을 복사해 둬요.
   - Project URL
   - `anon` 키 또는 `publishable` 키

> 실시간 반영이 안 된다면 **Database → Publications → supabase_realtime**에 `rooms`, `players`, `transactions`, `rejoin_requests`가 켜져 있는지 확인해 주세요.

## 2. 내 컴퓨터에서 실행

```bash
npm install
cp .env.example .env.local   # 복사한 URL과 키를 채워 넣기
npm run dev
```

- 태블릿 역할: `http://localhost:3000` 에서 **방 만들기**
- 같은 와이파이의 폰으로 테스트하려면 `npm run dev -- -H 0.0.0.0`로 실행한 뒤, 태블릿도 `http://<컴퓨터 IP>:3000`으로 접속해서 방을 만들어야 QR 주소가 폰에서 열려요.

## 3. GitHub에 올리기

```bash
git remote add origin https://github.com/<내 계정>/monobank.git
git push -u origin main
```

(이 폴더는 이미 git 저장소이고 첫 커밋이 되어 있어요. GitHub에서 빈 저장소를 만든 뒤 위 명령만 실행하면 돼요.)

## 4. Vercel 배포

1. [vercel.com](https://vercel.com) → **Add New → Project** → GitHub 저장소 선택
2. **Environment Variables**에 두 값을 추가
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. **Deploy**. 이후에는 GitHub에 push할 때마다 자동으로 배포돼요.

QR 코드에는 태블릿이 접속한 주소가 그대로 들어가요. 그래서 배포 주소로 방을 만들면 폰도 그 주소로 들어와요.

---

## 게임 진행 순서

1. 태블릿에서 **방 만들기** → QR 코드 표시
2. 4명이 QR을 찍고 닉네임과 색을 정함 → 4명이 차면 자동으로 다음 단계
3. 태블릿에서 은행장 선택 → 모두에게 시작 자금 15M(1,500만 원) 입금
4. 게임 중
   - 출발 지점 통과: 폰에서 **월급 받기** (자동 승인이면 바로 입금)
   - 임대료: 받을 사람이 **요청** → 낼 사람이 알림에서 **보내기**
   - 땅값, 세금: **송금 → 은행**
   - 찬스, 공동기금: 은행장이 **지급** 또는 **청구**, 플레이어끼리는 **모두에게 보내기/요청하기**
   - 잘못 보낸 돈: 은행장이 **은행 탭 → 전체 거래 → 취소**
   - 주사위: 태블릿 화면을 위로 밀거나 터치
5. 태블릿 메뉴(⋯) → **게임 끝내기** → 최종 순위

---

## 🎲 주사위 깜짝 이벤트

기본 확률은 약 15%예요 (일반 11% · 희귀 3.5% · 전설 0.5%). 이벤트가 나온 직후 2번은 쉬어요.
태블릿 메뉴에서 빈도(끄기 / 가끔 / 보통 / 자주)와 효과음, 음성 나레이션을 바꿀 수 있어요.

| 등급 | 이벤트 |
|---|---|
| 일반 | 분열, 실종, 거대화, 회오리, 번개, 볼링, 지진, 오리 산책, 고양이, 망치, 수줍음, 재채기 |
| 희귀 | 자석, 되감기, 블랙홀, 유령, UFO, 거울, 주사위 배틀, 달팽이, 슬롯머신(터치) |
| 전설 | 황금 주사위, 주사위 비, 시간 정지(터치), 축제 |

**특정 이벤트를 바로 보고 싶을 때** (개발·시연용): `/dice?event=duck` 처럼 이벤트 id를 붙이면 첫 굴림에 그 이벤트가 나와요.
id 목록은 `src/dice/catalog.ts`에 있어요.

---

## 폴더 구조

```
supabase/schema.sql        DB 스키마, RLS, RPC 함수, 실시간 설정
scripts/test-schema.mjs    PGlite(WASM Postgres)로 RPC 흐름 테스트 → npm run test:db
src/app/                   라우트: /, /host/[code], /join/[code], /dice
src/lib/                   Supabase 클라이언트, API 래퍼, 실시간 훅, 금액 포맷, 조사 처리
src/components/host/       태블릿 화면 (로비, 은행장 선택, 전광판, 메뉴)
src/components/player/     폰 화면 (입장, 계좌, 송금/요청 흐름, 은행 탭, 재입장)
src/components/AmountPad   K/M 금액 입력기
src/dice/                  3D 주사위 엔진, 이벤트, 모델, 효과, 효과음(WebAudio)
```

## 보안 모델

- 테이블은 누구나 **읽기만** 가능해요 (실시간 구독용).
- 모든 쓰기는 RPC 함수로만 가능하고, 함수 안에서 토큰을 검증해요. 직접 INSERT, UPDATE는 막혀 있어요.
- 플레이어 토큰과 방장 토큰은 `*_secrets` 테이블에 있고, 외부에서는 절대 읽을 수 없어요.
- 친구끼리 쓰는 게임용이라 로그인은 없어요. 방 번호를 아는 사람은 거래 내역을 볼 수 있어요.

## 오래된 방 정리 (선택)

`cleanup_old_rooms()` 함수가 3일 지난 방을 지워요. Supabase **Database → Extensions**에서 `pg_cron`을 켠 뒤 SQL Editor에서 실행하세요.

```sql
select cron.schedule('monobank-cleanup', '0 4 * * *', 'select public.cleanup_old_rooms()');
```
