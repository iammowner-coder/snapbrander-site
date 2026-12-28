/**
 * snapbrander 접수·회원 서버 (Google Apps Script 웹 앱)
 *
 * 저장: 구글 시트(기록) + 구글 드라이브(사진). 설계와 설치 순서는 비공개 저장소 문서 참고.
 * 처음 한 번, 그리고 시트 구성이 바뀐 버전을 올릴 때: 시트의 Apps Script에 붙여 넣고 setup() 실행 → 웹 앱 새 버전 배포.
 *
 * 요청은 모두 POST, 본문은 JSON 문자열 (Content-Type 을 붙이지 않아 브라우저 사전 확인 없이 보냄)
 *   hello · code{email,purpose} · signup · login · reset · inquiry
 *   session 필요: logout · me · orders · create · closet · closet_photo · closet_save · closet_delete · closet_file
 *   업로드 열쇠(token) 필요: photo · finish
 * 비밀번호 원문은 받지 않는다. 화면이 PBKDF2 로 바꾼 값(pwKey)만 받아 서버 비밀값으로 한 번 더 섞어 저장한다.
 */

const CFG = {
  VERSION: "2026-12-29e",
  SETUP_VERSION: "3",
  ROOT_FOLDER: "tobebrander 고객데이터", // 이미 만든 폴더를 그대로 쓴다
  REAL_FOLDER: "주문",
  TEST_FOLDER: "테스트",
  MAX_PHOTO_BYTES: 30 * 1024 * 1024, // 사진 1장
  MAX_PHOTOS: 500, // 신청 1건 사진 수
  MAX_PAYMENTS_PER_HOUR: 20, // 회원 1명이 1시간에 할 수 있는 결제(신청 묶음) 수
  MAX_ORDERS_PER_PAYMENT: 100, // 결제 1번에 담을 수 있는 옷 수
  MAX_CREATES_PER_HOUR: 1000, // 전체 안전 상한
  MAX_INQUIRIES_PER_HOUR: 5, // 이메일 1개당
  MAX_CLOSET: 500, // 회원 1명의 내 옷장 옷 수
  TOKEN_HOURS: 12, // 업로드 열쇠 유효 시간
  CODE_DIGITS: 4,
  CODE_MINUTES: 10,
  CODE_TRIES: 7,
  CODE_GAP_SECONDS: 60,
  CODES_PER_EMAIL: 8, // 6시간
  CODES_PER_HOUR: 40, // 전체
  SIGNUPS_PER_HOUR: 40, // 전체. 가입에는 메일 인증이 없어 몰아서 만드는 것을 막는다
  LOGIN_TRIES: 5, // 15분
  SESSION_DAYS: 30,
  SHORT_SESSION_DAYS: 1,
  MAIL_RESERVE: 10, // 하루 메일 한도에서 남겨 두는 수
  KEEP_DAYS: 365, // 결과물·사진 보관: 전달일(없으면 접수일)부터
  NOTICE_DAYS: 7, // 만료 며칠 전에 '삭제 요망' 표시
  MAIL_DELIVERED: true, // 상태를 '전달 완료'로 바꾸면 고객에게 메일
};

const STATUSES = ["입금 대기", "입금 확인", "제작 중", "검수 중", "전달 완료", "수정 요청", "수정 중", "수정 완료", "취소"];
const STATUS_CODE = { "업로드 중": "uploading", "접수 완료": "pay_wait", "입금 안내": "pay_wait", "입금 대기": "pay_wait", "입금 확인": "paid", "제작 중": "producing", "검수 중": "review", "전달 완료": "delivered", "수정 요청": "rev_requested", "수정 중": "revising", "수정 완료": "revised", "취소": "canceled" };
const PRODUCT_NAMES = { nukki: "누끼컷", concept: "컨셉샷", video: "컨셉 영상", content: "컨셉 영상", image: "누끼 + 컨셉샷", nukki_content: "누끼 + 영상", full: "풀 패키지" };
const PAY_NAMES = { card: "신용·체크카드", kakao: "카카오페이", naver: "네이버페이", toss: "토스페이", bank: "무통장 입금" };

// 새 칸은 늘 맨 뒤에 붙인다
const SHEETS = {
  주문: ["접수시각", "주문번호", "상태", "구분", "브랜드", "담당자", "이메일", "연락처", "인스타그램", "카테고리", "카테고리코드", "패키지", "금액", "결제", "사진 수", "강조 부위", "추가 부위", "요청 메모", "개인정보 동의", "폴더 링크", "완료시각",
    "회원번호", "결제번호", "상품코드", "수량", "확정 금액", "전달일", "결과 링크", "보관 만료일", "삭제 요망"],
  사진: ["주문번호", "순번", "파일명", "칸", "부위", "부위코드", "방향", "필수 여부", "강조", "강조 유형", "강조 메모", "핀 위치", "원본 파일명", "크기(KB)", "링크", "올린 시각"],
  문의: ["시각", "브랜드", "인스타그램", "이메일", "연락처", "패키지", "수량", "내용", "회원번호"],
  회원: ["회원번호", "이메일", "비밀번호값", "소금", "브랜드", "담당자", "연락처", "인스타그램", "약관 동의", "개인정보 동의", "소식 받기", "가입일", "최근 로그인"],
  구성: ["주문번호", "순번", "상품코드", "입힐 옷", "비율", "길이(초)", "요청"],
  결제: ["결제번호", "신청시각", "회원번호", "이메일", "구분", "수단", "상태", "패키지", "수량", "금액", "입금 확인일", "사업자번호", "상호", "대표자", "계산서 이메일", "주소", "업태", "종목"],
  이력: ["시각", "주문번호", "상태"],
  옷장: ["옷번호", "회원번호", "이름", "종류", "색", "시즌", "보낸 적", "폴더ID", "면", "등록시각", "수정시각", "삭제일"],
};
// 고객이 적은 글이 날짜·숫자로 바뀌지 않게 글자로 두는 칸
const TEXT_COLUMNS = {
  주문: ["회원번호", "결제번호", "요청 메모"], 회원: ["회원번호", "이메일", "비밀번호값", "소금", "브랜드", "담당자", "연락처"],
  구성: ["입힐 옷", "비율", "요청"], 결제: ["결제번호", "사업자번호", "상호", "대표자", "주소", "업태", "종목"], 문의: ["연락처", "수량"],
  옷장: ["옷번호", "회원번호", "이름", "종류", "색", "시즌", "면"],
};

