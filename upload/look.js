// 신청 시작점 · 내 옷장 · 컷별 조합
// upload.js 보다 먼저 읽히고, 함수 안에서만 upload.js 의 값(LIST, $, esc, won, go …)을 쓴다
//  - 시작점: 누끼컷도 필요해요(패키지 / 누끼컷만) · 누끼컷은 이미 있어요(내 옷장)
//  - 내 옷장: 브랜드가 이미 가진 누끼를 옷 한 벌씩 등록 (계정에 저장, closet-sync.js)
//  - 컷별 조합: 컨셉샷 컷마다, 숏폼 편마다 입힐 옷(맡긴 옷 + 내 옷장)과 요청을 적는다

const LK_KINDS = ["상의", "하의", "아우터", "원피스", "기타"];
// 누끼 7컷(앞·뒤·디테일 5). 첫 디테일의 이름 "detail" 은 예전에 저장한 옷과 맞추려고 그대로 둔다
const LK_SIDES = [["front", "정면", true], ["back", "뒷면", false], ...["detail", "detail2", "detail3", "detail4", "detail5"].map((s, i) => [s, `디테일 ${i + 1}`, false])];
const LK_BASE = { concept: 5, video: 1 }; // 옷(패키지) 한 벌 또는 내 옷장 신청 한 건의 기본 수
const LK_ICON = {
  plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chk: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  arrow: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  pen: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
};

let lkStart = { mode: "make", pkg: "full" }; // mode: make(누끼컷도 필요해요) | own(누끼컷은 이미 있어요)
let lkPlan = { concept: [], video: [] }; // 줄: { wear: ["g:<id>" | "c:<id>"] | undefined, memo }
let lkCloset = [], lkUrls = {}; // 내 옷장 옷, 미리보기 주소
let lkOpen = null; // 열린 옷 고르기 { type, k }
let lkReg = null; // 등록 중인 옷

// ---------- 저장 ----------
const lkKey = (k) => "sb_" + k + (TEST ? "_test" : "") + (window.SBAuth?.space() || "");
function lkLoad() {
  try { lkStart = { ...lkStart, ...JSON.parse(localStorage.getItem(lkKey("start")) || "{}") }; } catch {}
  try { const p = JSON.parse(localStorage.getItem(lkKey("plan")) || "null"); if (p?.concept && p?.video) lkPlan = p; } catch {}
  if (!["make", "own"].includes(lkStart.mode)) lkStart.mode = "make";
  if (!["full", "nukki"].includes(lkStart.pkg)) lkStart.pkg = "full";
}
function lkSave() {
  try { localStorage.setItem(lkKey("start"), JSON.stringify(lkStart)); localStorage.setItem(lkKey("plan"), JSON.stringify(lkPlan)); } catch {}
}
async function lkLoadCloset() {
  if (!db) return;
  try {
    const rows = await Drafts.run(db, "readonly", (store) => store.getAll(), "closet");
    lkCloset = rows.sort((a, b) => a.at - b.at);
    lkCloset.forEach(lkMakeUrls);
  } catch { lkCloset = []; }
}
function lkMakeUrls(it) {
  lkUrls[it.id] = {};
  for (const [side] of LK_SIDES) if (it.files[side]) lkUrls[it.id][side] = URL.createObjectURL(it.files[side]);
}
// 계정의 옷장과 맞추고, 바뀐 것이 있으면 지금 보는 화면을 다시 그린다
async function lkAccountSync() {
  try {
    if (!(await SBCloset.sync(db))) return;
    Object.values(lkUrls).forEach((u) => Object.values(u).forEach((v) => URL.revokeObjectURL(v))); lkUrls = {};
    await lkLoadCloset();
    if (screen === 7) prRenderHub(); else if (screen === 8) prRender(); else if (screen === 1) renderList();
  } catch (e) { console.warn("내 옷장 저장 실패", e); }
}
function lkPut(it) { return db ? Drafts.run(db, "readwrite", (store) => store.put(it), "closet").catch(() => {}) : Promise.resolve(); }
function lkDel(id) { return db ? Drafts.run(db, "readwrite", (store) => store.delete(id), "closet").catch(() => {}) : Promise.resolve(); }

