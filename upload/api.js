// 접수 서버 연결 (업로드 페이지·랜딩 문의 폼 공용)
window.TB_API = {
  // 구글 Apps Script 웹 앱 주소. 배포 후 받은 https://script.google.com/macros/s/…/exec 를 붙여 넣는다
  url: "https://script.google.com/macros/s/AKfycbzeJUG3usW3IFMOJX9ivhCbZjOqSN2VXbNhW8uvlHgkS6lnhaFsTi5RMfyIi-QD1aci/exec",
  test: false,
};
(function () {
  const q = new URLSearchParams(location.search);
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // 주소 바꾸기는 내 컴퓨터(localhost)에서만 허용 (공개 사이트에서 링크로 다른 서버를 넣지 못하게)
  if (local && q.get("api")) TB_API.url = q.get("api");
  TB_API.test = q.get("test") === "1";
  const NEEDS = ["me", "orders", "create", "logout", "inquiry", "closet", "closet_photo", "closet_save", "closet_delete", "closet_file"]; // 로그인 열쇠를 함께 보내는 요청
  TB_API.post = async function (body) {
    const me = window.SBAuth && SBAuth.get();
    if (me && NEEDS.includes(body.action)) body = { session: me.session, ...body };
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 120000);
    let res;
    try {
      // Content-Type 을 붙이지 않아야(text/plain) 구글 서버로 사전 확인 없이 보낼 수 있다
      res = await fetch(TB_API.url, { method: "POST", body: JSON.stringify(body), redirect: "follow", signal: ctl.signal });
    } catch (e) {
      throw new Error(e.name === "AbortError" ? "응답이 너무 늦어요" : "서버에 연결하지 못했어요");
    } finally {
      clearTimeout(t);
    }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error("서버 응답을 읽지 못했어요 (" + res.status + ")"); }
    if (!j.ok) {
      if (j.code === "login" && window.SBAuth && body.action !== "logout") { SBAuth.clear(); location.href = SBAuth.loginUrl(location.pathname + location.search); }
      throw Object.assign(new Error(j.error || "서버 오류"), { code: j.code });
    }
    return j;
  };
})();