// ---------- 처음 한 번, 그리고 시트 구성이 바뀐 버전 ----------
// 이미 있는 탭의 내용은 건드리지 않고 없는 칸만 맨 뒤에 더한다
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("시트에서 확장 프로그램 → Apps Script 로 연 프로젝트에서 실행해 주세요.");
  Object.keys(SHEETS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const width = sh.getLastColumn();
    const head = width ? sh.getRange(1, 1, 1, width).getValues()[0] : [];
    const missing = SHEETS[name].filter(function (h) { return head.indexOf(h) < 0; });
    if (missing.length) {
      const lack = width + missing.length - sh.getMaxColumns();
      if (lack > 0) sh.insertColumnsAfter(sh.getMaxColumns(), lack);
      sh.getRange(1, width + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
    }
    sh.setFrozenRows(1);
    const now = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    (TEXT_COLUMNS[name] || []).forEach(function (h) { sh.getRange(1, now.indexOf(h) + 1, sh.getMaxRows(), 1).setNumberFormat("@"); });
  });
  const orders = table_("주문", ss);
  if (orders.rows.length) orders.sh.getRange(2, orders.col("상태") + 1, orders.rows.length, 1).setDataValidation(statusRule_());
  const root = rootFolder_();
  folderIn_(root, CFG.REAL_FOLDER);
  folderIn_(root, CFG.TEST_FOLDER);
  const props = PropertiesService.getScriptProperties();
  props.setProperty("SHEET_ID", ss.getId());
  props.setProperty("ROOT_ID", root.getId());
  if (!props.getProperty("PEPPER")) props.setProperty("PEPPER", Utilities.getUuid() + Utilities.getUuid());
  props.setProperty("SETUP_VERSION", CFG.SETUP_VERSION);
  // 자동 실행: 상태를 바꾸면 기록·메일, 하루 한 번 정리
  const have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (have.indexOf("onStatusChange") < 0) ScriptApp.newTrigger("onStatusChange").forSpreadsheet(ss).onEdit().create();
  if (have.indexOf("daily") < 0) ScriptApp.newTrigger("daily").timeBased().everyDays(1).atHour(9).create();
  Logger.log("준비 완료. 드라이브 폴더: " + root.getUrl());
}

// ---------- 입구 ----------
function doGet() { return json_(hello_()); }
function hello_() {
  return { ok: true, service: "snapbrander", version: CFG.VERSION, ready: PropertiesService.getScriptProperties().getProperty("SETUP_VERSION") === CFG.SETUP_VERSION };
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const actions = { hello: hello_, code: code_, signup: signup_, login: login_, reset: reset_, logout: logout_, me: me_, orders: orders_, closet: closet_, closet_photo: closetPhoto_, closet_save: closetSave_, closet_delete: closetDelete_, closet_file: closetFile_, create: create_, photo: photo_, finish: finish_, inquiry: inquiry_ };
    must_(Object.prototype.hasOwnProperty.call(actions, req.action), "알 수 없는 요청이에요", "bad");
    must_(req.action === "hello" || hello_().ready, "서버를 준비하고 있어요. 잠시 후 다시 시도해 주세요", "wait");
    return json_(actions[req.action](req));
  } catch (err) {
    if (!err || !err.expected) console.error(err);
    return json_({ ok: false, error: err && err.expected ? err.message : "서버에서 문제가 생겼어요. 잠시 후 다시 시도해 주세요", code: err && err.code || undefined });
  }
}

// ---------- 회원 ----------
function email_(v) {
  const email = String(v || "").trim().toLowerCase();
  // 받는 사람이 둘이 되지 않게 쉼표·꺾쇠 같은 글자는 받지 않는다
  must_(email.length <= 80 && /^[a-z0-9_][a-z0-9._%+\-]*@[a-z0-9\-]+(\.[a-z0-9\-]+)*\.[a-z]{2,}$/.test(email), "이메일", "bad");
  return email;
}
function pwKey_(v) { must_(/^[0-9a-f]{64}$/.test(String(v || "")), "비밀번호", "bad"); return String(v); }
function stored_(salt, pwKey) {
  const pepper = PropertiesService.getScriptProperties().getProperty("PEPPER");
  return hex_(Utilities.computeHmacSha256Signature(salt + pwKey, pepper));
}
function member_(email) { return find_("회원", function (r, get) { return String(get("이메일")) === email; }); }

