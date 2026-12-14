// 서비스 소개: 고정 무대에서 휴대폰 화면과 왼쪽 글이 단계별로 바뀐다(영상 없이 히어로의 이야기 부분만)
(() => {
  const pin = document.querySelector(".tb-svc");
  if (!pin) return;
  const stage = pin.querySelector(".pin-stage"), screen = pin.querySelector(".screen"), feed = screen.querySelector(".feed");
  const views = [...screen.querySelectorAll(".view")], panels = [...pin.querySelectorAll(".panel")];
  const STEPS = [
    ["reels", "feed", 0], ["reels", "feed", 1],
    ["viral", "site"], ["viral", "buy"], ["viral", "later"],
    ["inf", "find", null, 0], ["inf", "dm", null, 1], ["inf", "feed", 2, 2],
    ["com", "recruit", null, 0], ["com", "blog2", null, 1], ["com", "thread2", null, 2], ["com", "x2", null, 2], ["com", "comm", null, 3],
  ];
  const W = 286, H = 586;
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
  const draw = () => {
    if (!document.documentElement.classList.contains("js-pin")) return;
    const p = parseFloat(pin.style.getPropertyValue("--p")) || 0;
    const w = stage.clientWidth, h = stage.clientHeight;
    const stacked = w < 640 && w <= h * 1.1;
    pin.classList.toggle("stack", stacked);
    pin.classList.toggle("compact", !stacked && (w < 1000 || h < 640));
    const panelW = Math.min(520, Math.max(Math.min(340, w * 0.52), w * 0.4));
    const logo = document.querySelector(".logo");
    const edge = stacked ? 0 : Math.max(28, logo ? logo.getBoundingClientRect().left : 0);
    pin.style.setProperty("--panel-w", `${panelW}px`);
    pin.style.setProperty("--edge", `${edge}px`);
    show(Math.min(STEPS.length - 1, Math.floor(p * STEPS.length)));
    const panel = pin.querySelector(`.panel[data-panel="${STEPS[step][0]}"]`);
    const top = panel.getBoundingClientRect().top - stage.getBoundingClientRect().top;
    const room = stacked ? h * 0.55 - top : h - 32;
    const fit = Math.min(1, room / panel.offsetHeight);
    panel.style.scale = fit < 1 ? fit.toFixed(3) : "";
    let k, x, y;
    if (stacked) {
      const from = top + panel.offsetHeight * Math.min(1, fit) + 18;
      k = Math.min((h - from - 14) / H, (w - 56) / W);
      x = (w - W * k) / 2; y = from;
    } else {
      // 위쪽(히어로) 휴대폰과 같은 크기: 틀 315x626, 테두리 9, 배경 1600x900 기준 배율의 1.1배를 넘지 않는다(hero6.js와 같은 식)
      const z = Math.min(1.1 * Math.max(w / 1600, h / 900), (h * 0.9) / 626, (w - 2 * edge - panelW - 32) / 315);
      k = (z * 297) / W;
      x = w - edge - 306 * z; y = (h - H * k) / 2;
    }
    screen.style.opacity = 1;
    screen.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  };
  const request = () => requestAnimationFrame(draw);
  addEventListener("scroll", () => requestAnimationFrame(() => requestAnimationFrame(draw)), { passive: true });
  addEventListener("resize", request);
  pin.addEventListener("transitionend", (e) => { if (e.target.closest(".panel")) request(); });
  setTimeout(() => pin.classList.add("ready"), 300);
  document.fonts?.ready.then(request);
  request();
})();
