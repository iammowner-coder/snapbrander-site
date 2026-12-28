// 마이페이지 · 신청 내역: 로그인한 계정 메일로 신청한 건의 진행 상태를 가져온다 (예전 '내 신청 보기'를 여기로 합쳤다)
(() => {
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const boxes = [...document.querySelectorAll("[data-orders]")];
  const me = window.SBAuth && SBAuth.get();
  const head = (n) => `<div class="dr-head"><h2>신청 내역${n ? ` <b>${n}</b>` : ""}</h2><span>${me?.email ? esc(me.email) + " 기준" : ""}</span></div>`;
  const paint = (html) => boxes.forEach((b) => { b.hidden = false; b.innerHTML = html; });
  const empty = (msg) => paint(`${head(0)}<div class="od-empty"><p>${msg}</p><a class="dr-go" href="../upload/">신청 시작하기</a></div>`);
  if (!me) return;
  if (!me.email) return empty("신청할 때 적은 메일로 로그인하면 신청 내역이 여기에 모여요.");
  if (!window.TB_API) return empty("신청 내역을 불러오지 못했어요.");
  paint(`${head(0)}<p class="od-load">신청 내역을 확인하고 있어요…</p>`);
  TB_API.post({ action: "lookup", q: me.email }).then(({ orders }) => {
    if (!orders?.length) return empty("아직 신청 내역이 없어요.");
    paint(`${head(orders.length)}<ul class="od-list">${orders.map((o) => `<li><span class="od-st">${esc(o.status || "접수")}</span><span class="od-t">${esc([o.product, o.category].filter(Boolean).join(" · "))}</span><span class="od-m">${esc(o.date)} 신청 · ${esc(o.orderId)}</span></li>`).join("")}</ul>`);
  }).catch(() => empty("신청 내역을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."));
})();