function code_(req) {
  const email = email_(req.email), cache = CacheService.getScriptCache(), id = hash_(email);
  // 가입은 인증 없이 받는다. 인증번호는 비밀번호를 새로 정할 때만 보낸다
  must_(req.purpose === "reset", "화면을 새로고침한 뒤 다시 가입해 주세요", "bad");
  const purpose = "reset";
  return locked_(function () {
    const now = Date.now();
    const sent = JSON.parse(cache.get("ls_" + id) || "null") || { n: 0, start: now, last: 0 };
    must_(now - sent.last >= CFG.CODE_GAP_SECONDS * 1000, "방금 인증번호를 보냈어요. 1분 뒤에 다시 받을 수 있어요", "wait");
    must_(sent.n < CFG.CODES_PER_EMAIL, "인증번호를 너무 여러 번 받았어요. 몇 시간 뒤에 다시 시도해 주세요", "wait");
    const exists = !!member_(email);
    const hourKey = "lh_" + stamp_("yyMMddHH"), hour = Number(cache.get(hourKey) || 0);
    must_(hour < CFG.CODES_PER_HOUR && MailApp.getRemainingDailyQuota() > CFG.MAIL_RESERVE, "지금은 인증 메일을 보낼 수 없어요. 잠시 후 다시 시도해 주세요", "wait");
    cache.put("ls_" + id, JSON.stringify({ n: sent.n + 1, start: sent.start, last: now }), Math.max(60, Math.round((sent.start + 21600e3 - now) / 1000)));
    cache.put(hourKey, String(hour + 1), 3600);
    // 가입 안 한 이메일의 비밀번호 찾기: 메일은 보내지 않고 같은 답을 준다
    if (!exists) return { ok: true, minutes: CFG.CODE_MINUTES };
    const max = Math.pow(10, CFG.CODE_DIGITS);
    const code = ("000000" + parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 8), 16) % max).slice(-CFG.CODE_DIGITS);
    MailApp.sendEmail({
      to: email, name: "snapbrander", replyTo: "wavelander@naver.com", subject: "[snapbrander] 인증번호 " + code,
      body: ["인증번호: " + code, "", CFG.CODE_MINUTES + "분 안에 입력해 주세요. 다른 사람에게 알려 주지 마세요.", "요청하신 적이 없다면 이 메일은 무시해 주세요."].join("\n"),
    });
    const salt = Utilities.getUuid();
    cache.put("lc_" + purpose + id, JSON.stringify({ h: hash_(salt + code), salt: salt, tries: 0, exp: now + CFG.CODE_MINUTES * 60e3 }), CFG.CODE_MINUTES * 60);
    return { ok: true, minutes: CFG.CODE_MINUTES };
  });
}
function checkCode_(email, purpose, code) { // 잠금 안에서만 부른다
  const cache = CacheService.getScriptCache(), key = "lc_" + purpose + hash_(email), now = Date.now();
  const saved = JSON.parse(cache.get(key) || "null");
  must_(saved && now < saved.exp && saved.tries < CFG.CODE_TRIES, "인증번호 시간이 지났거나 여러 번 틀렸어요. 새 번호를 받아 주세요", "expired");
  saved.tries += 1;
  cache.put(key, JSON.stringify(saved), Math.max(1, Math.round((saved.exp - now) / 1000)));
  must_(hash_(saved.salt + String(code || "").replace(/\D/g, "")) === saved.h, "인증번호가 맞지 않아요", "wrong");
  cache.remove(key);
}

function signup_(req) {
  const email = email_(req.email), pw = pwKey_(req.pwKey), agree = req.agree || {};
  must_(clean_(req.brand, 40), "브랜드명", "bad");
  must_(agree.terms === true && agree.privacy === true, "필수 약관에 동의해 주세요", "bad");
  return locked_(function () {
    must_(!member_(email), "이미 가입한 이메일이에요. 로그인해 주세요", "used");
    const cache = CacheService.getScriptCache(), hourKey = "lg_" + stamp_("yyMMddHH"), made = Number(cache.get(hourKey) || 0);
    must_(made < CFG.SIGNUPS_PER_HOUR, "지금은 가입을 받을 수 없어요. 잠시 후 다시 시도해 주세요", "wait");
    cache.put(hourKey, String(made + 1), 3600);
    const salt = Utilities.getUuid(), id = "M-" + rand_(8), when = stamp_("yyyy-MM-dd HH:mm");
    append_("회원", [id, email, stored_(salt, pw), salt, clean_(req.brand, 40), clean_(req.name, 20), clean_(req.phone, 20), clean_(req.instagram, 40),
      "동의 " + when, "동의 " + when, agree.news === true ? "동의 " + when : "", new Date(), new Date()]);
    return session_start_(member_(email), req.keep !== false);
  });
}
function login_(req) {
  const email = email_(req.email), pw = pwKey_(req.pwKey), cache = CacheService.getScriptCache(), key = "lf_" + hash_(email);
  return locked_(function () {
    const fails = Number(cache.get(key) || 0);
    must_(fails < CFG.LOGIN_TRIES, "여러 번 틀렸어요. 15분 뒤에 다시 시도하거나 비밀번호를 새로 정해 주세요", "wait");
    const row = member_(email);
    if (!row || stored_(String(row.get("소금")), pw) !== String(row.get("비밀번호값"))) {
      cache.put(key, String(fails + 1), 900);
      must_(false, "이메일이나 비밀번호가 맞지 않아요", "wrong");
    }
    cache.remove(key);
    row.set("최근 로그인", new Date());
    return session_start_(row, req.keep !== false);
  });
}
function reset_(req) {
  const email = email_(req.email), pw = pwKey_(req.pwKey);
  return locked_(function () {
    checkCode_(email, "reset", req.code);
    const row = member_(email);
    must_(row, "가입 정보를 찾지 못했어요", "gone");
    const salt = Utilities.getUuid();
    row.set("소금", salt); row.set("비밀번호값", stored_(salt, pw));
    dropSessions_(String(row.get("회원번호")), 0); // 다른 곳의 로그인은 모두 끊는다
    CacheService.getScriptCache().remove("lf_" + hash_(email));
    return session_start_(row, true);
  });
}
function session_start_(row, keep) {
  const id = String(row.get("회원번호"));
  cleanExpired_();
  dropSessions_(id, 9); // 한 사람 10곳까지
  const session = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  const exp = Date.now() + (keep ? CFG.SESSION_DAYS : CFG.SHORT_SESSION_DAYS) * 86400e3;
  PropertiesService.getScriptProperties().setProperty("s_" + hash_(session), JSON.stringify({ id: id, email: String(row.get("이메일")), exp: exp })); // 서버에는 해시만
  return { ok: true, session: session, exp: exp, me: profile_(row) };
}
function dropSessions_(id, keep) {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties();
  const mine = Object.keys(all).filter(function (k) { return k.indexOf("s_") === 0 && JSON.parse(all[k]).id === id; })
    .sort(function (a, b) { return JSON.parse(all[a]).exp - JSON.parse(all[b]).exp; });
  mine.slice(0, Math.max(0, mine.length - keep)).forEach(function (k) { props.deleteProperty(k); });
}
function session_(token) {
  must_(/^[0-9a-f]{64}$/.test(String(token || "")), "로그인이 필요해요", "login");
  const key = "s_" + hash_(token), raw = PropertiesService.getScriptProperties().getProperty(key), s = raw && JSON.parse(raw);
  must_(s && Date.now() < s.exp, "로그인 시간이 지났어요. 다시 로그인해 주세요", "login");
  return { id: s.id, email: s.email, key: key };
}
function logout_(req) {
  if (/^[0-9a-f]{64}$/.test(String(req.session || ""))) PropertiesService.getScriptProperties().deleteProperty("s_" + hash_(req.session));
  return { ok: true };
}
function profile_(row) {
  return { email: String(row.get("이메일")), brand: String(row.get("브랜드")), name: String(row.get("담당자")), phone: String(row.get("연락처")), instagram: String(row.get("인스타그램")), joined: day_(row.get("가입일")) };
}
function me_(req) {
  const me = session_(req.session), row = member_(me.email);
  must_(row, "로그인이 필요해요", "login");
  return { ok: true, me: profile_(row) };
}

