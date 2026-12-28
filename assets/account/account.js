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

  // 로그인 · 회원가입
  const q = new URLSearchParams(location.search);
  const next = () => { const n = q.get('next'); return n && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') ? n : '../mypage/'; };
  const say = (box, text) => { const m = box && box.querySelector('.acc-msg'); if (m) { m.textContent = text; m.hidden = false; m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  const val = (box, sel) => (box.querySelector(sel)?.value || '').trim();
  const emailOk = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  // 비밀번호 규칙: 영문·숫자·특수문자 3가지면 8자 이상, 2가지면 10자 이상 (개인정보 보호 안내서의 권장 기준)
  const pwProblem = (pw, email) => {
    const kinds = [/[A-Za-z]/, /\d/, /[^A-Za-z0-9\s]/].filter((r) => r.test(pw)).length;
    if (!((kinds >= 3 && pw.length >= 8) || (kinds >= 2 && pw.length >= 10))) return '비밀번호는 영문·숫자·특수문자 3가지를 섞어 8자 이상, 2가지만 섞으면 10자 이상으로 정해 주세요.';
    if (/(.)\1\1\1/.test(pw)) return '같은 글자를 4번 이상 이어 쓸 수 없어요.';
    const id = String(email).split('@')[0].toLowerCase();
    if (id.length >= 4 && pw.toLowerCase().includes(id)) return '비밀번호에 이메일 아이디를 넣지 말아 주세요.';
    return '';
  };
  // 비밀번호 원문은 보내지 않는다. 브라우저에서 여러 번 섞은 값만 보낸다
  const pwKey = async (pw, email) => {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('snapbrander:' + email), iterations: 600000 }, base, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  const done = (r, keep) => { SBAuth.set({ ...r.me, session: r.session, exp: r.exp, keep }); location.href = next(); };
  const busy = async (btn, box, work) => {
    if (btn.dataset.busy) return;
    btn.dataset.busy = '1'; btn.style.opacity = '.6';
    say(box, '확인하고 있어요…');
    try { await work(); } catch (err) { say(box, err.message); }
    delete btn.dataset.busy; btn.style.opacity = '';
  };
  const codeField = (after) => { // 인증번호 칸은 번호를 보낸 뒤에 나타난다
    const l = document.createElement('label'); l.className = 'acc-code';
    l.style.cssText = 'display:block;margin-top:14px';
    l.innerHTML = '<span style="display:block;margin-bottom:6px;font-size:12px;font-weight:600">인증번호 4자리</span><input class="inp" inputmode="numeric" autocomplete="one-time-code" maxlength="4" placeholder="메일로 받은 4자리">';
    after.insertAdjacentElement('afterend', l); l.querySelector('input').focus(); return l;
  };
  const askCode = async (box, email, purpose, anchor) => {
    await TB_API.post({ action: 'code', email, purpose });
    codeField(anchor).dataset.for = email;
    say(box, email + ' 로 인증번호를 보냈어요. 10분 안에 입력해 주세요. 메일이 없으면 스팸함을 확인해 주세요.');
  };

  const ready = (btn) => {
    const box = btn.closest('[data-if]');
    const t = btn.textContent.replace(/\s+/g, ' ').trim();
    if (/카카오|Google/i.test(t)) return say(box, '카카오·Google 로그인은 서비스 오픈 전에 연결돼요. 지금은 이메일로 이용해 주세요.');
    const emailInput = box.querySelector('input[type=email]'), pwInput = box.querySelector('input[type=password]');
    if (/비밀번호 찾기/.test(t)) { // 로그인 칸을 새 비밀번호 정하기로 바꾼다
      box.dataset.reset = '1'; btn.hidden = true;
      pwInput.value = ''; pwInput.placeholder = '새 비밀번호 (영문·숫자·특수문자 8자 이상)';
      box.querySelector('button[data-act="ready"]').textContent = '인증번호 받기';
      return say(box, '가입한 이메일과 새 비밀번호를 적고 인증번호를 받아 주세요.');
    }
    const email = (emailInput.value || '').trim().toLowerCase(), pw = pwInput.value;
    if (!emailOk(email)) { emailInput.focus(); return say(box, '이메일을 확인해 주세요.'); }
    if (!window.TB_API || !window.SBAuth) return say(box, '서버를 불러오지 못했어요. 새로고침해 주세요.');
    const signup = box.dataset.if === 'isSignup', reset = !!box.dataset.reset;
    if (!signup && !reset) {
      if (!pw) { pwInput.focus(); return say(box, '비밀번호를 적어 주세요.'); }
      const keep = box.querySelector('input.chk')?.checked !== false;
      return busy(btn, box, async () => done(await TB_API.post({ action: 'login', email, pwKey: await pwKey(pw, email), keep }), keep));
    }
    const bad = pwProblem(pw, email);
    if (bad) { pwInput.focus(); return say(box, bad); }
    const brand = val(box, 'input[placeholder="LUNE STUDIO"]');
    const chk = [...box.querySelectorAll('input.chk')]; // [전체, 이용약관, 개인정보, 소식]
    if (signup) {
      if (!brand) { box.querySelector('input[placeholder="LUNE STUDIO"]')?.focus(); return say(box, '브랜드명을 적어 주세요.'); }
      if (!chk[1]?.checked || !chk[2]?.checked) return say(box, '필수 약관에 동의해 주세요.');
    }
    if (signup) return busy(btn, box, async () => { // 가입은 메일 인증 없이 바로
      done(await TB_API.post({ action: 'signup', email, pwKey: await pwKey(pw, email), brand, name: val(box, 'input[placeholder="홍길동"]'), phone: val(box, 'input[type=tel]'), agree: { terms: true, privacy: true, news: !!chk[3]?.checked } }), true);
    });
    let field = box.querySelector('.acc-code');
    if (field && field.dataset.for !== email) { field.remove(); field = null; }
    if (!field) return busy(btn, box, async () => {
      await askCode(box, email, 'reset', pwInput.closest('label'));
      btn.textContent = '새 비밀번호로 바꾸기';
    });
    const code = field.querySelector('input').value.trim();
    if (!/^\d{4}$/.test(code)) { field.querySelector('input').focus(); return say(box, '인증번호 4자리를 적어 주세요.'); }
    busy(btn, box, async () => {
      const key = await pwKey(pw, email);
      done(await TB_API.post({ action: 'reset', email, code, pwKey: key }), true);
    });
  };
  // 전체 동의
  document.addEventListener('change', (e) => {
    const box = e.target.closest('[data-if="isSignup"]'); if (!box || !e.target.matches('input.chk')) return;
    const [all, ...rest] = box.querySelectorAll('input.chk');
    if (e.target === all) rest.forEach((c) => { c.checked = all.checked; }); else all.checked = rest.every((c) => c.checked);
  });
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
  // 로그아웃: 서버의 열쇠도 지운다
  document.addEventListener('click', (e) => {
    const lo = e.target.closest('a, button');
    if (lo && /^\s*로그아웃\s*$/.test(lo.textContent) && window.SBAuth) {
      e.preventDefault(); e.stopPropagation();
      const bye = window.TB_API && SBAuth.get() ? TB_API.post({ action: 'logout' }).catch(() => {}) : Promise.resolve();
      bye.then(() => SBAuth.logout());
    }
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
