// 마이페이지 · 진행 중인 신청: 신청 화면에서 하던 내용(이 기기에 저장된 것)을 보여 주고 이어서 하게 한다
(() => {
  const NAME = { nukki: "누끼컷", concept: "컨셉샷", video: "컨셉 영상" }, UNIT = { nukki: "벌", concept: "컷", video: "편" };
  const key = (k) => "sb_" + k + (window.SBAuth?.space() || "");
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(key(k)) || "null") ?? d; } catch { return d; } };
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const when = (t) => { const d = new Date(t), n = new Date(); const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; return d.toDateString() === n.toDateString() ? `오늘 ${hm}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}`; };
  const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function openDb() {
    return new Promise((res) => { try { const r = indexedDB.open("tobebrander-drafts" + (window.SBAuth?.space() || ""), 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("garments")) d.createObjectStore("garments", { keyPath: "id" }); if (!d.objectStoreNames.contains("closet")) d.createObjectStore("closet", { keyPath: "id" }); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
  }
  const all = (db) => new Promise((res) => { if (!db) return res([]); const q = db.transaction("garments").objectStore("garments").getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
  const del = (db, ids) => new Promise((res) => { if (!db || !ids.length) return res(); const tx = db.transaction("garments", "readwrite"); ids.forEach((id) => tx.objectStore("garments").delete(id)); tx.oncomplete = res; tx.onerror = res; });
  async function collect() {
    const db = await openDb(), rows = await all(db), pr = read("pr", {}), out = [];
    const cur = rows.filter((g) => !g.arch);
    if (cur.length) { const qty = Math.max(pr?.nukki?.pkg || cur.length, cur.length); out.push({ id: "cur", p: "nukki", label: `누끼컷 · ${qty}벌${[1, 5, 10].includes(qty) ? " 패키지" : ""}`, total: qty, filled: cur.length, names: cur.map((g, i) => g.title?.trim() || `의류 ${String.fromCharCode(65 + i)}`), at: Math.max(...cur.map((g) => Number(String(g.id).split("-")[0]) || 0)), ids: cur.map((g) => g.id) }); }
    for (const p of ["concept", "video"]) {
      const d = pr?.[p]; if (!d?.items?.some((it) => it.wear?.length || it.memo?.trim())) continue;
      out.push({ id: "cur", p, label: `${NAME[p]} · ${d.pkg}${UNIT[p]} 패키지`, total: d.items.length, filled: d.items.filter((it) => it.wear?.length).length, names: [], at: null });
    }
    for (const e of read("saved", [])) out.push({ ...e, saved: true, ids: rows.filter((g) => g.arch === e.id).map((g) => g.id) });
    return { db, list: out };
  }
  function card(d) {
    const slot = d.p === "nukki" ? "칸" : UNIT[d.p];
    const bars = Array.from({ length: Math.min(d.total, 20) }, (_, i) => `<span style="flex:1;height:4px;background:${i < d.filled ? "#2B2BFF" : "#E4E4E7"}"></span>`).join("");
    return `<div class="dr-card" data-p="${d.p}" data-id="${esc(d.id)}">
      <div class="dr-top"><span class="dr-on"><i></i>${d.saved ? "보관 중" : "작성 중"}</span>${d.at ? `<span class="dr-at">${when(d.at)} 저장</span>` : ""}</div>
      <p class="dr-t">${esc(d.label)}</p><p class="dr-s">${d.total}${slot} 중 ${d.filled}${slot} 채움${d.names?.length ? ` · ${esc(d.names.slice(0, 3).join(", "))}${d.names.length > 3 ? " 외" : ""}` : ""}</p>
      <div class="dr-bars">${bars}</div>
      <div class="dr-btns"><a class="dr-go" href="../upload/?p=${d.p}&resume=${encodeURIComponent(d.id)}">이어서 하기 ${CHEV}</a><button type="button" class="dr-del" data-del>삭제</button></div></div>`;
  }
  async function render() {
    const { db, list } = await collect();
    document.querySelectorAll("[data-drafts]").forEach((box) => {
      box.hidden = !list.length;
      box.innerHTML = list.length ? `<div class="dr-head"><h2>진행 중인 신청 <b>${list.length}</b></h2><span>이 기기에 저장된 신청이에요</span></div><div class="dr-list">${list.map(card).join("")}</div>` : "";
      box.onclick = async (e) => {
        const b = e.target.closest("[data-del]"); if (!b) return;
        const c = b.closest(".dr-card"), d = list.find((x) => x.id === c.dataset.id && x.p === c.dataset.p); if (!d) return;
        if (!confirm(`${d.label} 신청을 지울까요? 담아 둔 옷과 사진도 함께 지워져요.`)) return;
        await del(db, d.ids || []);
        if (d.saved) localStorage.setItem(key("saved"), JSON.stringify(read("saved", []).filter((x) => x.id !== d.id)));
        else if (d.p !== "nukki") { const pr = read("pr", {}); pr[d.p] = { pkg: pr[d.p]?.pkg || 1, items: [], chosen: false }; localStorage.setItem(key("pr"), JSON.stringify(pr)); }
        else { const pr = read("pr", {}); if (pr.nukki) pr.nukki.chosen = false; localStorage.setItem(key("pr"), JSON.stringify(pr)); }
        render();
      };
    });
    if (location.hash === "#drafts") document.querySelector("[data-drafts]:not([hidden])")?.scrollIntoView({ block: "start" });
  }
  render();
})();
