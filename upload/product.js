// 상품별 신청: 무엇을 만들까요?(허브) → 누끼컷 / 컨셉샷 / 영상(컨셉 영상 · 브랜디드 영상)
// 컨셉샷·컨셉 영상은 내 옷장에 옷이 한 벌 이상 있어야 신청할 수 있다. 금액은 모두 확인 후 안내.
const PR_TIERS = { nukki: [1, 5, 10], concept: [5, 10, 20], video: [1, 3, 5, 10] };
const PR_REC = { nukki: 5, concept: 10, video: 3 };
const PR_UNIT = { nukki: "벌", concept: "컷", video: "편" };
const PR_USE = { nukki: ["한 벌만 먼저 맡겨 볼 때", "시즌 신상품 몇 벌", "시즌 전체를 한 번에"], concept: ["한 룩을 여러 컷으로", "시즌 화보 한 세트", "룩북 · 상세페이지 전체"], video: ["하나만 먼저 만들어 볼 때", "피드 · 릴스 한 묶음", "한 달 콘텐츠", "시즌 캠페인 전체"] };
const PR_RATIOS = [["16:9", "가로", "유튜브 · 홈페이지"], ["1:1", "정방향", "피드"], ["9:16", "세로", "릴스 · 스토리"]];
const PR_LENS = [[10, "10초", "기본"], [20, "20초", "추가금"], [30, "30초", "추가금"]];
const PR_BT = { type: ["여러 명의 모델", "브랜드 스토리", "시즌 캠페인 · 런칭", "기타"], len: ["30초~1분", "1~2분", "2분 이상", "미정"], ratio: ["가로 16:9", "정방향 1:1", "세로 9:16", "미정"] };
const PR_NAME = { nukki: "누끼컷", concept: "컨셉샷", video: "컨셉 영상", branded: "브랜디드 영상" };
const PR_CHEV = '<svg class="pr-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const PR_ARR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
let PR = null, prUi = { pkg: false, item: 0, sec: { ratio: true }, b: { msg: true } };

const prBlank = () => ({ p: null, nukki: { pkg: PR_REC.nukki, chosen: false }, concept: { pkg: PR_REC.concept, items: [], chosen: false }, video: { pkg: PR_REC.video, items: [], chosen: false },
  branded: { type: [], len: "", ratio: [], msg: "", wear: [], ref: "", when: "" } });
function prLoad() {
  PR = prBlank();
  try { const s = JSON.parse(localStorage.getItem(lkKey("pr")) || "null"); if (s?.concept?.items && s?.video?.items && s?.branded) PR = { ...PR, ...s, p: null }; if (!PR.nukki) PR.nukki = prBlank().nukki; } catch {}
}
function prSave() { try { const { p, ...rest } = PR; localStorage.setItem(lkKey("pr"), JSON.stringify(rest)); } catch {} }
const prIsVideo = () => PR.p === "video" || PR.p === "branded";
// 모델(생성 모델 10명)과 장소. 신청 한 건에 모델 1명, 장소는 여러 곳
const PR_MODELS = ["M-KR-17", "M-KR-18", "M-KR-19", "M-BK-17", "M-BK-18", "M-WH-17", "M-WH-18", "F-KR-S1", "F-KR-S2", "F-KR-S3"].map((id) => ({ id, name: id, sub: id[0] === "M" ? "남성 · 185cm" : "여성 · 170cm" }));
const PR_PLACES = [["L06", "베이지 스튜디오"], ["L10", "페인트 스튜디오"], ["L01", "콘크리트 벽"], ["L11", "산업 공간"], ["L05", "창가 실내"], ["L09", "실내 체육관"], ["L02", "도심 거리"], ["L03", "돌계단"], ["L04", "옥상"], ["L07", "공원"], ["L12", "화산 지형"]].map(([id, name]) => ({ id, name, sub: "" }));
const prModel = (d) => PR_MODELS.find((m) => m.id === d.model);
const prPlaces = (d) => PR_PLACES.filter((x) => (d.places || []).includes(x.id));
function prPick(t) {
  const d = PR[t], card = (kind, o, on) => `<button type="button" class="pk-card${on ? " on" : ""}" data-pr-${kind}="${o.id}" aria-pressed="${on}"><img src="../assets/pick/${o.id}.webp" alt="" loading="lazy"><b>${o.name}</b>${o.sub ? `<small>${o.sub}</small>` : ""}</button>`;
  return `<h2 class="pr-h2">모델 선택</h2><p class="pk-help">1명을 골라 주세요. 모두 스냅브랜더가 만든 가상 모델이에요.</p><div class="pk-grid">${PR_MODELS.map((m) => card("model", m, d.model === m.id)).join("")}</div>
    <h2 class="pr-h2">장소 선택</h2><p class="pk-help">원하는 곳을 모두 골라 주세요. 컷에 나눠 담아요.</p><div class="pk-grid">${PR_PLACES.map((x) => card("place", x, (d.places || []).includes(x.id))).join("")}</div>`;
}
const prNewItem = (t) => (t === "video" ? { ratios: ["9:16"], len: 10, memo: "", wear: [] } : { memo: "", wear: [] });
function prSync(t) { // 패키지 수보다 모자라면 채운다. 없는 옷은 뺀다
  const d = PR[t], ids = new Set(lkCloset.map((c) => c.id));
  while (d.items.length < d.pkg) d.items.push(prNewItem(t));
  d.items.forEach((it) => { it.wear = it.wear.filter((id) => ids.has(id)); });
  PR.branded.wear = PR.branded.wear.filter((id) => ids.has(id));
}
const prThumb = (c) => lkUrls[c.id]?.front ? `<img src="${lkUrls[c.id].front}" alt="">` : `<span class="pr-noimg"></span>`;
const prCloth = (id) => lkCloset.find((c) => c.id === id);

// ---------- 들어오는 곳 ----------
function prParse(q) {
  const p = q.get("p");
  if (PR_NAME[p]) return p;
  if (q.get("cat") || q.get("pkg") === "nukki" || q.get("nukki")) return "nukki";
  if (q.get("pkg") === "concept" || q.get("concept")) return "concept";
  if (q.get("pkg") === "content" || q.get("content")) return "video";
  return null;
}
function prGo(p, push = true, opt = {}) {
  PR.p = p; prUi = { pkg: false, item: 0, sec: { ratio: true }, b: { msg: true } };
  if (push) { const u = new URL(location.href); if (p) u.searchParams.set("p", p); else u.searchParams.delete("p"); ["pkg", "start", "nukki", "concept", "content", "full", "resume"].forEach((k) => u.searchParams.delete(k)); history.pushState({ pr: p }, "", u); }
  prSteps();
  if (!p) { prRenderHub(); go(7); return; }
  if (p === "branded") { prRender(); go(8); return; }
  if (p !== "nukki" && !lkCloset.length) { prRender(); go(8); return; } // 내 옷장이 비면 안내
  if (!opt.resume && prHasDraft(p)) { rsOpen(p); return; } // 하던 신청이 있으면 묻는다
  if (!PR[p].chosen) { pkRender(); go(10); return; } // 패키지부터 고른다
  prOpenWork(p);
}
function prOpenWork(p) { // 패키지를 고른 뒤: 옷 담기 / 컷·편 구성
  PR.p = p; prSteps();
  if (p === "nukki") { lkStart = { mode: "make", pkg: "nukki" }; lkSave(); showList(); return; }
  prRender(); go(8);
}
addEventListener("popstate", () => { if (screen === 4) return; prGo(prParse(new URLSearchParams(location.search)), false); });

