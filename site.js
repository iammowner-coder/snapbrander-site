// 모든 페이지 공통: 상단 메뉴·하단·움직임. 메뉴는 여기만 고치면 전체에 반영된다
(() => {
  const root = document.currentScript.dataset.root || "";
  const page = document.body.dataset.page || "";
  // 시연 자리(.needs-asset)는 내 컴퓨터에서만 보인다. 소재를 넣으면 그 칸의 needs-asset을 지운다
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) document.documentElement.classList.add("preview");

  // 서비스 소개서 PDF를 만들면 여기에 경로를 적는다 (예: "assets/brochure.pdf"). 비어 있으면 요청 폼으로 간다
  const BROCHURE = "";

  // 첫 화면이 스냅브랜더 랜딩이다
  const isSnap = page !== "marketing" && page !== "contact";
  const MENU = [["home", "스냅브랜더", ""], ["marketing", "마케팅", "marketing/"]];
  // 계정·대시보드 화면에서는 가운데 메뉴를 두지 않는다
  const ACCOUNT = ["login", "mypage", "status"].includes(page);
  const links = MENU.filter(() => !ACCOUNT).map(([key, name, path]) =>
    `<a href="${root + path || "./"}"${key === page ? ' aria-current="page"' : ""}>${name}</a>`).join("");

  const header = document.getElementById("site-header");
  if (header) {
    header.className = "nav";
    header.innerHTML = `<div class="wrap nav-in">
      <a class="logo" href="${root || "./"}" aria-label="snapbrander 홈"><span class="wordmark" aria-hidden="true"><i>S</i><i>N</i><i>A</i><i>P</i>BRANDER<span class="laser"></span></span></a>
      ${links ? `<nav class="nav-links" id="menu" aria-label="주요 메뉴">${links}</nav>` : ""}
      <div class="nav-cta${isSnap || page === "upload" || page === "status" ? " nav-cta-acc" : ""}">
        <a class="nav-login" href="${root}login/"${page === "login" ? ' aria-current="page"' : ""}>로그인</a>
        <a class="btn btn-gray btn-sm nav-join" href="${root}login/?tab=signup">회원가입</a>
        ${isSnap || page === "upload" || page === "status"
          ? ""
          : `<a class="btn btn-sm" href="${root}contact/?topic=marketing">상담 신청</a>`}
      </div>
    </div>`;
    // 좁은 화면에서는 현재 탭이 보이게 옆으로 밀어 둔다
    const current = header.querySelector("[aria-current]");
    if (current) current.parentElement.scrollLeft = current.offsetLeft - 20;
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.className = "footer";
    const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
    footer.innerHTML = `<div class="wrap footer-in ft">
      <div class="ft-brand"><a class="logo" href="${root || "./"}" aria-label="snapbrander 홈"><span class="wordmark" aria-hidden="true"><i>S</i><i>N</i><i>A</i><i>P</i>BRANDER<span class="laser"></span></span></a>
        <p class="ft-tag">의류 브랜드를 위한 AI 콘텐츠</p>
        <a class="ft-mail" href="mailto:wavelander@naver.com">wavelander@naver.com</a></div>
      <div class="ft-side"><a class="footer-brochure" href="${root}brochure/"><span>서비스 소개서 보기</span>${chev}</a>
        <nav class="footer-links ft-links" aria-label="하단 메뉴">${links}${isSnap ? `<a href="${root}guide/">브랜드 가이드</a><a href="${root}status/">내 신청 보기</a>` : ""}<a href="${root}privacy/"${page === "privacy" ? ' aria-current="page"' : ""}>개인정보처리방침</a></nav></div>
      <p class="copy">© 2026 snapbrander</p>
    </div>`;
  }

  // 전/후 비교 손잡이
  document.querySelectorAll(".compare input").forEach((input) =>
    input.addEventListener("input", () => input.parentElement.style.setProperty("--cut", input.value + "%")));

  // 아래쪽 내용만 떠오르게 한다. 스크립트가 없어도 내용은 보인다
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.remove("pre");
    io.unobserve(e.target);
  }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll("[data-reveal]").forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.style.transitionDelay = (el.dataset.reveal || 0) + "ms";
    el.classList.add("pre");
    io.observe(el);
  });
})();
