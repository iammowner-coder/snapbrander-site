// 내 옷장을 계정에 맞춰 두기: 이 기기(IndexedDB)는 복사본이고 원본은 서버다.
//  - 이 기기에서 만들거나 고친 옷(synced 아님)은 올리고, 다른 기기에서 생긴 옷은 내려받는다
//  - 지운 옷은 서버가 '지운 번호'로 알려 준 것만 이 기기에서도 지운다 (서버 목록에 없다는 이유만으로는 지우지 않는다)
const SBCloset = (() => {
  const SIDES = ["front", "back", "detail", "detail2", "detail3", "detail4", "detail5"]; // 누끼 7컷
  const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
  const goneKey = () => "sb_closet_gone" + SBAuth.space(); // 아직 서버에 알리지 못한 지우기
  const goneRead = () => { try { return JSON.parse(localStorage.getItem(goneKey()) || "[]"); } catch { return []; } };
  const goneWrite = (list) => { try { localStorage.setItem(goneKey(), JSON.stringify(list)); } catch {} };
  const run = (db, mode, action) => new Promise((res, rej) => { const tx = db.transaction("closet", mode), r = action(tx.objectStore("closet")); tx.oncomplete = () => res(r && r.result); tx.onabort = () => rej(tx.error); });
  const base64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const mimeOf = (f) => f.type || (/\.heif$/i.test(f.name || "") ? "image/heif" : /\.heic$/i.test(f.name || "") ? "image/heic" : "image/jpeg");

  // 올리는 동안: 등록 직후에는 가운데 창(sheet), 다른 일을 하면 챗봇 버튼 위의 둥근 로고(올려 두면 현황). 창을 닫거나 옮기면 한 번 말린다
  let busy = false, waiting = false, failed = false, done = 0, total = 0, again = null, next = null, box = null, veil = null, timer = 0;
  const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
  const state = () => ({ busy: busy || waiting, done, total, failed });
  function el(cls, html) { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; d.hidden = true; document.body.appendChild(d); return d; }
  // 챗봇 버튼과 같은 자리 규칙: 챗봇이 위로 비켜 앉으면 같이 올라가고, 챗봇 창이 열리면 숨는다
  const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="${(0.22 + i * 0.071).toFixed(2)}" transform="rotate(${i * 30} 32 32)"/>`).join("")}</svg>`;
  let watched = null, peekTimer = 0;
  function place() {
    const bot = document.getElementById("sbBot");
    if (!box) return;
    if (bot && watched !== bot) { watched = bot; new MutationObserver(place).observe(bot, { attributes: true }); }
    const small = matchMedia("(max-width: 560px)").matches, base = parseFloat(bot?.style.bottom) || (small ? 14 : 20);
    box.style.bottom = `${bot ? base + 64 : base}px`;
    box.classList.toggle("away", bot?.dataset.open === "true");
  }
  function peek(ms) { clearTimeout(peekTimer); box.classList.add("open"); if (ms) peekTimer = setTimeout(() => box.classList.remove("open"), ms); }
  function paint() {
    removeEventListener("beforeunload", warn);
    if (busy || waiting) addEventListener("beforeunload", warn);
    if (!box) {
      const body = '<p class="up-title" role="status"></p><progress></progress><p class="up-note"></p><div class="up-btns"></div>';
      box = el("up-float", `<div class="up-pop">${body}</div><button type="button" class="up-orb"><i>${LOGO}</i></button>`);
      box.lastChild.onclick = () => (box.classList.contains("open") ? box.classList.remove("open") : peek(0));
      if (!document.getElementById("sbBot")) addEventListener("load", place, { once: true });
      veil = el("up-veil", `<div class="up-sheet" role="dialog" aria-modal="true" aria-label="옷장 업로드">${body}</div>`);
    }
    const sheet = next !== null, over = !busy && !waiting;
    const wasHidden = box.hidden;
    veil.hidden = !sheet;
    box.hidden = sheet || (over && !failed && !total);
    if (!box.hidden) {
      place();
      box.classList.toggle("over", over);
      box.classList.toggle("bad", failed);
      box.style.setProperty("--p", `${failed || !total ? (failed ? 100 : 0) : Math.round((done / total) * 100)}%`);
      box.lastChild.setAttribute("aria-label", total ? `옷장 업로드 현황 ${done}/${total}` : "옷장 업로드 현황");
      if (failed) peek(0); else if (wasHidden) peek(4000);
    }
    const root = sheet ? veil.firstChild : box.firstChild, [title, bar, note, btns] = root.children;
    title.textContent = failed ? "업로드를 다 마치지 못했어요" : over ? "내 옷장에 저장했어요" : total ? `옷장 업로드 진행 중 (${done}/${total})` : "옷장 업로드를 준비하고 있어요";
    bar.hidden = over; if (total) { bar.max = total; bar.value = done; } else bar.removeAttribute("value");
    note.textContent = failed ? "이 기기에는 남아 있어요. 다시 시도해 주세요." : over ? `${total}장을 올렸어요.` : "업로드가 끝날 때까지 웹사이트를 나가지 말아 주세요.";
    btns.textContent = "";
    const add = (label, cls, on) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = label; b.onclick = on; btns.appendChild(b); };
    if (failed) add("다시 시도", "btn", () => { failed = false; again?.(); });
    if (sheet) {
      add(over && !failed ? "다음 단계 진행하기" : "업로드 기다리면서 다음 단계 진행하기", "btn", () => { const go = next; next = null; paint(); go(); });
      add("닫기", "up-link", () => { next = null; paint(); });
    }
    dispatchEvent(new CustomEvent("sb-closet", { detail: state() }));
  }
  function hideLater() { clearTimeout(timer); timer = setTimeout(() => { if (!busy && !waiting && !failed) { total = 0; paint(); } }, 4000); }
  function begin(n) { if (!n) return; clearTimeout(timer); busy = true; failed = false; done = 0; total = n; paint(); }
  function end(bad) { if (!busy) return; busy = false; failed = bad; paint(); if (!bad) hideLater(); }

  const sig = (f) => `${f.size}:${f.lastModified || 0}`;
  const marks = (files) => Object.fromEntries(SIDES.filter((s) => files[s]).map((s) => [s, sig(files[s])]));
  const todo = (it) => SIDES.filter((s) => it.files[s] && it.up?.[s] !== sig(it.files[s]));

  async function push(db, it) {
    const sides = SIDES.filter((s) => it.files[s]), mod = it.mod || it.at || Date.now();
    for (const side of todo(it)) { // 바뀌지 않은 사진은 다시 올리지 않고, 끊기면 남은 것부터
      await TB_API.post({ action: "closet_photo", id: it.id, side, mime: mimeOf(it.files[side]), data: await base64(it.files[side]) });
      const cur = await run(db, "readonly", (s) => s.get(it.id));
      if (cur) await run(db, "readwrite", (s) => s.put({ ...cur, up: { ...cur.up, [side]: sig(it.files[side]) } }));
      done++; paint();
    }
    await TB_API.post({ action: "closet_save", item: { id: it.id, name: it.name, kind: it.kind, color: it.color, season: it.season, sent: !!it.sent, at: it.at, mod, sides } });
    const now = await run(db, "readonly", (s) => s.get(it.id));
    if (now && (now.mod || now.at) <= mod) await run(db, "readwrite", (s) => s.put({ ...now, mod, synced: true })); // 올리는 사이에 고쳤으면 다음에 다시
  }
  async function pull(db, remote, local) {
    const files = Object.fromEntries(SIDES.map((s) => [s, null]));
    for (const side of remote.sides) {
      const r = await TB_API.post({ action: "closet_file", id: remote.id, side });
      const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
      files[side] = new File([bytes], `${side}.${EXT[r.mime] || "jpg"}`, { type: r.mime });
    }
    const { sides, ...meta } = remote;
    await run(db, "readwrite", (s) => s.put({ use: false, ...local, ...meta, files, up: marks(files), synced: true }));
  }
  async function once(db) {
    let changed = false, error = null;
    const one = async (work) => { try { await work(); } catch (e) { error = e; } }; // 한 벌이 실패해도 나머지는 계속
    const forget = (id) => goneWrite(goneRead().filter((x) => x !== id));
    for (const id of goneRead()) await one(async () => {
      try { await TB_API.post({ action: "closet_delete", id }); } catch (e) { if (e.code === "bad") forget(id); throw e; }
      forget(id);
    });
    const { items, gone } = await TB_API.post({ action: "closet" });
    const local = new Map((await run(db, "readonly", (s) => s.getAll())).map((it) => [it.id, it]));
    for (const id of gone) if (local.has(id)) { await run(db, "readwrite", (s) => s.delete(id)); local.delete(id); changed = true; }
    const deleting = goneRead();
    for (const r of items) {
      const l = local.get(r.id);
      if (!deleting.includes(r.id) && (!l || (l.synced && r.mod > (l.mod || l.at || 0)))) await one(async () => { await pull(db, r, l); changed = true; });
    }
    const pending = (await run(db, "readonly", (s) => s.getAll())).filter((it) => !it.synced);
    begin(pending.reduce((n, it) => n + todo(it).length, 0));
    for (const it of pending) await one(() => push(db, it));
    end(!!error);
    if (error) throw error;
    return changed;
  }
  let chain = Promise.resolve();
  const on = () => !!(window.SBAuth && SBAuth.get() && window.TB_API && TB_API.url && !TB_API.test);
  const api = {
    on, state, marks,
    // 등록 직후: 진행 창을 띄운다. go 는 '다음 단계' 버튼이 할 일
    sheet(go) { if (!on()) return; next = go; waiting = true; failed = false; done = total = 0; paint(); },
    // 한 번에 하나씩. 바뀐 것이 있으면 true
    sync(db) {
      if (!db || !on()) return Promise.resolve(false);
      again = () => api.sync(db).catch(() => {});
      const job = chain.then(() => once(db));
      const settle = (bad) => () => { if (waiting) { waiting = false; if (bad) failed = true; paint(); if (!bad) hideLater(); } };
      chain = job.then(settle(false), settle(true));
      return job;
    },
    remove(id) { if (window.SBAuth && SBAuth.get()) goneWrite([...new Set([...goneRead(), id])]); },
  };
  return api;
})();
