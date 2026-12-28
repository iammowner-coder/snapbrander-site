// 신청 의류 → 종류·사진 저장 → 옷별 상품 선택 → 신청 정보 → 전송 → 완료
const C = window.UPLOAD_CONFIG, D = window.DRAWINGS, API = window.TB_API;
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MAX_EMPH = 3, MAX_ADD = 3, K = 20; // 강조 최대 개수, 부위 추가 최대 개수, 카테고리 데이터가 적을 때 대분류 비중에 기대는 정도
const MAX_FILE = 30 * 1024 * 1024, SHRINK_OVER = 25 * 1024 * 1024; // 받는 최대 크기, 이보다 크면 줄여서 보냄
const won = (n) => n.toLocaleString("ko-KR") + "원";
const TEST = API.test; // ?test=1 이면 테스트 신청 (시트·폴더에 테스트로 표시)
let LIST = [], editing = null, db = null, testFilling = false;
let lastDraftTime = 0;

const TIPS = {
  COLLAR: "목 둘레 시보리·봉제가 보이게 정면에서 가까이", SLEEVE: "소매 끝 봉제와 소매 폭이 보이게", CUFF: "소매끝·밑단 마감이 보이게 가까이",
  LOGO: "로고·프린트 전체가 반듯하게 들어오게", LABEL: "라벨 글자가 읽히게 가까이", HEM: "밑단 봉제선이 보이게 펼쳐서",
  POCKET: "주머니 입구와 봉제가 보이게", WAIST: "허리 단추·지퍼·밴드가 함께 보이게", FABRIC: "손바닥 크기 정도로 원단 결이 보이게",
  LEG: "다리 라인 봉제선이 보이게", ZIPPER: "지퍼 위 끝과 풀러가 보이게", BUTTON: "단추와 단춧구멍이 함께 보이게", BACK: "등판 전체가 반듯하게",
  LINING: "안감이 보이게 앞을 열어서", HOOD: "후드 모양과 끈이 함께 보이게", OTHER: "그 부분을 가까이",
};
const TIP_ID = { full_front: "단색 바닥에 앞면을 펼쳐 정면 위에서 · 옷이 잘리지 않게, 다른 물건 없이", full_back: "단색 바닥에 뒷면을 펼쳐 정면 위에서 · 옷이 잘리지 않게, 다른 물건 없이", full_side: "옷걸이에 걸어 옆선이 보이게", stitch: "봉제선·워싱이 잘 보이게 가까이" };
const DIRS = ["앞", "뒤", "옆", "안쪽"];
const EMPH_TYPES = ["봉제·스티치", "단추·부자재", "원단·소재", "프린트·자수", "핏·형태", "기타"];

let cat, catCode, sil, draw, face = "front", active = null, hover = null; // hover: 마우스가 올라간 부위(그때만 선을 보여 준다)
let S = {}; // slotId -> {photos:[url], files:[Blob|null], none:false, emph:null|{type,memo,at}}
let ADDS = [], placing = false, addSeq = 0; // 부위 추가: {id, part, name, dir, pin:{face,x,y}}
const noColor = () => ({ main: "", accent: "", where: "" });
let COL = noColor(); // 업체가 지정한 옷 색 (#RRGGBB)

if (TEST) document.body.classList.add("is-test");

