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

  // 올리는 동안 화면 위에 장수를 보여 주고, 창을 닫거나 옮기면 한 번 말린다
  let busy = false, done = 0, total = 0, box = null, timer = 0;
  const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
  function show(title, text, retry) {
    clearTimeout(timer);
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;top:76px;transform:translateX(-50%);z-index:10000;box-sizing:border-box;width:min(360px,calc(100vw - 32px));padding:12px 16px;background:#0B0B0C;color:#fff;font-size:13px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.18)";
      box.innerHTML = '<b></b><div></div><progress style="display:block;width:100%;height:4px;margin-top:8px"></progress><button type="button" style="margin-top:8px;padding:6px 12px;border:1px solid #fff;background:none;color:#fff;font:inherit;cursor:pointer">다시 시도</button>';
      document.body.appendChild(box);
    }
    const [b, d, bar, btn] = box.children;
    b.textContent = title; d.textContent = text;
    bar.hidden = !busy; bar.style.display = busy ? "block" : "none"; bar.max = total || 1; bar.value = done;
    btn.hidden = !retry; btn.onclick = retry || null;
    box.hidden = false;
  }
  const progress = () => show(`내 옷장에 저장 중 ${done} / ${total}장`, "끝날 때까지 이 창을 닫거나 옮기지 마세요. 몇 분 걸릴 수 있어요.");
  function begin(n) { if (!n) return; busy = true; done = 0; total = n; addEventListener("beforeunload", warn); progress(); }
  function end(failed, retry) {
    if (!busy) return;
    busy = false; removeEventListener("beforeunload", warn);
    if (failed) return show("저장을 다 마치지 못했어요", "이 기기에는 남아 있어요. 다시 시도해 주세요.", retry);
    show("내 옷장에 저장했어요", `${total}장을 올렸어요.`);
    timer = setTimeout(() => { box.hidden = true; }, 4000);
  }

  async function push(db, it) {
    const sides = SIDES.filter((s) => it.files[s]), mod = it.mod || it.at || Date.now();
    for (const side of sides) {
      await TB_API.post({ action: "closet_photo", id: it.id, side, mime: mimeOf(it.files[side]), data: await base64(it.files[side]) });
      done++; progress();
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
    await run(db, "readwrite", (s) => s.put({ use: false, ...local, ...meta, files, synced: true }));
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
    const waiting = [...local.values()].filter((it) => !it.synced);
    begin(waiting.reduce((n, it) => n + SIDES.filter((s) => it.files[s]).length, 0));
    for (const it of waiting) await one(() => push(db, it));
    end(!!error, () => { box.hidden = true; api.sync(db).catch(() => {}); });
    if (error) throw error;
    return changed;
  }
  let chain = Promise.resolve();
  const on = () => !!(window.SBAuth && SBAuth.get() && window.TB_API && TB_API.url && !TB_API.test);
  const api = {
    on,
    // 한 번에 하나씩. 바뀐 것이 있으면 true
    sync(db) {
      if (!db || !on()) return Promise.resolve(false);
      const next = chain.then(() => once(db));
      chain = next.catch(() => {});
      return next;
    },
    remove(id) { if (window.SBAuth && SBAuth.get()) goneWrite([...new Set([...goneRead(), id])]); },
  };
  return api;
})();
