// PGlite(WASM Postgres)로 schema.sql 의 RPC 흐름을 검증하는 스크립트
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create publication supabase_realtime;`);
const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
await db.exec(sql);
await db.exec(sql); // 두 번 실행해도 안전한지

let ok = 0;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const expectErr = async (s, p, code) => {
  try { await db.query(s, p); throw new Error('expected ' + code); }
  catch (e) { if (!String(e.message).includes(code)) throw new Error(`want ${code} got ${e.message}`); ok++; }
};
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); ok++; };
const tok = (n) => 'token-' + n + '-'.repeat(20);

const room = await one(`select * from create_room($1)`, [tok('host')]);
assert(/^\d{4}$/.test(room.code), 'code 4 digits');
const join = (nick, color, t) => one(`select * from join_room($1,$2,$3,$4)`, [room.code, nick, color, tok(t)]);
const a = await join('민수', 'R', 'a');
await expectErr(`select join_room($1,$2,$3,$4)`, [room.code, '민수', 'G', tok('x')], 'NICKNAME_TAKEN');
await expectErr(`select join_room($1,$2,$3,$4)`, [room.code, '지영', 'R', tok('x')], 'COLOR_TAKEN');
await expectErr(`select join_room($1,$2,$3,$4)`, [room.code, '네글자임', 'G', tok('x')], 'INVALID_NICKNAME');
const b = await join('지영', 'G', 'b');
const c = await join('철수', 'B', 'c');
// 로비에서 강퇴 후 다시 입장
await q(`select kick_player($1,$2,$3)`, [room.id, tok('host'), c.id]);
await expectErr(`select kick_player($1,$2,$3)`, [room.id, 'wrong', b.id], 'NOT_HOST');
const c2 = await join('철수', 'B', 'c2');
assert((await one(`select status from rooms where id=$1`, [room.id])).status === 'lobby', 'still lobby');
const d = await join('영희', 'Y', 'd');
assert((await one(`select status from rooms where id=$1`, [room.id])).status === 'choosing_banker', 'auto choosing_banker at 4');
await expectErr(`select join_room($1,$2,$3,$4)`, [room.code, '늦게', 'R', tok('late')], 'GAME_ALREADY_STARTED');
await expectErr(`select transfer($1,$2,$3)`, [tok('a'), b.id, 1000], 'INVALID_STATE');

// 은행장 선택 -> 시작 자금
await q(`select set_banker($1,$2,$3)`, [room.id, tok('host'), d.id]);
const bal = async (p) => Number((await one(`select _balance($1) as b`, [p.id])).b);
assert(await bal(a) === 15000000, 'start money');

// whoami
assert((await one(`select whoami($1,$2) as w`, [room.id, tok('a')])).w === a.id, 'whoami');
assert((await one(`select whoami($1,$2) as w`, [room.id, 'nope'])).w === null, 'whoami null');

// 송금
await q(`select transfer($1,$2,$3,'rent')`, [tok('a'), b.id, 2000000]);
assert(await bal(a) === 13000000 && await bal(b) === 17000000, 'transfer');
await expectErr(`select transfer($1,$2,$3)`, [tok('a'), b.id, 99000000], 'INSUFFICIENT_FUNDS');
await expectErr(`select transfer($1,$2,$3)`, [tok('a'), a.id, 1000], 'INVALID_TARGET');
await expectErr(`select transfer($1,$2,$3)`, [tok('a'), b.id, 0], 'INVALID_AMOUNT');
// 은행에 납부
await q(`select transfer($1,null,$2,'property')`, [tok('a'), 600000]);
assert(await bal(a) === 12400000, 'pay bank');
// 모두에게 송금
await q(`select * from transfer_all($1,$2,'etc')`, [tok('a'), 500000]);
assert(await bal(a) === 10900000 && await bal(c2) === 15500000, 'transfer_all');

// 월급 자동 승인
const sal = await one(`select * from request_money($1,null,$2,'salary')`, [tok('b'), 2000000]);
assert(sal.status === 'completed', 'salary auto approved');
// 은행에 다른 요청 -> 은행장 승인
const req = await one(`select * from request_money($1,null,$2,'event')`, [tok('b'), 1000000]);
assert(req.status === 'requested', 'bank request pending');
await expectErr(`select respond_request($1,$2,true)`, [tok('a'), req.id], 'NOT_BANKER');
await q(`select respond_request($1,$2,true)`, [tok('d'), req.id]);
await expectErr(`select respond_request($1,$2,true)`, [tok('d'), req.id], 'ALREADY_RESOLVED');
// 자동승인 끄기
await q(`select set_auto_approve($1,false)`, [tok('d')]);
const sal2 = await one(`select * from request_money($1,null,$2,'salary')`, [tok('b'), 2000000]);
assert(sal2.status === 'requested', 'auto off');
await q(`select respond_request($1,$2,false)`, [tok('d'), sal2.id]);

// 플레이어 간 요청
const rent = await one(`select * from request_money($1,$2,$3,'rent')`, [tok('c2'), a.id, 300000]);
await expectErr(`select respond_request($1,$2,true)`, [tok('b'), rent.id], 'NOT_ALLOWED');
const before = await bal(a);
await q(`select respond_request($1,$2,true)`, [tok('a'), rent.id]);
assert(await bal(a) === before - 300000, 'rent paid');
// 모두에게 요청
const all = await q(`select * from request_all($1,$2,'etc')`, [tok('b'), 100000]);
assert(all.length === 3, 'request_all 3');
// 요청자 본인 취소
await q(`select cancel_transaction($1,$2)`, [tok('b'), all[0].id]);
// 은행장 지급/청구/취소
const pay = await one(`select * from bank_pay($1,$2,$3,'event')`, [tok('d'), a.id, 1000000]);
await expectErr(`select bank_pay($1,$2,$3)`, [tok('a'), a.id, 1000], 'NOT_BANKER');
const b4 = await bal(a);
await q(`select cancel_transaction($1,$2)`, [tok('d'), pay.id]);
assert(await bal(a) === b4 - 1000000, 'cancel reverses');
await expectErr(`select cancel_transaction($1,$2)`, [tok('a'), sal.id], 'NOT_ALLOWED');
const ch = await one(`select * from bank_charge($1,$2,$3,'tax')`, [tok('d'), c2.id, 200000]);
assert(ch.to_player === null && ch.status === 'requested', 'charge');
await q(`select respond_request($1,$2,true)`, [tok('c2'), ch.id]);

// 재입장
const rq = await one(`select * from request_rejoin($1,$2,$3)`, [room.id, a.id, tok('a-new')]);
await expectErr(`select respond_rejoin($1,true,null,$2)`, [rq.id, tok('b')], 'NOT_ALLOWED');
await q(`select respond_rejoin($1,true,$2,null)`, [rq.id, tok('host')]);
assert((await one(`select whoami($1,$2) as w`, [room.id, tok('a-new')])).w === a.id, 'rejoin new token');
assert((await one(`select whoami($1,$2) as w`, [room.id, tok('a')])).w === null, 'old token revoked');
const rq2 = await one(`select * from request_rejoin($1,$2,$3)`, [room.id, b.id, tok('b-new')]);
await q(`select respond_rejoin($1,true,null,$2)`, [rq2.id, tok('d')]); // 은행장 승인
assert((await one(`select count(*)::int n from rejoin_secrets`)).n === 0, 'secrets cleaned');

// 은행장 이전
await q(`select transfer_banker($1,$2)`, [tok('d'), b.id]);
assert((await one(`select banker_id from rooms where id=$1`, [room.id])).banker_id === b.id, 'banker moved');
await q(`select set_banker($1,$2,$3)`, [room.id, tok('host'), d.id]);

// 훔치기
const st = (who, target, amount, success) => one(`select _steal($1,$2,$3,$4) as r`, [who.id, target, amount, success]).then((x) => x.r);
await expectErr(`select steal($1,$2,$3)`, [tok('c2'), a.id, 1234], 'INVALID_AMOUNT');
await expectErr(`select steal($1,$2,$3)`, [tok('c2'), c2.id, 500000], 'INVALID_TARGET');
const real = await one(`select steal($1,null,null) as r`, [tok('c2')]);
assert(typeof real.r.success === 'boolean', 'steal runs');
await q(`delete from transactions where category in ('steal','steal_fine')`); // 무작위 결과 되돌리기
let ba = await bal(a), bc = await bal(c2);
let r1 = await st(c2, a.id, 1000000, true);
assert(r1.success && await bal(a) === ba - 1000000 && await bal(c2) === bc + 1000000, 'steal player success');
ba = await bal(a); const bb = await bal(b), bd = await bal(d); bc = await bal(c2);
r1 = await st(c2, a.id, 1000000, false);
assert(!r1.success && r1.paid === 1500000 && !r1.bankrupt, 'steal player fail');
assert(await bal(c2) === bc - 1500000 && await bal(a) === ba + 500000 && await bal(b) === bb + 500000 && await bal(d) === bd + 500000, 'fine split');
bc = await bal(c2);
r1 = await st(c2, null, null, true);
assert(r1.success && await bal(c2) === bc + 2000000, 'bank steal success');
bc = await bal(c2);
r1 = await st(c2, null, null, false);
assert(!r1.success && await bal(c2) === bc - 3000000, 'bank steal fail');
// 돈이 모자라면 파산
await q(`select transfer($1,$2,$3)`, [tok('c2'), a.id, (await bal(c2)) - 1000000]);
r1 = await st(c2, null, null, false);
assert(r1.bankrupt && r1.paid === 1000000 && await bal(c2) === 0, 'bankrupt pays all');
assert((await one(`select bankrupt from players where id=$1`, [c2.id])).bankrupt === true, 'bankrupt flag');
await expectErr(`select steal($1,null,null)`, [tok('c2')], 'BANKRUPT');

// 보안: anon 은 비밀 테이블/직접 쓰기 불가
await db.exec(`set role anon`);
await expectErr(`select * from player_secrets`, [], 'permission denied');
await expectErr(`select _balance($1)`, [a.id], 'permission denied');
await expectErr(`select _steal($1,null,null,true)`, [a.id], 'permission denied');
await db.exec(`reset role`);

// 종료
await q(`select end_room($1,$2)`, [room.id, tok('host')]);
const room2 = await one(`select * from create_room($1)`, [tok('host2')]);
assert(room2.id, 'new room after end');
console.log('ALL PASSED', ok, 'checks');
