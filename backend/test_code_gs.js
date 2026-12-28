// 접수 서버 코드(Code.gs) 시험: node --test backend/test_code_gs.js
const assert = require("node:assert/strict"), test = require("node:test"), crypto = require("node:crypto");
const { createGas } = require("./gas_emulator.js");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const key = (pw) => crypto.createHash("sha256").update(pw).digest("hex");
function setup() {
  let clock = Date.UTC(2027, 0, 5, 1);
  const g = createGas({ now: () => clock });
  g.run("setup");
  g.wait = (ms) => { clock += ms; };
  g.ok = (b) => { const r = g.post(b); assert.equal(r.ok, true, JSON.stringify(r)); return r; };
  g.no = (b, code) => { const r = g.post(b); assert.equal(r.ok, false, JSON.stringify(r).slice(0, 300)); if (code) assert.equal(r.code, code, r.error); return r; };
  g.join = (email, pw = "abc12345!") => { return g.ok({ action: "signup", email, pwKey: key(pw), brand: "브랜드", agree: { terms: true, privacy: true } }).session; };
  return g;
}
const order = (extra = {}) => ({ brand: "시험", email: "a@a.com", consent: true, category: { code: "001", name: "티셔츠" }, package: "nukki", photoCount: 1, slots: [], ...extra });
const photo = (seq = 1) => ({ seq, slotId: "full_front", slotName: "전체 앞", direction: "앞", mime: "image/png", originalName: "a.png" });
function place(g, session, extra) {
  const c = g.ok({ action: "create", order: order(extra), session });
  if (c.done) return c.orderId;
  for (let i = 1; i <= (extra?.photoCount || 1); i++) g.ok({ action: "photo", orderId: c.orderId, token: c.token, photo: photo(i), data: PNG });
  g.ok({ action: "finish", orderId: c.orderId, token: c.token });
  return c.orderId;
}