// ---------- 시작점 ----------
const lkNeedsPlan = () => lkStart.mode === "own" || lkStart.pkg === "full";
function lkApplyPkg() { // 맡긴 옷의 상품을 시작점에서 고른 것으로 맞춘다
  if (lkStart.mode !== "make") return;
  LIST.forEach((g) => { if (g.pkg !== lkStart.pkg) { g.pkg = lkStart.pkg; persist(g); } });
}
function lkRenderStart() {
  const make = lkStart.mode === "make", own = !make;
  const sub = (key, title, desc, rec) => {
    const on = lkStart.pkg === key;
    return `<button type="button" class="sp-opt${on ? " on" : ""}" data-pkg="${key}" role="radio" aria-checked="${on}">
      <span class="sp-dot" aria-hidden="true"></span><span class="sp-tx"><b>${title}${rec ? ' <em>추천</em>' : ""}</b><small>${desc}</small></span>
      <span class="sp-price">${won(PRODUCTS[key].price)}<small>옷 1벌</small></span></button>`;
  };
  $("#startPick").innerHTML = `
    <div class="sp-card${make ? " on" : ""}">
      <button type="button" class="sp-head" data-start="make" role="radio" aria-checked="${make}"><span class="sp-dot" aria-hidden="true"></span>
        <span class="sp-tx"><b>누끼컷도 필요해요</b><small>처음 맡기는 옷이에요</small></span><span class="sp-tag">패키지 할인</span></button>
      ${make ? `<div class="sp-sub" role="radiogroup" aria-label="상품">${sub("full", "패키지", "누끼 7장 + 컨셉샷 5컷 + 숏폼 1편", true)}${sub("nukki", "누끼컷만", "누끼 7장", false)}
        <p class="sp-hint">${LK_ICON.plus}내 옷장에 있는 누끼도 컷별 조합에서 함께 섞어 쓸 수 있어요</p></div>` : ""}
    </div>
    <div class="sp-card${own ? " on" : ""}">
      <button type="button" class="sp-head" data-start="own" role="radio" aria-checked="${own}"><span class="sp-dot" aria-hidden="true"></span>
        <span class="sp-tx"><b>누끼컷은 이미 있어요</b><small>컨셉샷·숏폼만 신청해요</small></span></button>
      ${own ? `<div class="sp-sub sp-own"><p>단품으로 신청해요. 금액은 누끼를 확인한 뒤 안내해요.<br>패키지 할인은 누끼컷을 함께 맡길 때 적용돼요.</p>
        <p class="sp-blue">아래 내 옷장에 누끼를 등록해요 · 다른 곳에서 만든 누끼도 괜찮아요</p></div>` : ""}
    </div>`;
  $("#makeBox").hidden = own;
  $("#closetBox").hidden = make;
  if (own) lkRenderCloset();
}
function lkStartClick(e) {
  const m = e.target.closest("[data-start]"), p = e.target.closest("[data-pkg]");
  if (m && m.dataset.start !== lkStart.mode) { lkStart.mode = m.dataset.start; lkOpen = null; }
  else if (p) lkStart.pkg = p.dataset.pkg;
  else return;
  lkSave(); lkApplyPkg(); renderList();
  $(`#startPick [data-${m ? "start" : "pkg"}="${(m || p).dataset[m ? "start" : "pkg"]}"]`)?.focus({ preventScroll: true });
}

// ---------- 내 옷장 ----------
const lkUsable = () => lkCloset.filter((it) => it.use);
function lkClosetCard(it) {
  const u = lkUrls[it.id] || {}, meta = [it.kind, it.color, it.season].filter(Boolean).join(" · ");
  const n = LK_SIDES.filter(([s]) => it.files[s]).length;
  return `<article class="cl-card${it.use ? " on" : ""}" data-cl="${it.id}">
    <button type="button" class="cl-pick" data-cl-use aria-pressed="${!!it.use}" aria-label="${esc(it.name)} 이번 신청에 쓰기">
      <span class="cl-img" style="background-image:url('${u.front || ""}')"><span class="cl-n mono">${n}장</span><span class="cl-chk" aria-hidden="true">${LK_ICON.chk}</span>
      ${it.sent ? '<span class="cl-state">확인 중 · 보낸 누끼</span>' : ""}</span>
      <span class="cl-tx"><b>${esc(it.name)}</b><small>${esc(meta)}</small><em>직접 등록</em></span></button>
    <div class="cl-acts"><button type="button" data-cl-edit>수정</button><button type="button" data-cl-del aria-label="${esc(it.name)} 지우기">${LK_ICON.x}</button></div>
  </article>`;
}
function lkRenderCloset() {
  const steps = ["누끼 올리기", "옷 정보 적기", "스냅브랜더 확인"].map((t, i) => `<span><i class="mono">${i + 1}</i>${t}</span>`).join('<span class="cl-dash" aria-hidden="true"></span>');
  const used = lkUsable().length;
  $("#closetBox").innerHTML = `
    <div class="cl-top"><h2>내 옷장 <span class="mono">${lkCloset.length}</span></h2></div>
    <div class="cl-banner"><div><p class="cl-bt">이미 가지고 있는 누끼컷이 있나요?</p><p class="cl-bd">다른 곳에서 만든 누끼도 내 옷장에 올려 두면 컨셉샷·숏폼에 바로 입힐 수 있어요.</p><div class="cl-steps">${steps}</div></div>
      <button type="button" class="btn cl-bannerbtn" data-reg-open>누끼 등록하기 ${LK_ICON.arrow}</button></div>
    ${lkCloset.length ? `<p class="cl-note">이번 신청에 쓸 옷을 눌러 골라 주세요 · <b>${used}벌</b> 골랐어요</p><div class="cl-grid">${lkCloset.map(lkClosetCard).join("")}</div>`
      : '<p class="cl-empty">아직 등록한 누끼가 없어요. 옷 한 벌씩, 정면 누끼 한 장만 있어도 등록할 수 있어요.</p>'}
    <p class="cl-local">내 옷장은 내 계정에 저장돼서 다른 기기에서도 보여요.</p>`;
}
async function lkClosetClick(e) {
  if (e.target.closest("[data-reg-open]")) { lkRegOpen(); return; }
  const card = e.target.closest("[data-cl]"); if (!card) return;
  const it = lkCloset.find((x) => x.id === card.dataset.cl); if (!it) return;
  if (e.target.closest("[data-cl-use]")) { it.use = !it.use; if (!it.use) lkPlanDrop("c:" + it.id); await lkPut(it); renderList(); $(`[data-cl="${it.id}"] [data-cl-use]`)?.focus({ preventScroll: true }); }
  else if (e.target.closest("[data-cl-edit]")) lkRegOpen(it);
  else if (e.target.closest("[data-cl-del]")) {
    if (!confirm(`"${it.name}" 누끼를 내 옷장에서 지울까요?`)) return;
    lkCloset = lkCloset.filter((x) => x !== it);
    Object.values(lkUrls[it.id] || {}).forEach((u) => URL.revokeObjectURL(u)); delete lkUrls[it.id];
    lkPlanDrop("c:" + it.id);
    SBCloset.remove(it.id); await lkDel(it.id); renderList(); lkAccountSync();
  }
}

