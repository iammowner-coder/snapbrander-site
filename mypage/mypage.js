// 마이페이지: 로그인한 계정의 실제 신청만 보여 준다. 예시 데이터는 넣지 않는다
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const me = window.SBAuth && SBAuth.get();
  if (!me) return;
  const STEPS = ["접수", "입금 확인", "제작", "검수", "전달"];
  const STEP = { pay_wait: 0, paid: 1, producing: 2, review: 3, delivered: 4, rev_requested: 4, revising: 4, revised: 4 };
  const DONE = ["delivered", "revised"];
  const empty = (msg) => `<p class="mp-empty">${msg}</p>`;
  const title = (o) => [o.product, o.category.startsWith("내 옷장") ? "" : o.category].filter(Boolean).join(" · ");

  function profile(u) {
    $("mpBrand").textContent = u.brand || u.email;
    $("mpMail").textContent = u.email;
    $("mpInfo").innerHTML = `<dl class="mp-info">${[["브랜드", u.brand], ["담당자", u.name], ["이메일", u.email], ["연락처", u.phone], ["가입일", u.joined]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || "-")}</dd>`).join("")}</dl>
      <p class="mp-empty">정보를 바꾸려면 wavelander@naver.com으로 알려 주세요.</p>`;
  }
  const card = (o) => `<article class="mp-card"><b>${esc(title(o))}</b><small>${esc(o.orderId)} · ${esc(o.date)} 신청 · ${esc(o.label)}${o.pay ? ` · ${esc(o.pay.method)} ${esc(o.pay.status)}` : ""}</small>
    <ol class="mp-steps">${STEPS.map((s, i) => `<li class="${i <= (STEP[o.status] ?? 0) ? "on" : ""}">${s}</li>`).join("")}</ol>
    ${o.history.length ? `<ul class="mp-log">${o.history.slice().reverse().map((h) => `<li>${esc(h.at)} · ${esc(h.label)}</li>`).join("")}</ul>` : ""}</article>`;

  function orders({ orders: list, inquiries }) {
    const live = list.filter((o) => !DONE.includes(o.status) && o.status !== "canceled");
    const done = list.filter((o) => DONE.includes(o.status));
    $("mpHello").textContent = live.length ? `${me.brand || "내 브랜드"}님, 진행 중인 작업이 ${live.length}건 있어요` : `${me.brand || "내 브랜드"}님, 안녕하세요`;
    $("mpNow").innerHTML = live.length ? live.map(card).join("") : empty("진행 중인 작업이 없어요.");
    $("mpDone").innerHTML = done.length ? done.map((o) => `<article class="mp-card"><b>${esc(title(o))}</b><small>${esc(o.orderId)} · ${esc(o.delivered)} 전달 · 1년 보관</small>
      ${o.links.length ? o.links.map((u, i) => `<p style="margin:12px 0 0"><a class="dr-go" href="${esc(u)}" target="_blank" rel="noopener">결과물 열기${o.links.length > 1 ? " " + (i + 1) : ""}</a></p>`).join("") : `<small>결과물 링크를 준비하고 있어요. 문의: wavelander@naver.com</small>`}</article>`).join("") : empty("아직 받은 결과물이 없어요.");
    const rows = [...list.map((o) => [o.date, title(o), o.orderId, o.label]), ...inquiries.map((q) => [q.date, q.product, "-", "문의 접수"])].sort((a, b) => (a[0] < b[0] ? 1 : -1));
    $("mpRecords").innerHTML = rows.length ? `<div class="mp-wrap"><table class="mp-table"><thead><tr><th>접수일</th><th>상품</th><th>신청 번호</th><th>상태</th></tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : empty("아직 신청 내역이 없어요.");
  }

  function closet() { // 이 기기의 복사본을 먼저 보여 주고 계정과 맞춘다
    const note = `<p class="mp-empty">내 옷장은 내 계정에 저장돼요. <a href="../upload/?start=own">누끼 등록하기</a></p>`;
    let db = null, synced = false;
    const show = (rows) => {
      $("mpCloset").innerHTML = (rows.length ? `<div class="mp-closet">${rows.map((c) => `<figure>${c.files?.front ? `<img src="${URL.createObjectURL(c.files.front)}" alt="">` : ""}<figcaption><b>${esc(c.name)}</b><br>${esc([c.kind, c.color, c.season].filter(Boolean).join(" · "))}</figcaption></figure>`).join("")}</div>` : "") + note;
    };
    try {
      const r = indexedDB.open("tobebrander-drafts" + SBAuth.space(), 2);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("garments")) d.createObjectStore("garments", { keyPath: "id" }); if (!d.objectStoreNames.contains("closet")) d.createObjectStore("closet", { keyPath: "id" }); };
      const list = () => { const q = db.transaction("closet").objectStore("closet").getAll(); q.onsuccess = () => show((q.result || []).sort((a, b) => a.at - b.at)); q.onerror = () => show([]); };
      r.onsuccess = () => {
        db = r.result; list();
        if (synced) return; synced = true;
        SBCloset.sync(db).then((changed) => { if (changed) list(); }).catch(() => { $("mpCloset").insertAdjacentHTML("beforeend", `<p class="mp-empty">옷장을 계정과 맞추지 못했어요. 새로고침해 주세요.</p>`); });
      };
      r.onerror = () => show([]);
    } catch { show([]); }
  }

  profile(me);
  closet();
  const fail = (err) => {
    $("mpMsg").textContent = `신청 내역을 불러오지 못했어요. ${err.message} 새로고침해 주세요.`; $("mpMsg").hidden = false;
    ["mpNow", "mpDone", "mpRecords"].forEach((id) => { $(id).innerHTML = empty("불러오지 못했어요."); }); // '신청 없음'으로 보이지 않게
  };
  TB_API.post({ action: "me" }).then((r) => profile(r.me)).catch(() => {});
  TB_API.post({ action: "orders", test: TB_API.test }).then(orders).catch(fail);
})();