test("가입·로그인: 인증 없이 가입, 비밀번호 확인, 원문·열쇠는 저장 안 함", () => {
  const g = setup();
  const s = g.join("b@a.com");
  assert.equal(g.mails.length, 0);
  assert.ok(!JSON.stringify(g.db).includes(s)); assert.ok(!JSON.stringify(g.db).includes(key("abc12345!")));
  g.ok({ action: "login", email: "b@a.com", pwKey: key("abc12345!") });
  g.no({ action: "login", email: "b@a.com", pwKey: key("x") }, "wrong");
  g.no({ action: "login", email: "none@a.com", pwKey: key("x") }, "wrong");
  g.no({ action: "login", email: "b@a.com", pwKey: "abc" }, "bad");
  g.no({ action: "signup", email: " B@a.com ", pwKey: key("p"), brand: "b", agree: { terms: true, privacy: true } }, "used");
  g.no({ action: "code", email: "n@a.com" }, "bad");
});
test("가입은 1시간 40번까지", () => {
  const g = setup();
  for (let i = 0; i < 40; i++) g.join("u" + i + "@a.com");
  g.no({ action: "signup", email: "z@a.com", pwKey: key("p"), brand: "b", agree: { terms: true, privacy: true } }, "wait");
});
test("재설정 인증번호 7번 틀리면 막힘, 로그인 5번 틀리면 15분 막힘", () => {
  const g = setup(); g.join("c@a.com");
  g.wait(61e3); g.ok({ action: "code", email: "c@a.com", purpose: "reset" });
  const right = g.code("c@a.com"), body = { action: "reset", email: "c@a.com", pwKey: key("p") };
  assert.match(right, /^\d{4}$/);
  for (let i = 0; i < 7; i++) g.no({ ...body, code: right === "0000" ? "1111" : "0000" }, "wrong");
  g.no({ ...body, code: right }, "expired");
  g.join("d@a.com");
  for (let i = 0; i < 5; i++) g.no({ action: "login", email: "d@a.com", pwKey: key("no") }, "wrong");
  g.no({ action: "login", email: "d@a.com", pwKey: key("abc12345!") }, "wait");
  g.wait(901e3); g.ok({ action: "login", email: "d@a.com", pwKey: key("abc12345!") });
});
test("비밀번호 새로 정하면 예전 로그인은 끊김, 없는 이메일에는 메일 안 보냄", () => {
  const g = setup(), old = g.join("a@a.com"), n = g.mails.length;
  g.wait(61e3); g.ok({ action: "code", email: "no@a.com", purpose: "reset" }); assert.equal(g.mails.length, n);
  g.wait(61e3); g.ok({ action: "code", email: "a@a.com", purpose: "reset" });
  g.ok({ action: "reset", email: "a@a.com", code: g.code("a@a.com"), pwKey: key("new") });
  g.no({ action: "me", session: old }, "login");
  g.ok({ action: "login", email: "a@a.com", pwKey: key("new") });
});
test("내 신청: 본인 것만, 로그인 없이는 신청·조회 불가, lookup 없음", () => {
  const g = setup(), a = g.join("a@a.com"), b = g.join("b@a.com");
  g.no({ action: "create", order: order() }, "login"); g.no({ action: "orders" }, "login"); g.no({ action: "lookup", q: "a@a.com" }, "bad");
  const id = place(g, a);
  assert.match(id, /^SB-/);
  assert.deepEqual(g.ok({ action: "orders", session: a }).orders.map((o) => o.orderId), [id]);
  assert.equal(g.ok({ action: "orders", session: b }).orders.length, 0);
  place(g, b, { email: "a@a.com" }); // 남의 메일을 적어도 신청한 회원 것
  assert.equal(g.ok({ action: "orders", session: a }).orders.length, 1);
  assert.equal(g.ok({ action: "orders", session: b }).orders.length, 1);
  assert.equal(g.ok({ action: "orders", session: a, test: true }).orders.length, 0);
});
test("이메일만 같은 예전 신청은 보여 주지 않음(가입 때 메일 확인이 없어서)", () => {
  const g = setup();
  g.book.getSheetByName("주문").appendRow([new Date(), "TB-261201-ABCD", "입금 안내", "실제", "브랜드", "", "old@a.com", "", "", "데님", "003", "누끼 단품", 79000]);
  const r = g.ok({ action: "orders", session: g.join("old@a.com") });
  assert.equal(r.orders.length, 0);
});
test("제한은 결제 횟수로: 한 결제에 옷 30벌은 1번, 결제 21번째는 거절", () => {
  const g = setup(), s = g.join("a@a.com");
  for (let i = 0; i < 30; i++) place(g, s, { payment: { at: "P0", method: "card" }, requestKey: "k" + i });
  for (let p = 1; p < 20; p++) place(g, s, { payment: { at: "P" + p, method: "card" } });
  g.no({ action: "create", session: s, order: order({ payment: { at: "P20", method: "card" } }) }, "wait");
  assert.equal(g.table("결제").length, 20);
  g.wait(3600e3); place(g, s, { payment: { at: "P20", method: "card" } });
});
test("사진 100장, 구성·결제 탭, 다시 보내기, 문의, 시트 수식 방지", () => {
  const g = setup(), s = g.join("a@a.com");
  const extra = { package: "concept", product: "concept", photoCount: 100, requestKey: "same", memo: "=1+1", productPlan: { product: "concept", package: 20, items: [{ wear: ["셔츠", "바지"], memo: "겨울" }] }, payment: { at: "2027-01-05T01:00:00.000Z", method: "bank", package: "컨셉샷 20컷", qty: 20 }, taxInvoice: { bizNo: "123-45-67890", bizName: "상호" } };
  const id = place(g, s, extra);
  assert.equal(place(g, s, extra), id);
  assert.equal(g.table("주문").length, 1); assert.equal(g.table("주문")[0]["사진 수"], 100);
  assert.equal(g.table("구성")[0]["입힐 옷"], "셔츠, 바지"); assert.equal(g.table("결제")[0].수단, "무통장 입금");
  const o = g.ok({ action: "orders", session: s }).orders[0];
  assert.equal(o.product, "컨셉샷"); assert.equal(o.qty, 20); assert.equal(o.pay.method, "무통장 입금");
  g.ok({ action: "inquiry", session: s, inquiry: { brand: "b", email: "a@a.com", package: "branded", message: "=x" } });
  assert.equal(g.ok({ action: "orders", session: s }).inquiries.length, 1);
});
test("상태를 바꾸면 이력·결제·전달일·메일, 1년 뒤 삭제 요망", () => {
  const g = setup(), s = g.join("a@a.com"), id = place(g, s, { payment: { at: "P", method: "card" } });
  g.owner.set(id, "상태", "입금 확인"); g.owner.set(id, "상태", "전달 완료");
  const o = g.ok({ action: "orders", session: s }).orders[0];
  assert.deepEqual(o.history.map((h) => h.status), ["pay_wait", "paid", "delivered"]);
  assert.equal(o.pay.status, "입금 확인"); assert.ok(o.delivered);
  assert.ok(g.mails.some((m) => m.to === "a@a.com" && /결과물/.test(m.subject)));
  const n = g.mails.length; g.wait(300 * 86400e3); g.run("daily"); assert.equal(g.mails.length, n);
  g.wait(60 * 86400e3); g.run("daily"); g.run("daily"); assert.equal(g.mails.length, n + 1);
  assert.equal(g.table("주문")[0]["삭제 요망"], "정보 삭제 요망");
});
test("setup 여러 번: 기존 줄 유지, 새 칸은 뒤에, 자동 실행은 한 번", () => {
  const g = createGas(), sh = g.book.insertSheet("주문");
  sh.appendRow(["접수시각", "주문번호", "상태", "내 메모"]); sh.appendRow([new Date(), "TB-261201-ABCD", "취소", "메모"]);
  assert.match(g.post({ action: "code", email: "a@a.com" }).error, /준비/);
  g.run("setup"); g.run("setup");
  assert.equal(g.table("주문")[0]["내 메모"], "메모"); assert.equal(g.db.sheets.주문.rows[0][3], "내 메모");
  assert.deepEqual(g.triggers, ["onStatusChange", "daily"]);
});
test("내 옷장: 올린 뒤 저장해야 보이고, 본인만, 지운 번호는 알려 주고 되살리지 않음", () => {
  const g = setup(), a = g.join("a@a.com"), b = g.join("b@a.com");
  const item = { id: "cl-abc-1", name: "패딩", kind: "아우터", color: "검정", season: "27 FW", sent: false, at: 1, mod: 2, sides: ["front", "back"] };
  const put = (session, side) => g.post({ action: "closet_photo", session, id: item.id, side, mime: "image/png", data: PNG });
  g.no({ action: "closet" }, "login");
  assert.ok(put(a, "front").ok);
  assert.equal(g.ok({ action: "closet", session: a }).items.length, 0);
  g.no({ action: "closet_save", session: a, item }, "bad");
  assert.ok(put(a, "back").ok); assert.ok(put(a, "back").ok);
  g.ok({ action: "closet_save", session: a, item });
  const list = g.ok({ action: "closet", session: a }).items;
  assert.deepEqual(list, [item]);
  assert.equal(g.ok({ action: "closet_file", session: a, id: item.id, side: "back" }).data, PNG);
  g.no({ action: "closet_file", session: b, id: item.id, side: "front" }, "gone");
  assert.equal(g.ok({ action: "closet", session: b }).items.length, 0);
  g.ok({ action: "closet_save", session: a, item: { ...item, name: "패딩 조끼", mod: 3, sides: ["front"] } });
  assert.equal(g.ok({ action: "closet", session: a }).items[0].name, "패딩 조끼");
  g.no({ action: "closet_file", session: a, id: item.id, side: "back" }, "gone");
  g.ok({ action: "closet_delete", session: a, id: item.id });
  assert.deepEqual(g.ok({ action: "closet", session: a }), { ok: true, items: [], gone: [item.id] });
  g.no({ action: "closet_save", session: a, item }, "gone");
  assert.equal(put(a, "front").code, "gone");
});
test("내 옷장: 누끼 7컷을 모두 저장한다", () => {
  const g = setup(), a = g.join("a@a.com");
  const sides = ["front", "back", "detail", "detail2", "detail3", "detail4", "detail5"];
  const item = { id: "cl-abc-7", name: "긴팔", kind: "상의", color: "회색", season: "", sent: false, at: 1, mod: 2, sides };
  for (const side of sides) g.ok({ action: "closet_photo", session: a, id: item.id, side, mime: "image/png", data: PNG });
  g.ok({ action: "closet_save", session: a, item });
  assert.deepEqual(g.ok({ action: "closet", session: a }).items, [item]);
  assert.equal(g.ok({ action: "closet_file", session: a, id: item.id, side: "detail5" }).data, PNG);
  g.no({ action: "closet_photo", session: a, id: item.id, side: "detail6", mime: "image/png", data: PNG }, "bad");
});
test("옷장 사진은 다시 올리지 않고 신청서에 복사한다. 남의 옷은 안 된다", () => {
  const g = setup(), a = g.join("a@a.com"), b = g.join("b@a.com");
  const item = { id: "cl-copy-1", name: "긴팔", kind: "상의", color: "회색", season: "", sent: false, at: 1, mod: 2, sides: ["front"] };
  g.ok({ action: "closet_photo", session: a, id: item.id, side: "front", mime: "image/png", data: PNG });
  g.ok({ action: "closet_save", session: a, item });
  const r = g.ok({ action: "create", session: a, order: { brand: "b", email: "a@a.com", consent: true, category: { name: "내 옷장" }, package: "concept", photoCount: 1 } });
  const photo = { seq: 1, slotId: "closet1_front", slotName: "긴팔 정면", part: "CUTOUT" };
  const send = (session, closet) => g.post({ action: "photo", session, orderId: r.orderId, token: r.token, photo: { ...photo }, closet });
  g.no({ action: "photo", session: b, orderId: r.orderId, token: r.token, photo: { ...photo }, closet: { id: item.id, side: "front" } }, "gone");
  assert.ok(send(a, { id: item.id, side: "front" }).ok);
  g.ok({ action: "finish", orderId: r.orderId, token: r.token });
});