// ---------- 누끼 등록 (PC 팝업 · 휴대폰 아래 시트) ----------
let lkRegCtx = null; // 컷 고르기에서 열었으면 { type, k } → 등록한 옷을 그 컷에 바로 담는다
let lkRegSide = null, lkRegFocus = null;
function lkRegOpen(it = null, ctx = null) {
  lkRegCtx = ctx; lkRegFocus = document.activeElement;
  lkReg = it ? { ...it, files: { ...it.files }, urls: { ...(lkUrls[it.id] || {}) }, edit: true }
    : { id: "cl-" + Date.now().toString(36) + "-" + crypto.getRandomValues(new Uint32Array(1))[0].toString(36), name: "", kind: "", color: "", season: "", files: {}, urls: {}, use: true, sent: false, at: Date.now() };
  $("#reg").hidden = false; document.body.classList.add("reg-on");
  lkRegRender();
  $("#regName").focus({ preventScroll: true });
}
function lkRegClose() {
  if (lkReg && !lkReg.edit) Object.values(lkReg.urls).forEach((u) => URL.revokeObjectURL(u));
  lkReg = null; $("#reg").hidden = true; document.body.classList.remove("reg-on");
  lkRegFocus?.focus?.({ preventScroll: true });
}
function lkRegStep() { return !lkReg.files.front ? 0 : !(lkReg.name.trim() && lkReg.kind) ? 1 : 2; }
function lkRegRender() {
  const r = lkReg, cur = lkRegStep();
  const steps = ["누끼 올리기", "옷 정보", "확인 요청"].map((t, i) => `<li class="${i < cur ? "done" : i === cur ? "on" : ""}">${t}</li>`).join("");
  const slots = LK_SIDES.map(([side, label, req]) => {
    const url = r.urls[side];
    return `<div class="rg-slot"><button type="button" class="rg-shot${url ? " has" : ""}" data-rg-side="${side}" aria-label="${label} 누끼 ${url ? "바꾸기" : "올리기"}" ${url ? `style="background-image:url('${url}')"` : ""}>
      ${url ? `<span class="rg-ok" aria-hidden="true">${LK_ICON.chk}</span>` : `${LK_ICON.plus}<small>올리기</small>`}</button>
      <p>${label} <span class="${req ? "req" : ""}">${req ? "필수" : "선택"}</span>${url && !req ? ` <button type="button" class="rg-rm" data-rg-rm="${side}">빼기</button>` : ""}</p></div>`;
  }).join("");
  $("#regBody").innerHTML = `
    <ol class="rg-steps">${steps}</ol>
    <div class="rg-slots">${slots}</div>
    <p class="rg-guide">배경을 지운 PNG나 흰 배경 사진이면 돼요. 다른 곳에서 만든 누끼도 괜찮아요.<br>신청하면 스냅브랜더가 확인하고, 쓰기 어려우면 알려 드려요.</p>
    <label class="rg-f"><span>옷 이름 <i>필수</i></span><input id="regName" maxlength="30" value="${esc(r.name)}" placeholder="예: 패딩 조끼" autocomplete="off"></label>
    <div class="rg-f"><span>종류 <i>필수</i></span><div class="rg-kinds" role="radiogroup" aria-label="옷 종류">${LK_KINDS.map((k) => `<button type="button" role="radio" aria-checked="${r.kind === k}" class="${r.kind === k ? "on" : ""}" data-rg-kind="${k}">${k}</button>`).join("")}</div></div>
    <div class="rg-two"><label class="rg-f"><span>색</span><input id="regColor" maxlength="30" value="${esc(r.color)}" placeholder="예: 크림 · 검정"></label>
      <label class="rg-f"><span>시즌</span><input id="regSeason" maxlength="12" value="${esc(r.season)}" placeholder="예: 25 FW"></label></div>
    <p class="rg-tip">같은 옷 다른 색이면 색 칸에 함께 적어 주세요. 예: 검정 · 회색</p>
    <p class="msg err" id="regMsg" role="alert"></p>`;
  $("#regSave").textContent = r.edit ? "고친 내용 저장" : "내 옷장에 넣기";
}
function lkRegInput(e) {
  if (!lkReg) return;
  if (e.target.id === "regName") lkReg.name = e.target.value;
  if (e.target.id === "regColor") lkReg.color = e.target.value;
  if (e.target.id === "regSeason") lkReg.season = e.target.value;
  if (e.target.id === "regName") { const cur = lkRegStep(); $("#regBody .rg-steps").innerHTML = ["누끼 올리기", "옷 정보", "확인 요청"].map((t, i) => `<li class="${i < cur ? "done" : i === cur ? "on" : ""}">${t}</li>`).join(""); }
}
function lkRegClick(e) {
  if (e.target.closest("[data-reg-close]")) { lkRegClose(); return; }
  const side = e.target.closest("[data-rg-side]"), kind = e.target.closest("[data-rg-kind]"), rm = e.target.closest("[data-rg-rm]");
  if (side) { lkRegSide = side.dataset.rgSide; $("#regFile").value = ""; $("#regFile").click(); }
  if (kind) { lkReg.kind = kind.dataset.rgKind; lkRegRender(); $(`[data-rg-kind="${lkReg.kind}"]`).focus({ preventScroll: true }); }
  if (rm) { const s = rm.dataset.rgRm; if (!lkReg.edit) URL.revokeObjectURL(lkReg.urls[s]); delete lkReg.urls[s]; lkReg.files[s] = null; lkReg.changed = true; lkRegRender(); }
}
function lkRegFile(e) { // 여러 장을 고르면 파일 이름 순서대로, 누른 칸부터 빈 칸을 채운다
  const picked = [...(e.target.files || [])].sort((x, y) => x.name.localeCompare(y.name, "ko", { numeric: true }));
  if (!picked.length || !lkReg || !lkRegSide) return;
  if (picked.some((f) => !/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name))) { $("#regMsg").textContent = "사진 파일만 올릴 수 있어요."; return; }
  if (picked.some((f) => f.size > 30 * 1024 * 1024)) { $("#regMsg").textContent = "한 장에 30MB까지 올릴 수 있어요."; return; }
  const order = LK_SIDES.map(([s]) => s), from = order.indexOf(lkRegSide);
  const slots = [lkRegSide, ...[...order.slice(from + 1), ...order.slice(0, from)].filter((s) => !lkReg.urls[s])];
  picked.slice(0, slots.length).forEach((f, i) => {
    const side = slots[i];
    if (lkReg.urls[side] && !lkReg.edit) URL.revokeObjectURL(lkReg.urls[side]);
    lkReg.files[side] = f; lkReg.urls[side] = URL.createObjectURL(f);
  });
  lkReg.changed = true;
  lkRegRender();
  if (picked.length > slots.length) $("#regMsg").textContent = `칸이 모자라 ${picked.length - slots.length}장은 넣지 않았어요.`;
}
async function lkRegSave() {
  const r = lkReg; if (!r) return;
  r.name = r.name.replace(/\s+/g, " ").trim(); r.color = r.color.trim(); r.season = r.season.trim();
  const bad = !r.files.front ? "정면 누끼를 올려 주세요." : !r.name ? "옷 이름을 적어 주세요." : !r.kind ? "옷 종류를 골라 주세요." : "";
  if (bad) { $("#regMsg").textContent = bad; return; }
  const item = { id: r.id, name: r.name, kind: r.kind, color: r.color, season: r.season, files: Object.fromEntries(LK_SIDES.map(([s]) => [s, r.files[s] || null])), use: true, sent: r.edit ? r.sent && !r.changed : false, at: r.at, mod: Date.now(), synced: false };
  const old = lkCloset.find((x) => x.id === item.id);
  const kept = db ? await Drafts.run(db, "readonly", (s) => s.get(item.id), "closet").catch(() => null) : null;
  if (kept) item.up = kept.synced && !kept.up ? SBCloset.marks(kept.files) : kept.up;
  if (old) { Object.entries(lkUrls[old.id] || {}).forEach(([s, u]) => { if (!Object.values(r.urls).includes(u)) URL.revokeObjectURL(u); }); lkCloset[lkCloset.indexOf(old)] = item; }
  else lkCloset.push(item);
  lkUrls[item.id] = { ...r.urls };
  await lkPut(item);
  const ctx = lkRegCtx;
  if (!ctx) SBCloset.sheet(() => prGo("concept"));
  lkAccountSync();
  lkReg = null; $("#reg").hidden = true; document.body.classList.remove("reg-on");
  if (ctx) { // 컷 고르기에서 열었으면 그 컷에 바로 담는다
    const row = lkPlan[ctx.type][ctx.k];
    row.wear = [...new Set([...(row.wear ?? lkDefaultWear(ctx.type, ctx.k)), "c:" + item.id])];
    lkSave(); lkRenderPlan(); $(`.lk-pick [data-ref="c:${item.id}"]`)?.focus({ preventScroll: true });
  } else if (screen === 7) prRenderHub();
  else if (screen === 8) prRender();
  else { renderList(); $(`[data-cl="${item.id}"] [data-cl-use]`)?.focus({ preventScroll: true }); }
}

