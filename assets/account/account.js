// 로그인·회원가입·마이페이지 화면 동작 (회원 기능은 아직 준비 중)
(() => {
  const $$ = (s) => [...document.querySelectorAll(s)];
  const setIf = (name, on) => $$(`[data-if="${name}"]`).forEach((el) => { el.hidden = !on; });
  const toast = (() => { let el, t; return (msg) => {
    if (!el) { el = document.createElement('div'); el.className = 'acc-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('on'); clearTimeout(t); t = setTimeout(() => el.classList.remove('on'), 2600); }; })();

  // 로그인 / 회원가입 탭
  const tab = (t) => {
    const l = t === 'login';
    setIf('isLogin', l); setIf('isSignup', !l);
    $$('[data-act="goLogin"]').forEach((b) => { b.style.color = l ? '#0A0A0A' : '#9A9AA0'; b.setAttribute('aria-selected', l); b.lastElementChild.style.opacity = l ? 1 : 0; });
    $$('[data-act="goSignup"]').forEach((b) => { b.style.color = l ? '#9A9AA0' : '#0A0A0A'; b.setAttribute('aria-selected', !l); b.lastElementChild.style.opacity = l ? 0 : 1; });
    $$('.acc-msg').forEach((m) => { m.hidden = true; });
  };
  if ($$('[data-act="goLogin"]').length) tab(new URLSearchParams(location.search).get('tab') === 'signup' ? 'signup' : 'login');

  // 회원 기능 준비 중 안내
  const ready = (btn) => {
    const box = btn.closest('[data-if]');
    const msg = box && box.querySelector('.acc-msg');
    if (msg) { msg.hidden = false; msg.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };

  // 진행 내역 펼치기
  const open = { a: true, b: false };
  const tog = (k) => {
    open[k] = !open[k]; setIf('open_' + k, open[k]);
    $$(`[data-act="tog_${k}"]`).forEach((b) => { b.firstChild.textContent = (open[k] ? '내역 접기' : '진행 내역') + ' '; b.lastElementChild.style.transform = `rotate(${open[k] ? 180 : 0}deg)`; b.setAttribute('aria-expanded', open[k]); });
  };
  // 받은 결과물 탭
  const dt = (k) => {
    ['cut', 'con', 'vid'].forEach((x) => {
      const on = x === k; setIf('dv_' + x, on);
      $$(`[data-act="dt_${x}"]`).forEach((b) => { b.style.borderColor = on ? '#0A0A0A' : '#D9D9DE'; b.style.background = on ? '#0A0A0A' : '#FFF'; b.style.color = on ? '#FFF' : '#0A0A0A'; b.setAttribute('aria-pressed', on); });
    });
  };

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (a) {
      const act = a.dataset.act;
      e.preventDefault();
      if (act === 'goLogin') tab('login');
      else if (act === 'goSignup') tab('signup');
      else if (act === 'ready') ready(a);
      else if (act.startsWith('tog_')) tog(act.slice(4));
      else if (act.startsWith('dt_')) dt(act.slice(3));
      return;
    }
    const d = e.target.closest('.acc a[href="#"]');
    if (d) { e.preventDefault(); toast('예시 화면이에요. 회원 기능이 열리면 바로 쓸 수 있어요.'); }
  });
  // 입력칸에서 Enter
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('.acc .inp')) return;
    const box = e.target.closest('[data-if]'); const b = box && box.querySelector('[data-act="ready"]');
    if (b) { e.preventDefault(); ready(b); }
  });
})();