// ---------- 단계 표시 ----------
function prSteps() {
  const p = PR?.p, lists = [...document.querySelectorAll(".steps")];
  const names = p === "branded" ? ["상품 고르기", "문의 작성", "연락처", "완료", "", ""]
    : ["패키지 고르기", p === "nukki" ? "옷 담기" : p === "video" ? "영상 구성" : "컷 구성", "결제", "결과물 확인", "", ""];
  lists.forEach((ol) => [...ol.children].forEach((li, i) => { li.textContent = names[i]; li.hidden = !names[i]; }));
  document.body.classList.toggle("pr-hub", !p);
}

function prStepOf(n) { // 화면 번호 → 단계 칸
  const p = PR?.p;
  const m = p === "branded" ? { 7: 0, 8: 1, 3: 2, 4: 3, 5: 3 } : { 7: 0, 10: 0, 0: 1, 1: 1, 2: 1, 6: 1, 8: 1, 3: 2, 9: 2, 4: 3, 5: 3 };
  return m[n] ?? 0;
}

// ---------- 허브 ----------
function prRenderHub() {
  const n = lkCloset.length;
  const cards = [
    ["nukki", "Cutout", "누끼컷", "옷 사진으로 옷마다 앞·뒤·디테일 누끼 7컷. 받은 누끼는 내 옷장에 담겨요.", "누끼 패키지 1 · 5 · 10벌", "../assets/work/make-cutout.webp", "누구나 신청"],
    ["concept", "Concept", "컨셉샷", "내 옷장 옷을 가상 모델에게 입힌 시즌 컨셉 사진. 컷마다 입힐 옷을 골라요.", "컨셉샷 패키지 5 · 10 · 20컷", "../assets/work/look06.webp", n ? "바로 신청" : "내 옷장 필요"],
    ["video", "Video", "영상", "10초 컨셉 영상은 바로 신청, 여러 모델·브랜드 스토리는 브랜디드 영상으로 상담해요.", "컨셉 영상 1 · 3 · 5 · 10편", "../assets/work/set-video.webp", n ? "바로 신청" : "내 옷장 필요"],
  ];
  $("#hubCards").innerHTML = cards.map(([k, en, t, d, pk, img, st]) => `<button type="button" class="hub-card" data-pr="${k}">
    <span class="hub-img"><img src="${img}" alt="" loading="lazy"></span>
    <span class="hub-body"><span class="hub-en">${en}</span><span class="hub-t">${t}<span class="hub-st${st === "내 옷장 필요" ? " need" : ""}">${st}</span></span>
    <span class="hub-d">${d}</span><span class="hub-pk">${pk}</span><span class="hub-go">${t} 신청 ${PR_ARR}</span></span></button>`).join("");
  $("#hubCloset").innerHTML = n ? `<span class="pr-dot"></span>내 옷장 <b>${n}벌</b> · 컨셉샷과 영상을 바로 신청할 수 있어요` : `<span class="pr-dot off"></span>내 옷장이 비어 있어요 · 누끼컷을 신청하거나 가진 누끼를 등록하면 컨셉샷·영상을 만들 수 있어요`;
  $("#hubReg").textContent = n ? "내 옷장에 누끼 더 등록" : "내 옷장에 누끼 등록하기";
}

