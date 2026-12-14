// 메인 히어로: 스크롤 전에는 3초 반복 영상(loop.mp4), 스크롤하면 프레임(f001~)을 캔버스에 이어 그리고
// 마지막에는 사람·배경을 흰색으로 지우고 휴대폰만 남긴다. 영상·프레임만 바꾸면 실사 촬영본으로 교체된다.
(() => {
  const pin = document.querySelector(".film-pin");
  if (!pin) return;
  const stage = pin.querySelector(".pin-stage");
  const canvas = pin.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const video = pin.querySelector("video");
  const keep = pin.querySelector(".keep");
  const copy = pin.querySelector(".film-copy");
  const rests = [...pin.querySelectorAll(".rest")];
  // 폰만 남은 뒤의 이야기: 스크롤 단계마다 폰 화면과 왼쪽 글이 바뀐다
  const screen = pin.querySelector(".screen");
  const feed = screen.querySelector(".feed");
  const views = [...screen.querySelectorAll(".view")];
  const panels = [...pin.querySelectorAll(".panel")];
  const INTRO = 0.625, STORY_FROM = 0.565; // --len:9 기준 // 전체 스크롤 중 영상 구간, 이야기 시작 지점
  // 질문 장면: 스크롤할수록 휴대폰이 디졸브로 바뀐다 (릴스 → 릴스 → 커뮤니티 → 피드 → 블로그)
  const STEPS = [[null, "feed", 0], ["ask", "feed", 0], ["ask", "feed", 1], ["ask", "comm"], ["ask", "comm"], ["ask", "comm"], ["ask", "thread2"], ["ask", "blog2"]];
  let step = -1;
  const show = (n) => {
    if (n === step) return;
    step = n;
    const [panel, view, at, on] = STEPS[n];
    panels.forEach((el) => el.classList.toggle("on", el.dataset.panel === panel));
    views.forEach((el) => el.classList.toggle("on", el.dataset.view === view));
    if (at != null) [...feed.children].forEach((el, i) => el.classList.toggle("now", i === at));
    if (on != null) pin.querySelectorAll(`.panel[data-panel="${panel}"] .steps li`).forEach((el, i) => el.classList.toggle("on", i === on));
  };

  const COUNT = 121;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // 마지막 프레임 속 휴대폰 위치(1600×900 기준). 프레임을 바꾸면 다시 잰다.
  const PHONE = { x: 645, y: 93, w: 315, h: 626, r: 52, inset: 9 };
  const SCREEN_W = 286; // .screen을 설계한 가로 크기(story.css)
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const span = (p, a, b) => clamp((p - a) / (b - a));
  const ease = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  // '모든 순간'이 움직이는 프레임(휴대폰 화면이 켜져 보이기 시작해 정면이 될 때까지)
  const WORD_FROM = 38, WORD_TO = 72;
  const frames = [];
  const load = (i) => {
    if (frames[i]) return;
    const img = new Image();
    img.onload = () => request();
    img.src = `assets/hero/f${String(i + 1).padStart(3, "0")}.webp?v=20261214a`;
    frames[i] = img;
  };
  const ready = (img) => img && img.complete && img.naturalWidth;
  const total = () => (reduce ? 0 : parseFloat(pin.style.getPropertyValue("--p")) || 0);
  const progress = () => Math.min(1, total() / INTRO);

  const narrow0 = () => stage.clientWidth < 760;
  // 글·휴대폰 배치: 옆으로 놓을 자리가 있으면 좌우, 아니면 위아래(.stack). 글과 휴대폰이 같은 기준을 쓴다
  let stacked = false;
  const layout = (w, h) => {
    stacked = w < 640 && w <= h * 1.1;
    pin.classList.toggle("stack", stacked);
    pin.classList.toggle("compact", !stacked && (w < 1000 || h < 640));
    const panelW = Math.min(520, Math.max(Math.min(340, w * 0.52), w * 0.4));
    pin.style.setProperty("--panel-w", `${panelW}px`);
    return panelW;
  };
  // 위아래 배치: 휴대폰은 지금 글 아래(GAP)부터 화면 끝(FOOT)까지 채운다. 글이 짧으면 커지면서 올라온다
  const GAP = 18, FOOT = 14, SIDE = 28;
  let box = null; // 부드럽게 따라가는 휴대폰 위치 {top, h}
  const draw = () => {
    const w = stage.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const p = progress();
    const panelW = layout(w, h);
    // 첫 화면은 둥근 모서리 박스 안에, 스크롤을 시작하면 화면 가득 펼친다
    const k = reduce ? 0 : 1 - ease(span(p, 0, 0.07));
    const g = narrow0() ? 10 : 16;
    const off = Math.max(0, canvas.getBoundingClientRect().bottom - innerHeight);
    canvas.style.clipPath = k > 0 ? `inset(${(g / 2) * k}px ${g * k}px ${(off + g) * k}px ${g * k}px round ${28 * k}px)` : "";
    const t = span(p, 0.03, 0.62); // 프레임 구간
    let i = Math.round(t * (COUNT - 1));
    while (i > 0 && !ready(frames[i])) i--;
    const img = frames[i];
    if (!ready(img)) return;

    // 화면 맞춤: 늘리지 않고 항상 꽉 채운다. 세로에 가까운 화면은 주인공에서 시작해 가운데(휴대폰)로 옮겨 간다
    const cover = Math.max(w / 1600, h / 900);
    const narrow = w / h < 0.8;
    // 가로로 잘리는 화면에서 보여 줄 중심. 카메라가 옆을 지날 때(t 0.45) 인물이 오른쪽에 있다
    const fx = t < 0.25 ? 0.5 : t < 0.45 ? lerp(0.5, 0.62, ease(span(t, 0.25, 0.45))) : lerp(0.62, 0.5, ease(span(t, 0.45, 0.65)));
    const s = cover;
    const x = Math.min(0, Math.max(w - 1600 * s, w / 2 - 1600 * s * fx)); // 가로로 넓은 화면은 위아래가 잘리므로, 휴대폰이 정면으로 올수록 휴대폰을 화면 가운데에 맞춘다
    const y = lerp((h - 900 * s) / 2, Math.min(0, Math.max(h - 900 * s, h / 2 - (PHONE.y + PHONE.h / 2) * s)), ease(span(t, 0.3, 0.7)));
    // 끝부분: 배경이 흰색이 된 뒤, 휴대폰이 오른쪽(세로 화면은 아래)으로 비켜서고 왼쪽에 문구가 남는다
    const c = ease(span(p, 0.82, 0.92));
    const live = !reduce && document.documentElement.classList.contains("js-pin");
    const q = span(total(), STORY_FROM, 1);
    const n = q <= 0 ? 0 : Math.min(STEPS.length - 1, 1 + Math.floor(q * (STEPS.length - 1)));
    if (live) show(n);
    // 커뮤니티 화면: 스크롤에 맞춰 댓글이 한 글자씩 입력되고, 올라가면 답글이 달린다(되감기 가능)
    const cm = screen.querySelector(".cm");
    if (live && cm) {
      const ASK = "이 제품 어디서 구매했어?";
      const typed = Math.round(span(q, 0.32, 0.54) * ASK.length);
      const posted = q >= 0.58;
      cm.querySelector(".cm-text").textContent = posted ? "" : ASK.slice(0, typed);
      cm.classList.toggle("typing", !posted && typed > 0);
      cm.classList.toggle("posted", posted);
      cm.classList.toggle("replied", q >= 0.63);
    }
    // 반응 수치: 화면마다 정해진 스크롤 구간에서 올라간다(되감기 가능)
    if (live) screen.querySelectorAll(".cnt").forEach((el) => {
      const d = el.dataset, k = ease(span(q, +d.q0, +d.q1));
      el.textContent = (d.pre || "") + Math.round(lerp(+d.a, +d.b, k)).toLocaleString("ko-KR");
      if (el.dataset.heart) el.parentElement.classList.toggle("liked", k > 0.25);
    });
    const mid = y + (PHONE.y + PHONE.h / 2) * s;
    // 좌우 대칭: 왼쪽 글은 좌상단 로고 선에서, 휴대폰은 오른쪽에서 같은 여백만큼 안쪽에
    const logoEl = document.querySelector(".logo");
    const edge = stacked ? 0 : Math.max(28, logoEl ? logoEl.getBoundingClientRect().left - canvas.getBoundingClientRect().left : 0);
    pin.style.setProperty("--edge", `${edge}px`);
    // 비켜선 뒤 휴대폰 크기: 높이 안, 그리고 글과 겹치지 않는 폭 안
    let endShrink = Math.min(1.1, (h * 0.9) / (PHONE.h * s), (w - 2 * edge - panelW - 32) / (PHONE.w * s)), endY = h / 2;
    const panel = pin.querySelector(`.panel[data-panel="${STEPS[n][0] || "ask"}"]`);
    // 글이 자리보다 길면 겹치기 전에 글 전체를 줄인다
    const panelTop = panel.getBoundingClientRect().top - canvas.getBoundingClientRect().top;
    const room = stacked ? h * 0.6 - GAP - FOOT - panelTop : h - 32;
    const fit = live ? Math.min(1, room / panel.offsetHeight) : 1;
    panel.style.scale = fit < 1 ? fit.toFixed(3) : "";
    if (stacked) {
      const bottomEdge = h - Math.max(0, canvas.getBoundingClientRect().bottom - innerHeight) - FOOT;
      const top = panelTop + panel.offsetHeight * fit + GAP;
      const tall = Math.min(Math.max(bottomEdge - top, h * 0.4), ((w - 2 * SIDE) * PHONE.h) / PHONE.w);
      const want = { top, h: tall };
      if (!box || c < 1) box = want;
      else {
        box = { top: lerp(box.top, want.top, 0.2), h: lerp(box.h, want.h, 0.2) };
        if (Math.abs(box.top - want.top) + Math.abs(box.h - want.h) > 0.6) request(); else box = want;
      }
      endShrink = box.h / (PHONE.h * s); endY = box.top + box.h / 2;
    }
    const shrink = lerp(1, endShrink, c);
    const phoneEnd = PHONE.w * s * endShrink;
    const dx = stacked ? 0 : (w - edge - phoneEnd / 2 - (x + (PHONE.x + PHONE.w / 2) * s)) * c;
    const dy = (endY - mid) * c;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    const paint = (src, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.drawImage(src, x, y, 1600 * s, 900 * s);
      ctx.globalAlpha = 1;
    };
    paint(img, 1);
    if (video && p < 0.03 && video.readyState >= 2) paint(video, 1 - span(p, 0, 0.03));

    const shade = 1 - ease(span(p, 0.12, 0.34));
    const bottom = h - off;
    if (shade > 0) {
      const gr = ctx.createLinearGradient(0, bottom - h * 0.36, 0, bottom);
      gr.addColorStop(0, "rgba(20,14,10,0)"); gr.addColorStop(1, `rgba(20,14,10,${0.55 * shade})`);
      ctx.fillStyle = gr; ctx.fillRect(0, bottom - h * 0.36, w, h);
    }
    const side = narrow ? 0 : ease(span(t * (COUNT - 1), WORD_FROM, WORD_TO));
    if (side > 0) {
      const gr = ctx.createLinearGradient(0, 0, w * 0.45, 0);
      gr.addColorStop(0, `rgba(20,14,10,${0.6 * side})`); gr.addColorStop(1, "rgba(20,14,10,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w * 0.45, h);
    }
    // 세로 화면은 위로 올라간 '모든 순간'이 밝은 벽에 묻히지 않게 위쪽을 살짝 어둡게
    const top = narrow ? ease(span(t * (COUNT - 1), WORD_FROM, WORD_TO)) : 0;
    if (top > 0) {
      const gr = ctx.createLinearGradient(0, 0, 0, h * 0.18);
      gr.addColorStop(0, `rgba(20,14,10,${0.5 * top})`); gr.addColorStop(1, "rgba(20,14,10,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h * 0.18);
    }
    // 토스식 전환: ① 사진이 둥근 카드로 줄고 휴대폰은 위아래로 튀어나온다 ② 카드만 위로 빠지고 휴대폰은 남는다
    const card = ease(span(p, 0.64, 0.73)), leave = ease(span(p, 0.75, 0.815));
    const pw = PHONE.w * s * shrink, ph = PHONE.h * s * shrink;
    const px = x + (PHONE.x + PHONE.w / 2) * s + dx - pw / 2, py = mid + dy - ph / 2;
    if (card > 0) {
      const side = narrow ? 14 : w * 0.045, low = Math.min(h, y + 615 * s);
      const ct = lerp(0, y + 215 * s, card) - leave * (low + 40), cb = lerp(h, low, card) - leave * (low + 40);
      const frame = [side * card, ct, w - 2 * side * card, Math.max(0, cb - ct), 32 * card];
      const b = PHONE.inset * s * shrink;
      const screenBox = [px + b, py + b, pw - 2 * b, ph - 2 * b, (PHONE.r - PHONE.inset) * s * shrink];
      const phone = (alpha) => { // 그려 넣는 휴대폰(테두리와 화면을 따로 칠해 화면이 회색으로 비치지 않게)
        ctx.globalAlpha = alpha;
        ctx.save();
        ctx.shadowColor = "rgba(20,20,30,.2)"; ctx.shadowBlur = 60 * s; ctx.shadowOffsetY = 24 * s;
        ctx.fillStyle = "#111113";
        ctx.beginPath(); ctx.roundRect(px, py, pw, ph, PHONE.r * s * shrink); ctx.roundRect(...screenBox); ctx.fill("evenodd");
        ctx.restore();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.roundRect(...screenBox); ctx.fill();
        ctx.globalAlpha = 1;
      };
      const outside = () => { ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.roundRect(...frame); };
      ctx.fillStyle = "#fff";
      outside(); ctx.fill("evenodd");
      // 카드 안은 원래 사진(손이 폰을 잡은 모습), 카드 밖으로 나온 부분만 그려 잇는다
      ctx.save(); outside(); ctx.clip("evenodd"); phone(1); ctx.restore();
      const full = span(leave, 0, 0.5);
      if (full > 0) phone(full);
    }
    // 휴대폰이 어깨 너머로 돌아 화면이 다 보이면, 흰 화면에 로고가 천천히 나타난다
    const fno = i + 1; // 지금 그린 프레임 번호
    const logo = span(t * (COUNT - 1) + 1, 90, 106);
    if (fno >= 89 && logo > 0 && p < 0.74) {
      // 프레임 속 화면 가운데(1600×900 기준). 89번부터 잰 값을 평균 낸 것
      const K = [[89, 788, 414], [93, 795, 411], [97, 798.5, 408.5], [105, 800.5, 406], [121, 802, 404]];
      let n = 1; while (n < K.length - 1 && K[n][0] < fno) n++;
      const u = clamp((fno - K[n - 1][0]) / (K[n][0] - K[n - 1][0]));
      const cx = px + pw / 2 + (lerp(K[n - 1][1], K[n][1], u) - PHONE.x - PHONE.w / 2) * s * shrink;
      const cy = py + ph / 2 + (lerp(K[n - 1][2], K[n][2], u) - PHONE.y - PHONE.h / 2) * s * shrink;
      ctx.save();
      ctx.globalAlpha = ease(logo);
      ctx.font = "600 100px 'Inter Tight', sans-serif"; ctx.letterSpacing = "-3px";
      const size = (100 * 136 * s * shrink) / ctx.measureText("tobebrander").width; // 화면 폭의 절반 남짓
      ctx.font = `600 ${size}px 'Inter Tight', sans-serif`; ctx.letterSpacing = `${-0.03 * size}px`;
      ctx.fillStyle = "#0b0b0b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("tobebrander", cx, cy);
      ctx.restore();
    }
    const white = narrow ? card : leave; // 제목 뒤가 흰 바탕이 되는 정도

    // 제목은 토스처럼 박스 아래에. '모든 순간'은 휴대폰 화면이 보이는 동안 왼쪽 가운데로 옮겨 간다
    copy.style.bottom = `${off + (narrow ? 84 : 48)}px`;
    const m = ease(span(t * (COUNT - 1), WORD_FROM, WORD_TO));
    keep.style.transform = "none";
    keep.style.transformOrigin = "0 0";
    keep.style.color = `rgb(${[255, 255, 255].map((v, n) => Math.round(lerp(v, [34, 29, 26][n], Math.min(1, white * 1.6)))).join(",")})`;
    // 흰 휴대폰 화면 위를 지날 때도 글자가 읽히게
    keep.style.textShadow = white < 1 ? `0 1px 12px rgba(0,0,0,${0.55 * (1 - white)})` : "none";
    if (m > 0) {
      const r = keep.getBoundingClientRect(), o = canvas.getBoundingClientRect();
      const tx = (narrow ? (w - r.width) / 2 : edge) - (r.left - o.left);
      const ty = h * (narrow ? 0.022 : 0.44) - (r.top - o.top);
      let x1 = tx * m, y1 = ty * m, k1 = 1;
      const slot = pin.querySelector(".mo-slot");
      const a = live ? ease(span(total(), STORY_FROM - 0.004, STORY_FROM + 0.075)) : 0;
      if (a > 0 && slot) {
        const to = slot.getBoundingClientRect();
        x1 = lerp(x1, to.left - r.left, a); y1 = lerp(y1, to.top - r.top, a);
        k1 = lerp(1, to.height / r.height, a);
      }
      keep.style.transform = `translate(${x1}px, ${y1}px) scale(${k1})`;
      // 나머지 문장은 '모든 순간'이 제자리에 온 뒤에 나타난다
      pin.querySelectorAll('[data-panel="ask"] .w').forEach((el, i) => {
        const t = live ? span(total(), STORY_FROM + 0.076 + i * 0.007, STORY_FROM + 0.092 + i * 0.007) : 1;
        el.style.opacity = t; el.style.transform = `translateY(${(1 - t) * 14}px)`;
      });
    }

    rests.forEach((el) => { el.style.opacity = reduce ? 1 : 1 - span(p, 0.1, 0.2); });
    if (!live) return;

    // 폰 화면: 카메라가 정면에 올 때 켜지고, 그 뒤로는 휴대폰을 따라다닌다
    const b = PHONE.inset * s * shrink, z = s * shrink;
    screen.style.opacity = ease(span(p, 0.67, 0.73));
    screen.style.transform = `translate(${px + b}px, ${py + b}px) scale(${(z * (PHONE.w - 2 * PHONE.inset)) / SCREEN_W})`;
    keep.style.opacity = 1;
  };

  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  };
  // 첫 화면에 있는 동안만 반복 영상을 돌린다
  let looping = false;
  const loop = () => {
    looping = !document.hidden && progress() < 0.03 && pin.getBoundingClientRect().bottom > 0;
    if (!looping) { video.pause(); return; }
    if (video.paused) video.play().catch(() => {});
    draw();
    requestAnimationFrame(loop);
  };
  const wake = () => { if (!looping && video && !reduce) { looping = true; requestAnimationFrame(loop); } };

  load(0);
  setTimeout(() => pin.classList.add("ready"), 300);
  if (!reduce) for (let i = 1; i < COUNT; i++) load(i);
  // scroll.js가 --p를 갱신한 다음에 그린다
  addEventListener("scroll", () => requestAnimationFrame(() => { draw(); wake(); }), { passive: true });
  addEventListener("resize", request);
  pin.addEventListener("transitionend", (e) => { if (e.target.closest(".panel")) request(); });
  document.addEventListener("visibilitychange", wake);
  document.fonts?.ready.then(request);
  wake();
})();
