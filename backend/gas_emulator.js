// Code.gs 를 내 컴퓨터에서 그대로 실행하기 위한 구글 서비스 흉내 (개발용, 사이트에는 올라가지 않음)
//  - test_code_gs.js 가 이 파일로 서버 코드를 시험하고, mock_server.py 가 이 파일로 요청을 처리한다
//  - 실제 구글과 다른 점: 속도·하루 한도·권한 창·드라이브 검색 지연은 흉내 내지 않는다
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");

function createGas({ dir = null, now = () => Date.now(), log = () => {} } = {}) {
  const db = { sheets: {}, order: [], props: {}, files: {}, root: "root", rules: 0 };
  const cache = new Map(), mails = [];
  let quota = 100, locked = false, failNext = null;
  const stateFile = dir && path.join(dir, "state.json");
  if (dir) fs.mkdirSync(path.join(dir, "files"), { recursive: true });
  if (stateFile && fs.existsSync(stateFile)) Object.assign(db, JSON.parse(fs.readFileSync(stateFile, "utf8"), (k, v) => (v && v.$d ? new Date(v.$d) : v)));
  const blobs = new Map(); // dir 이 없을 때 파일 내용
  const readBytes = (id) => (dir ? fs.readFileSync(path.join(dir, "files", id)) : blobs.get(id));
  const writeBytes = (id, buf) => (dir ? fs.writeFileSync(path.join(dir, "files", id), buf) : blobs.set(id, buf));
  const save = () => { if (stateFile) fs.writeFileSync(stateFile, JSON.stringify(db, function (k, v) { return this[k] instanceof Date ? { $d: this[k].getTime() } : v; })); };

  class FakeDate extends Date { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } }

  // ----- 시트 -----
  const enter = (v, format) => { // 사람이 칸에 입력한 것처럼 바뀌는 규칙 일부
    if (v instanceof Date) return new FakeDate(v.getTime());
    if (typeof v !== "string") return v ?? "";
    if (v.length > 50000) throw new Error("칸에 5만 자를 넘게 넣을 수 없음");
    if (v[0] === "'") return v.slice(1);
    if (format === "@") return v;
    if (/^[=+]/.test(v)) throw new Error("수식으로 읽히는 값이 들어옴: " + v.slice(0, 30));
    if (/^\d{1,15}$/.test(v)) return Number(v);
    if (/^\d{1,2}[-/]\d{1,2}$/.test(v)) return new FakeDate(2026, 0, 1);
    return v;
  };
  class Range {
    constructor(sh, r, c, h, w) { if (r < 1 || c < 1 || h < 1 || w < 1) throw new Error("범위가 잘못됨"); Object.assign(this, { sh, r, c, h, w }); }
    getValues() { return Array.from({ length: this.h }, (_, i) => Array.from({ length: this.w }, (_, j) => { const v = this.sh.d.rows[this.r - 1 + i]?.[this.c - 1 + j] ?? ""; return v instanceof Date ? new FakeDate(v.getTime()) : v; })); }
    getValue() { return this.getValues()[0][0]; }
    setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => { const y = this.r - 1 + i, x = this.c - 1 + j; while (this.sh.d.rows.length <= y) this.sh.d.rows.push([]); const line = this.sh.d.rows[y]; while (line.length <= x) line.push(""); line[x] = enter(v, this.sh.d.formats[x]); })); return this; }
    setValue(v) { return this.setValues([[v]]); }
    setFontWeight() { return this; }
    setNumberFormat(f) { for (let j = 0; j < this.w; j++) this.sh.d.formats[this.c - 1 + j] = f; return this; }
    setDataValidation(rule) { this.sh.d.rule = rule; return this; }
    getRow() { return this.r; } getColumn() { return this.c; } getNumRows() { return this.h; } getNumColumns() { return this.w; } getSheet() { return this.sh; }
  }
  class Sheet {
    constructor(name) { this.name = name; } get d() { return db.sheets[this.name]; }
    getName() { return this.name; }
    getLastRow() { return this.d.rows.length; }
    getLastColumn() { return Math.max(0, ...this.d.rows.map((r) => r.reduce((m, v, i) => (v !== "" && v != null ? i + 1 : m), 0))); }
    getMaxRows() { return 1000; } getMaxColumns() { return this.d.maxCols; }
    insertColumnsAfter(_, n) { this.d.maxCols += n; return this; }
    getRange(r, c, h = 1, w = 1) { if (c + w - 1 > this.d.maxCols) throw new Error("시트 칸 수를 넘음"); return new Range(this, r, c, h, w); }
    getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
    appendRow(v) { new Range(this, this.d.rows.length + 1, 1, 1, v.length).setValues([v]); return this; }
    deleteRow(i) { this.d.rows.splice(i - 1, 1); }
    setFrozenRows() {}
  }
  const book = {
    getId: () => "book", getSheetByName: (n) => (db.sheets[n] ? new Sheet(n) : null),
    insertSheet: (n) => { db.sheets[n] = { rows: [], formats: {}, maxCols: 26 }; return new Sheet(n); },
  };

  // ----- 드라이브 -----
  const newId = () => crypto.randomBytes(20).toString("base64url").padEnd(28, "x");
  const blobOf = (buf, mime, name) => ({ buf, mime, name, getBytes: () => Array.from(buf, (b) => (b > 127 ? b - 256 : b)), getContentType: () => mime, getDataAsString: () => buf.toString("utf8") });
  const iter = (list) => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
  class Node {
    constructor(id) { this.id = id; } get d() { return db.files[this.id]; }
    getId() { return this.id; } getName() { return this.d.name; } setName(n) { this.d.name = n; return this; }
    getDescription() { return this.d.desc || null; } setDescription(v) { this.d.desc = v; return this; }
    setTrashed(v) { this.d.trashed = v; return this; }
    getUrl() { return this.d.folder ? "https://drive.google.com/drive/folders/" + this.id : "https://drive.google.com/file/d/" + this.id + "/view"; }
  }
  const alive = (id) => { for (let f = db.files[id]; f; f = db.files[f.parent]) if (f.trashed) return false; return true; };
  const kids = (id, folder, name) => Object.keys(db.files).filter((k) => { const f = db.files[k]; return f.parent === id && !!f.folder === folder && !f.trashed && (name == null || f.name === name); });
  class File extends Node {
    getSize() { return this.d.size; } getMimeType() { return this.d.mime; }
    getBlob() { if (failNext === "blob") { failNext = null; throw new Error("일시 오류"); } return blobOf(readBytes(this.id), this.d.mime, this.d.name); }
    getThumbnail() { return /^image\//.test(this.d.mime) ? blobOf(readBytes(this.id), this.d.mime, this.d.name) : null; }
    makeCopy(name, folder) { return folder.createFile(blobOf(readBytes(this.id), this.d.mime, name)); }
  }
  class Folder extends Node {
    createFolder(name) { const id = newId(); db.files[id] = { name, parent: this.id, folder: true }; return new Folder(id); }
    createFile(a, content, mime) {
      const b = typeof a === "string" ? blobOf(Buffer.from(content), mime, a) : a, id = newId();
      db.files[id] = { name: b.name, parent: this.id, mime: b.mime, size: b.buf.length }; writeBytes(id, b.buf); return new File(id);
    }
    getFiles() { return iter(kids(this.id, false).map((k) => new File(k))); }
    getFilesByName(n) { return iter(kids(this.id, false, n).map((k) => new File(k))); }
    getFoldersByName(n) { return iter(kids(this.id, true, n).map((k) => new Folder(k))); }
  }
  db.files.root = db.files.root || { name: "내 드라이브", parent: null, folder: true };
  const rootFolder = new Folder("root");

  const props = {
    getProperty: (k) => db.props[k] ?? null, setProperty: (k, v) => { if (String(v).length > 9000) throw new Error("속성 9KB 초과"); db.props[k] = String(v); },
    deleteProperty: (k) => { delete db.props[k]; }, getProperties: () => ({ ...db.props }),
  };
  const scriptCache = {
    get: (k) => { const e = cache.get(k); if (!e || now() > e.exp) return null; return e.v; },
    put: (k, v, s) => { if (s > 21600) throw new Error("캐시는 6시간까지"); cache.set(k, { v: String(v), exp: now() + s * 1000 }); }, remove: (k) => cache.delete(k),
  };
  const triggers = [];
  const sandbox = {
    ScriptApp: { getProjectTriggers: () => triggers.map((n) => ({ getHandlerFunction: () => n })), newTrigger: (n) => { const t = { forSpreadsheet: () => t, onEdit: () => t, timeBased: () => t, everyDays: () => t, atHour: () => t, create: () => { triggers.push(n); return t; } }; return t; } },
    Date: FakeDate, Logger: { log }, console: { log, error: (e) => log("console.error", String(e && e.stack || e)) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, flush: () => {},
      newDataValidation: () => { const r = {}; const b = { requireValueInList: (l) => { r.list = l; return b; }, setAllowInvalid: (v) => { r.allow = v; return b; }, build: () => r }; return b; } },
    DriveApp: {
      getFolderById: (id) => { if (!db.files[id]?.folder) throw new Error("폴더 없음"); return new Folder(id); },
      getFoldersByName: (n) => iter(Object.keys(db.files).filter((k) => db.files[k].folder && db.files[k].name === n && alive(k)).map((k) => new Folder(k))),
      createFolder: (n) => rootFolder.createFolder(n),
    },
    PropertiesService: { getScriptProperties: () => props }, CacheService: { getScriptCache: () => scriptCache },
    LockService: { getScriptLock: () => ({ waitLock: () => { if (locked) throw new Error("잠금을 겹쳐 잡음"); locked = true; }, releaseLock: () => { locked = false; } }) },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (a, subject, body) => { if (quota <= 0) throw new Error("메일 한도"); quota -= 1; mails.push(typeof a === "string" ? { to: a, subject, body } : a); log("mail", mails[mails.length - 1].to, mails[mails.length - 1].subject); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@snapbrander.test" }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" }, getUuid: () => crypto.randomUUID(),
      computeDigest: (_, t) => Array.from(crypto.createHash("sha256").update(t, "utf8").digest(), (b) => (b > 127 ? b - 256 : b)),
      computeHmacSha256Signature: (t, k) => Array.from(crypto.createHmac("sha256", k).update(t, "utf8").digest(), (b) => (b > 127 ? b - 256 : b)),
      base64Decode: (s) => Array.from(Buffer.from(s, "base64"), (b) => (b > 127 ? b - 256 : b)), base64Encode: (a) => Buffer.from(a.map((b) => b & 255)).toString("base64"),
      newBlob: (bytes, mime, name) => blobOf(Buffer.from(bytes.map((b) => b & 255)), mime, name),
      formatDate: (d, _, f) => { const k = new Date(d.getTime() + 9 * 3600e3).toISOString(); return f.replace("yyyy", k.slice(0, 4)).replace("yy", k.slice(2, 4)).replace("MM", k.slice(5, 7)).replace("dd", k.slice(8, 10)).replace("HH", k.slice(11, 13)).replace("mm", k.slice(14, 16)); },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "apps-script", "Code.gs"), "utf8"), sandbox, { filename: "Code.gs" });
  const gas = {
    db, cache, mails, props, Folder, File, save, book,
    run: (fn, ...a) => { const out = vm.runInContext(fn, sandbox)(...a); save(); return out; },
    cfg: () => vm.runInContext("CFG", sandbox),
    post: (body) => { const out = JSON.parse(vm.runInContext("doPost", sandbox)({ postData: { contents: JSON.stringify(body) } }).s); if (locked) throw new Error("잠금이 안 풀림"); save(); return out; },
    get: () => JSON.parse(vm.runInContext("doGet", sandbox)().s),
    setQuota: (n) => { quota = n; }, failNext: (k) => { failNext = k; },
    code: (email) => { const m = [...mails].reverse().find((x) => x.to === email && /인증번호/.test(x.subject)); return m && m.subject.split(" ").pop(); },
    table: (name) => { const [h, ...rows] = db.sheets[name].rows; return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]))); },
    triggers,
    // 대표가 시트·드라이브에서 하는 일 (칸을 고치면 자동 실행도 부른다)
    owner: {
      set: (orderId, col, value) => { const rows = db.sheets.주문.rows, y = rows.findIndex((r) => r[rows[0].indexOf("주문번호")] === orderId), x = rows[0].indexOf(col), range = new Sheet("주문").getRange(y + 1, x + 1); range.setValue(value); vm.runInContext("onStatusChange", sandbox)({ range }); save(); },
      put: (orderId, folder, name, mime, buf) => {
        const id = gas.table("주문").find((r) => r.주문번호 === orderId)["폴더 링크"].split("/").pop(), f = new Folder(id), it = f.getFoldersByName(folder);
        const out = (it.hasNext() ? it.next() : f.createFolder(folder)).createFile(blobOf(buf, mime, name)).getId(); save(); return out;
      },
    },
  };
  return gas;
}
module.exports = { createGas };

// mock_server.py 가 한 줄에 요청 하나씩 보내면 한 줄로 답한다
if (require.main === module) {
  const gas = createGas({ dir: process.argv[2], log: (...a) => process.stderr.write(a.join(" ") + "\n") });
  if (process.env.NO_SETUP !== "1") gas.run("setup");
  require("readline").createInterface({ input: process.stdin }).on("line", (line) => {
    let out;
    try {
      const { kind, body } = JSON.parse(line);
      if (kind === "get") out = gas.get();
      else if (kind === "owner") { // {set:[주문번호, 칸, 값]} 또는 {put:[주문번호, 폴더, 이름, 형식, base64]} 또는 {table:"주문"}
        if (body.set) gas.owner.set(...body.set);
        if (body.put) gas.owner.put(...body.put.slice(0, 4), Buffer.from(body.put[4], "base64"));
        out = { ok: true, rows: body.table ? gas.table(body.table) : undefined };
      } else out = gas.post(body);
    } catch (e) { process.stderr.write(e.stack + "\n"); out = { ok: false, error: String(e.message) }; }
    process.stdout.write(JSON.stringify(out) + "\n");
  });
}
