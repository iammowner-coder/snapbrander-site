// 스크롤 위치 = 재생 위치. 장면이 겹쳐 있고, 장면 안 진행률(t)에 따라 요소가 나타난다(위로 올리면 되감긴다).
(() => {
  const pl = document.querySelector(".pl");
  if (!pl || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const stage = pl.querySelector(".pl-stage"), scenes = [...pl.querySelectorAll(".sc")];
  const bar = pl.querySelector(".hud i"), ch = pl.querySelector(".hud .ch"), hint = pl.querySelector(".hud .hint");
  const lens = scenes.map((s) => +s.dataset.len);
  const total = lens.reduce((a, b) => a + b, 0);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  const UNIT = 0.9; // 장면 길이 1 = 화면 높이의 0.9
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let cur = -1, vh = 0, nav = 62;
  pl.classList.add("live");

  const size = () => {
    const head = document.getElementById("site-header");
    nav = head ? head.offsetHeight : 0;
    pl.style.setProperty("--nav", `${nav}px`);
    vh = stage.clientHeight;
    pl.style.height = `${total * UNIT * vh + vh}px`;
    scenes.forEach((s) => {
      const box = s.firstElementChild;
      box.style.setProperty("--fit", Math.min(1, (s.clientHeight - 8) / box.offsetHeight).toFixed(3));
    });
  };

  // 상품 상자: 앞 화면의 휴대폰에서 나와, 스크롤을 따라 구매 여정의 제자리로 내려온다(되감기 가능)
  const slot = pl.querySelector(".float .pbox"), phone = document.querySelector(".film-pin .screen");
  let fly = null;
  if (slot && phone) {
    fly = document.createElement("div");
    fly.className = "fly"; fly.setAttribute("aria-hidden", "true");
    fly.innerHTML = slot.innerHTML;
    fly.firstElementChild.removeAttribute("style");
    document.body.appendChild(fly);
  }
  const flight = () => {
    if (!fly) return;
    const to = slot.getBoundingClientRect(), from = phone.getBoundingClientRect();
    // 0 = 구매 여정이 화면 아래에서 올라오기 시작, 1 = 화면에 고정
    const p = clamp((innerHeight - pl.getBoundingClientRect().top) / (innerHeight - nav));
    const on = to.width > 0 && p > 0 && p < 1;
    fly.style.visibility = on ? "visible" : "hidden";
    slot.classList.toggle("landed", p >= 1);
    if (!on) return;
    const e = p * p * (3 - 2 * p), mix = (a, b) => a + (b - a) * e;
    const w = mix(from.width * 0.7, to.width);
    const x = mix(from.left + from.width / 2, to.left + to.width / 2) - w / 2;
    const y = mix(from.top + from.height / 2, to.top + to.height / 2) - w / 2;
    fly.style.transform = `translate(${x}px, ${y}px) rotate(${-8 * (1 - e)}deg) scale(${w / 190})`;
    fly.style.opacity = clamp(p / 0.12);
  };

  const draw = () => {
    requestAnimationFrame(flight); // 앞 화면이 휴대폰을 옮긴 다음에 위치를 잰다
    const y = clamp((nav - pl.getBoundingClientRect().top) / (total * UNIT * vh)) * total;
    let n = scenes.length - 1;
    while (n > 0 && y < starts[n]) n--;
    if (n !== cur) {
      scenes.forEach((s, i) => s.classList.toggle("cur", i === n));
      cur = n; ch.textContent = scenes[n].dataset.ch;
    }
    const sc = scenes[n];
    // 장면의 앞 82% 동안 다 나타나고, 남는 구간은 읽는 시간
    const t = clamp((y - starts[n]) / lens[n] / 0.82);
    const started = pl.getBoundingClientRect().top < innerHeight * 0.6;
    sc.style.setProperty("--t", t.toFixed(3));
    sc.querySelectorAll("[data-at]").forEach((el) => el.classList.toggle("in", started && t >= +el.dataset.at));
    sc.querySelectorAll("[data-to]").forEach((el) => {
      const k = clamp((t - +el.dataset.from) / (+el.dataset.end - +el.dataset.from));
      const dec = (el.dataset.to.split(".")[1] || "").length;
      el.textContent = (el.dataset.pre || "") + (el.dataset.to * (1 - Math.pow(1 - k, 3))).toFixed(dec) + (el.dataset.suf || "");
    });
    // 광고 이미지는 흘러가며 하나씩 건너뛰어진다
    const figs = [...sc.querySelectorAll(".ads figure")];
    if (figs.length) {
      const narrow = stage.clientWidth < 760;
      sc.querySelectorAll(".ads .col").forEach((c, i) => {
        const run = narrow ? c.scrollWidth - c.clientWidth : c.scrollHeight - c.parentElement.clientHeight;
        const d = Math.max(0, run) * (i ? 1 - t : t);
        c.style.transform = narrow ? `translateX(${-d}px)` : `translateY(${-d}px)`;
      });
      const order = [0, 4, 1, 5, 2, 6, 3, 7];
      order.forEach((f, i) => figs[f].classList.toggle("skipped", t > 0.2 + i * 0.09 && t < 0.38 + i * 0.09));
    }
    // 진행바는 마지막(전환) 장면 앞에서 다 차고, 전환 화면에서는 사라진다
    bar.style.transform = `scaleX(${clamp(y / starts[scenes.length - 1])})`;
    pl.classList.toggle("outro", n === scenes.length - 1);
    hint.style.visibility = y < 0.3 ? "" : "hidden";
  };

  let queued = false;
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", () => { size(); request(); });
  const init = () => { size(); draw(); };
  init();
  document.fonts?.ready.then(init);
  addEventListener("load", init);
})();