// ---------- 1. 카테고리 ----------
const BIG = ["상의", "아우터", "바지", "스포츠/레저"];
let bigOn = "상의";
function renderCats() {
  $("#bigTabs").innerHTML = BIG.map((b) => `<button class="${b === bigOn ? "on" : ""}" data-b="${b}">${b}</button>`).join("");
  const list = Object.entries(C.categories).filter(([, c]) => c.top === bigOn);
  $("#catChips").innerHTML = list.map(([code, c]) => {
    const live = !!C.silhouettes[c.silhouette];
    return `<button class="${live ? "live" : ""}" data-code="${code}" ${live ? "" : "disabled"}>${c.mid ? c.mid + " · " : ""}${c.name}<small>${live ? C.silhouettes[c.silhouette].name : "세트 · 준비 중"}</small></button>`;
  }).join("");
}
$("#bigTabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { bigOn = b.dataset.b; renderCats(); } };
$("#catChips").onclick = (e) => { const b = e.target.closest("button.live"); if (b) openCat(b.dataset.code); };

// ---------- 공통 ----------
let screen = 1;
function go(n) {
  screen = n;
  ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10"].forEach((id, i) => ($("#" + id).hidden = i !== n));
  document.querySelectorAll("[data-garment]").forEach((el) => {
    const index = LIST.findIndex((g) => g.id === editing?.id);
    el.textContent = index < 0 ? "의류 추가" : labelOf(index);
  });
  document.querySelectorAll(".steps li").forEach((li) => {
    const k = +li.dataset.step, cur = prStepOf(n); li.className = k === cur ? "on" : k < cur ? "done" : "";
  });
  window.scrollTo(0, 0);
  if (n === 2) { requestAnimationFrame(drawLeaders); const gn = $("#gName"); if (gn && editing) { gn.value = editing.title || ""; gn.placeholder = `예: 린넨 셔츠 · 비우면 ${labelOf(LIST.includes(editing) ? LIST.indexOf(editing) : LIST.length)}`; } }
  if (n === 6) lkRenderPlan();
  if (n === 3) prFormMode();
  document.body.classList.toggle("pr-bar", n === 8 || n === 10);
}
// 이 카테고리에서 그 부위가 얼마나 자주 클로즈업되나 (카테고리 데이터 + 대분류 비중을 섞음)
function score(parts) {
  const n = cat.n_detail, dict = Object.fromEntries(C.dictionary[cat.group].map((d) => [d.part, d.share]));
  return Math.max(...parts.map((p) => ((cat.share[p] || 0) * n + (dict[p] || 0) * K) / (n + K)));
}
function slotsFor(silhouette, added) {
  const s = silhouette.slots.map((x) => ({ ...x, region: true }));
  const common = C.common.filter((x) => x.id !== "extra").map((x) => ({ ...x, parts: x.part ? [x.part] : [], region: false }));
  const adds = added.map((a, i) => ({ id: a.id, name: addName(a, i), parts: [a.part || "OTHER"], face: a.pin.face, need: "opt", region: false, added: a, no: i + 1 }));
  return [...s, ...common, ...adds];
}
const allSlots = () => slotsFor(sil, ADDS);
const slotById = (id) => allSlots().find((s) => s.id === id);
const addName = (a, i) => a.name ? `${a.name}(${a.dir})` : `추가 부위 ${i + 1}`;
const hasRegion = (id) => !!(draw.front.regions[id] || draw.back.regions[id]);
function hotRank() {
  return sil.slots.map((s) => [s.id, score(s.parts)]).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
}

// ---------- 2. 사진 올리기 ----------
function use(code) { // 화면 없이 그 종류의 설정만 불러온다
  catCode = code; cat = C.categories[code]; sil = C.silhouettes[cat.silhouette];
  draw = D[cat.silhouette];
  placing = false; face = "front"; active = null; stepIdx = 0; stepSeen = null;
}
function showCat() {
  $(".cuts").hidden = Boolean(editing.pkg && !PRODUCTS[editing.pkg].cutout);
  $("#cutNote").hidden = $(".cuts").hidden; // 누끼가 없는 상품에는 누끼 안내를 감춘다
  $("#crumb").textContent = `${cat.top} › ${cat.name} · 옷 그림: ${sil.name}`;
  go(2); render(); renderColors();
}
function openCat(code) {
  if (catCode !== code) {
    if (countPhotos(S) && !confirm("옷 종류를 바꾸면 올린 사진을 새로 골라야 해요. 바꿀까요?")) return;
    releasePhotos(S, editing.state?.S);
    use(code); ADDS = []; S = {};
    allSlots().forEach((s) => (S[s.id] = blank()));
  }
  showCat();
}
function editGarment(g) {
  editing = g;
  COL = { ...noColor(), ...g.state?.color };
  if (g.state) {
    use(g.state.catCode);
    S = Object.fromEntries(Object.entries(g.state.S).map(([id, s]) =>
      [id, { ...s, photos: [...s.photos], files: [...s.files], emph: s.emph ? { ...s.emph } : null }]));
    ADDS = g.state.ADDS.map((a) => ({ ...a, pin: { ...a.pin } }));
    addSeq = ADDS.reduce((max, a) => Math.max(max, Number(a.id.split("_")[1])), 0);
    showCat();
  } else {
    renderCats(); go(1);
  }
}
const blank = () => ({ photos: [], files: [], none: false, emph: null });
const countPhotos = (slots) => Object.values(slots).reduce((n, s) => n + s.photos.length, 0);
function releasePhotos(slots, kept = {}) {
  const retained = new Set(Object.values(kept).flatMap((s) => s.photos));
  for (const s of Object.values(slots)) {
    s.photos.filter((url) => !retained.has(url)).forEach((url) => URL.revokeObjectURL(url));
  }
}
function releaseEditPhotos(slots) { releasePhotos(slots, editing.state?.S); }
function stateOf(id) {
  const s = S[id]; if (!s) return "";
  if (s.none) return "none";
  if (s.emph && s.photos.length) return "s";
  return s.photos.length ? "u" : "";
}
function renderGarment() {
  const f = draw[face];
  let h = `<image href="${f.img}" x="0" y="0" width="400" height="500"/><path class="ol" d="${f.outline}"/>`;
  for (const [id, paths] of Object.entries(f.regions)) {
    if (!S[id]) continue;
    const st = stateOf(id);
    h += paths.map((d) => `<path class="rg ${st} ${hover === id ? "hv" : ""}" data-id="${id}" d="${d}"><title>${esc(slotById(id)?.name || id)}</title></path>`).join("");
  }
  $("#garment").innerHTML = h;
  for (const id of Object.keys(f.regions)) if (stateOf(id) === "s") {
    const el = $(`#garment [data-id="${id}"]`), b = el.getBBox();
    $("#garment").insertAdjacentHTML("beforeend", `<text class="star" x="${b.x + b.width / 2}" y="${b.y + b.height / 2 + 6}" text-anchor="middle">★</text>`);
  }
  ADDS.forEach((a, i) => { if (a.pin.face !== face) return;
    $("#garment").insertAdjacentHTML("beforeend", `<g class="pin ${stateOf(a.id)} ${active === a.id ? "act" : ""}" data-id="${a.id}"><circle cx="${a.pin.x}" cy="${a.pin.y}" r="12"/><text x="${a.pin.x}" y="${a.pin.y + 5}" text-anchor="middle">${i + 1}</text></g>`); });
  $("#garment").classList.toggle("placing", placing);
  $("#figure").classList.toggle("placing-on", placing);
  document.querySelectorAll(".face button").forEach((b) => b.classList.toggle("on", b.dataset.face === face));
  const other = ADDS.filter((a) => a.pin.face !== face).length;
  $("#addPart").textContent = placing ? "취소" : `+ 부위 추가 (${ADDS.length}/${MAX_ADD})`;
  $("#addPart").classList.toggle("on", placing);
  $("#addPart").disabled = !placing && ADDS.length >= MAX_ADD;
  $("#addHint").textContent = placing ? "옷 그림에서 원하는 위치를 눌러 주세요." : other ? `${face === "front" ? "뒷면" : "앞면"}에 추가한 부위 ${other}곳이 있어요.` : "목록에 없는 부위는 그림에 핀을 찍어 추가해요.";
}
function finder(b) { // 찍을 곳: 카메라 초점처럼 네 모서리 꺾쇠 + 가운데 작은 +
  const p = Math.min(b.width, b.height) * .18, X = b.x - p, Y = b.y - p, W = b.width + p * 2, H = b.height + p * 2;
  const L = Math.min(W, H) * .28, cx = b.x + b.width / 2, cy = b.y + b.height / 2, c = Math.min(W, H) * .06;
  const d = `M${X},${Y + L}V${Y}H${X + L}M${X + W - L},${Y}H${X + W}V${Y + L}M${X + W},${Y + H - L}V${Y + H}H${X + W - L}M${X + L},${Y + H}H${X}V${Y + H - L}`;
  return `<path class="finder" d="${d}" fill="none" stroke="#2B2BFF" stroke-width="2.5" stroke-linecap="square" vector-effect="non-scaling-stroke"/><path d="M${cx - c},${cy}H${cx + c}M${cx},${cy - c}V${cy + c}" stroke="#2B2BFF" stroke-width="1.2" opacity=".8" vector-effect="non-scaling-stroke"/>`;
}
function exampleSvg(id) { // 예시 사진 자리: 옷 사진, 또는 그 부위를 확대
  const whole = { full_front: "front", full_back: "back", full_side: "side" }[id];
  const src = whole ? draw[whole].img : id === "fabric" ? "garments/fabric.webp" : "";
  if (src) return `<div class="ex"><img src="${src}" alt="" loading="lazy"><span>예시</span></div>`;
  const fc = draw.front.regions[id] ? "front" : draw.back.regions[id] ? "back" : null;
  if (!fc) return "";
  const tmp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  tmp.style.cssText = "position:absolute;visibility:hidden"; document.body.appendChild(tmp);
  tmp.innerHTML = `<path d="${draw[fc].regions[id][0]}"/>`; // 좌우 한 쌍이면 한쪽만 확대
  const b = tmp.getBBox(); tmp.remove();
  const w = Math.max(b.width, b.height) * 1.6 + 70, hh = w * 1.1875, cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  return `<div class="ex"><svg viewBox="${cx - w / 2} ${cy - hh / 2} ${w} ${hh}" preserveAspectRatio="xMidYMid slice"><image href="${draw[fc].img}" x="0" y="0" width="400" height="500"/>${finder(b)}</svg><span>예시</span></div>`;
}
const NEED = { req: "필수", ifany: "있으면 필수", opt: "선택" };
function addHead(s) { // 부위 추가 칸: 이름 고르기 + 보는 방향
  const a = s.added, dict = C.dictionary[cat.group];
  const opts = dict.map((d) => `<option value="${d.part}" ${a.part === d.part && a.name === d.name ? "selected" : ""}>${esc(d.name)}</option>`).join("");
  const custom = a.part === "OTHER";
  return `<div class="pick"><select data-act="pname" data-id="${s.id}" aria-label="부위 이름"><option value="" ${!a.part ? "selected" : ""} disabled>부위 고르기</option>${opts}<option value="OTHER" ${custom ? "selected" : ""}>목록에 없어요 (직접 적기)</option></select>
    ${custom ? `<input data-act="pcustom" data-id="${s.id}" maxlength="20" placeholder="예: 허벅지 패치" value="${esc(a.name)}" aria-label="부위 이름 직접 입력">` : ""}</div>
    <div class="dirs">${DIRS.map((d) => `<button data-act="dir" data-id="${s.id}" data-d="${d}" class="${a.dir === d ? "on" : ""}">${d}</button>`).join("")}</div>`;
}
function card(s, hot) {
  const st = S[s.id], max = s.max || 3;
  const shots = st.photos.map((p, i) => `<div class="shot has"><img src="${p}" alt=""><button class="x" data-act="del" data-id="${s.id}" data-i="${i}" aria-label="삭제">×</button></div>`).join("");
  const add = st.none ? "" : st.photos.length === 0
    ? `<button class="shot" data-act="add" data-id="${s.id}"><span class="shot-ico" aria-hidden="true"></span><b>사진 올리기</b><small>눌러서 고르기</small></button>`
    : st.photos.length < max ? `<button class="shot add" data-act="add" data-id="${s.id}" title="다른 각도 추가" aria-label="다른 각도 사진 추가">+</button>` : "";
  const emphOn = !!st.emph;
  return `<div class="card ${active === s.id ? "act" : ""} ${emphOn && st.photos.length ? "s" : ""}" data-card="${s.id}">
    <div class="t">${s.added ? `<span class="pinno">${s.no}</span>` : ""}<b>${esc(s.name)}</b><span class="need n-${s.need}">${NEED[s.need]}</span>${hot.includes(s.id) ? `<span class="hot">많이 찍는 부위</span>` : ""}${s.added ? `<button class="del-add" data-act="deladd" data-id="${s.id}">삭제</button>` : ""}</div>
    ${s.added ? addHead(s) : ""}
    <p class="tip">${s.added ? (st.photos.length ? "다른 각도는 +로 2장까지" : "이 부분을 가까이 찍어 올려 주세요. 핀만 찍고 사진이 없으면 결과물에 들어가지 않아요.") : (TIP_ID[s.id] || TIPS[s.parts?.[0]] || TIPS.OTHER) + (st.photos.length ? " · 다른 각도는 +로 2장까지" : "")}</p>
    ${st.none ? "" : `<div class="shots">${st.photos.length || s.added ? "" : exampleSvg(s.id)}${shots}${add}</div>`}
    <div class="row2">
      ${s.need === "ifany" ? `<label class="none-chk"><input type="checkbox" data-act="none" data-id="${s.id}" ${st.none ? "checked" : ""}> 이 옷에는 없어요</label>` : ""}
      ${st.none || s.id.startsWith("full_") ? "" : `<button class="emph-btn ${emphOn ? "on" : ""}" data-act="emph" data-id="${s.id}">★ 이 부분 강조</button>`}
    </div>
    ${emphOn && !st.none ? `<div class="emph"><p>어떤 점을 보여 주고 싶나요? 누끼를 신청하면 이 부위가 세부 컷 한 자리에 들어가요.</p>
      <div class="types">${EMPH_TYPES.map((t) => `<button data-act="type" data-id="${s.id}" data-t="${t}" class="${st.emph.type === t ? "on" : ""}">${t}</button>`).join("")}</div>
      <input data-act="memo" data-id="${s.id}" maxlength="80" placeholder="한 줄 메모 (예: 새 봉제 방식이라 박음질이 보이게)" value="${esc(st.emph.memo)}" aria-label="강조 메모"></div>` : ""}
  </div>`;
}
function renderCards() {
  const hot = hotRank();
  const f = draw[face];
  // 이 면에 그림 영역이 있는 칸 + 그림에 영역이 없는 칸(앞면에서 보여 줌) + 이 면에 찍은 추가 부위
  const here = [...sil.slots.filter((s) => f.regions[s.id] || (face === "front" && !hasRegion(s.id))), ...allSlots().filter((s) => s.added && s.face === face)];
  const anchors = {};
  for (const s of here) anchors[s.id] = regionBox(face, s.id);
  const L = [], R = [];
  here.sort((a, b) => (anchors[a.id]?.cy ?? 9e3) - (anchors[b.id]?.cy ?? 9e3)).forEach((s) => {
    const a = anchors[s.id];
    if (a && !a.multi && a.cx < 185) L.push(s); else if (a && !a.multi && a.cx > 215) R.push(s); else (L.length <= R.length ? L : R).push(s);
  });
  // 휴대폰에서는 필수 먼저
  const mobile = matchMedia("(max-width: 860px)").matches;
  if (mobile) { const all = [...L, ...R].sort((a, b) => "req ifany opt".indexOf(a.need) - "req ifany opt".indexOf(b.need)); L.length = 0; R.length = 0; L.push(...all); }
  $("#colL").innerHTML = L.map((s) => card(s, hot)).join("");
  $("#colR").innerHTML = R.map((s) => card(s, hot)).join("");
  $("#wholeGrid").innerHTML = C.common.filter((s) => s.id !== "extra").map((s) => card({ ...s, parts: s.part ? [s.part] : [] }, [])).join("");
}
// 부위 중심점. 조각이 여러 개면(양쪽 소매 등) side 쪽 조각을 쓴다. 그림에 없으면 null
function regionBox(fc, id, side) {
  const ad = ADDS.find((a) => a.id === id); if (ad) return { cx: ad.pin.x, cy: ad.pin.y, multi: false };
  if (!draw[fc].regions[id]) return null;
  const tmp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  tmp.style.cssText = "position:absolute;visibility:hidden"; document.body.appendChild(tmp);
  const boxes = draw[fc].regions[id].map((d) => { tmp.innerHTML = `<path d="${d}"/>`; const b = tmp.getBBox(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; });
  tmp.remove();
  if (boxes.length === 1) return { ...boxes[0], multi: false };
  boxes.sort((a, b) => a.cx - b.cx);
  const pick = side === "R" ? boxes[boxes.length - 1] : side === "L" ? boxes[0] : { cx: 200, cy: boxes[0].cy };
  return { ...pick, multi: true };
}
function drawLeaders() {
  const svg = $("#leaders"); if (!svg || $("#s2").hidden) return;
  const st = $("#stage").getBoundingClientRect(), g = $("#garment");
  const m = g.getScreenCTM(); let h = "";
  if (getComputedStyle(svg).display !== "none" && m) {
    document.querySelectorAll("#colL .card, #colR .card").forEach((c) => {
      const id = c.dataset.card, left = !!c.closest("#colL");
      if (id !== hover) return;
      const a = regionBox(face, id, left ? "L" : "R"); if (!a) return;
      const p = new DOMPoint(a.cx, a.cy).matrixTransform(m);
      const r = c.getBoundingClientRect();
      if (r.top + 24 < 64 || r.top + 24 > innerHeight - 70) return; // 화면 밖 칸의 선은 그림을 가로지르지 않게 생략
      const x1 = (left ? r.right : r.left) - st.left, y1 = r.top + 24 - st.top, x2 = p.x - st.left, y2 = p.y - st.top;
      const mx = left ? x1 + 20 : x1 - 20;
      h += `<path d="M${x1},${y1} L${mx},${y1} L${x2},${y2}"/><circle cx="${x2}" cy="${y2}" r="4"/>`;
    });
  }
  svg.innerHTML = h;
}
// 누끼 7컷 배정: 전체 앞 · 전체 뒤 + 세부 5 (강조 먼저 → 올린 부위를 많이 찍는 순서로 → 부족하면 보완)
function allocate() {
  const cuts = [{ id: "full_front", name: "전체 앞" }, { id: "full_back", name: "전체 뒤" }].map((c) => ({ ...c, src: S[c.id].photos.length ? "업로드" : "아직", img: S[c.id].photos[0] }));
  const pool = allSlots().filter((s) => !["full_front", "full_back", "full_side"].includes(s.id) && S[s.id].photos.length && !S[s.id].none);
  const em = pool.filter((s) => S[s.id].emph).sort((a, b) => S[a.id].emph.at - S[b.id].emph.at);
  const rest = pool.filter((s) => !S[s.id].emph).sort((a, b) => score(b.parts.length ? b.parts : ["FABRIC"]) - score(a.parts.length ? a.parts : ["FABRIC"]));
  const det = [...em.map((s) => ({ ...s, src: "강조" })), ...rest.map((s) => ({ ...s, src: "업로드" }))].slice(0, 5);
  while (det.length < 5) det.push({ id: "fill", name: !det.some((d) => d.parts?.includes("FABRIC")) && !det.some((d) => d.name === "원단(전체 사진에서)") ? "원단(전체 사진에서)" : "추가 각도(올린 사진에서)", src: "보완" });
  return [...cuts, ...det.map((d) => ({ id: d.id, name: d.name, src: d.src, img: d.id !== "fill" ? S[d.id].photos[0] : null, type: S[d.id]?.emph?.type }))];
}
function renderCuts() {
  $("#cutRow").innerHTML = allocate().map((c, i) => `<li><div class="th">${c.img ? `<img src="${c.img}" alt="">` : i + 1}</div><b>${esc(i < 2 ? c.name : "세부 · " + c.name)}</b><span class="src ${c.src === "강조" ? "s" : c.src === "보완" ? "f" : ""}">${c.src === "강조" ? "★ 강조" + (c.type ? " · " + c.type : "") : c.src === "보완" ? "올린 사진으로 보완" : c.src === "아직" ? "사진을 기다려요" : "올린 사진"}</span></li>`).join("");
}
function photoStatus(all, slots) {
  const req = all.filter((s) => s.need === "req"), ifany = all.filter((s) => s.need === "ifany"), opt = all.filter((s) => s.need === "opt");
  const ok = (s) => slots[s.id].photos.length > 0 || slots[s.id].none;
  const missing = [...req, ...ifany].filter((s) => !ok(s));
  const unnamed = all.some((s) => s.added && slots[s.id].photos.length && !s.added.name);
  return { req, ifany, opt, ok, missing, unnamed };
}
function progress() {
  const all = allSlots();
  const { req, ifany, opt, ok, missing, unnamed } = photoStatus(all, S);
  const r = req.filter(ok).length, i = ifany.filter(ok).length, o = opt.filter((s) => S[s.id].photos.length).length;
  const e = all.filter((s) => S[s.id].emph).length;
  $("#prog").innerHTML = `<span>필수 <b>${r}/${req.length}</b></span><span>있으면 필수 <b>${i}/${ifany.length}</b></span><span>선택 <b>${o}/${opt.length}</b></span><span>★ 강조 <b>${e}/${MAX_EMPH}</b></span>`;
  $("#barMsg").textContent = missing.length ? `남은 칸: ${missing.slice(0, 3).map((s) => s.name).join(", ")}${missing.length > 3 ? ` 외 ${missing.length - 3}개` : ""}`
    : unnamed ? "추가한 부위의 이름을 골라 주세요." : "필요한 사진이 다 모였어요.";
}
function render() { renderGarment(); renderCards(); renderStep(); renderCuts(); progress(); requestAnimationFrame(drawLeaders); }

// 이벤트
document.querySelectorAll(".face button").forEach((b) => (b.onclick = () => { face = b.dataset.face; active = null; render(); }));
$("#addPart").onclick = () => { placing = !placing; render(); };
$("#garment").addEventListener("click", (e) => {
  if (placing) {
    const g = $("#garment"), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.getScreenCTM().inverse());
    if (!$("#garment .ol").isPointInFill(pt)) { $("#addHint").textContent = "옷 안쪽을 눌러 주세요."; return; }
    const id = "add_" + ++addSeq;
    ADDS.push({ id, part: "", name: "", dir: face === "front" ? "앞" : "뒤", pin: { face, x: Math.round(pt.x), y: Math.round(pt.y) } });
    S[id] = blank(); placing = false; active = id; render();
    document.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const r = e.target.closest(".rg, .pin"); if (!r) return;
  active = r.dataset.id; render();
  document.querySelector(`[data-card="${active}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
});
let pending = null;
$("#file").onchange = (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !pending || testFilling || screen !== 2) return;
  const okType = /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name);
  if (!okType) { alert("사진 파일(jpg·png·heic·webp)만 올릴 수 있어요."); pending = null; return; }
  if (f.size > MAX_FILE) { alert("사진 1장은 30MB까지 올릴 수 있어요."); pending = null; return; }
  if (countPhotos(S) >= 200) { alert("이 옷에는 사진을 더 올릴 수 없어요."); pending = null; return; }
  const first = !S[pending].photos.length, upId = pending;
  S[pending].photos.push(URL.createObjectURL(f)); S[pending].files.push(f);
  active = slotById(pending).region ? pending : active; pending = null; render();
  if (first) stepAuto(upId);
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "INPUT" || b.tagName === "SELECT" || testFilling) return;
  const id = b.dataset.id, st = S[id];
  if (b.dataset.act === "add") { pending = id; $("#file").click(); }
  if (b.dataset.act === "del") { const i = +b.dataset.i; releaseEditPhotos({ [id]: { photos: [st.photos[i]] } }); st.photos.splice(i, 1); st.files.splice(i, 1); render(); }
  if (b.dataset.act === "emph") {
    if (!st.emph && Object.values(S).filter((x) => x.emph).length >= MAX_EMPH) { alert(`강조는 ${MAX_EMPH}곳까지 할 수 있어요.`); return; }
    st.emph = st.emph ? null : { type: null, memo: "", at: Date.now() }; active = id; render();
  }
  if (b.dataset.act === "type") { st.emph.type = b.dataset.t; render(); }
  if (b.dataset.act === "dir") { ADDS.find((a) => a.id === id).dir = b.dataset.d; render(); }
  if (b.dataset.act === "deladd") { releaseEditPhotos({ [id]: st }); ADDS = ADDS.filter((a) => a.id !== id); delete S[id]; if (active === id) active = null; render(); }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.act === "pname") { const a = ADDS.find((x) => x.id === t.dataset.id), d = C.dictionary[cat.group].find((x) => x.part === t.value);
    a.part = t.value; a.name = d ? d.name : ""; render(); if (!d) document.querySelector(`[data-act="pcustom"][data-id="${a.id}"]`)?.focus(); return; }
  if (t.dataset.act === "none") { const s = S[t.dataset.id]; s.none = t.checked; if (t.checked) { releaseEditPhotos({ [t.dataset.id]: s }); s.photos = []; s.files = []; s.emph = null; } render(); }
});
document.addEventListener("input", (e) => { const t = e.target; if (t.dataset.act === "memo") S[t.dataset.id].emph.memo = t.value;
  if (t.dataset.act === "pcustom") { const i = ADDS.findIndex((x) => x.id === t.dataset.id); ADDS[i].name = t.value.trim();
    t.closest(".card").querySelector(".t b").textContent = addName(ADDS[i], i); renderCuts(); progress(); } });
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (screen === 2) render(); }, 80); });
addEventListener("scroll", () => { if (screen === 2) drawLeaders(); }, { passive: true });
document.addEventListener("pointerover", (e) => { // 부위나 그 칸에 마우스(터치)가 가면 그 하나만 옅게 표시
  const el = e.target.closest?.("#garment .rg, #garment .pin, #colL .card, #colR .card");
  const id = el ? el.dataset.id || el.dataset.card : null;
  if (id === hover) return;
  hover = id;
  document.querySelectorAll("#garment .rg").forEach((p) => p.classList.toggle("hv", p.dataset.id === id));
  if (screen === 2) drawLeaders();
});

// ---------- 옷 색상 (선택) ----------
const SWATCHES = [["검정", "#111111"], ["차콜", "#3A3A3C"], ["회색", "#9A9A9E"], ["흰색", "#FFFFFF"], ["아이보리", "#F3EEE1"], ["베이지", "#CDB99A"],
  ["브라운", "#6B4A34"], ["카키", "#7A7352"], ["올리브", "#55603A"], ["초록", "#2F6B45"], ["네이비", "#1F2A44"], ["파랑", "#2B5CC4"],
  ["하늘", "#A9C8E8"], ["빨강", "#C3302B"], ["버건디", "#6E2233"], ["분홍", "#EFB7C3"]];
const toHex = (v) => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim()); if (!m) return "";
  return "#" + (m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1]).toUpperCase(); };
const chip = (hex) => `<i class="chip" style="background:${hex}"></i>`;
const colorText = (col) => [col?.main && `${chip(col.main)}${col.main}`, col?.accent && `${chip(col.accent)}${col.accent} ${esc(col.where)}`].filter(Boolean).join(" · ");
function colorProblem() {
  if ([...document.querySelectorAll("#colors .hex")].some((el) => el.value.trim() && !toHex(el.value))) return "색상 코드는 #1F2A44처럼 적어 주세요.";
  return COL.accent && !COL.where.trim() ? "포인트 색이 어디의 색인지 적어 주세요." : "";
}
const colorName = (hex) => (SWATCHES.find(([, h]) => h === hex) || ["직접 고른 색"])[0];
function renderColors(typing) {
  for (const row of document.querySelectorAll("#colors .color-row")) {
    const v = COL[row.dataset.color], text = $(".hex", row), head = $(".c-head", row);
    if (head) {
      $(".c-chip", head).style.background = v || "";
      $(".c-chip", head).classList.toggle("none", !v);
      $(".c-name", head).textContent = v ? colorName(v) : row.dataset.color === "main" ? "골라 주세요" : "있을 때만 골라 주세요";
      $(".c-code", head).textContent = v || "";
      row.classList.toggle("has", !!v);
      if (row.dataset.color === "accent") { if (v) row.classList.add("added"); else if (!row.classList.contains("open") && !COL.where) row.classList.remove("added"); }
    }
    if (text !== typing) text.value = v;
    $("input[type=color]", row).value = v || "#ffffff";
    $("input[type=color]", row).classList.toggle("empty", !v);
    row.querySelectorAll("[data-hex]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.hex === v));
  }
  $("#accentWhere").value = COL.where;
  $("#colorMsg").textContent = "";
}
document.querySelectorAll("#colors .color-row").forEach((row) => {
  const key = row.dataset.color;
  $(".swatches", row).innerHTML = SWATCHES.map(([name, hex]) => `<button type="button" data-hex="${hex}" title="${name}" aria-label="${name}" aria-pressed="false"><i style="background:${hex}"></i><span>${name}</span></button>`).join("");
  // 머리 줄: 휴대폰은 눌러서 펼치기, PC는 고른 색 이름 + 코드로 입력·지우기
  const h4 = $("h4", row), label = h4.firstChild.textContent.trim();
  const head = document.createElement("div"); head.className = "c-head";
  head.innerHTML = `<button type="button" class="c-tog" aria-expanded="false"><span class="c-lab">${label}</span><span class="c-chip none"></span><span class="c-name"></span><span class="c-code mono"></span><span class="c-chev" aria-hidden="true"></span></button>
    <span class="c-acts"><button type="button" class="c-codebtn">코드로 입력</button><button type="button" class="c-clear" data-color-clear>지우기</button></span>`;
  h4.after(head);
  const body = document.createElement("div"); body.className = "c-body";
  [...row.children].filter((el) => el !== h4 && el !== head).forEach((el) => body.appendChild(el));
  row.appendChild(body);
  if (key === "accent") { const add = document.createElement("button"); add.type = "button"; add.className = "c-add"; add.innerHTML = "+ 포인트 색 추가 <small>스티치·단추·로고처럼 다른 색이 있을 때</small>"; row.insertBefore(add, h4); add.onclick = () => { row.classList.add("added", "open"); $(".c-tog", row).setAttribute("aria-expanded", "true"); }; }
  $(".c-tog", row).onclick = () => { const o = row.classList.toggle("open"); $(".c-tog", row).setAttribute("aria-expanded", o); };
  $(".c-codebtn", row).onclick = () => { row.classList.toggle("code"); if (row.classList.contains("code")) $(".hex", row).focus(); };
  row.addEventListener("click", (e) => {
    const b = e.target.closest("[data-hex], [data-color-clear]"); if (!b) return;
    COL[key] = b.dataset.hex || ""; renderColors();
    if (b.dataset.hex && matchMedia("(max-width: 860px)").matches) setTimeout(() => { row.classList.remove("open"); $(".c-tog", row).setAttribute("aria-expanded", "false"); }, 260);
  });
  $("input[type=color]", row).addEventListener("input", (e) => { COL[key] = e.target.value.toUpperCase(); renderColors(); });
  $(".hex", row).addEventListener("input", (e) => { COL[key] = toHex(e.target.value); renderColors(e.target); });
});
$("#accentWhere").addEventListener("input", (e) => { COL.where = e.target.value; $("#colorMsg").textContent = ""; });

// ---------- 0. 신청 의류 (신청 전, 이 기기에만 저장) ----------
// 의류 A … Z, 그다음은 AA, AB …
// 브랜드가 붙인 옷 이름이 있으면 그걸 쓰고, 없으면 의류 A·B…
const labelOf = (i) => LIST[i]?.title?.trim() || garmentName(i);
const titleWidth = (t) => `${Math.max(4, [...t].reduce((w, c) => w + (/[ -~]/.test(c) ? .55 : 1), 0) + .6)}em`;
const garmentName = (i) => "의류 " + (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + (i % 26));
function newGarment(pkg = "") {
  lastDraftTime = Math.max(Date.now(), lastDraftTime + 1);
  const entropy = crypto.getRandomValues(new Uint32Array(2)).join("-");
  return { id: `${lastDraftTime}-${entropy}`, pkg, state: null, dismissed: false };
}

function storageUnavailable() {
  $("#draftNotice").textContent = "브라우저에 임시저장할 수 없어요. 이 창을 열어 두고 신청해 주세요.";
}
async function writeDrafts(action) {
  if (!db) return false;
  try {
    await Drafts.run(db, "readwrite", action);
    return true;
  } catch {
    $("#draftNotice").textContent = "최근 변경을 브라우저에 임시저장하지 못했어요. 이 창을 열어 두고 신청해 주세요.";
    return false;
  }
}
function persist(g) {
  const state = g.state;
  if (!state) return writeDrafts((store) => store.put(g));
  // 미리보기 주소는 이 페이지에서만 유효하다. 실제 사진 파일을 저장한다.
  const slots = Object.fromEntries(Object.entries(state.S).map(([id, s]) =>
    [id, { files: s.files, none: s.none, emph: s.emph }]));
  return writeDrafts((store) => store.put({ ...g, state: { ...state, S: slots } }));
}
function restore(g) {
  if (g.state) {
    for (const s of Object.values(g.state.S)) s.photos = s.files.map((file) => URL.createObjectURL(file));
  }
  return g;
}

const listEstimate = () => estimateOrder(LIST.filter((g) => g.pkg).map((g) => [g.pkg, 1]));
function photosReady(g) {
  if (!g.state) return false;
  const { catCode, S, ADDS } = g.state;
  const { missing, unnamed } = photoStatus(slotsFor(C.silhouettes[C.categories[catCode].silhouette], ADDS), S);
  return !missing.length && !unnamed;
}
function contents(product) {
  return PRODUCT_OPTIONS.filter(({ field }) => product[field]).map(({ label, field, unit }) =>
    `${label} ${product[field]}${unit}`).join(" + ");
}
function recommendation(g, discount) {
  if (!g.pkg || g.pkg === "full" || g.dismissed) return "";
  const product = PRODUCTS[g.pkg];
  const extra = Object.fromEntries(PRODUCT_OPTIONS.map(({ field }) => [field, PRODUCTS.full[field] - product[field]]));
  const diff = estimateOrder(LIST.filter((x) => x.pkg).map((x) => [x === g ? "full" : x.pkg, 1])).total - listEstimate().total;
  return `<div class="upgrade">
    <p>${contents(extra)}을 더하면 <b>풀 패키지</b> · +${won(diff)}${discount ? " (할인 적용)" : ""}</p>
    <button class="upgrade-go" data-list="upgrade" type="button">바꾸기</button>
    <button class="draft-link upgrade-close" data-list="dismiss" type="button" aria-label="풀 패키지 추천 닫기">×</button>
  </div>`;
}
function garmentCard(g, i, discount) {
  const product = PRODUCTS[g.pkg];
  const slots = g.state?.S;
  const photos = slots ? ["full_front", "full_back", "full_side", ...Object.keys(slots).filter((id) => !id.startsWith("full_"))]
    .flatMap((id) => (slots[id]?.photos || []).map((url, j) => ({ url, name: slots[id].files[j].name }))) : [];
  const thumbnails = photos.map(({ url, name }) => `<img loading="lazy" src="${url}" alt="${esc(name || "옷 사진")}" title="${esc(name)}">`);
  const kind = g.state ? esc(C.categories[g.state.catCode].name) + (photos.length ? "" : " · 사진 아직") : "종류 · 사진 아직";
  const ARROW = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const TRASH = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>';
  return `<article class="draft-card" data-id="${g.id}">
    <div class="draft-head"><h2><span class="draft-nm">${esc(labelOf(i))}</span><span class="draft-kind">${kind}</span></h2><div>
      ${photosReady(g) ? `<span class="nk-chip ok">사진 완료</span><button class="draft-link draft-go" data-list="edit" type="button">수정 ${ARROW}</button>` : `<span class="nk-chip">사진 필요</span>`}
      <button class="draft-link draft-del" data-list="delete" type="button" aria-label="${labelOf(i)} 삭제">${TRASH}</button>
    </div></div>
    ${photos.length ? `<p class="draft-photo-count">사진 ${photos.length}장${photosReady(g) ? "" : " · 확인할 칸이 있어요"}</p><div class="draft-photos">${thumbnails.slice(0, 4).join("")}</div>` : ''}
    ${photos.length > 4 ? `<details class="draft-more"><summary>사진 ${photos.length - 4}장 더 보기</summary><div class="draft-photos">${thumbnails.slice(4).join("")}</div></details>` : ""}
    ${colorText(g.state?.color) ? `<p class="draft-photo-count">색 ${colorText(g.state.color)}</p>` : ""}
    ${photosReady(g) ? "" : `<button class="btn nk-card-cta" data-list="edit" type="button">${g.state ? "남은 사진 올리기" : "옷 종류 고르고 사진 올리기"} ${ARROW}</button>`}
    <div class="draft-price" aria-live="polite">${product ? `<span>누끼컷 · 앞·뒤·디테일 7컷</span><strong>확인 후 안내</strong>` : "<span>위에서 상품을 골라 주세요.</span>"}</div>
  </article>`;
}
function renderList() {
  lkStart = { mode: "make", pkg: "nukki" };
  lkApplyPkg(); lkRenderStart();
  $("#startPick").hidden = true; $("#closetBox").hidden = true; $("#makeBox").hidden = false;
  if (LIST.length > PR.nukki.pkg) { PR.nukki.pkg = LIST.length; prSave(); } // 칸보다 많이 담으면 수량을 늘린다
  const qty = PR.nukki.pkg, filled = LIST.length, ready = LIST.filter((g) => g.pkg && photosReady(g)).length;
  $("#planNote").innerHTML = "받은 누끼컷은 <b>내 옷장</b>에 담겨요. 그 옷으로 컨셉샷·영상을 신청할 수 있어요.";
  $("#nkHead").innerHTML = `<div class="pk-head"><div><p>누끼 ${qty}벌 ${PR_TIERS.nukki.includes(qty) ? "패키지" : "· 원하는 수량"}</p><b>${qty}칸 중 ${filled}칸 채웠어요</b></div><button type="button" class="pr-link" id="nkQty">수량 바꾸기</button></div>
    <div class="pk-prog"><span style="width:${Math.round(filled / qty * 100)}%"></span></div>`;
  $("#nkQty").onclick = () => { pkRender(); go(10); };
  const { discount } = listEstimate();
  const expanded = new Set([...document.querySelectorAll("#draftList details[open]")].map((el) => el.closest(".draft-card").dataset.id));
  const slots = [];
  for (let k = filled; k < qty; k++) slots.push(`<div class="nk-slot${k === filled ? " next" : ""}"><span class="nk-ph" aria-hidden="true"></span><span class="nk-t"><b>${k === filled ? "다음에 담을 옷" : "아직 비어 있어요"}</b><small>옷 종류 · 사진 · 옷 이름</small></span><button type="button" class="nk-add" data-list="add">＋ 옷 담기</button></div>`);
  $("#draftList").innerHTML = LIST.map((g, i) => garmentCard(g, i, discount)).join("") + slots.join("")
    + (filled < qty ? `<p class="nk-part">${qty}칸을 모두 채우면 결제할 수 있어요</p>` : "");
  document.querySelectorAll("#draftList details").forEach((el) => { el.open = expanded.has(el.closest(".draft-card").dataset.id); });
  $("#clearDrafts").hidden = !LIST.length;
  $("#addGarment").hidden = filled < qty;
  $("#addGarment").lastChild.textContent = "옷 한 벌 더 추가 (수량 +1)";
  $("#s0").classList.toggle("nk-is-empty", false);
  const t = $("#toInfo");
  if (filled < qty) { t.dataset.mode = "add"; t.textContent = filled ? "다음 옷 담기" : "첫 옷 담기"; t.disabled = false; }
  else { t.dataset.mode = ""; t.textContent = ready === filled ? "결제하기" : "남은 사진 올리기"; t.disabled = !filled; }
  $("#listMsg").textContent = "";
  $("#planCount").textContent = `누끼 ${qty}벌 · ${filled}/${qty}칸 · 누끼 ${qty * 7}컷`;
  $("#planTotal").textContent = "확인 후 안내";
  $("#planRows").innerHTML = `<li><span>누끼 ${qty}벌 ${PR_TIERS.nukki.includes(qty) ? "패키지" : ""}</span><b>확인 후 안내</b></li><li><span>채운 칸</span><b>${filled} / ${qty}</b></li><li><span>사진 준비</span><b>${ready} / ${filled}벌</b></li>`;
}
function renderClosetSum() { // 누끼컷은 이미 있어요: 내 옷장에서 고른 옷 요약
  const used = lkUsable();
  $("#toInfo").textContent = "다음: 컷별 조합";
  $("#toInfo").disabled = !used.length;
  $("#listMsg").textContent = "";
  $("#planNote").innerHTML = "컷마다 입힐 옷과 추가 컷은 다음 단계 <b>컷별 조합</b>에서 정해요.";
  $("#planCount").textContent = used.length ? `내 옷장 ${used.length}벌 · 컨셉샷 ${LK_BASE.concept}컷 · 숏폼 ${LK_BASE.video}편` : "내 옷장에서 옷을 골라 주세요";
  $("#planTotal").textContent = "확인 후 안내";
  $("#planRows").innerHTML = used.map((c) => `<li><span>${esc(c.name)} · 내 옷장</span><b>—</b></li>`).join("");
}
function resetEditor() {
  editing = null; cat = null; catCode = null; S = {}; ADDS = []; COL = noColor(); pending = null; addSeq = 0;
}
function showList() { resetEditor(); renderList(); go(0); }
function keepGarment() {
  const g = editing;
  releasePhotos(g.state?.S || {}, S);
  g.state = { catCode, S, ADDS, color: { ...COL, where: COL.accent ? COL.where.trim() : "" } };
  if (!LIST.includes(g)) LIST.push(g);
  return persist(g);
}

$("#addGarment").onclick = () => editGarment(newGarment(lkStart.pkg));
$("#clearDrafts").onclick = () => {
  if (!confirm("임시저장한 옷과 사진을 모두 지울까요?")) return;
  LIST.forEach((g) => releasePhotos(g.state?.S || {}));
  LIST = [];
  writeDrafts((store) => store.clear());
  renderList();
  $("#addGarment").focus();
};
let titleTimer = 0;
$("#gName")?.addEventListener("input", (e) => { if (editing) { editing.title = e.target.value.replace(/\s+/g, " ").slice(0, 30); document.querySelectorAll("[data-garment]").forEach((el) => { el.textContent = editing.title.trim() || el.textContent; }); } });
$("#draftList").addEventListener("input", (e) => {
  const t = e.target.closest("[data-title]"); if (!t) return;
  const g = LIST.find((row) => row.id === t.closest(".draft-card").dataset.id); if (!g) return;
  g.title = t.value.replace(/\s+/g, " ").slice(0, 30);
  t.style.width = titleWidth(t.value || t.placeholder);
  clearTimeout(titleTimer); titleTimer = setTimeout(() => persist(g), 400);
});
$("#draftList").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-title]")) e.target.blur(); });
$("#draftList").addEventListener("focusout", (e) => { const t = e.target.closest?.("[data-title]"); if (t) { t.value = t.value.trim(); const g = LIST.find((row) => row.id === t.closest(".draft-card").dataset.id); if (g) { g.title = t.value; persist(g); requestAnimationFrame(() => { if (!document.activeElement?.matches?.("[data-title]")) renderList(); }); } } });
$("#draftList").onclick = (e) => {
  const button = e.target.closest("[data-list]");
  if (!button) return;
  if (button.dataset.list === "add") { $("#addGarment").click(); return; }
  const id = button.closest(".draft-card").dataset.id;
  const g = LIST.find((row) => row.id === id);
  const action = button.dataset.list;
  if (action === "edit") { editGarment(g); return; }
  if (action === "delete") {
    if (countPhotos(g.state?.S || {}) && !confirm("이 옷과 올린 사진을 목록에서 지울까요?")) return;
    releasePhotos(g.state?.S || {});
    LIST = LIST.filter((row) => row !== g);
    writeDrafts((store) => store.delete(id));
  } else {
    if (action === "upgrade") g.pkg = "full";
    if (action === "dismiss") g.dismissed = true;
    persist(g);
  }
  renderList();
  ($(`[data-id="${id}"] [data-list="edit"]`) || $("#addGarment")).focus({ preventScroll: true });
};
$("#draftList").onchange = (e) => {
  const choice = e.target;
  if (!choice.matches("[data-option]")) return;
  const card = choice.closest(".draft-card");
  const g = LIST.find((row) => row.id === card.dataset.id);
  const options = [...card.querySelectorAll("[data-option]:checked")].map((el) => el.dataset.option);
  g.pkg = productFor(options);
  persist(g);
  renderList();
  if (g.pkg === "full" && !options.includes("cutout")) $("#listMsg").textContent = "컨셉샷과 숏폼을 함께 고르면 풀 패키지로 적용돼요(누끼 7컷 포함).";
  $(`[data-id="${g.id}"] [data-option="${choice.dataset.option}"]`).focus({ preventScroll: true });
};
$("#saveGarment").onclick = async () => {
  if (testFilling || !editing) return;
  const bad = colorProblem();
  $("#colorMsg").textContent = bad;
  if (bad) { $("#colors").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  const button = $("#saveGarment");
  button.disabled = true;
  $("#s2").inert = true;
  await keepGarment();
  showList();
  $("#s2").inert = false;
  button.disabled = false;
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-nav]"); if (!b || testFilling) return;
  if (b.dataset.nav === "list") { releaseEditPhotos(S); showList(); }
  if (b.dataset.nav === "cat") { renderCats(); go(1); }
});

// ---------- 3. 신청 정보 ----------
$("#toInfo").onclick = () => {
  if ($("#toInfo").dataset.mode === "add") { $("#addGarment").click(); return; }
  if (lkStart.mode === "own") {
    if (!lkUsable().length) { $("#listMsg").textContent = "내 옷장에서 이번에 쓸 옷을 골라 주세요."; return; }
    go(6); return;
  }
  if (!LIST.length) { $("#listMsg").textContent = "옷을 추가해 사진을 올려 주세요."; return; }
  const i = LIST.findIndex((g) => !g.pkg || !photosReady(g));
  if (i >= 0) {
    const g = LIST[i];
    $("#listMsg").textContent = `${labelOf(i)}${g.pkg ? "의 필요한 사진과 부위 정보를 채워 주세요." : "에 필요한 상품을 골라 주세요."}`;
    const card = $(`[data-id="${g.id}"]`);
    $(g.pkg ? '[data-list="edit"]' : "[data-option]", card).focus();
    return;
  }
  if (lkNeedsPlan()) { go(6); return; }
  renderSum(); go(3);
};
$("#back2").onclick = () => (PR.p && PR.p !== "nukki" ? go(8) : lkNeedsPlan() ? go(6) : showList());
function renderSum() {
  if (PR.p && PR.p !== "nukki") { $("#orderSum").innerHTML = prSumHtml(); return; }
  if (lkStart.mode === "own") {
    const used = lkClosetForOrder();
    $("#orderSum").innerHTML = `<b>내 옷장 누끼 ${used.length}벌 · 컨셉샷·숏폼 신청</b><ul>${used.map((c) => `<li>${esc(c.name)} · ${esc([c.kind, c.color, c.season].filter(Boolean).join(" · "))} · 누끼 ${LK_SIDES.filter(([s]) => c.files[s]).length}장</li>`).join("")}<li>${esc(lkSummaryText())} · 금액은 누끼를 확인한 뒤 이메일로 안내해요 (계좌이체 선결제)</li></ul>${lkSumHtml()}`;
    return;
  }
  const { count, discount, total } = listEstimate();
  const rows = LIST.map((g, i) => `<li>옷 ${i + 1} · ${esc(labelOf(i))} · ${esc(C.categories[g.state.catCode].name)} · 사진 ${countPhotos(g.state.S)}장${colorText(g.state.color) ? ` · 색 ${colorText(g.state.color)}` : ""}</li>`).join("");
  const mine = lkClosetForOrder();
  const extra = lkNeedsPlan() && (lkCounts().plusC || lkCounts().plusV) ? " · 추가 컷·편은 확인 후 안내" : "";
  const qty = PR.nukki.pkg;
  $("#orderSum").innerHTML = `<b>누끼 ${qty}벌 ${PR_TIERS.nukki.includes(qty) ? "패키지" : ""} · 누끼 ${qty * 7}컷</b><ul>${rows}<li>결제 금액 <b>확인 후 안내</b> · 사진을 확인한 뒤 결제 링크를 보내 드려요</li></ul>`;
}
$("#orderForm").onsubmit = (e) => {
  e.preventDefault(); const f = e.target;
  const bad = !f.brand.value.trim() ? "브랜드명을 적어 주세요." : !f.email.value || !f.email.checkValidity() ? "이메일을 확인해 주세요." : !f.consent.checked ? "개인정보 수집·이용에 동의해 주세요." : "";
  if (bad) { $("#formMsg").textContent = bad; return; }
  if (!API.url) { $("#formMsg").textContent = "접수 서버를 연결하는 중이에요. 잠시 후 다시 시도해 주세요."; return; }
  $("#formMsg").textContent = "";
  if (PR.p === "branded") { prSend(f); return; }
  const m = payCheck(); if (m) { $("#formMsg").textContent = m; return; }
  payStart(f);
};

// ---------- 4. 전송 ----------
let JOB = null; // 옷 1벌 = 접수 1건
const DIR_OF = { front: "앞", back: "뒤" };
function buildItems() {
  const items = []; let seq = 0;
  const first = ["full_front", "full_back", "full_side"]; // 전체 사진을 앞 번호로
  const order = allSlots().sort((a, b) => (first.includes(b.id) ? 1 : 0) - (first.includes(a.id) ? 1 : 0) || first.indexOf(a.id) - first.indexOf(b.id));
  for (const s of order) {
    const st = S[s.id];
    st.files.forEach((file, i) => {
      seq += 1;
      const dir = s.added ? s.added.dir : s.id === "full_side" ? "옆" : DIR_OF[s.face] || "";
      items.push({ seq, slotId: s.id, i, file, url: st.photos[i], status: "wait",
        meta: { seq, slotId: s.id, slotName: s.added ? s.added.name : s.name, part: s.parts[0] || "", direction: dir, need: s.need, emphasis: st.emph ? { type: st.emph.type, memo: st.emph.memo } : null,
          pin: s.added ? s.added.pin : null, originalName: file?.name || `${s.id}_${i + 1}.jpg` } });
    });
  }
  return items;
}
function orderMeta(f, pkg) {
  return {
    test: TEST, brand: f.brand.value.trim(), name: f.who.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), instagram: f.instagram.value.trim(),
    color: { ...COL },
    memo: `${COL.main ? `[메인색 ${COL.main}] ` : ""}${COL.accent ? `[포인트색 ${COL.accent} · ${COL.where}] ` : ""}${f.memo.value.trim()} [작업 예시 사용: ${f.exampleConsent.checked ? "동의" : "미동의"}]`.trim(),
    consent: f.consent.checked, package: pkg,
    category: { code: catCode, name: cat.name, silhouette: cat.silhouette }, photoCount: countPhotos(S),
    slots: allSlots().filter((s) => S[s.id].photos.length || S[s.id].none).map((s) => ({ id: s.id, name: s.name, parts: s.parts, photos: S[s.id].photos.length, none: S[s.id].none || undefined,
      added: s.added ? { direction: s.added.dir, pin: s.added.pin } : undefined, emphasis: S[s.id].emph ? { type: S[s.id].emph.type, memo: S[s.id].emph.memo } : undefined })),
    nukkiPlan: PRODUCTS[pkg].cutout ? allocate().map((c, i) => ({ cut: i + 1, name: c.name, from: c.src })) : [],
  };
}
const guard = (e) => { e.preventDefault(); e.returnValue = ""; };
async function send() {
  const f = $("#orderForm"), bundle = Date.now().toString(36).slice(-4).toUpperCase();
  const own = lkStart.mode === "own", mine = lkClosetForOrder(), plan = lkPlanMemo(), lookPlan = lkPlanData();
  const GL = own ? [] : LIST;
  const { count, discount, total } = own ? { count: 0, discount: 0, total: 0 } : listEstimate();
  const amounts = garmentAmounts(GL.map((g) => g.pkg));
  const all = GL.length + (mine.length ? 1 : 0);
  const orders = GL.map((g, i) => {
    use(g.state.catCode); ({ S, ADDS } = g.state);
    COL = { ...noColor(), ...g.state.color };
    const meta = orderMeta(f, g.pkg);
    if (i === 0 && plan) meta.memo = `${plan} ${meta.memo}`.trim();
    if (lookPlan) meta.lookPlan = lookPlan;
    if (all > 1) meta.memo = `[묶음 ${bundle} · ${i + 1}/${all}]${discount ? ` [옷 ${count}벌 · 수량 할인 ${won(discount)} · 묶음 합계 ${won(total)}]` : ""} ${meta.memo}`.trim();
    meta.amount = amounts[i];
    if (g.title?.trim()) { meta.garmentTitle = g.title.trim(); meta.memo = `[옷 이름: ${meta.garmentTitle}] ${meta.memo}`.trim(); }
    const items = buildItems();
    // 같은 의류를 다시 보내도 접수가 두 번 생기지 않게 하는 열쇠 (사진을 바꾸면 새 접수)
    meta.requestKey = `${g.id}|${g.pkg}|${items.length}|${items.reduce((a, x) => a + (x.file?.size || 0), 0)}|${meta.email}`.slice(0, 200);
    return { draftId: g.id, meta, items, orderId: null, token: null, finished: false };
  });
  if (mine.length) orders.push(lkClosetOrder(f, mine, all > 1 ? `[묶음 ${bundle} · ${all}/${all}] ` : ""));
  if (orders.at(-1)?.closetIds && GL.length) orders.at(-1).meta.memo = orders.at(-1).meta.memo.replace(plan, "[컷별 조합은 묶음 1번 신청에 적었어요]");
  if (!orders.length) { $("#formMsg").textContent = "보낼 옷이 없어요."; return; }
  resetEditor();
  JOB = { orders, total, items: orders.flatMap((o) => o.items) };
  go(4); await sendAll();
}
async function sendAll() {
  addEventListener("beforeunload", guard);
  for (const o of JOB.orders) {
    if (o.finished) continue;
    try {
      if (!o.orderId) {
        if (PAY_SEL && !o.meta.payment) {
          o.meta.payment = { ...PAY_SEL }; if (PAY_SEL.tax) o.meta.taxInvoice = PAY_SEL.tax;
          const tx = PAY_SEL.tax ? ` [세금계산서: ${PAY_SEL.tax.bizNo} · ${PAY_SEL.tax.bizName} · ${PAY_SEL.tax.bizCeo} · ${PAY_SEL.tax.taxEmail} · ${PAY_SEL.tax.bizAddr} ${PAY_SEL.tax.bizAddr2}]` : "";
          o.meta.memo = `[${PAY_SEL.package}] [결제: ${PAY_LABEL[PAY_SEL.method]} · ${PAY_SEL.status}]${tx} ${o.meta.memo}`;
        }
        renderSend(stage(o, "이미지 분류 중…"));
        const r = await API.post({ action: "create", order: o.meta });
        o.orderId = r.orderId; o.token = r.token; o.folderUrl = r.folderUrl;
        if (r.done) { o.done = true; o.items.forEach((x) => { x.status = "done"; }); } // 이미 접수된 의류
      }
    } catch (err) {
      const none = !JOB.orders.some((x) => x.orderId);
      renderSend("", `신청을 보내지 못했어요. ${err.message}`, none, !none); return;
    }
    if (!o.done) await sendPhotos(o);
    const failed = o.items.filter((x) => x.status === "fail").length;
    if (failed) { renderSend("", `${failed}장을 보내지 못했어요. 인터넷 연결을 확인하고 다시 보내 주세요.`, false, true); return; }
    try {
      renderSend(stage(o, "접수 확인 중…"));
      const last = o === JOB.orders[JOB.orders.length - 1]; // 접수 메일은 묶음당 한 통
      if (!o.done) await API.post({ action: "finish", orderId: o.orderId, token: o.token, ...(last ? { receipt: { ids: JOB.orders.map((x) => x.orderId), total: JOB.total } } : {}) });
      o.finished = true;
      if (o.closetIds) await lkAfterSend(o);
      const g = LIST.find((row) => row.id === o.draftId);
      LIST = LIST.filter((row) => row.id !== o.draftId);
      await writeDrafts((store) => store.delete(o.draftId));
      releasePhotos(g?.state?.S || {});
      renderSend(stage(o, "접수 확인 중…"));
    } catch (err) {
      renderSend("", `마무리하지 못했어요. ${err.message}`, false, true); return;
    }
  }
  removeEventListener("beforeunload", guard);
  await new Promise((ok) => setTimeout(ok, 600)); // 막대가 끝까지 차는 걸 보여 준다
  renderDone();
}
async function sendPhotos(o) {
  if (o.items.some((x) => x.closet) && SBCloset.on()) { renderSend(stage(o, "옷장 확인 중…")); await lkAccountSync(); }
  for (const it of o.items) {
    if (it.status === "done") continue;
    it.status = "sending"; renderSend(stage(o, "업로드 중…"));
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        let r;
        if (it.closet && SBCloset.on()) r = await API.post({ action: "photo", session: SBAuth.get().session, orderId: o.orderId, token: o.token, photo: it.meta, closet: it.closet });
        else {
          const { data, mime, resized } = await prepare(it);
          r = await API.post({ action: "photo", orderId: o.orderId, token: o.token, photo: { ...it.meta, mime, resized }, data });
        }
        it.status = "done"; it.name = r.name; break;
      } catch (err) {
        it.error = err.message;
        if (attempt === 3) it.status = "fail"; else await new Promise((ok) => setTimeout(ok, 800 * attempt));
      }
    }
  }
}
// 사진 → base64. 너무 크면 긴 변 4096px JPEG 로 줄인다
async function prepare(it) {
  let blob = it.file || (await (await fetch(it.url)).blob());
  let mime = blob.type || ({ heic: "image/heic", heif: "image/heif", png: "image/png", webp: "image/webp" }[(it.meta.originalName.split(".").pop() || "").toLowerCase()] || "image/jpeg");
  let resized = false;
  if (blob.size > SHRINK_OVER && /jpeg|png|webp/.test(mime)) {
    const bmp = await createImageBitmap(blob), k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)); mime = "image/jpeg"; resized = true;
  }
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(blob); });
  return { data, mime, resized };
}
const stage = (o, text) => (JOB.orders.length > 1 ? `의류 ${JOB.orders.indexOf(o) + 1}/${JOB.orders.length} · ${text}` : text);
function renderSend(msg, err = "", restart = false, retry = false) {
  const n = JOB.items.length, d = JOB.items.filter((x) => x.status === "done").length;
  $("#sendMsg").textContent = err || msg;
  $("#sendMsg").classList.toggle("err", !!err);
  // 시작하자마자 조금 채우고, 마지막 확인이 끝나야 100%가 된다
  const pct = JOB.orders.every((o) => o.finished) ? 100 : Math.round(4 + (n ? d / n : 0) * 92);
  $("#sendBar").style.width = pct + "%";
  $("#sendBar").classList.toggle("run", !err);
  $("#sendCount").textContent = `${pct}%`;
  $("#sendRetry").hidden = !retry; $("#sendBack").hidden = !restart;
}
$("#sendRetry").onclick = () => { JOB.items.forEach((x) => { if (x.status === "fail") x.status = "wait"; }); sendAll(); };
$("#sendBack").onclick = () => { removeEventListener("beforeunload", guard); go(3); };

// ---------- 5. 완료 ----------
function renderDone() {
  const first = JOB.orders[0];
  lkResetPlan(); prDoneMode();
  $("#doneId").textContent = JOB.orders.map((o) => o.orderId).join(", ");
  
  $("#doneTest").hidden = !TEST;
  if (TEST && first.folderUrl) { $("#doneFolder").href = first.folderUrl; }
  go(5);
}
$("#another").onclick = () => { const f = $("#orderForm"), keep = { b: f.brand.value, w: f.who.value, e: f.email.value, p: f.phone.value, i: f.instagram.value };
  f.reset(); f.brand.value = keep.b; f.who.value = keep.w; f.email.value = keep.e; f.phone.value = keep.p; f.instagram.value = keep.i; JOB = null; prGo(null); };

// ---------- 시작 ----------
const q = new URLSearchParams(location.search);
async function start() {
  lkInit(); prInit();
  PR.p = prParse(q); prSteps();
  go(7);
  try {
    db = await Drafts.open(TEST);
    await lkLoadCloset();
    const rows = await Drafts.run(db, "readonly", (store) => store.getAll());
    LIST = rows.filter((g) => !g.arch).map(restore); // 보관한 신청(마이페이지)은 빼고 불러온다
    if (LIST.length) lastDraftTime = Number(LIST[LIST.length - 1].id.split("-")[0]);
    $("#draftNotice").textContent = "이 기기에만 임시저장돼요.";
    lkAccountSync();
  } catch {
    db = null;
    storageUnavailable();
  }
  const keys = Object.keys(PRODUCTS);
  const preset = q.get("pkg");
  const seeded = [];
  if (history.state?.draftPreset !== location.search) {
    if (keys.some((k) => q.has(k))) {
      for (const key of keys) {
        const n = Math.min(99, Math.max(0, parseInt(q.get(key), 10) || 0));
        for (let i = 0; i < n; i++) seeded.push(newGarment(key));
      }
    } else if (keys.includes(preset)) seeded.push(newGarment(preset));
    if (seeded.length) {
      LIST.push(...seeded);
      const saved = await writeDrafts((store) => { seeded.forEach((g) => store.put(g)); });
      if (saved) history.replaceState({ ...history.state, draftPreset: location.search }, "");
    }
  }
  $("#addGarment").disabled = false;
  const rs = q.get("resume");
  if (rs && rs !== "cur") { const p = await prRestore(rs); if (p) PR.p = p; }
  if (rs && PR.p && PR.p !== "branded") PR[PR.p].chosen = true;
  if (q.get("cat")) { PR.nukki.chosen = true; PR.nukki.pkg = 1; }
  prGo(PR.p, false, { resume: !!rs || !!q.get("cat") });
  $("#testFill").hidden = !TEST;
  const code = q.get("cat");
  if (C.silhouettes[C.categories[code]?.silhouette]) {
    editGarment(seeded[0] || LIST.find((g) => !g.state) || newGarment("full"));
    openCat(code);
    if (q.get("face") === "back") { face = "back"; render(); }
    if (TEST && (q.get("demo") || q.get("step") === "3")) await fillTestPhotos();
    if (TEST && q.get("step") === "3" && !LIST.some((g) => g !== editing)) {
      await keepGarment(); resetEditor(); fillForm(); renderList(); $("#toInfo").click();
    }
  }
}
start();
$("#testFill").onclick = fillTestPhotos;
async function fillTestPhotos() {
  if (!cat || testFilling) return;
  testFilling = true;
  const b = $("#testFill");
  b.disabled = true; b.textContent = "채우는 중…"; $("#saveGarment").disabled = true;
  try { await testFill(); }
  finally {
    b.textContent = "테스트 사진으로 채우기"; b.disabled = false;
    testFilling = false; $("#saveGarment").disabled = false;
  }
}
// 로그인한 계정 정보로 신청 정보 칸을 채워 둔다
(() => { const me = window.SBAuth && SBAuth.get(), f = $("#orderForm"); if (!me || !f) return;
  if (me.brand && !f.brand.value) f.brand.value = me.brand; if (me.name && !/계정$/.test(me.name) && !f.who.value) f.who.value = me.name;
  if (me.email && !f.email.value) f.email.value = me.email; if (me.phone && !f.phone.value) f.phone.value = me.phone; })();
function fillForm() { const f = $("#orderForm"); f.brand.value = "테스트 브랜드"; f.who.value = "테스트 담당자"; f.email.value = "test@example.com"; f.consent.checked = true; }

// 테스트 사진: 칸 이름이 적힌 1200px JPEG 를 만들어 칸마다 채운다 (실제 사진 대신 흐름 확인용)
async function testFill() {
  if (!cat) return;
  const ph = (label, hue, n) => new Promise((ok) => { const c = document.createElement("canvas"); c.width = c.height = 1200; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 1200, 1200); g.addColorStop(0, `hsl(${hue},14%,84%)`); g.addColorStop(1, `hsl(${hue},16%,60%)`); x.fillStyle = g; x.fillRect(0, 0, 1200, 1200);
    for (let i = 0; i < 2400; i += 24) { x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 4; x.beginPath(); x.moveTo(i, 0); x.lineTo(0, i); x.stroke(); }
    x.fillStyle = "rgba(0,0,0,.6)"; x.textAlign = "center"; x.font = "700 96px sans-serif"; x.fillText(label, 600, 600);
    x.font = "500 44px sans-serif"; x.fillText(`TEST · ${cat.name} · ${n}`, 600, 690);
    c.toBlob((b) => ok(new File([b], `test_${label}_${n}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.85); });
  const fill = async (id, n = 1) => {
    const s = S[id];
    for (let i = s.files.length; i < n && countPhotos(S) < 40; i++) {
      const f = await ph(slotById(id).name.split("(")[0], 200 + i * 30, i + 1);
      s.files.push(f); s.photos.push(URL.createObjectURL(f)); s.none = false;
    }
  };
  for (const id of ["full_front", "full_back"]) await fill(id);
  for (const s of sil.slots.filter((s) => s.need === "req")) await fill(s.id);
  for (const [i, s] of sil.slots.filter((s) => s.need === "ifany" && !S[s.id].files.length).entries()) i % 2 ? (S[s.id].none = true) : await fill(s.id);
  await fill(sil.slots.find((s) => s.need === "req").id, 2); // 다른 각도 1장
  await fill("fabric");
  const em = sil.slots.find((s) => s.need === "req" && S[s.id].files.length);
  if (em && !S[em.id].emph && Object.values(S).filter((s) => s.emph).length < MAX_EMPH) {
    S[em.id].emph = { type: "봉제·스티치", memo: "테스트 강조 메모", at: 1 };
  }
  if (ADDS.length < MAX_ADD && !ADDS.some((a) => a.name === "테스트 패치")) {
    const id = "add_" + ++addSeq, pin = { face: "front", x: 150, y: 250 };
    ADDS.push({ id, part: "OTHER", name: "테스트 패치", dir: "앞", pin }); S[id] = blank(); await fill(id);
  }
  active = em?.id; render();
}

// ---------- 한 칸씩 넘기기 (휴대폰·PC 공통) ----------
let stepIdx = 0, stepIds = [], stepSeen = null, stepDir = 0, stepTimer = 0;
const STEP_NEED = { req: 0, ifany: 1, opt: 2 };
function stepList() {
  const all = allSlots();
  const rank = (s) => STEP_NEED[s.need] * 2 + (s.id.startsWith("full_") ? 0 : 1);
  return [...all.filter((s) => !s.added).sort((a, b) => rank(a) - rank(b)), ...all.filter((s) => s.added)];
}
const stepOk = (s) => S[s.id] && (S[s.id].photos.length > 0 || S[s.id].none);
const STEP_CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
function renderStep() {
  if (!$("#stepper") || !cat) return;
  const list = stepList(), hot = hotRank();
  stepIds = list.map((s) => s.id);
  if (active && active !== stepSeen && stepIds.includes(active)) stepIdx = stepIds.indexOf(active);
  stepSeen = active;
  stepIdx = Math.max(0, Math.min(stepIdx, list.length - 1));
  const cur = list[stepIdx], prev = list[stepIdx - 1], next = list[stepIdx + 1];
  // 예전 칸 배치는 쓰지 않으므로 비워 둔다(같은 칸이 두 번 생기지 않게)
  $("#colL").innerHTML = ""; $("#colR").innerHTML = ""; $("#wholeGrid").innerHTML = "";
  const req = list.filter((s) => s.need === "req"), reqDone = req.filter(stepOk).length;
  $("#stBar").innerHTML = req.map((s, i) => `<span class="${i < reqDone ? "on" : ""}"></span>`).join("");
  $("#stReq").textContent = `필수 ${reqDone}/${req.length}`;
  $("#stList").innerHTML = list.map((s, i) => `<li><button type="button" data-step="${i}" class="${i === stepIdx ? "now" : ""} ${stepOk(s) ? "ok" : ""}" ${i === stepIdx ? 'aria-current="step"' : ""}><span class="st-ic">${stepOk(s) ? STEP_CHK : ""}</span><span class="st-nm">${esc(s.name)}</span><span class="st-need n-${s.need}">${NEED[s.need]}</span></button></li>`).join("");
  $("#stDots").innerHTML = list.map((s, i) => `<span class="${i === stepIdx ? "now" : stepOk(s) ? "ok" : ""}"></span>`).join("");
  $("#stCount").textContent = `${stepIdx + 1} / ${list.length} · 필수 ${reqDone}/${req.length}${next ? ` · 다음: ${next.name}` : ""}`;
  $("#stNextName").textContent = next ? `다음: ${next.name}` : "마지막 부위예요";
  $("#stPrev").disabled = !prev; $("#stNext").disabled = !next;
  $("#stPrev").title = prev ? `이전: ${prev.name}` : ""; $("#stNext").title = next ? `다음: ${next.name}` : "";
  $("#stPrevM").disabled = !prev; $("#stNextM").disabled = !next;
  $("#stPrevM span").textContent = prev ? prev.name : "";
  $("#stNextM span").textContent = next ? `다음: ${next.name}` : "마지막 부위";
  const view = $("#stView"), old = stepDir ? view.firstElementChild : null;
  const html = card(cur, hot);
  if (old && !matchMedia("(prefers-reduced-motion: reduce)").matches && view.animate) {
    const d = stepDir, ghost = old.cloneNode(true);
    ghost.classList.add("st-ghost"); ghost.removeAttribute("data-card");
    ghost.querySelectorAll("[data-act],[data-card]").forEach((el) => { el.removeAttribute("data-act"); el.removeAttribute("data-card"); });
    view.innerHTML = html; view.appendChild(ghost);
    ghost.animate([{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: `translateX(${-d * 28}px)` }], { duration: 180, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).onfinish = () => ghost.remove();
    view.firstElementChild.animate([{ opacity: 0, transform: `translateX(${d * 32}px)` }, { opacity: 1, transform: "translateX(0)" }], { duration: 300, delay: 90, easing: "cubic-bezier(.2,.75,.2,1)", fill: "backwards" });
  } else if (stepDir) {
    view.innerHTML = html;
    view.firstElementChild.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  } else view.innerHTML = html;
  stepDir = 0;
  placeArrows();
}
function placeArrows() { // 화살표를 예시·올리기 칸의 가운데 높이에 맞춘다
  const main = $(".st-main"), view = $("#stView"), sh = $("#stView .card .shots") || $("#stView .card");
  if (!main || !sh) return;
  const y = sh.getBoundingClientRect().top - view.getBoundingClientRect().top + sh.offsetHeight / 2;
  main.style.setProperty("--ay", Math.round(y) + "px");
}
function stepGo(i) {
  if (i < 0 || i >= stepIds.length || i === stepIdx) return;
  clearTimeout(stepTimer);
  stepDir = i > stepIdx ? 1 : -1; stepIdx = i;
  active = stepIds[i]; stepSeen = active;
  if (draw[face]?.regions?.[active] === undefined) { if (draw.front.regions[active]) face = "front"; else if (draw.back.regions[active]) face = "back"; }
  render();
  const top = $("#stepper").getBoundingClientRect().top;
  if (top < 0) window.scrollBy({ top: top - 72, behavior: "smooth" });
}
function stepAuto(id) { // 처음 올린 칸이면 체크를 보여 주고 다음 빈 칸으로
  if (stepIds[stepIdx] !== id) return;
  const ic = document.querySelector(`#stList [data-step="${stepIdx}"] .st-ic`);
  ic?.animate?.([{ transform: "scale(.4)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 360, easing: "cubic-bezier(.2,.75,.2,1)" });
  clearTimeout(stepTimer);
  stepTimer = setTimeout(() => {
    if (stepIds[stepIdx] !== id || screen !== 2) return;
    const list = stepList(), after = list.findIndex((s, i) => i > stepIdx && !stepOk(s));
    stepGo(after > -1 ? after : stepIdx + 1);
  }, 650);
}
$("#stPrev").onclick = $("#stPrevM").onclick = () => stepGo(stepIdx - 1);
$("#stNext").onclick = $("#stNextM").onclick = () => stepGo(stepIdx + 1);
$("#stList").addEventListener("click", (e) => { const b = e.target.closest("[data-step]"); if (b) stepGo(+b.dataset.step); });
addEventListener("keydown", (e) => {
  if (screen !== 2 || e.target.closest("input, textarea, select") || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === "ArrowRight") stepGo(stepIdx + 1); else if (e.key === "ArrowLeft") stepGo(stepIdx - 1);
});
// 옷 그림은 부위 추가용으로 접어 둔다
$("#stFigBox").appendChild($("#figure"));
$("#stFig").addEventListener("toggle", () => requestAnimationFrame(drawLeaders));
// PC: 올리기 칸에 사진을 끌어다 놓기
document.addEventListener("dragover", (e) => { const t = e.target.closest?.('#stView .shot[data-act="add"]'); if (t) { e.preventDefault(); t.classList.add("drag"); } });
document.addEventListener("dragleave", (e) => e.target.closest?.("#stView .shot")?.classList.remove("drag"));
document.addEventListener("drop", (e) => {
  const t = e.target.closest?.('#stView .shot[data-act="add"]'); if (!t) return;
  e.preventDefault(); t.classList.remove("drag");
  const f = e.dataTransfer?.files?.[0]; if (!f) return;
  pending = t.dataset.id; $("#file").onchange({ target: { files: [f], value: "" } });
});
// 휴대폰: 옆으로 밀어서 넘기기
let swX = null, swY = 0;
$("#stView").addEventListener("touchstart", (e) => { swX = e.touches[0].clientX; swY = e.touches[0].clientY; }, { passive: true });
$("#stView").addEventListener("touchend", (e) => {
  if (swX === null) return; const dx = e.changedTouches[0].clientX - swX, dy = e.changedTouches[0].clientY - swY; swX = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) stepGo(stepIdx + (dx < 0 ? 1 : -1));
}, { passive: true });