// ---------- 컷별 조합 ----------
function lkBase() {
  if (lkStart.mode === "own") return { ...LK_BASE };
  const n = LIST.filter((g) => g.pkg === "full").length;
  return { concept: LK_BASE.concept * n, video: LK_BASE.video * n };
}
function lkRefOk(ref) {
  const [t, id] = [ref.slice(0, 1), ref.slice(2)];
  return t === "g" ? lkStart.mode === "make" && LIST.some((g) => g.id === id) : lkCloset.some((c) => c.id === id);
}
function lkPlanDrop(ref) { for (const t of ["concept", "video"]) lkPlan[t].forEach((r) => { if (r.wear) r.wear = r.wear.filter((x) => x !== ref); }); lkSave(); }
function lkDefaultWear(type, k) { // 패키지: 옷마다 자기 컷 5장·숏폼 1편을 기본으로 입힌다
  if (lkStart.mode !== "make") return [];
  const g = LIST[Math.floor(k / LK_BASE[type])];
  return g ? ["g:" + g.id] : [];
}
function lkSync() { // 기본 수보다 모자라면 줄을 채운다. 없는 옷은 뺀다
  const base = lkBase();
  for (const t of ["concept", "video"]) {
    while (lkPlan[t].length < base[t]) lkPlan[t].push({ memo: "" });
    lkPlan[t].forEach((r) => { if (r.wear) r.wear = r.wear.filter(lkRefOk); });
  }
}
function lkThing(ref) {
  const id = ref.slice(2);
  if (ref[0] === "g") {
    const i = LIST.findIndex((g) => g.id === id), g = LIST[i];
    return g && { ref, name: labelOf(i), img: g.state?.S?.full_front?.photos?.[0] || "", own: false };
  }
  const c = lkCloset.find((x) => x.id === id);
  return c && { ref, name: c.name, img: lkUrls[c.id]?.front || "", own: true };
}
const lkWear = (type, k) => (lkPlan[type][k].wear ?? lkDefaultWear(type, k)).map(lkThing).filter(Boolean);
function lkRow(type, k, base) {
  const r = lkPlan[type][k], wear = lkWear(type, k), extra = k >= base, open = lkOpen?.type === type && lkOpen.k === k;
  const no = (type === "concept" ? "CUT " : "FILM ") + (k + 1);
  const thumbs = wear.slice(0, 3).map((w) => `<span class="lk-th" style="background-image:url('${w.img}')"></span>`).join("") || '<span class="lk-th lk-th0"></span>';
  const names = wear.length ? wear.map((w) => `${esc(w.name)}${w.own ? ' <em class="lk-own">내 옷장</em>' : ""}`).join(" + ")
    : '<span class="lk-auto">비워 두면 골고루 나눠 입혀요</span>';
  return `<li class="lk-row${open ? " open" : ""}${extra ? " extra" : ""}" data-type="${type}" data-k="${k}">
    <span class="lk-no mono">${no}${extra ? "<small>추가</small>" : ""}</span>
    <span class="lk-ths">${thumbs}</span>
    <div class="lk-tx"><p class="lk-nm">${names}</p><p class="lk-memo${r.memo ? " has" : ""}">${LK_ICON.pen}${r.memo ? esc(r.memo) : "요청 (예: 같은 옷 다른 색)"}</p></div>
    <span class="lk-acts"><button type="button" class="lk-edit" data-lk-edit aria-expanded="${open}">${open ? "닫기" : "바꾸기"}</button>${extra ? `<button type="button" class="lk-del" data-lk-del aria-label="${no} 빼기">${LK_ICON.x}</button>` : ""}</span>
  </li>${open ? lkPicker(type, k) : ""}`;
}
function lkPicker(type, k) {
  const sel = new Set(lkPlan[type][k].wear ?? lkDefaultWear(type, k));
  const tile = (t) => `<button type="button" class="lk-item${sel.has(t.ref) ? " on" : ""}" data-ref="${t.ref}" aria-pressed="${sel.has(t.ref)}">
    <span class="lk-img" style="background-image:url('${t.img}')"><span class="cl-chk" aria-hidden="true">${LK_ICON.chk}</span></span><span class="lk-in">${esc(t.name)}</span></button>`;
  const made = lkStart.mode === "make" ? LIST.map((g) => lkThing("g:" + g.id)) : [];
  const mine = lkCloset.map((c) => lkThing("c:" + c.id));
  const grp = (title, sub, items, extra = "") => `<div class="lk-grp"><p class="lk-gh"><b>${title}</b><span class="mono">${sub}</span></p><div class="lk-items">${items.map(tile).join("")}${extra}</div></div>`;
  const add = `<button type="button" class="lk-item lk-new" data-lk-reg>${LK_ICON.plus}<span>누끼 등록</span><small>가지고 있는 누끼컷</small></button>`;
  return `<li class="lk-pick" data-type="${type}" data-k="${k}">
    ${made.length ? grp("맡긴 옷", "누끼 제작 예정 · 패키지", made) : ""}
    ${grp("내 옷장", made.length ? "직접 등록 · 섞어 쓰기" : "직접 등록", mine, add)}
    <label class="lk-memo-in"><span class="sr-only">요청</span>${LK_ICON.pen}<input data-lk-memo maxlength="80" value="${esc(lkPlan[type][k].memo || "")}" placeholder="요청 (예: 팬츠는 검정으로, 소매 걷은 연출)"></label>
    <div class="lk-pick-end"><span class="lk-pick-note">고른 옷을 모두 입은 상태로 만들어요.</span><button type="button" class="btn lk-done" data-lk-close>이 조합으로</button></div>
  </li>`;
}
function lkCounts() {
  const base = lkBase();
  return { base, concept: lkPlan.concept.length, video: lkPlan.video.length, plusC: Math.max(0, lkPlan.concept.length - base.concept), plusV: Math.max(0, lkPlan.video.length - base.video) };
}
function lkSummaryText() {
  const c = lkCounts();
  const who = lkStart.mode === "own" ? `내 옷장 ${lkUsable().length}벌` : `패키지 ${LIST.length}벌`;
  return `${who} · 컨셉샷 ${c.concept}컷 · 숏폼 ${c.video}편`;
}
function lkRenderPlan() {
  lkSync();
  const c = lkCounts(), own = lkStart.mode === "own";
  const steps = own ? [["내 옷장", `${lkUsable().length}벌 등록`, "done"], ["컨셉샷", `${c.concept}컷`, "on"], ["숏폼", `${c.video}편`, "on"]]
    : [["누끼컷", "옷마다 7장 · 먼저 제작", "done"], ["컨셉샷", `기본 ${c.base.concept}컷`, "on"], ["숏폼", `기본 ${c.base.video}편`, "on"]];
  $("#lkTabs").innerHTML = steps.map(([a, b, st]) => `<li class="${st}"><b>${a}${st === "done" ? " ✓" : ""}</b><span class="mono">${b}</span></li>`).join("");
  $("#lkLead").textContent = own ? "내 옷장 누끼 중에서 컷마다 입힐 옷을 골라요. 같은 옷 다른 색이면 요청에 적어 주세요."
    : "맡긴 옷과 내 옷장 누끼를 섞어 컷마다 입힐 옷을 골라요. 같은 옷 다른 색이면 요청에 적어 주세요.";
  $("#lkLock").innerHTML = `${LK_ICON.lock}<span>${own ? "등록한 누끼를 <b>스냅브랜더가 확인한 뒤</b> 이 조합대로 제작해요." : "맡긴 옷의 누끼를 <b>최종 컨펌한 뒤</b> 이 조합대로 제작해요."}</span>`;
  $("#lkCH").innerHTML = `컨셉샷 <span class="mono">${c.concept}컷</span>${c.plusC ? `<small>기본 ${c.base.concept} + 추가 ${c.plusC}</small>` : `<small>${own ? "기본" : `옷 ${LIST.length}벌 × 5컷`}</small>`}`;
  $("#lkVH").innerHTML = `숏폼 <span class="mono">${c.video}편</span>${c.plusV ? `<small>기본 ${c.base.video} + 추가 ${c.plusV}</small>` : `<small>${own ? "기본" : `옷 ${LIST.length}벌 × 1편`}</small>`}`;
  $("#lkConcept").innerHTML = lkPlan.concept.map((_, k) => lkRow("concept", k, c.base.concept)).join("");
  $("#lkVideo").innerHTML = lkPlan.video.map((_, k) => lkRow("video", k, c.base.video)).join("");
  $("#lkSumTxt").textContent = lkSummaryText() + (c.plusC || c.plusV ? ` (추가 ${[c.plusC && `컷 ${c.plusC}`, c.plusV && `편 ${c.plusV}`].filter(Boolean).join(" · ")})` : "");
  if (own) { $("#lkTotal").textContent = "확인 후 안내"; $("#lkSub").textContent = "누끼를 확인한 뒤 금액을 이메일로 안내해요"; }
  else { $("#lkTotal").textContent = won(listEstimate().total); $("#lkSub").textContent = c.plusC || c.plusV ? "패키지 할인 적용 · 추가분은 확인 후 안내" : "패키지 할인 적용"; }
  $("#lkMsg").textContent = "";
}
function lkPlanClick(e) {
  const add = e.target.closest("[data-lk-add]");
  if (add) { const t = add.dataset.lkAdd; lkPlan[t].push({ memo: "", wear: lkStart.mode === "own" ? [] : undefined }); lkOpen = { type: t, k: lkPlan[t].length - 1 }; lkSave(); lkRenderPlan(); $(`.lk-row[data-type="${t}"][data-k="${lkOpen.k}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
  const row = e.target.closest("[data-k]"); if (!row) return;
  const type = row.dataset.type, k = +row.dataset.k, r = lkPlan[type][k];
  if (e.target.closest("[data-lk-edit]")) { lkOpen = lkOpen?.type === type && lkOpen.k === k ? null : { type, k }; lkRenderPlan(); $(`.lk-row[data-type="${type}"][data-k="${k}"] [data-lk-edit]`)?.focus({ preventScroll: true }); return; }
  if (e.target.closest("[data-lk-del]")) { lkPlan[type].splice(k, 1); lkOpen = null; lkSave(); lkRenderPlan(); return; }
  if (e.target.closest("[data-lk-close]")) { lkOpen = null; lkSave(); lkRenderPlan(); $(`.lk-row[data-type="${type}"][data-k="${k}"] [data-lk-edit]`)?.focus({ preventScroll: true }); return; }
  if (e.target.closest("[data-lk-reg]")) { lkRegOpen(null, { type, k }); return; }
  const it = e.target.closest("[data-ref]");
  if (it) {
    const cur = new Set(r.wear ?? lkDefaultWear(type, k)), ref = it.dataset.ref;
    cur.has(ref) ? cur.delete(ref) : cur.add(ref);
    r.wear = [...cur];
    if (ref[0] === "c") { const cl = lkCloset.find((x) => "c:" + x.id === ref); if (cl && !cl.use && cur.has(ref)) { cl.use = true; lkPut(cl); } }
    lkSave(); lkRenderPlan(); $(`.lk-pick [data-ref="${ref}"]`)?.focus({ preventScroll: true });
  }
}
function lkPlanInput(e) {
  const m = e.target.closest("[data-lk-memo]"); if (!m) return;
  const p = m.closest(".lk-pick"); lkPlan[p.dataset.type][+p.dataset.k].memo = m.value.replace(/\s+/g, " ").slice(0, 80);
  const row = $(`.lk-row[data-type="${p.dataset.type}"][data-k="${p.dataset.k}"] .lk-memo`);
  if (row) { row.classList.toggle("has", !!m.value.trim()); row.innerHTML = LK_ICON.pen + (m.value.trim() ? esc(m.value) : "요청 (예: 같은 옷 다른 색)"); }
  lkSave();
}

// ---------- 신청 정보 · 전송에 쓰는 값 ----------
function lkClosetForOrder() { // 이번 신청에 보낼 내 옷장 옷: 고른 옷 + 조합에 쓴 옷
  if (!lkNeedsPlan()) return [];
  const used = new Set(["concept", "video"].flatMap((t) => lkPlan[t].flatMap((_, k) => (lkPlan[t][k].wear ?? []).filter((x) => x[0] === "c").map((x) => x.slice(2)))));
  return lkCloset.filter((c) => used.has(c.id) || (lkStart.mode === "own" && c.use));
}
function lkPlanData() {
  if (!lkNeedsPlan()) return null;
  const rows = (t) => lkPlan[t].map((r, k) => ({ no: k + 1, extra: k >= lkBase()[t], wear: lkWear(t, k).map((w) => ({ name: w.name, from: w.own ? "내 옷장" : "맡긴 옷" })), memo: r.memo || "" }));
  const c = lkCounts();
  return { mode: lkStart.mode === "own" ? "내 누끼 보유(단품)" : "패키지", base: c.base, concept: rows("concept"), video: rows("video"), extra: { concept: c.plusC, video: c.plusV } };
}
function lkPlanMemo() {
  const p = lkPlanData(); if (!p) return "";
  const line = (r, pre) => `${pre}${r.no}${r.extra ? "(추가)" : ""} ${r.wear.length ? r.wear.map((w) => w.name + (w.from === "내 옷장" ? "[내 옷장]" : "")).join("+") : "골고루"}${r.memo ? ` (${r.memo})` : ""}`;
  const extra = p.extra.concept || p.extra.video ? ` [추가 요청: ${[p.extra.concept && `컨셉샷 +${p.extra.concept}컷`, p.extra.video && `숏폼 +${p.extra.video}편`].filter(Boolean).join(", ")} · 금액 확인 후 안내]` : "";
  return `[컷별 조합 · ${p.mode}]${extra} 컨셉샷: ${p.concept.map((r) => line(r, "CUT")).join(" / ")} · 숏폼: ${p.video.map((r) => line(r, "FILM")).join(" / ")}`;
}
function lkSumHtml() {
  const p = lkPlanData(); if (!p) return "";
  const li = (r, pre) => `<li><span class="mono">${pre}${r.no}${r.extra ? " 추가" : ""}</span> ${r.wear.length ? r.wear.map((w) => esc(w.name) + (w.from === "내 옷장" ? " <em>내 옷장</em>" : "")).join(" + ") : "골고루"}${r.memo ? ` · ${esc(r.memo)}` : ""}</li>`;
  return `<div class="lk-sum"><b>컷별 조합</b><ul>${p.concept.map((r) => li(r, "CUT ")).join("")}${p.video.map((r) => li(r, "FILM ")).join("")}</ul></div>`;
}
// 내 옷장 누끼는 한 건으로 묶어 보낸다 (접수 서버는 상품 칸이 필요해 컨셉샷 단품 칸에 넣고, 금액은 확인 후 안내)
function lkClosetOrder(f, items, bundleNote) {
  const files = [];
  items.forEach((it, i) => LK_SIDES.forEach(([side, label, req]) => {
    const file = it.files[side]; if (!file) return;
    const seq = files.length + 1;
    files.push({ seq, slotId: `closet${i + 1}_${side}`, i: 0, file, url: lkUrls[it.id]?.[side], status: "wait", closet: { id: it.id, side },
      meta: { seq, slotId: `closet${i + 1}_${side}`, slotName: `${it.name} ${label}`, part: "CUTOUT", direction: side === "front" ? "앞" : side === "back" ? "뒤" : "", need: req ? "req" : "opt", emphasis: null, pin: null, originalName: file.name || `${it.id}_${side}.png` } });
  }));
  const plan = lkPlanMemo();
  const list = items.map((it) => `${it.name}(${[it.kind, it.color, it.season].filter(Boolean).join("·")})`).join(", ");
  const meta = {
    test: TEST, brand: f.brand.value.trim(), name: f.who.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), instagram: f.instagram.value.trim(),
    memo: `[내 옷장 누끼 ${items.length}벌: ${list}] [금액 확인 후 안내${lkStart.mode === "own" ? " · 내 누끼 보유 단품" : " · 패키지에 섞어 쓰는 누끼, 추가 비용 없음"}] ${bundleNote}${plan} ${f.memo.value.trim()} [작업 예시 사용: ${f.exampleConsent.checked ? "동의" : "미동의"}]`.replace(/\s+/g, " ").trim(),
    consent: f.consent.checked, package: "concept", closet: true, closetMode: lkStart.mode,
    category: { code: "closet", name: "내 옷장 누끼", silhouette: "" }, photoCount: files.length,
    closetItems: items.map((it) => ({ name: it.name, kind: it.kind, color: it.color, season: it.season, photos: LK_SIDES.filter(([s]) => it.files[s]).map(([, l]) => l) })),
    slots: [], nukkiPlan: [], lookPlan: lkPlanData(), amount: PRODUCTS.concept.price,
  };
  meta.requestKey = `closet|${items.map((x) => x.id).join(",")}|${files.length}|${files.reduce((a, x) => a + (x.file?.size || 0), 0)}|${meta.email}`.slice(0, 200);
  return { draftId: "closet", closetIds: items.map((x) => x.id), meta, items: files, orderId: null, token: null, finished: false };
}
async function lkAfterSend(o) { // 보낸 내 옷장 누끼는 "확인 중"으로 남긴다
  for (const id of o.closetIds || []) {
    const it = lkCloset.find((x) => x.id === id); if (!it) continue;
    const kept = db ? await Drafts.run(db, "readonly", (s) => s.get(id), "closet").catch(() => null) : null;
    if (kept) it.up = kept.synced && !kept.up ? SBCloset.marks(kept.files) : kept.up; // 사진은 그대로니 다시 올리지 않는다
    Object.assign(it, { sent: true, mod: Date.now(), synced: false }); await lkPut(it);
  }
  lkAccountSync();
}
function lkResetPlan() { lkPlan = { concept: [], video: [] }; lkOpen = null; lkSave(); }

// ---------- 연결 ----------
function lkInit() {
  lkLoad();
  const q = new URLSearchParams(location.search);
  if (q.get("start") === "own") lkStart.mode = "own";
  if (q.get("start") === "make") lkStart.mode = "make";
  if (q.get("pkg") === "nukki" || q.get("nukki")) lkStart.pkg = "nukki";
  else if (q.get("pkg") || [...q.keys()].some((k) => k in PRODUCTS)) lkStart.pkg = "full";
  lkSave();
  $("#startPick").addEventListener("click", lkStartClick);
  $("#closetBox").addEventListener("click", lkClosetClick);
  $("#reg").addEventListener("click", lkRegClick);
  $("#reg").addEventListener("input", lkRegInput);
  $("#regFile").addEventListener("change", lkRegFile);
  $("#regSave").onclick = lkRegSave;
  $("#reg").addEventListener("keydown", (e) => {
    if (e.key === "Escape") lkRegClose();
    if (e.key === "Tab") { const f = [...$("#reg").querySelectorAll("button:not([disabled]), input, [tabindex]")].filter((x) => x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  $("#s6").addEventListener("click", lkPlanClick);
  $("#s6").addEventListener("input", lkPlanInput);
  $("#lkBack").onclick = () => showList();
  $("#lkNext").onclick = () => { lkOpen = null; renderSum(); go(3); };
}