// ---------- 상품 화면 ----------
function prQtyHead(t) {
  const d = PR[t], u = PR_UNIT[t], done = d.items.filter((it) => prDone(t, it)).length;
  return `<div class="pk-head"><div><p>${PR_NAME[t]} ${d.pkg}${u} 패키지</p><b>${d.items.length}${u} 중 ${done}${u} 구성했어요</b></div><button type="button" class="pr-link" data-pr-qty>수량 바꾸기</button></div>
    <div class="pk-prog"><span style="width:${d.items.length ? Math.round(done / d.items.length * 100) : 0}%"></span></div>`;
}
function prWearPick(sel, attr) {
  return `<div class="pr-wear">${lkCloset.map((c) => `<button type="button" class="pr-cl${sel.includes(c.id) ? " on" : ""}" ${attr}="${c.id}" aria-pressed="${sel.includes(c.id)}">${prThumb(c)}<span>${esc(c.name)}</span></button>`).join("")}
    <button type="button" class="pr-cl pr-cl-add" data-pr-reg><span class="pr-plus">＋</span><span>누끼 등록</span></button></div>`;
}
function prDone(t, it) { return it.wear.length > 0 && (t !== "video" || it.ratios.length > 0); }
function prItemSum(t, it) {
  const w = it.wear.map(prCloth).filter(Boolean).map((c) => c.name);
  if (!prDone(t, it)) return `<span class="pr-need">입힐 옷과 컨셉을 채워 주세요</span>`;
  const bits = t === "video" ? [it.ratios.map((r) => PR_RATIOS.find((x) => x[0] === r)?.[1]).join("·"), `${it.len}초`] : [];
  return esc([...bits, w.join(", "), it.memo.trim()].filter(Boolean).join(" · "));
}
function prSec(k, label, val, body) {
  const on = !!prUi.sec[k];
  return `<div class="pr-sec${on ? " open" : ""}"><button type="button" class="pr-sec-h" data-pr-sec="${k}" aria-expanded="${on}"><span>${label}</span><small>${val}</small>${PR_CHEV}</button>${on ? `<div class="pr-sec-b">${body}</div>` : ""}</div>`;
}
function prItem(t, it, k) {
  const d = PR[t], extra = k >= d.pkg, open = prUi.item === k, u = t === "video" ? "FILM" : "CUT";
  const head = `<button type="button" class="pr-item-h" data-pr-item="${k}" aria-expanded="${open}"><span class="pr-no">${u} ${String(k + 1).padStart(2, "0")}${extra ? "<i>추가</i>" : ""}</span><span class="pr-sum">${prItemSum(t, it)}</span>${PR_CHEV}</button>`;
  if (!open) return `<li class="pr-item${prDone(t, it) ? " ok" : ""}">${head}</li>`;
  let body = "";
  if (t === "video") {
    const ratio = `<div class="pr-ratios">${PR_RATIOS.map(([r, n, use]) => `<button type="button" class="pr-ratio${it.ratios.includes(r) ? " on" : ""}" data-pr-ratio="${r}" aria-pressed="${it.ratios.includes(r)}"><span class="pr-shape r${r.replace(":", "")}"></span><b>${n} ${r}</b><small>${use}</small></button>`).join("")}</div><p class="pr-hint">여러 개를 고를 수 있어요. 비율을 하나 더할 때마다 추가금이 붙어요.</p>`;
    const len = `<div class="pr-tiles">${PR_LENS.map(([s, n, sub]) => `<button type="button" class="pr-tile${it.len === s ? " on" : ""}" data-pr-len="${s}" aria-pressed="${it.len === s}"><b>${n}</b><small>${sub}</small></button>`).join("")}</div><p class="pr-hint">30초가 넘거나 여러 모델이 나오면 <button type="button" class="pr-link" data-pr="branded">브랜디드 영상</button>으로 문의해 주세요.</p>`;
    body += prSec("ratio", "비율", it.ratios.map((r) => PR_RATIOS.find((x) => x[0] === r)?.[1] + " " + r).join(" · ") || "골라 주세요", ratio);
    body += prSec("len", "길이", `${it.len}초${it.len === 10 ? " · 기본" : " · 추가금"}`, len);
  }
  body += prSec("memo", "컨셉 · 요청", esc(it.memo.trim()) || "선택", `<textarea class="pr-ta" data-pr-memo rows="3" maxlength="300" placeholder="${t === "video" ? "예: 도심 산책, 자연광 · 천천히 걸어오는 장면" : "예: 겨울 숲, 아침 빛 · 같은 옷 네이비 색으로"}">${esc(it.memo)}</textarea>`);
  body += prSec("wear", "입힐 옷", it.wear.length ? esc(it.wear.map(prCloth).filter(Boolean).map((c) => c.name).join(", ")) : '<span class="pr-need">골라 주세요</span>', prWearPick(it.wear, "data-pr-wear"));
  const foot = `<div class="pr-item-f">${d.items.length > 1 ? `<button type="button" class="pr-link" data-pr-copy>이 설정을 다른 ${t === "video" ? "편" : "컷"}에도 복사</button>` : "<span></span>"}<span class="pr-f-r">${extra ? `<button type="button" class="pr-link pr-del" data-pr-del="${k}">삭제</button>` : ""}<button type="button" class="pr-done" data-pr-close>완료</button></span></div>`;
  return `<li class="pr-item open">${head}<div class="pr-item-b">${body}${foot}</div></li>`;
}
function prCounts(t) {
  const d = PR[t], plus = Math.max(0, d.items.length - d.pkg);
  const ratioPlus = t === "video" ? d.items.reduce((a, it) => a + Math.max(0, it.ratios.length - 1), 0) : 0;
  const lenPlus = t === "video" ? d.items.filter((it) => it.len > 10).length : 0;
  return { n: d.items.length, plus, ratioPlus, lenPlus, ok: d.items.filter((it) => prDone(t, it)).length };
}
function prAside(t) {
  if (PR.p === "branded") return `<p class="s0-lab">문의 요약</p><ul class="plan-rows"><li><span>브랜디드 영상</span><b>상담 후 견적</b></li>${PR.branded.type.length ? `<li><span>${esc(PR.branded.type.join(" · "))}</span><b></b></li>` : ""}${PR.branded.len ? `<li><span>길이 ${esc(PR.branded.len)}</span><b></b></li>` : ""}</ul>
    <div class="plan-bar"><div class="plan-sum"><span>상담 후 기획안과 함께 견적을 보내 드려요</span><b>상담 후 견적</b></div><p class="msg" id="prMsg" role="status"></p><div class="btns"><button type="button" class="btn" id="prNext">문의 보내기</button></div></div>
    <p class="note">결제는 기획안과 견적을 확인한 뒤에 해요.</p>`;
  const c = prCounts(t), u = t === "video" ? "편" : "컷", d = PR[t];
  const rows = [[`${PR_NAME[t]} 패키지 ${d.pkg}${u}`, "확인 후 안내"], ...(c.plus ? [[`추가 ${c.plus}${u}`, "확인 후 안내"]] : []), ...(c.ratioPlus ? [[`비율 추가 ${c.ratioPlus}`, "추가금"]] : []), ...(c.lenPlus ? [[`길이 추가 ${c.lenPlus}${u}`, "추가금"]] : []), ["모델", prModel(d)?.id || "선택 전"], ["장소", prPlaces(d).length ? `${prPlaces(d).length}곳` : "선택 전"], [`채운 ${u}`, `${c.ok} / ${c.n}`]];
  return `<p class="s0-lab">주문 요약</p><ul class="plan-rows">${rows.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join("")}</ul>
    <div class="plan-bar"><div class="plan-sum"><span>${PR_NAME[t]} ${c.n}${u}${c.plus ? ` (추가 ${c.plus})` : ""}</span><b>확인 후 안내</b></div><p class="msg" id="prMsg" role="status"></p><div class="btns"><button type="button" class="btn" id="prNext">다음: 신청 정보</button></div></div>
    <p class="note">신청 정보를 적은 뒤 다음 단계에서 사이트로 바로 결제해요.</p>`;
}
function prGate(t) {
  return `<div class="pr-gate"><p class="pr-en">My closet</p><h2>내 옷장에 옷이 있어야 해요</h2>
    <p>${PR_NAME[t]}은 내 옷장에 담긴 옷의 누끼로 만들어요. 누끼컷을 먼저 신청하거나, 가지고 있는 누끼를 내 옷장에 등록해 주세요.</p>
    <div class="pr-gate-b"><button type="button" class="btn" data-pr="nukki">누끼컷 신청하기</button><button type="button" class="btn btn-gray" data-pr-reg>내 옷장에 누끼 등록하기</button></div></div>`;
}
function prVType() {
  return `<div class="pr-vtype" role="tablist">${[["video", "컨셉 영상", "바로 신청 · 10~30초 · 편마다 비율·입힐 옷"], ["branded", "브랜디드 영상", "상담 후 견적 · 여러 모델 · 브랜드 스토리 · 30초 이상"]].map(([k, n, d]) => `<button type="button" role="tab" class="pr-vt${PR.p === k ? " on" : ""}" data-pr="${k}" aria-selected="${PR.p === k}"><b>${n}</b><small>${d}</small></button>`).join("")}</div>`;
}
function prBranded() {
  const b = PR.branded, o = prUi.b;
  const chips = (k, multi) => `<div class="pr-chips">${PR_BT[k].map((v) => { const on = multi ? b[k].includes(v) : b[k] === v; return `<button type="button" class="pr-chip${on ? " on" : ""}" data-pr-b="${k}" data-v="${v}" aria-pressed="${on}">${v}</button>`; }).join("")}</div>`;
  const row = (k, label, val, body) => `<div class="pr-sec pr-brow${o[k] ? " open" : ""}"><button type="button" class="pr-sec-h" data-pr-bsec="${k}" aria-expanded="${!!o[k]}"><span>${label}</span><small>${val}</small>${PR_CHEV}</button>${o[k] ? `<div class="pr-sec-b">${body}</div>` : ""}</div>`;
  return `<ol class="pr-flow"><li class="on">문의</li><li>기획안 · 견적</li><li>제작</li></ol>
    <div class="pr-brows">
    ${row("type", "영상 종류", esc(b.type.join(" · ")) || "선택", chips("type", true))}
    ${row("len", "길이", esc(b.len) || "선택", chips("len", false))}
    ${row("ratio", "비율", esc(b.ratio.join(" · ")) || "선택", chips("ratio", true))}
    ${row("msg", "내용", b.msg.trim() ? "작성함" : '<span class="pr-need">적어 주세요</span>', `<textarea class="pr-ta" data-pr-bmsg rows="5" maxlength="1500" placeholder="만들고 싶은 영상을 자유롭게 적어 주세요.&#10;예: 27 S/S 런칭 · 모델 3명이 함께 등장하는 1분 영상, 브랜드 첫 매장 이야기를 담고 싶어요">${esc(b.msg)}</textarea>`)}
    ${row("wear", "입힐 옷 <i>선택</i>", b.wear.length ? esc(b.wear.map(prCloth).filter(Boolean).map((c) => c.name).join(", ")) : "선택", lkCloset.length ? prWearPick(b.wear, "data-pr-bwear") : `<p class="pr-hint">내 옷장이 비어 있어요. 옷 정보는 내용에 적어 주셔도 돼요. <button type="button" class="pr-link" data-pr-reg>누끼 등록</button></p>`)}
    ${row("ref", "참고 · 일정 <i>선택</i>", esc([b.ref.trim() && "참고 있음", b.when.trim()].filter(Boolean).join(" · ")) || "선택", `<label class="pr-lab">참고 영상·링크<input class="pr-in" data-pr-bref maxlength="300" value="${esc(b.ref)}" placeholder="https://"></label><label class="pr-lab">원하는 일정<input class="pr-in" data-pr-bwhen maxlength="60" value="${esc(b.when)}" placeholder="예: 2월 중순 공개"></label>`)}
    </div>`;
}
function prRender() {
  const p = PR.p, t = p === "branded" ? "video" : p;
  let main = p === "branded" || !lkCloset.length ? `<a class="pr-back" href="./" data-pr-hub>← 상품 고르기</a>` : `<a class="pr-back" href="./" data-pr-qty>← 패키지 고르기</a>`;
  if (prIsVideo()) main += `<h1>영상</h1>${prVType()}`;
  else main += `<h1>컨셉샷</h1><p class="lead">내 옷장 옷을 가상 모델에게 입혀요. 컷마다 입힐 옷과 컨셉을 정해 주세요.</p>`;
  if (p === "branded") main += `<p class="lead">여러 모델이 나오거나 브랜드 이야기를 담은 30초 이상의 기획 영상이에요. 문의를 남기면 기획안과 견적을 보내 드려요.</p>${prBranded()}`;
  else if (!lkCloset.length) main += prGate(t);
  else {
    prSync(t);
    if (p === "video") main += `<p class="lead">10초부터, 편마다 비율과 입힐 옷을 정해요.</p>`;
    const d = PR[t];
    main += prPick(t) + prQtyHead(t) + `<h2 class="pr-h2">${t === "video" ? "영상별 구성" : "컷별 구성"}</h2><ol class="pr-items">${d.items.map((it, k) => prItem(t, it, k)).join("")}</ol>
      <button type="button" class="pr-add" data-pr-add>＋ ${t === "video" ? "영상 1편" : "컨셉샷 1컷"} 추가<small>수량이 1 늘어나요</small></button>${prTip(t)}`;
  }
  $("#prMain").innerHTML = main;
  $("#prAside").innerHTML = p !== "branded" && !lkCloset.length ? `<p class="s0-lab">주문 요약</p><p class="note" style="margin:0">내 옷장에 옷을 담으면 ${PR_NAME[t]}을 신청할 수 있어요.</p>` : prAside(t);
  $("#prAside").hidden = false;
  if ($("#prNext")) $("#prNext").onclick = prNext;
}
function prTip(t) {
  const d = PR[t], u = t === "video" ? "편" : "컷", next = PR_TIERS[t].find((n) => n > d.pkg);
  if (!next || d.items.length <= d.pkg) return "";
  return `<p class="pr-tip">${next}${u} 패키지로 바꾸면 더 낮은 금액으로 맡길 수 있어요. <button type="button" class="pr-link" data-pr-pkg="${next}">${next}${u}로 바꾸기</button></p>`;
}
function prItemsOf() { return PR[PR.p === "concept" ? "concept" : "video"]; }
function prClick(e) {
  const b = e.target.closest("button, a[data-pr-hub], a[data-pr-qty]"); if (!b) return;
  const t = PR.p === "concept" ? "concept" : "video", d = PR[t];
  if (b.dataset.prHub !== undefined) { e.preventDefault(); prGo(null); return; }
  if (b.dataset.pr) { prGo(b.dataset.pr); return; }
  if (b.dataset.prReg !== undefined) { lkRegOpen(); return; }
  if (b.dataset.prQty !== undefined) { e.preventDefault(); pkRender(); go(10); return; }
  if (b.dataset.prTg) { prUi.pkg = !prUi.pkg; }
  else if (b.dataset.prPkg) { const n = +b.dataset.prPkg; d.pkg = n; d.items = d.items.slice(0, Math.max(n, d.items.length)); prSync(t); if (d.items.length > n && PR_TIERS[t].includes(d.items.length)) d.pkg = d.items.length; prUi.pkg = false; }
  else if (b.dataset.prItem) { const k = +b.dataset.prItem; prUi.item = prUi.item === k ? -1 : k; prUi.sec = { ratio: true }; }
  else if (b.dataset.prSec) { prUi.sec[b.dataset.prSec] = !prUi.sec[b.dataset.prSec]; }
  else if (b.dataset.prRatio) { const it = d.items[prUi.item], r = b.dataset.prRatio; it.ratios = it.ratios.includes(r) ? it.ratios.filter((x) => x !== r) : PR_RATIOS.map((x) => x[0]).filter((x) => x === r || it.ratios.includes(x)); }
  else if (b.dataset.prLen) { d.items[prUi.item].len = +b.dataset.prLen; }
  else if (b.dataset.prWear) { const it = d.items[prUi.item], id = b.dataset.prWear; it.wear = it.wear.includes(id) ? it.wear.filter((x) => x !== id) : [...it.wear, id]; }
  else if (b.dataset.prModel) { d.model = b.dataset.prModel; }
  else if (b.dataset.prPlace) { const id = b.dataset.prPlace, now = d.places || []; d.places = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]; }
  else if (b.dataset.prCopy !== undefined) { const src = d.items[prUi.item]; d.items.forEach((it, k) => { if (k !== prUi.item) Object.assign(it, JSON.parse(JSON.stringify(src))); }); $("#prMsg") && ($("#prMsg").textContent = ""); }
  else if (b.dataset.prClose !== undefined) { const k = prUi.item; const nx = d.items.findIndex((it, i) => i > k && !prDone(t, it)); prUi.item = nx; prUi.sec = { ratio: true }; }
  else if (b.dataset.prDel) { d.items.splice(+b.dataset.prDel, 1); prUi.item = -1; }
  else if (b.dataset.prAdd !== undefined) { const it = d.items.length ? { ...JSON.parse(JSON.stringify(d.items[d.items.length - 1])), memo: "" } : prNewItem(t); d.items.push(it); if (d.items.length > d.pkg) d.pkg = d.items.length; prUi.item = d.items.length - 1; prUi.sec = { ratio: true }; }
  else if (b.dataset.prBsec) { prUi.b[b.dataset.prBsec] = !prUi.b[b.dataset.prBsec]; }
  else if (b.dataset.prB) { const k = b.dataset.prB, v = b.dataset.v, br = PR.branded; if (Array.isArray(br[k])) br[k] = br[k].includes(v) ? br[k].filter((x) => x !== v) : [...br[k], v]; else br[k] = br[k] === v ? "" : v; }
  else if (b.dataset.prBwear) { const br = PR.branded, id = b.dataset.prBwear; br.wear = br.wear.includes(id) ? br.wear.filter((x) => x !== id) : [...br.wear, id]; }
  else return;
  prSave(); prRender();
  const sel = b.dataset.prModel ? `[data-pr-model="${b.dataset.prModel}"]` : b.dataset.prPlace ? `[data-pr-place="${b.dataset.prPlace}"]` : b.dataset.prItem ? `[data-pr-item="${b.dataset.prItem}"]` : b.dataset.prSec ? `[data-pr-sec="${b.dataset.prSec}"]` : b.dataset.prBsec ? `[data-pr-bsec="${b.dataset.prBsec}"]` : b.dataset.prTg ? "[data-pr-tg]" : null;
  if (sel) $("#s8 " + sel)?.focus({ preventScroll: true });
}
function prInput(e) {
  const el = e.target, d = prItemsOf();
  if (el.dataset.prMemo !== undefined) d.items[prUi.item].memo = el.value;
  else if (el.dataset.prBmsg !== undefined) PR.branded.msg = el.value;
  else if (el.dataset.prBref !== undefined) PR.branded.ref = el.value;
  else if (el.dataset.prBwhen !== undefined) PR.branded.when = el.value;
  else return;
  prSave();
  if (PR.p !== "branded") $("#prAside").innerHTML = prAside(PR.p === "concept" ? "concept" : "video"), $("#prNext").onclick = prNext;
}
function prNext() {
  const msg = (m) => { if ($("#prMsg")) $("#prMsg").textContent = m; };
  if (PR.p === "branded") {
    if (!PR.branded.msg.trim()) { prUi.b.msg = true; prRender(); msg("만들고 싶은 영상 내용을 적어 주세요."); $("#s8 [data-pr-bmsg]")?.focus(); return; }
  } else {
    const t = PR.p, d = PR[t], k = d.items.findIndex((it) => !prDone(t, it));
    const miss = !prModel(d) ? ["model", "모델을 골라 주세요."] : !prPlaces(d).length ? ["place", "장소를 골라 주세요."] : null;
    if (miss) { msg(miss[1]); $(`#s8 [data-pr-${miss[0]}]`)?.scrollIntoView({ block: "center" }); return; }
    if (k >= 0) { prUi.item = k; prUi.sec = { ratio: true, wear: true }; prRender(); msg(`${t === "video" ? "FILM" : "CUT"} ${String(k + 1).padStart(2, "0")}의 ${t === "video" && !d.items[k].ratios.length ? "비율" : "입힐 옷"}을 골라 주세요.`); $(`#s8 [data-pr-item="${k}"]`)?.scrollIntoView({ block: "center" }); return; }
  }
  renderSum(); go(3);
}