// ---------- 내 신청 ----------
// 회원번호가 같은 것만. 가입할 때 이메일을 확인하지 않으므로 이메일이 같다는 것만으로는 보여 주지 않는다
function owns_(r, col, me) {
  const id = String(r[col("회원번호")] || "");
  return id === me.id;
}
function orders_(req) {
  const me = session_(req.session), test = req.test === true;
  const t = table_("주문"), c = t.col, history = {}, h = table_("이력");
  h.rows.forEach(function (r) {
    const id = r[h.col("주문번호")];
    (history[id] = history[id] || []).push({ at: stamp_("MM.dd HH:mm", r[h.col("시각")]), status: STATUS_CODE[r[h.col("상태")]] || "", label: String(r[h.col("상태")]) });
  });
  const pays = {}, p = table_("결제");
  p.rows.forEach(function (r) { pays[r[p.col("결제번호")]] = { method: String(r[p.col("수단")]), status: String(r[p.col("상태")]) }; });
  const orders = t.rows.filter(function (r) { return r[c("상태")] !== "업로드 중" && (r[c("구분")] === "테스트") === test && owns_(r, c, me); }).reverse().map(function (r) {
    const label = String(r[c("상태")]), id = String(r[c("주문번호")]);
    return {
      orderId: id, date: day_(r[c("접수시각")]), product: String(r[c("패키지")]), code: String(r[c("상품코드")] || ""), category: String(r[c("카테고리")]),
      qty: Number(r[c("수량")]) || 0, photos: Number(r[c("사진 수")]) || 0, amount: Number(r[c("확정 금액")]) || 0,
      status: STATUS_CODE[label] || "pay_wait", label: label, delivered: day_(r[c("전달일")]),
      links: String(r[c("결과 링크")] || "").split(/\s+/).filter(function (u) { return /^https:\/\/[^\s"'<>]+$/.test(u); }),
      pay: pays[r[c("결제번호")]] || null, history: history[id] || [],
    };
  });
  const q = table_("문의");
  const inquiries = q.rows.filter(function (r) {
    return r[q.col("패키지")] === "branded" && String(r[q.col("회원번호")] || "") === me.id;
  }).reverse().map(function (r) { return { date: day_(r[q.col("시각")]), product: "브랜디드 영상 문의" }; });
  return { ok: true, orders: orders.slice(0, 500), inquiries: inquiries.slice(0, 100) };
}

// ---------- 내 옷장 ----------
// 사진을 면마다 올린 뒤(closet_photo) 정보를 저장한다(closet_save). 저장된 옷만 목록에 나온다
const SIDES = ["front", "back", "detail", "detail2", "detail3", "detail4", "detail5"]; // 누끼 7컷
const KINDS = ["상의", "하의", "아우터", "원피스", "기타"];
function closetId_(v) { must_(/^[A-Za-z0-9\-]{3,60}$/.test(String(v || "")), "옷 번호", "bad"); return String(v); }
function closetRow_(me, id) { return find_("옷장", function (r, get) { return get("회원번호") === me.id && get("옷번호") === id; }); }
function closetFolder_(me, id) { return folderIn_(folderIn_(folderIn_(rootFolder_(), "옷장"), me.id), id); }
function sideFiles_(folder, side) { const out = [], it = folder.getFiles(); while (it.hasNext()) { const f = it.next(); if (f.getName().split(".")[0] === side) out.push(f); } return out; }
function closet_(req) {
  const me = session_(req.session), t = table_("옷장"), c = t.col, items = [], gone = [];
  t.rows.forEach(function (r) {
    if (r[c("회원번호")] !== me.id) return;
    if (r[c("삭제일")]) return gone.push(String(r[c("옷번호")]));
    items.push({ id: String(r[c("옷번호")]), name: String(r[c("이름")]), kind: String(r[c("종류")]), color: String(r[c("색")]), season: String(r[c("시즌")]),
      sent: r[c("보낸 적")] === "예", at: Number(r[c("등록시각")]) || 0, mod: Number(r[c("수정시각")]) || 0, sides: String(r[c("면")]).split(" ").filter(String) });
  });
  return { ok: true, items: items, gone: gone };
}
function closetPhoto_(req) {
  const me = session_(req.session), id = closetId_(req.id), side = req.side;
  must_(SIDES.indexOf(side) >= 0, "사진 면", "bad");
  must_(/^image\/(jpeg|png|webp|heic|heif)$/.test(req.mime || ""), "사진 형식(jpg·png·webp·heic)", "bad");
  const bytes = Utilities.base64Decode(req.data || "");
  must_(bytes.length > 0 && bytes.length <= CFG.MAX_PHOTO_BYTES, "사진 크기(30MB 이하)", "bad");
  return locked_(function () {
    const row = closetRow_(me, id);
    must_(!row || !row.get("삭제일"), "지운 옷이에요", "gone");
    if (!row) must_(table_("옷장").rows.filter(function (r) { return r[1] === me.id; }).length < CFG.MAX_CLOSET, "옷장이 가득 찼어요. 안 쓰는 옷을 지워 주세요", "full");
    const folder = closetFolder_(me, id);
    const old = sideFiles_(folder, side);
    folder.createFile(Utilities.newBlob(bytes, req.mime, side + "." + req.mime.split("/")[1]));
    old.forEach(function (f) { f.setTrashed(true); });
    return { ok: true };
  });
}
function closetSave_(req) {
  const me = session_(req.session), it = req.item || {}, id = closetId_(it.id);
  must_(clean_(it.name, 30), "옷 이름", "bad");
  must_(KINDS.indexOf(it.kind) >= 0, "옷 종류", "bad");
  const sides = SIDES.filter(function (s) { return (it.sides || []).indexOf(s) >= 0; });
  must_(sides.indexOf("front") >= 0, "정면 사진", "bad");
  return locked_(function () {
    const row = closetRow_(me, id);
    must_(!row || !row.get("삭제일"), "지운 옷이에요", "gone");
    const folder = closetFolder_(me, id);
    sides.forEach(function (s) { must_(sideFiles_(folder, s).length, "사진이 아직 올라오지 않았어요", "bad"); });
    SIDES.forEach(function (s) { if (sides.indexOf(s) < 0) sideFiles_(folder, s).forEach(function (f) { f.setTrashed(true); }); });
    const mod = Number(it.mod) || Date.now();
    const values = [id, me.id, clean_(it.name, 30), it.kind, clean_(it.color, 30), clean_(it.season, 12), it.sent ? "예" : "", folder.getId(), sides.join(" "), Number(it.at) || mod, mod, ""];
    if (!row) append_("옷장", values);
    else SHEETS.옷장.forEach(function (h, i) { row.set(h, values[i]); });
    return { ok: true };
  });
}
function closetDelete_(req) {
  const me = session_(req.session), id = closetId_(req.id);
  return locked_(function () {
    const row = closetRow_(me, id);
    // 서버에 없던 옷도 '지웠다'고 적어 둔다 (다른 기기가 다시 올리지 않게)
    if (!row) append_("옷장", [id, me.id, "", "", "", "", "", "", "", "", "", new Date()]);
    else if (!row.get("삭제일")) {
      row.set("삭제일", new Date());
      const files = closetFolder_(me, id).getFiles(); // 휴지통으로 (30일 안에는 되살릴 수 있음)
      while (files.hasNext()) files.next().setTrashed(true);
    }
    return { ok: true };
  });
}
function closetFile_(req) {
  const me = session_(req.session), id = closetId_(req.id), row = closetRow_(me, id);
  must_(row && !row.get("삭제일") && SIDES.indexOf(req.side) >= 0, "옷을 찾지 못했어요", "gone");
  const files = sideFiles_(closetFolder_(me, id), req.side);
  must_(files.length, "사진을 찾지 못했어요", "gone");
  const blob = files[files.length - 1].getBlob();
  return { ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

// ---------- 신청 시작 ----------
function create_(req) {
  const me = session_(req.session), o = req.order || {};
  must_(clean_(o.brand, 40), "브랜드명", "bad");
  const email = email_(o.email);
  must_(o.consent === true, "개인정보 수집·이용 동의", "bad");
  must_(o.category && o.category.name, "카테고리", "bad");
  must_(Object.prototype.hasOwnProperty.call(PRODUCT_NAMES, o.package), "패키지", "bad");
  const expected = Number(o.photoCount) || 0;
  must_(expected > 0 && expected <= CFG.MAX_PHOTOS, "사진이 너무 많아요. 나눠서 신청해 주세요", "bad");
  const test = o.test === true;
  const pay = o.payment || {}, payId = String(pay.at || o.requestKey || Utilities.getUuid()).replace(/[^0-9A-Za-z:.\-]/g, "").slice(0, 60);
  const product = String(o.product || (o.package === "content" ? "video" : o.package));

  return locked_(function () {
    const again = previous_(o.requestKey, me);
    if (again) return again;
    limit_(me, payId);
    cleanExpired_();
    const now = new Date();
    const orderId = "SB-" + stamp_("yyMMdd") + "-" + rand_(4);
    const parent = folderIn_(folderIn_(rootFolder_(), test ? CFG.TEST_FOLDER : CFG.REAL_FOLDER), stamp_("yyyy-MM"));
    const folder = parent.createFolder([test ? "[TEST]" : "", orderId, clean_(o.brand, 30), clean_(o.category.name, 20)].filter(String).join("_"));
    const names = function (key) { return (o.slots || []).filter(function (s) { return s[key]; }).map(function (s) { return s.name; }).join(", "); };
    const plan = o.productPlan || {};
    const qty = Number(plan.package || pay.qty) || 1;

    append_("주문", [
      now, orderId, "업로드 중", test ? "테스트" : "실제", clean_(o.brand, 40), clean_(o.name, 20), email, clean_(o.phone, 20), clean_(o.instagram, 40),
      clean_(o.category.name, 40), clean_(o.category.code, 20), PRODUCT_NAMES[product] || PRODUCT_NAMES[o.package], "확인 후 안내", "대기",
      expected, names("emphasis"), names("added"), String(o.memo || "").slice(0, 5000), "동의 " + stamp_("yyyy-MM-dd HH:mm"), folder.getUrl(), "",
      me.id, payId, product, qty, "", "", "", "", "",
    ]);
    (plan.items || []).slice(0, 200).forEach(function (it, i) {
      append_("구성", [orderId, i + 1, product, (it.wear || []).join(", ").slice(0, 500), (it.ratios || []).join(" ").slice(0, 40), Number(it.len) || "", String(it.memo || "").slice(0, 300)]);
    });
    if (pay.method && !find_("결제", function (r, get) { return get("결제번호") === payId && get("회원번호") === me.id; })) {
      const tax = o.taxInvoice || {};
      append_("결제", [payId, now, me.id, email, test ? "테스트" : "실제", PAY_NAMES[pay.method] || "", "대기", clean_(pay.package, 80), Number(pay.qty) || "", "", "",
        clean_(tax.bizNo, 20), clean_(tax.bizName, 60), clean_(tax.bizCeo, 30), clean_(tax.taxEmail, 80), clean_([tax.bizAddr, tax.bizAddr2].join(" "), 200), clean_(tax.bizType, 30), clean_(tax.bizItem, 30)]);
    }

    const token = Utilities.getUuid();
    folder.createFile("신청.json", JSON.stringify(o), "application/json");
    const state = { token: token, folderId: folder.getId(), expected: expected, exp: now.getTime() + CFG.TOKEN_HOURS * 3600e3, owner: me.id };
    PropertiesService.getScriptProperties().setProperty("o_" + orderId, JSON.stringify(state));
    if (o.requestKey) CacheService.getScriptCache().put(requestKey_(me, o.requestKey), orderId, 21600);
    return { ok: true, orderId: orderId, token: token, folderUrl: test ? folder.getUrl() : "" };
  });
}
// 같은 결제의 옷 여러 벌은 1번으로 센다
function limit_(me, payId) {
  const cache = CacheService.getScriptCache(), hour = stamp_("yyMMddHH");
  const key = "rp_" + hour + me.id, used = JSON.parse(cache.get(key) || "{}");
  if (!used[payId]) must_(Object.keys(used).length < CFG.MAX_PAYMENTS_PER_HOUR, "신청이 잠시 몰렸어요. 잠시 후 다시 시도해 주세요", "wait");
  used[payId] = (used[payId] || 0) + 1;
  must_(used[payId] <= CFG.MAX_ORDERS_PER_PAYMENT, "한 번에 신청할 수 있는 양을 넘었어요. 나눠서 신청해 주세요", "full");
  const all = Number(cache.get("rl_" + hour) || 0) + 1;
  must_(all <= CFG.MAX_CREATES_PER_HOUR, "지금 신청이 많아요. 잠시 후 다시 시도해 주세요", "wait");
  cache.put(key, JSON.stringify(used), 3600);
  cache.put("rl_" + hour, String(all), 3600);
}
function requestKey_(me, key) { return "rq_" + hash_(me.id + "|" + String(key)); }
// 같은 옷을 다시 보낸 경우: 올리던 중이면 이어서, 이미 접수됐으면 그 번호
function previous_(key, me) {
  const orderId = key && CacheService.getScriptCache().get(requestKey_(me, key));
  if (!orderId) return null;
  const raw = PropertiesService.getScriptProperties().getProperty("o_" + orderId);
  if (raw) return { ok: true, orderId: orderId, token: JSON.parse(raw).token };
  return done_(orderId) ? { ok: true, orderId: orderId, done: true } : null;
}
function done_(orderId) {
  if (!ORDER_ID.test(orderId || "")) return false;
  const row = find_("주문", function (r, get) { return get("주문번호") === orderId; });
  return !!row && row.get("상태") !== "업로드 중";
}
const ORDER_ID = /^(SB|TB)-\d{6}-[A-Z0-9]{4}$/;
function state_(orderId, token) {
  must_(ORDER_ID.test(orderId || ""), "주문번호", "bad");
  const raw = PropertiesService.getScriptProperties().getProperty("o_" + orderId);
  must_(raw, "업로드 시간이 지났거나 없는 주문이에요", "gone");
  const st = JSON.parse(raw);
  must_(st.token === token, "업로드 열쇠", "bad");
  must_(Date.now() < st.exp, "업로드 시간이 지났어요. 처음부터 다시 신청해 주세요", "expired");
  return st;
}

// ---------- 사진 한 장 ----------
function photo_(req) {
  const st = state_(req.orderId, req.token), p = req.photo || {};
  let bytes;
  if (req.closet) { // 내 옷장에 이미 있는 사진은 다시 받지 않고 서버에서 가져다 쓴다
    const me = session_(req.session), id = closetId_(req.closet.id), side = req.closet.side;
    must_(SIDES.indexOf(side) >= 0, "사진 면", "bad");
    const row = closetRow_(me, id);
    must_(row && !row.get("삭제일"), "옷장에서 옷을 찾지 못했어요", "gone");
    const found = sideFiles_(closetFolder_(me, id), side);
    must_(found.length, "옷장 사진이 아직 다 올라가지 않았어요", "wait");
    const blob = found[0].getBlob();
    p.mime = blob.getContentType(); bytes = blob.getBytes();
  }
  must_(/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(p.mime || ""), "사진 형식(jpg·png·webp·heic)", "bad");
  if (!req.closet) bytes = Utilities.base64Decode(req.data || "");
  must_(bytes.length > 0 && bytes.length <= CFG.MAX_PHOTO_BYTES, "사진 크기(30MB 이하)", "bad");
  const seq = Number(p.seq) || 0;
  must_(seq >= 1 && seq <= st.expected, "사진 순번", "bad");
  const folder = DriveApp.getFolderById(st.folderId), name = fileName_(req.orderId, p);
  // 다시 보내기: 설명까지 적힌 파일은 끝난 것, 없으면 빠진 기록을 마저 남긴다
  const same = folder.getFilesByName(name);
  let file = same.hasNext() ? same.next() : null;
  if (file && file.getDescription()) return { ok: true, fileId: file.getId(), name: name, duplicate: true };
  if (!file) file = folder.createFile(Utilities.newBlob(bytes, p.mime, name));
  const label = { orderId: req.orderId, seq: seq, slot: p.slotId, name: p.slotName, part: p.part, direction: p.direction || "", need: p.need || "", emphasis: p.emphasis || null, pin: p.pin || null, original: p.originalName || "", resized: !!p.resized };
  append_("사진", [req.orderId, seq, name, p.slotId, p.slotName, p.part || "", p.direction || "", p.need || "",
    p.emphasis ? "★" : "", p.emphasis ? p.emphasis.type || "" : "", p.emphasis ? p.emphasis.memo || "" : "",
    p.pin ? p.pin.face + " " + p.pin.x + "," + p.pin.y : "", p.originalName || "", Math.round(bytes.length / 1024), file.getUrl(), new Date()]);
  file.setDescription(JSON.stringify(label));
  return { ok: true, fileId: file.getId(), name: name };
}

// ---------- 마무리 ----------
function finish_(req) {
  if (!PropertiesService.getScriptProperties().getProperty("o_" + req.orderId) && done_(req.orderId)) return { ok: true, orderId: req.orderId, duplicate: true };
  const st = state_(req.orderId, req.token), folder = DriveApp.getFolderById(st.folderId);
  const files = [], it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName() === "라벨.json" || f.getName() === "신청.json") continue;
    let label = {};
    try { label = JSON.parse(f.getDescription() || "{}"); } catch (e) { label = {}; }
    files.push({ file: f.getName(), label: label });
  }
  files.sort(function (a, b) { return (a.label.seq || 0) - (b.label.seq || 0); });
  must_(files.length >= st.expected, "사진이 아직 다 올라오지 않았어요 (" + files.length + "/" + st.expected + ")", "bad");
  return locked_(function () {
    const row = find_("주문", function (r, get) { return get("주문번호") === req.orderId; });
    must_(row, "신청 기록을 찾지 못했어요. 문의해 주세요", "gone");
    folder.createFile("라벨.json", JSON.stringify({ orderId: req.orderId, finishedAt: new Date().toISOString(), files: files }, null, 2), "application/json");
    row.set("상태", "입금 대기");
    row.range("상태").setDataValidation(statusRule_());
    row.set("사진 수", files.length);
    row.set("완료시각", new Date());
    append_("이력", [new Date(), req.orderId, "입금 대기"]);
    PropertiesService.getScriptProperties().deleteProperty("o_" + req.orderId);
    return { ok: true, orderId: req.orderId, photos: files.length };
  });
}

// ---------- 문의 ----------
function inquiry_(req) {
  const q = req.inquiry || {};
  must_(clean_(q.brand, 40), "브랜드명", "bad");
  const email = email_(q.email);
  let id = "";
  if (req.session) { try { id = session_(req.session).id; } catch (e) { id = ""; } }
  return locked_(function () {
    const cache = CacheService.getScriptCache(), key = "rq_i" + stamp_("yyMMddHH") + hash_(email), n = Number(cache.get(key) || 0) + 1;
    must_(n <= CFG.MAX_INQUIRIES_PER_HOUR, "문의가 이미 여러 번 접수됐어요. 잠시 후 다시 보내 주세요", "wait");
    cache.put(key, String(n), 3600);
    append_("문의", [new Date(), clean_(q.brand, 40), clean_(q.instagram, 40), email, clean_(q.phone, 20), clean_(q.package, 30), clean_(q.count, 200), String(q.message || "").slice(0, 3000), id]);
    return { ok: true };
  });
}

// ---------- 시트에서 상태를 바꾸면 (setup 이 만든 자동 실행) ----------
function onStatusChange(e) {
  const range = e && e.range;
  if (!range || range.getSheet().getName() !== "주문" || range.getRow() < 2) return;
  locked_(function () {
    const t = table_("주문"), c = t.col("상태") + 1;
    if (range.getColumn() > c || range.getColumn() + range.getNumColumns() - 1 < c) return;
    for (let y = range.getRow(); y < range.getRow() + range.getNumRows(); y++) {
      if (!t.rows[y - 2]) continue;
      const row = row_(t, y - 2), status = String(row.get("상태")), id = String(row.get("주문번호"));
      if (!id || STATUSES.indexOf(status) < 0) continue;
      append_("이력", [new Date(), id, status]);
      if (status === "입금 확인") {
        row.set("결제", "입금 확인");
        const pay = find_("결제", function (r, get) { return get("결제번호") === row.get("결제번호") && get("회원번호") === row.get("회원번호"); });
        if (pay) { pay.set("상태", "입금 확인"); pay.set("입금 확인일", new Date()); }
      }
      if (status === "전달 완료" && !row.get("전달일")) {
        row.set("전달일", new Date());
        if (CFG.MAIL_DELIVERED && MailApp.getRemainingDailyQuota() > CFG.MAIL_RESERVE) {
          try {
            MailApp.sendEmail({
              to: String(row.get("이메일")), name: "snapbrander", replyTo: "wavelander@naver.com", subject: "[snapbrander] 결과물이 준비됐어요 (" + id + ")",
              body: ["신청하신 작업(" + id + ")이 완료됐어요.", "홈페이지에 로그인해 마이페이지에서 확인해 주세요.", "", "결과물은 전달일부터 1년 동안 보관합니다.", "문의: wavelander@naver.com"].join("\n"),
            });
          } catch (err) { console.error(err); }
        }
      }
    }
  });
}

// ---------- 하루 한 번 ----------
// 만료된 로그인·업로드 열쇠를 지우고, 보관 기한이 가까운 신청에 '삭제 요망'을 적어 알린다. 삭제는 사람이 한다
function daily() {
  const due = locked_(function () {
    cleanExpired_();
    const t = table_("주문"), out = [], now = Date.now();
    t.rows.forEach(function (r, i) {
      const row = row_(t, i), base = row.get("전달일") || row.get("접수시각");
      if (!base || row.get("삭제 요망")) return;
      const end = new Date(base).getTime() + CFG.KEEP_DAYS * 86400e3;
      if (now < end - CFG.NOTICE_DAYS * 86400e3) return;
      row.set("보관 만료일", new Date(end));
      row.set("삭제 요망", "정보 삭제 요망");
      out.push(row.get("주문번호") + " (만료 " + day_(new Date(end)) + ")");
    });
    return out;
  });
  if (due.length) MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "[snapbrander] 정보 삭제 요망 " + due.length + "건",
    "보관 기한이 " + CFG.NOTICE_DAYS + "일 안으로 남았거나 지났어요. 사진과 연락처를 지워 주세요. 결제·계약 기록은 5년 보관합니다.\n\n" + due.join("\n"));
}

// ---------- 도우미 ----------
function fileName_(orderId, p) {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/gif": "gif" }[p.mime] || "jpg";
  const parts = [orderId, ("00" + p.seq).slice(-3), clean_(p.slotId, 20), clean_(p.slotName, 30)];
  if (p.direction) parts.push(clean_(p.direction, 6));
  if (p.emphasis) parts.push("강조");
  return parts.join("_") + "." + ext;
}
function cleanExpired_() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf("o_") !== 0 && k.indexOf("s_") !== 0) return;
    try { if (Date.now() > JSON.parse(all[k]).exp) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}
function locked_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const out = work();
    SpreadsheetApp.flush(); // 잠금을 풀기 전에 시트에 확실히 적는다
    return out;
  } finally {
    lock.releaseLock();
  }
}
function hex_(bytes) { return bytes.map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join(""); }
function hash_(text) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)); }
function stamp_(format, at) { return Utilities.formatDate(at ? new Date(at) : new Date(), "Asia/Seoul", format); }
function day_(at) { return at instanceof Date ? stamp_("yyyy-MM-dd", at) : String(at || "").slice(0, 10); }
function rootFolder_() {
  const id = PropertiesService.getScriptProperties().getProperty("ROOT_ID");
  if (id) return DriveApp.getFolderById(id);
  const it = DriveApp.getFoldersByName(CFG.ROOT_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CFG.ROOT_FOLDER);
}
function folderIn_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function sheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name);
}
// what 이 "…요"로 끝나면 그대로, 아니면 "… 확인이 필요해요". code 는 화면이 알아보는 이름
function must_(cond, what, code) {
  if (cond) return;
  const err = new Error(/요$/.test(what) ? what : what + " 확인이 필요해요");
  err.expected = true; if (code) err.code = code;
  throw err;
}
function statusRule_() { return SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(true).build(); }
// 칸은 순서가 아니라 첫 줄의 이름으로 찾는다 (시트에 칸을 더 넣거나 옮겨도 되게)
function table_(name, ss) {
  const sh = ss ? ss.getSheetByName(name) : sheet_(name);
  const values = sh.getDataRange().getValues(), head = values[0];
  return { sh: sh, head: head, rows: values.slice(1), col: function (h) { return head.indexOf(h); } };
}
function row_(t, i) {
  const range = function (h) { return t.sh.getRange(i + 2, t.col(h) + 1); };
  return {
    get: function (h) { const c = t.col(h); return c < 0 ? "" : t.rows[i][c]; },
    range: range,
    set: function (h, v) { t.rows[i][t.col(h)] = v; range(h).setValue(safe_([v])[0]); },
  };
}
function find_(name, test) {
  const t = table_(name);
  for (let i = 0; i < t.rows.length; i++) {
    const row = row_(t, i);
    if (test(t.rows[i], row.get)) return row;
  }
  return null;
}
// 값은 SHEETS 순서로 받아 실제 시트의 칸 위치에 맞춰 한 줄 넣는다
function append_(name, values) {
  const sh = sheet_(name), head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  const row = head.map(function () { return ""; });
  SHEETS[name].forEach(function (h, i) { const c = head.indexOf(h); if (c >= 0) row[c] = values[i]; });
  sh.appendRow(safe_(row));
}
function rand_(n) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const u = Utilities.getUuid().replace(/-/g, ""); for (let i = 0; i < n; i++) s += a[parseInt(u.slice(i * 2, i * 2 + 2), 16) % a.length]; return s; }
// 파일·폴더 이름과 칸에 못 쓰는 글자 빼기
function clean_(v, max) { return String(v || "").replace(/[\\/:*?"<>|#%\r\n\t]/g, "").replace(/\s+/g, " ").trim().slice(0, max); }
// 시트에서 수식으로 읽히지 않게
function safe_(row) { return row.map(function (v) { return typeof v === "string" && /^[=+\-@]/.test(v) ? "'" + v : v; }); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
