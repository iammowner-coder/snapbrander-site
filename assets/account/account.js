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

  // 로그인 · 회원가입 (임시: 이 기기에 로그인 상태를 저장한다. 회원 서버를 붙이면 여기서 서버에 확인한다)
  const q = new URLSearchParams(location.search);
  const next = () => { const n = q.get('next'); return n && n.startsWith('/') && !n.startsWith('//') ? n : '../mypage/'; };
  const say = (box, text) => { const m = box && box.querySelector('.acc-msg'); if (m) { m.textContent = text; m.hidden = false; m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  const val = (box, sel) => (box.querySelector(sel)?.value || '').trim();
  const done = (u) => { if (window.SBAuth) SBAuth.set(u); location.href = next(); };
  const ready = (btn) => {
    const box = btn.closest('[data-if]');
    const t = btn.textContent.replace(/\s+/g, ' ').trim();
    if (/비밀번호 찾기/.test(t)) return say(box, '비밀번호 찾기는 곧 열려요. wavelander@naver.com으로 문의해 주세요.');
    if (/카카오/.test(t)) return done({ provider: 'kakao', email: '', brand: '', name: '카카오 계정' });
    if (/Google/i.test(t)) return done({ provider: 'google', email: '', brand: '', name: 'Google 계정' });
    const signup = box && box.dataset.if === 'isSignup';
    const email = val(box, 'input[type=email]'), pw = val(box, 'input[type=password]');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { box.querySelector('input[type=email]')?.focus(); return say(box, '이메일을 확인해 주세요.'); }
    if (pw.length < (signup ? 8 : 1)) { box.querySelector('input[type=password]')?.focus(); return say(box, signup ? '비밀번호는 8자 이상으로 적어 주세요.' : '비밀번호를 적어 주세요.'); }
    if (signup) {
      const brand = val(box, 'input[placeholder="LUNE STUDIO"]'), name = val(box, 'input[placeholder="홍길동"]'), phone = val(box, 'input[type=tel]');
      if (!brand) { box.querySelector('input[placeholder="LUNE STUDIO"]')?.focus(); return say(box, '브랜드명을 적어 주세요.'); }
      const req = [...box.querySelectorAll('input.chk')].slice(0, 2);
      if (req.some((c) => !c.checked)) return say(box, '필수 약관에 동의해 주세요.');
      return done({ provider: 'email', email, brand, name, phone });
    }
    const prev = window.SBAuth && SBAuth.get();
    done({ provider: 'email', email, brand: prev && prev.email === email ? prev.brand : '', name: '' });
  };
  // 상품을 누르고 로그인 화면으로 온 경우: 왜 왔는지 폼 바로 위에서 알려 준다
  if (q.get('next') && $$('[data-act="goLogin"]').length) {
    $$('[role="tablist"]').forEach((tl) => {
      const n = document.createElement('div'); n.className = 'acc-next'; n.setAttribute('role', 'status');
      n.innerHTML = '<b>신청은 로그인 후에 시작돼요</b><span>로그인하면 바로 신청을 시작하고, 마이페이지에서 진행 상황과 결과물을 볼 수 있어요.</span>';
      tl.parentNode.insertBefore(n, tl);
    });
    // 폼 아래 같은 안내는 겹치니 숨긴다
    $$('div').filter((d) => !d.closest('.acc-next') && d.children.length <= 1 && /^로그인하면 바로 신청을 시작하고/.test(d.textContent.trim())).forEach((d) => { d.hidden = true; });
  }
  // 마이페이지: 로그인한 계정으로 이름·메일 채우기, 로그아웃
  const me = window.SBAuth && SBAuth.get();
  if (me && document.body.dataset.page === 'mypage') {
    const who = me.brand || me.name || (me.email ? me.email.split('@')[0] : '내 브랜드');
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hits = []; while (walk.nextNode()) hits.push(walk.currentNode);
    hits.forEach((t) => {
      if (/LUNE STUDIO/.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/LUNE STUDIO/g, who);
      else if (/hello@lunestudio\.kr/.test(t.nodeValue)) t.nodeValue = me.email || (me.provider === 'kakao' ? '카카오 로그인' : me.provider === 'google' ? 'Google 로그인' : '');
    });
  }
  document.addEventListener('click', (e) => {
    const lo = e.target.closest('a, button');
    if (lo && /^\s*로그아웃\s*$/.test(lo.textContent) && window.SBAuth) { e.preventDefault(); e.stopPropagation(); SBAuth.logout(); }
  }, true);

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