// ---------- 신청 정보 · 보내기 ----------
function prPlanText() {
  if (PR.p === "branded") {
    const b = PR.branded, w = b.wear.map(prCloth).filter(Boolean).map((c) => c.name);
    return [`[브랜디드 영상 문의]`, b.type.length && `종류: ${b.type.join(", ")}`, b.len && `길이: ${b.len}`, b.ratio.length && `비율: ${b.ratio.join(", ")}`, `내용: ${b.msg.trim()}`, w.length && `입힐 옷(내 옷장): ${w.join(", ")}`, b.ref.trim() && `참고: ${b.ref.trim()}`, b.when.trim() && `일정: ${b.when.trim()}`].filter(Boolean).join("\n");
  }
  const t = PR.p, d = PR[t], u = t === "video" ? "FILM" : "CUT";
  return `[${PR_NAME[t]} 패키지 ${d.pkg}${t === "video" ? "편" : "컷"}${d.items.length > d.pkg ? ` + 추가 ${d.items.length - d.pkg}` : ""}] [모델 ${prModel(d)?.id || "-"}] [장소 ${prPlaces(d).map((x) => x.name).join(", ") || "-"}] ` + d.items.map((it, k) => `${u}${k + 1}: ${[t === "video" && `${it.ratios.join("+")} ${it.len}초`, it.wear.map(prCloth).filter(Boolean).map((c) => c.name).join("+"), it.memo.trim()].filter(Boolean).join(" / ")}`).join(" | ");
}
function prSumHtml() {
  if (PR.p === "branded") return `<b>브랜디드 영상 문의</b><ul>${PR.branded.type.length ? `<li>${esc(PR.branded.type.join(" · "))}</li>` : ""}${PR.branded.len ? `<li>길이 ${esc(PR.branded.len)}${PR.branded.ratio.length ? ` · ${esc(PR.branded.ratio.join(" · "))}` : ""}</li>` : ""}<li>${esc(PR.branded.msg.trim()).slice(0, 120)}</li><li>상담 후 기획안과 함께 견적을 보내 드려요 · 결제는 견적 확인 후에 해요</li></ul>`;
  const t = PR.p, d = PR[t], c = prCounts(t), u = t === "video" ? "편" : "컷";
  return `<b>${PR_NAME[t]} ${c.n}${u}</b> · 패키지 ${d.pkg}${u}${c.plus ? ` + 추가 ${c.plus}` : ""}<ul><li>모델 ${prModel(d)?.id || "-"} · 장소 ${prPlaces(d).map((x) => x.name).join(", ") || "-"}</li>${d.items.map((it, k) => `<li>${t === "video" ? "FILM" : "CUT"} ${k + 1} · ${prItemSum(t, it)}</li>`).join("")}<li>결제는 다음 단계에서 사이트로 바로 해요</li></ul>`;
}
function prUsedCloset() {
  const ids = new Set(PR[PR.p].items.flatMap((it) => it.wear));
  return lkCloset.filter((c) => ids.has(c.id));
}
async function prSend(f) {
  if (PR.p === "branded") return prInquiry(f);
  const t = PR.p, items = prUsedCloset(), files = [];
  items.forEach((it, i) => LK_SIDES.forEach(([side, label, req]) => {
    const file = it.files[side]; if (!file) return;
    const seq = files.length + 1;
    files.push({ seq, slotId: `closet${i + 1}_${side}`, i: 0, file, url: lkUrls[it.id]?.[side], status: "wait", closet: { id: it.id, side },
      meta: { seq, slotId: `closet${i + 1}_${side}`, slotName: `${it.name} ${label}`, part: "CUTOUT", direction: side === "front" ? "앞" : side === "back" ? "뒤" : "", need: req ? "req" : "opt", emphasis: null, pin: null, originalName: file.name || `${it.id}_${side}.png` } });
  }));
  const plan = prPlanText(), d = PR[t];
  const meta = {
    test: TEST, brand: f.brand.value.trim(), name: f.who.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), instagram: f.instagram.value.trim(),
    memo: `${plan} [내 옷장 누끼 ${items.length}벌] [금액 확인 후 안내] ${f.memo.value.trim()} [작업 예시 사용: ${f.exampleConsent.checked ? "동의" : "미동의"}]`.replace(/[ \t]+/g, " ").trim(),
    consent: f.consent.checked, package: t === "video" ? "content" : "concept", closet: true, product: t,
    category: { code: "closet", name: `내 옷장 누끼 · ${PR_NAME[t]}`, silhouette: "" }, photoCount: files.length,
    closetItems: items.map((it) => ({ name: it.name, kind: it.kind, color: it.color, season: it.season, photos: LK_SIDES.filter(([s]) => it.files[s]).map(([, l]) => l) })),
    slots: [], nukkiPlan: [], amount: 0,
    productPlan: { product: t, package: d.pkg, model: d.model, places: prPlaces(d).map((x) => x.name), items: d.items.map((it) => ({ ...it, wear: it.wear.map(prCloth).filter(Boolean).map((c) => c.name) })) },
  };
  meta.requestKey = `${t}|${items.map((x) => x.id).join(",")}|${d.items.length}|${files.reduce((a, x) => a + (x.file?.size || 0), 0)}|${meta.email}`.slice(0, 200);
  const o = { draftId: "pr-" + t, closetIds: items.map((x) => x.id), meta, items: files, orderId: null, token: null, finished: false };
  resetEditor();
  JOB = { orders: [o], total: 0, items: files, product: t };
  go(4); await sendAll();
}
async function prInquiry(f) {
  const btn = $("#orderForm [type=submit]"); btn.disabled = true; $("#formMsg").textContent = "보내는 중이에요…";
  try {
    await API.post({ action: "inquiry", test: TEST, inquiry: { brand: f.brand.value.trim(), name: f.who.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), instagram: f.instagram.value.trim(), package: "branded",
      count: PR.branded.type.join(", "), message: `${prPlanText()}${f.memo.value.trim() ? `\n요청: ${f.memo.value.trim()}` : ""}${f.who.value.trim() ? `\n담당자: ${f.who.value.trim()}` : ""}${TEST ? "\n[테스트]" : ""}` } });
  } catch (err) { $("#formMsg").textContent = `문의를 보내지 못했어요. ${err.message}`; btn.disabled = false; return; }
  btn.disabled = false; $("#formMsg").textContent = "";
  JOB = { orders: [{ orderId: "브랜디드 영상 문의", meta: { email: f.email.value.trim() } }], total: 0, items: [], product: "branded" };
  PR.branded = prBlank().branded; prSave();
  renderDone();
}
// 옷장 업로드가 끝나기 전에는 결제(신청)를 잠깐 막는다
function prHold() {
  const btn = $("#orderForm [type=submit]"); if (!btn) return;
  const s = SBCloset.state(), uses = PR && (PR.p === "concept" || PR.p === "video" || lkClosetForOrder().length);
  const hold = screen === 3 && s.busy && uses;
  if (hold) { btn.dataset.label ||= btn.textContent; btn.disabled = true; btn.textContent = s.total ? `옷장 업로드가 끝나면 켜져요 (${s.done}/${s.total})` : "옷장 업로드가 끝나면 켜져요"; }
  else if (btn.dataset.label) { btn.disabled = false; btn.textContent = btn.dataset.label; delete btn.dataset.label; }
}
addEventListener("sb-closet", () => prHold());
function prFormMode() { // 결제 화면을 상품에 맞춘다 (브랜디드 영상은 문의)
  const p = PR?.p, br = p === "branded";
  $("#s3 h1").textContent = br ? "연락받을 정보" : "결제";
  $("#s3 .lead").textContent = br ? "문의를 확인한 뒤 기획안과 견적을 이메일로 보내 드려요. 결제는 견적을 확인한 뒤에 해요."
    : "결과물을 받을 정보와 결제 수단을 확인해 주세요. 결제 후 5영업일 이내에 결과물을 전달해 드려요.";
  $("#payTop").textContent = br ? "← 문의 작성" : p === "nukki" ? "← 옷 담기" : p === "video" ? "← 영상 구성" : "← 컷 구성";
  $("#orderForm [type=submit]").textContent = br ? "문의 보내기" : "결제하기";
  $("#back2").textContent = br ? "문의 작성으로" : p === "concept" ? "컷 구성으로" : p === "video" ? "영상 구성으로" : "옷 담기로";
  $("#payBlock").hidden = br;
  delete $("#orderForm [type=submit]").dataset.label; $("#orderForm [type=submit]").disabled = false; queueMicrotask(prHold);
  const ex = document.querySelectorAll("#s3 .consent")[1]; if (ex) ex.hidden = br;
  if (!br) payRender();
}
function prDoneMode() {
  const br = JOB?.product === "branded";
  const mail = JOB.orders[0].meta.email;
  $("#s5 h1").textContent = br ? "문의가 접수됐어요" : "결제 신청이 접수됐어요";
  $("#dnSub").textContent = br ? "기획안과 견적을 메일로 보내 드릴게요" : "결제 링크를 메일로 보내 드릴게요";
  $("#doneFlow").hidden = br;
  $("#s5 .ordno").hidden = br;
  $("#dnPkgRow").hidden = br; $("#dnPayRow").hidden = br;
  if (!br) { $("#dnPkg").textContent = payTotalLabel().replace(/ · .*$/, ""); $("#dnPay").textContent = PAY_SEL ? PAY_LABEL[PAY_SEL.method] : "-"; }
  $("#dnMailLab").textContent = br ? "받을 메일" : "결제 링크";
  $("#doneMail").textContent = mail;
  const done = JOB?.product || (JOB && !JOB.product ? "nukki" : null);
  if (done && done !== "branded") { PR[done] = prBlank()[done]; prSave(); }
}
function prInit() {
  prLoad();
  $("#s7").addEventListener("click", (e) => { const b = e.target.closest("[data-pr]"); if (b) prGo(b.dataset.pr); });
  $("#hubReg").onclick = () => lkRegOpen();
  $("#s8").addEventListener("click", prClick);
  $("#s8").addEventListener("input", prInput);
  $("#nkBack").onclick = (e) => { e.preventDefault(); pkRender(); go(10); };
  $("#payTop").onclick = (e) => { e.preventDefault(); $("#back2").click(); };
  pkInit(); rsInit();
  payInit();
}

