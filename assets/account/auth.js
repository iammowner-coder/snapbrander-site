// 로그인 상태: 서버가 준 로그인 열쇠(session)를 이 기기에 저장한다. 열쇠가 없거나 시간이 지나면 로그인하지 않은 것으로 본다.
// <script src=".../auth.js" data-require> 로 넣은 페이지는 로그인하지 않았으면 로그인 화면으로 보낸다.
(() => {
  const KEY = "sb_auth";
  const me = document.currentScript;
  const root = new URL(me.src.replace(/assets\/account\/auth\.js.*$/, ""), location.href).pathname;
  const read = () => { try { const u = JSON.parse(localStorage.getItem(KEY) || "null"); return u && u.session && u.exp > Date.now() ? u : null; } catch (e) { return null; } };
  const SBAuth = {
    root,
    get: read,
    set(u) { try { localStorage.setItem(KEY, JSON.stringify({ ...u, at: Date.now() })); if (!localStorage.getItem("sb_owner")) localStorage.setItem("sb_owner", u.email); } catch (e) {} },
    // 이 기기에 저장하는 옷장·임시 신청의 이름 꼬리. 처음 로그인한 계정은 예전 저장분을 그대로 쓰고, 다른 계정은 따로 저장해 서로 보이지 않는다
    space() { try { const u = read(), owner = localStorage.getItem("sb_owner"); return u && owner && owner !== u.email ? "-" + u.email : ""; } catch (e) { return ""; } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} },
    loginUrl(next) { return root + "login/" + (next ? "?next=" + encodeURIComponent(next) : ""); },
    logout(to) { SBAuth.clear(); location.href = to || root; },
  };
  window.SBAuth = SBAuth;

  // 로그인이 필요한 페이지
  if (me.hasAttribute("data-require") && !read()) {
    location.replace(SBAuth.loginUrl(location.pathname + location.search + location.hash));
    return;
  }

  // 로그인했으면 '로그인·회원가입' 자리를 '마이페이지·로그아웃'으로 바꾼다 (메인처럼 화면이 다시 그려지는 곳도 따라간다)
  const swap = () => {
    if (!read()) return;
    document.querySelectorAll('a[href*="login/"]').forEach((a) => {
      const h = a.getAttribute("href");
      if (/[?&]next=/.test(h)) return;
      if (/tab=signup/.test(h) || a.textContent.trim() === "로그아웃") {
        a.setAttribute("href", "#logout"); a.dataset.logout = "1";
        if (a.textContent !== "로그아웃") a.textContent = "로그아웃";
      } else {
        const en = /[A-Za-z]/.test(a.textContent) && !/[가-힣]/.test(a.textContent);
        a.setAttribute("href", h.replace(/login\/.*$/, "mypage/"));
        if (!a.querySelector("img, svg, span")) { const t = en ? "My Page" : "마이페이지"; if (a.textContent !== t) a.textContent = t; }
      }
    });
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[data-logout], a[href="#logout"]');
    if (a) { e.preventDefault(); SBAuth.logout(); }
  });
  let busy = false;
  const run = () => { if (busy) return; busy = true; try { swap(); } finally { busy = false; } };
  const start = () => {
    run();
    new MutationObserver(run).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"], characterData: true });
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
