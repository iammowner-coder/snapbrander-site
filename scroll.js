// 스크롤 연출 공통: 고정 무대(.pin) 진행률(--p)·단계(data-step), 글자 채우기(.fill), 왼쪽 점 목차([data-dot])
// 움직임 줄이기 설정이면 고정 무대를 쓰지 않고 마지막 상태를 그대로 보여 준다
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  // 글자 채우기: 단어마다 시작 시점(--s)을 줘서 스크롤하면 앞에서부터 진해진다
  document.querySelectorAll(".fill").forEach((el) => {
    const nodes = [...el.childNodes];
    const words = nodes.reduce((n, node) => n + (node.nodeType === 3 ? node.textContent.trim().split(/\s+/).filter(Boolean).length : 0), 0);
    let i = 0;
    el.textContent = "";
    nodes.forEach((node) => {
      if (node.nodeType !== 3) { el.appendChild(node); return; }
      node.textContent.trim().split(/\s+/).filter(Boolean).forEach((w) => {
        const s = document.createElement("span");
        s.className = "w"; s.textContent = w;
        s.style.setProperty("--s", (i++ / Math.max(1, words - 1)).toFixed(3));
        el.appendChild(s); el.appendChild(document.createTextNode(" "));
      });
    });
  });

  const pins = [...document.querySelectorAll(".pin")];
  if (!reduce) root.classList.add("js-pin");

  // 왼쪽 점 목차
  const marks = [...document.querySelectorAll("[data-dot]")];
  let dots = [];
  if (marks.length > 1) {
    const nav = document.createElement("nav");
    nav.className = "dots"; nav.setAttribute("aria-label", "이 페이지의 구간");
    marks.forEach((m) => {
      const a = document.createElement("a");
      a.href = "#"; a.setAttribute("aria-label", m.dataset.dot);
      a.innerHTML = `<i></i><span>${m.dataset.dot}</span>`;
      a.addEventListener("click", (e) => { e.preventDefault(); m.scrollIntoView({ behavior: "smooth" }); });
      nav.appendChild(a); dots.push(a);
    });
    document.body.appendChild(nav);
  }

  let ticking = false;
  const update = () => {
    ticking = false;
    pins.forEach((pin) => {
      const stage = pin.querySelector(".pin-stage");
      if (!stage || !root.classList.contains("js-pin")) return;
      const r = pin.getBoundingClientRect();
      const travel = r.height - stage.offsetHeight;
      if (travel <= 0) return;
      const top = parseFloat(getComputedStyle(stage).top) || 0;
      const p = Math.min(1, Math.max(0, (top - r.top) / travel));
      pin.style.setProperty("--p", p.toFixed(4));
    });
    if (dots.length) {
      let cur = 0;
      marks.forEach((m, i) => { if (m.getBoundingClientRect().top <= innerHeight * 0.45) cur = i; });
      dots.forEach((d, i) => d.classList.toggle("on", i === cur));
      document.body.classList.toggle("dots-on", scrollY > 200);
    }
  };
  const tick = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", tick, { passive: true });
  addEventListener("resize", tick);
  update();
})();