// ---------- 결제 ----------
// 결제 대행(PG)을 연결하면 SB_PAY.provider 에 이름을 넣고 payCharge 에서 결제창을 띄운다. 연결 전에는 신청을 받고 결제 링크를 메일로 보낸다.
// 세금계산서는 PG의 세금계산서 발행 기능으로 발행한다(PAY_SEL.tax 정보를 결제 요청에 함께 넘김).
const SB_PAY = { provider: null };
const PAY_METHODS = [["card", "신용·체크카드", "모든 카드사"], ["kakao", "카카오페이", "간편결제"], ["naver", "네이버페이", "간편결제"], ["toss", "토스페이", "간편결제"], ["bank", "무통장 입금", "입금 계좌 안내"]];
const PAY_LABEL = Object.fromEntries(PAY_METHODS.map(([k, n]) => [k, n]));
let PAY_SEL = null, payMethod = "card";
function payTotalLabel() {
  if (PR.p === "nukki") return `누끼 ${PR.nukki.pkg}벌 패키지 · 누끼 ${PR.nukki.pkg * 7}컷`;
  const t = PR.p, d = PR[t]; return `${PR_NAME[t]} ${d.pkg}${PR_UNIT[t]} 패키지`;
}
function payRender() {
  $("#payMethods").innerHTML = PAY_METHODS.map(([k, n, d]) => `<button type="button" class="pr-tile pay-m${payMethod === k ? " on" : ""}" data-pay="${k}" role="radio" aria-checked="${payMethod === k}"><b>${n}</b><small>${d}</small></button>`).join("");
}
const TAX_F = ["bizNo", "bizName", "bizCeo", "taxEmail", "bizAddr", "bizAddr2", "bizType", "bizItem"];
function taxLoad() {
  try { const t = JSON.parse(localStorage.getItem(lkKey("tax")) || "null"); if (!t) return; const f = $("#orderForm"); TAX_F.forEach((k) => { if (t[k] && !f[k].value) f[k].value = t[k]; }); if (t.on) { $("#taxOn").checked = true; $("#taxBody").hidden = false; } } catch {}
}
function taxData() {
  if (!$("#taxOn").checked) return null;
  const f = $("#orderForm"); return Object.fromEntries(TAX_F.map((k) => [k, f[k].value.trim()]));
}
function payCheck() { // 결제하기 전에 확인. 문제가 있으면 문구를 돌려준다
  if (PR.p === "nukki" && typeof LIST !== "undefined" && LIST.length < PR.nukki.pkg) return `누끼 ${PR.nukki.pkg}벌 패키지예요. ${PR.nukki.pkg}칸을 모두 채운 뒤 결제해 주세요.`;
  const t = taxData();
  if (t) {
    const f = $("#orderForm");
    const miss = [["bizNo", "사업자등록번호"], ["bizName", "상호(법인명)"], ["bizCeo", "대표자명"], ["taxEmail", "계산서 받을 이메일"], ["bizAddr", "사업장 주소"]].find(([k]) => !t[k]);
    if (miss) { f[miss[0]].focus(); return `세금계산서에 필요한 ${miss[1]}을(를) 적어 주세요.`; }
    if (t.bizNo.replace(/\D/g, "").length !== 10) { f.bizNo.focus(); return "사업자등록번호 10자리를 확인해 주세요."; }
    if (!f.taxEmail.checkValidity()) { f.taxEmail.focus(); return "계산서 받을 이메일 주소를 확인해 주세요."; }
  }
  if (!$("#payAgree2").checked) { $("#payAgree2").focus(); return "주문 내용과 결제에 동의해 주세요."; }
  return "";
}
function payStart(f) { // 결제 신청: 결제 대행을 연결하기 전에는 신청을 받고 결제 링크를 메일로 보낸다
  const tax = taxData();
  try { if (tax && $("#taxKeep").checked) localStorage.setItem(lkKey("tax"), JSON.stringify({ ...tax, on: true })); } catch {}
  PAY_SEL = { method: payMethod, provider: SB_PAY.provider, status: "결제 대기", at: new Date().toISOString(), tax,
    package: payTotalLabel(), qty: PR.p === "nukki" ? PR.nukki.pkg : PR[PR.p].pkg };
  if (PR.p === "nukki") send(); else prSend(f);
}
function payInit() {
  $("#payMethods").addEventListener("click", (e) => { const b = e.target.closest("[data-pay]"); if (!b) return; payMethod = b.dataset.pay; payRender(); $(`#payMethods [data-pay="${payMethod}"]`)?.focus({ preventScroll: true }); });
  $("#taxOn").addEventListener("change", () => { $("#taxBody").hidden = !$("#taxOn").checked; });
  $("#orderForm").bizNo.addEventListener("input", (e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 10); e.target.value = d.length > 5 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d; });
  $("#payAgree2").addEventListener("change", () => { $("#formMsg").textContent = ""; });
  taxLoad();
}

// ---------- 패키지 고르기 ----------
let pkSel = null; // { n, custom }
function pkRender() {
  const p = PR.p, u = PR_UNIT[p], tiers = PR_TIERS[p], cur = PR[p].pkg;
  if (!pkSel || pkSel.p !== p) pkSel = { p, n: cur, custom: !tiers.includes(cur) };
  const q = { nukki: "몇 벌을 맡기시나요?", concept: "컨셉샷을 몇 컷 만들까요?", video: "컨셉 영상을 몇 편 만들까요?" }[p];
  const lead = { nukki: "고른 수량만큼 다음 화면에 옷 칸이 생겨요. 옷마다 앞·뒤·디테일 누끼 7컷을 만들어요.", concept: "고른 수만큼 컷 칸이 생기고, 컷마다 입힐 옷과 컨셉을 정해요.", video: "고른 수만큼 영상 칸이 생기고, 편마다 비율·길이·입힐 옷을 정해요." }[p];
  const tiles = tiers.map((n, i) => { const on = !pkSel.custom && pkSel.n === n; return `<button type="button" class="pk-tile${on ? " on" : ""}" data-pk="${n}" role="radio" aria-checked="${on}">
      <span class="pk-radio"></span><span class="pk-txt"><b>${PR_NAME[p]} ${n}${u} 패키지${n === PR_REC[p] ? ' <em>추천</em>' : ""}</b><small>${PR_USE[p][i] || ""}${i ? ` · 패키지 할인` : ""}</small></span><span class="pk-price">확인 후 안내</span></button>`; }).join("");
  const cn = pkSel.custom ? pkSel.n : Math.max(tiers[tiers.length - 1] + 1, 2);
  const custom = `<div class="pk-tile pk-custom${pkSel.custom ? " on" : ""}" data-pk-custom role="radio" aria-checked="${pkSel.custom}" tabindex="0">
      <span class="pk-radio"></span><span class="pk-txt"><b>원하는 수량</b><small>가까운 패키지에 ${u === "벌" ? "1벌" : "1" + u}씩 더해 안내해요</small></span>
      <span class="pk-step"><button type="button" data-pk-step="-1" aria-label="하나 줄이기">−</button><b>${cn}</b><button type="button" data-pk-step="1" aria-label="하나 늘리기">＋</button></span></div>`;
  $("#pkMain").innerHTML = `<a class="pr-back" href="./" data-pk-hub>← 상품 고르기</a><h1>${q}</h1><p class="lead">${lead}</p>
    <div class="pk-list" role="radiogroup" aria-label="패키지">${tiles}${custom}</div><p class="pk-note">수량은 다음 화면에서도 바꿀 수 있어요.</p>`;
  const n = pkSel.custom ? cn : pkSel.n, cta = p === "nukki" ? `${n}칸 만들고 옷 담기` : `${n}${u} 구성하기`;
  $("#pkAside").innerHTML = `<p class="s0-lab">주문 요약</p><ul class="plan-rows"><li><span>${PR_NAME[p]} ${n}${u}${pkSel.custom ? "" : " 패키지"}</span><b>확인 후 안내</b></li>${p === "nukki" ? `<li><span>만들 누끼</span><b>${n}벌 × 7컷 = ${n * 7}컷</b></li>` : ""}</ul>
    <div class="plan-bar"><div class="plan-sum"><span>${PR_NAME[p]} ${n}${u}${p === "nukki" ? ` · 누끼 ${n * 7}컷` : ""}</span><b>확인 후 안내</b></div><div class="btns"><button type="button" class="btn" id="pkNext">${cta} ${PR_ARR}</button></div></div>
    <p class="note">금액은 사진·누끼를 확인한 뒤 결제 단계에서 안내해요.</p>`;
  $("#pkNext").onclick = () => pkConfirm(n);
}
function pkConfirm(n) {
  const p = PR.p; PR[p].pkg = n; PR[p].chosen = true;
  if (p !== "nukki") { const d = PR[p]; if (d.items.length > n) d.items = d.items.slice(0, n); }
  prSave(); pkSel = null; prOpenWork(p);
}
function pkInit() {
  $("#s10").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pk], [data-pk-step], [data-pk-custom], [data-pk-hub]"); if (!b) return;
    if (b.dataset.pkHub !== undefined) { e.preventDefault(); prGo(null); return; }
    if (b.dataset.pkStep) { const cn = pkSel.custom ? pkSel.n : Math.max(PR_TIERS[PR.p].slice(-1)[0] + 1, 2); pkSel = { ...pkSel, custom: true, n: Math.max(1, Math.min(99, cn + +b.dataset.pkStep)) }; }
    else if (b.dataset.pkCustom !== undefined) { if (!pkSel.custom) pkSel = { ...pkSel, custom: true, n: Math.max(PR_TIERS[PR.p].slice(-1)[0] + 1, 2) }; }
    else pkSel = { ...pkSel, custom: false, n: +b.dataset.pk };
    pkRender();
    (b.dataset.pkStep ? $(`#s10 [data-pk-step="${b.dataset.pkStep}"]`) : $("#s10 .pk-tile.on"))?.focus({ preventScroll: true });
  });
}

// ---------- 하던 신청 · 이어서 하기 ----------
function prHasDraft(p) {
  if (p === "nukki") return LIST.length > 0;
  return (PR[p]?.items || []).some((it) => it.wear.length || it.memo.trim());
}
function prDraftInfo(p) {
  const u = PR_UNIT[p];
  if (p === "nukki") { const total = Math.max(PR.nukki.pkg, LIST.length), filled = LIST.filter((g) => g.state).length;
    return { p, label: `누끼컷 · ${PR.nukki.pkg}벌 패키지`, filled, total, unit: u, names: LIST.slice(0, 3).map((g, i) => labelOf(i)) }; }
  const d = PR[p]; const filled = d.items.filter((it) => prDone(p, it)).length;
  return { p, label: `${PR_NAME[p]} · ${d.pkg}${u} 패키지`, filled, total: d.items.length, unit: u, names: [] };
}
function savedList() { try { return JSON.parse(localStorage.getItem(lkKey("saved")) || "[]"); } catch { return []; } }
function savedPut(list) { try { localStorage.setItem(lkKey("saved"), JSON.stringify(list.slice(-20))); } catch {} }
async function prArchive(p) { // 지금 하던 신청을 마이페이지 보관함으로 옮긴다
  if (!prHasDraft(p)) return;
  const id = `d${Date.now()}`, info = prDraftInfo(p), entry = { id, at: Date.now(), ...info };
  if (p === "nukki") {
    entry.qty = PR.nukki.pkg;
    LIST.forEach((g) => { g.arch = id; persist(g); });
    LIST = [];
    PR.nukki = prBlank().nukki;
  } else { entry.pr = JSON.parse(JSON.stringify(PR[p])); PR[p] = prBlank()[p]; }
  savedPut([...savedList(), entry]); prSave();
}
async function prRestore(id) { // 보관함의 신청을 다시 꺼낸다
  const list = savedList(), entry = list.find((x) => x.id === id); if (!entry) return null;
  await prArchive(entry.p);
  if (entry.p === "nukki") {
    let rows = []; try { rows = await Drafts.run(db, "readonly", (store) => store.getAll()); } catch {}
    LIST = rows.filter((g) => g.arch === id).map((g) => { delete g.arch; persist(g); return restore(g); });
    PR.nukki = { pkg: entry.qty || Math.max(1, LIST.length), chosen: true };
  } else PR[entry.p] = { ...entry.pr, chosen: true };
  savedPut(savedList().filter((x) => x.id !== id)); prSave();
  return entry.p;
}
let rsFor = null;
function rsOpen(p) {
  rsFor = p; const d = prDraftInfo(p);
  $("#rsSum").innerHTML = `<b>${esc(d.label)}</b><span>${d.total}${d.unit === "벌" ? "칸" : d.unit} 중 ${d.filled}${d.unit === "벌" ? "칸" : d.unit} 채움${d.names.length ? ` · ${esc(d.names.join(", "))}` : ""}</span><i style="--w:${d.total ? Math.round(d.filled / d.total * 100) : 0}%"></i>`;
  $("#resume").hidden = false; document.body.classList.add("reg-on");
  if (screen === 4 || screen === 5) return;
  prRenderHub(); go(7);
  setTimeout(() => $("#resume .rs-go").focus(), 30);
}
function rsClose() { $("#resume").hidden = true; document.body.classList.remove("reg-on"); }
function rsInit() {
  $("#resume").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rs]"); if (!b) return;
    const k = b.dataset.rs, p = rsFor; rsClose();
    if (k === "go") { location.href = "../mypage/#drafts"; return; }
    if (k === "new") { await prArchive(p); PR.p = p; pkSel = null; prSteps(); pkRender(); go(10); return; }
    prGo(null, true);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#resume").hidden) { rsClose(); prGo(null, true); } });
}
