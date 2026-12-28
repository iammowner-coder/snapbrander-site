/* 스냅브랜더 안내 챗봇: 메인을 뺀 모든 페이지 우측 하단. 서버 없이 사이트 안내 내용으로 답한다. */
(() => {
  'use strict';
  if (window.__snapBot) return;
  window.__snapBot = true;
  const me = document.currentScript;
  const R = (me && me.dataset.root) || '../';
  const L = (p) => R + p;

  /* 답변: 사이트의 자주 묻는 질문·가격·진행 안내와 같은 내용 */
  const A = {
    hello: {
      text: '안녕하세요, 스냅브랜더입니다.\n옷 사진 한 장으로 누끼컷·모델 컨셉샷·영상을 만들어 드려요. 궁금한 걸 골라 주시거나 직접 물어봐 주세요.',
      chips: ['price', 'steps', 'photo', 'time', 'pay', 'contact']
    },
    price: {
      text: '필요한 상품만 골라 신청해요.\n· 누끼컷 — 옷마다 7컷 · 누끼 패키지 1벌/5벌/10벌\n· 컨셉샷 — 내 옷장 옷으로 · 5컷/10컷/20컷\n· 컨셉 영상 — 10초부터 · 1/3/5/10편\n· 브랜디드 영상 — 여러 모델·브랜드 스토리, 상담 후 견적\n· 시즌오픈·룩북 패키지 — 상담 후 안내\n금액은 사진·누끼를 확인한 뒤 이메일로 안내해요.',
      links: [['상품 고르기', 'upload/'], ['브랜드 가이드 보기', 'guide/']],
      chips: ['combo', 'discount', 'extra']
    },
    combo: {
      text: '컨셉샷과 컨셉 영상은 내 옷장에 담긴 옷으로 만들어요.\n· 누끼가 없으면 → 누끼컷을 먼저 신청하면 받은 누끼가 내 옷장에 담겨요\n· 누끼가 있으면 → 내 옷장에 등록하고 바로 컨셉샷·영상을 신청해요 (다른 곳에서 만든 누끼도 괜찮아요)',
      links: [['상품 고르기', 'upload/']],
      chips: ['price', 'discount']
    },
    discount: {
      text: '상품마다 패키지가 있어요. 여러 벌·여러 컷·여러 편을 한 번에 맡길수록 패키지 할인이 커져요.\n금액은 확인 후 이메일로 안내해요.',
      chips: ['price', 'combo']
    },
    extra: {
      text: '컨셉샷은 컷을, 컨셉 영상은 편을 신청 화면에서 더 넣을 수 있어요. 개수가 패키지에 맞으면 패키지로 바뀌어요.\n영상은 10초가 기본이고 20초·30초, 비율 추가는 추가금이 붙어요. 30초가 넘으면 브랜디드 영상으로 문의해 주세요.',
      chips: ['cutout', 'price']
    },
    promo: {
      text: '지금은 상품별 금액을 사진·누끼를 확인한 뒤 이메일로 안내하고 있어요.',
      links: [['상품 고르기', 'upload/']],
      chips: ['price']
    },
    steps: {
      text: '진행은 네 단계예요.\n1. 신청 — 옷 종류를 고르면 찍어야 할 사진 칸이 나와요. 휴대폰으로 찍어 올리면 돼요.\n2. 사진 확인 — 디렉터가 보내 주신 사진을 확인해요.\n3. 결제 — 신청 마지막 단계에서 사이트로 바로 결제해요.\n4. 제작·전달 — 5영업일 안에 받으세요.',
      links: [['사진 올리고 신청하기', 'upload/']],
      chips: ['photo', 'pay', 'time']
    },
    photo: {
      text: '사진은 휴대폰으로 충분해요.\n· 옷 전체 사진: 단색 바닥에, 옷 전체가 잘리지 않게, 의자·책상 같은 다른 물건 없이 찍어 주세요. 진한 그림자도 옷의 일부로 잡힐 수 있어요.\n· 디테일 사진: 라벨 글자가 읽히게, 넥라인·소매끝·밑단 마감과 봉제선이 보이게 가까이 찍어 주세요.\n신청 화면에서 옷 종류를 고르면 찍을 칸을 하나씩 안내해 드려요.',
      links: [['사진 올리고 신청하기', 'upload/']],
      chips: ['steps', 'cutout']
    },
    time: {
      text: '결제 후 5영업일 안에 받으세요.',
      chips: ['pay', 'status']
    },
    pay: {
      text: '신청 마지막 단계에서 결제 수단을 고르면 결제 링크를 메일로 보내 드려요.\n카드·카카오페이·네이버페이·토스페이·무통장 입금 중에서 고를 수 있고, 세금계산서 정보를 넣으면 결제와 함께 발행돼요.\n브랜디드 영상은 상담 후 견적을 확인하고 결제해요.',
      links: [['상품 고르기', 'upload/']],
      chips: ['price', 'time']
    },
    revise: {
      text: '실물과 다른 색·형태·디테일 수정은 1회 무료예요.\n컨셉·배경·모델 변경은 추가 비용을 따로 안내드려요.',
      chips: ['how', 'usage']
    },
    usage: {
      text: '상세페이지, SNS, 광고 등 자유롭게 쓰실 수 있어요.\n동의해 주신 고객의 결과물만 작업 예시로 소개해요.',
      chips: ['revise', 'price']
    },
    how: {
      text: '보내 주신 옷 사진을 바탕으로 AI 도구로 만들어요.\n보내기 전에 콘텐츠 디렉터가 원본과 색·형태·디테일을 대조해 확인해요.',
      chips: ['revise', 'cutout']
    },
    cutout: {
      text: '누끼 7컷은 전체 앞 1, 전체 뒤 1, 디테일 5컷(원단·로고·넥라인·마감·부자재 중)이에요.\n강조를 요청한 부위를 먼저 담아요.',
      chips: ['extra', 'photo']
    },
    fit: {
      text: '시즌마다, 신상품마다 콘텐츠가 필요하지만 촬영 비용과 시간이 부담스러운 의류 브랜드에 맞아요.',
      links: [['서비스 소개서 보기', 'brochure/']],
      chips: ['price', 'steps']
    },
    lookbook: {
      text: '시즌오픈·룩북 패키지는 광고·바이럴·인플루언서 마케팅 상담까지 포함해 상담 후 안내드려요.',
      links: [['룩북 패키지 상담하기', 'contact/?topic=lookbook']],
      chips: ['marketing', 'contact']
    },
    marketing: {
      text: '만든 콘텐츠로 메타·네이버 광고, 커뮤니티 바이럴·체험단, 인플루언서 마케팅까지 이어서 도와드려요.',
      links: [['마케팅 안내 보기', 'marketing/'], ['마케팅 상담하기', 'contact/']],
      chips: ['lookbook', 'contact']
    },
    status: {
      text: '로그인하고 마이페이지에서 진행 상태와 결과물을 확인할 수 있어요.',
      links: [['마이페이지', 'mypage/']],
      chips: ['time', 'contact']
    },
    brochure: {
      text: '스크롤하며 보는 서비스 소개서를 준비해 두었어요.',
      links: [['서비스 소개서 보기', 'brochure/']],
      chips: ['price', 'contact']
    },
    contact: {
      text: '더 궁금한 점은 상담을 남겨 주시면 담당자가 직접 답해 드려요.\n이메일 wavelander@naver.com 으로도 받아요.',
      links: [['상담 남기기', 'contact/'], ['이메일 보내기', 'mailto:wavelander@naver.com']],
      chips: ['price', 'steps']
    },
    apply: {
      text: '옷 종류를 고르고 사진을 올리면 신청이 끝나요. 결제는 사진 확인 후 이메일로 안내드려요.',
      links: [['사진 올리고 신청하기', 'upload/']],
      chips: ['photo', 'price']
    },
    unknown: {
      text: '그 질문은 제가 정확히 답하기 어려워요.\n아래에서 골라 보시거나, 상담을 남겨 주시면 담당자가 직접 답해 드려요.',
      links: [['상담 남기기', 'contact/']],
      chips: ['price', 'steps', 'photo', 'time']
    }
  };
  const CHIP = {
    price: '가격이 궁금해요', combo: '여러 결과물 조합', discount: '여러 벌 할인', extra: '컷 추가', promo: '프로모션 기간',
    steps: '진행 순서', photo: '사진 찍는 법', time: '언제 받나요', pay: '결제 방법', revise: '수정 범위', usage: '사용 범위',
    how: '어떻게 만드나요', cutout: '누끼 7컷 구성', fit: '어떤 브랜드에 맞나요', lookbook: '룩북 패키지', marketing: '마케팅 대행',
    status: '신청 상태 확인', brochure: '서비스 소개서', contact: '상담 남기기', apply: '신청하기'
  };
  /* 질문 속 낱말로 답 고르기 */
  const KEYS = [
    ['combo', ['조합', '같이 고르', '둘 다', '셋 다', '누끼+숏', '누끼 숏폼', '컨셉 숏폼']],
    ['discount', ['할인', '여러 벌', '여러벌', '대량', '벌 이상', '상의와 하의', '세트로', '함께 입힐']],
    ['extra', ['추가', '더 받', '컷 더', '몇 컷 더']],
    ['promo', ['프로모션', '언제까지', '12월', '이벤트']],
    ['price', ['가격', '얼마', '비용', '요금', '견적', '금액', '원이', '패키지', '단품', '누끼 패키지', '컨셉샷 패키지', '영상', '비싸']],
    ['pay', ['결제', '입금', '계좌', '카드', '송금', '선결제', '세금계산서', '영수증']],
    ['time', ['언제', '며칠', '기간', '걸리', '영업일', '빨리', '급해', '납기', '마감일']],
    ['steps', ['순서', '진행', '절차', '어떻게 신청', '과정', '방법']],
    ['photo', ['사진', '찍', '촬영', '휴대폰', '폰으로', '배경', '그림자', '라벨']],
    ['revise', ['수정', '바꿔', '다시', '재작업', '마음에 안', '환불', '교환']],
    ['usage', ['저작권', '사용', '쓸 수', '광고에', '상업', '권리', '라이선스']],
    ['how', ['ai', 'AI', '인공지능', '어떻게 만들', '원리', '실사']],
    ['cutout', ['누끼', '7컷', '디테일 컷', '컷 구성']],
    ['fit', ['어떤 브랜드', '누가', '대상', '쇼핑몰', '작은 브랜드']],
    ['lookbook', ['룩북', '시즌오픈', '시즌 오픈', '화보 촬영']],
    ['marketing', ['마케팅', '광고 대행', '바이럴', '인플루언서', '체험단', '메타', '네이버']],
    ['status', ['상태', '진행 상황', '조회', '확인하고', '내 신청', '어디까지']],
    ['brochure', ['소개서', '회사 소개', '서비스 소개', '브로셔']],
    ['contact', ['상담', '문의', '연락', '전화', '이메일', '메일', '담당자', '사람']],
    ['apply', ['신청', '주문', '맡기', '의뢰', '시작']],
    ['hello', ['안녕', '하이', 'hello', 'hi', '처음']]
  ];
  function pick(q) {
    const s = q.toLowerCase().replace(/\s+/g, ' ');
    if (/\d+\s*벌/.test(s) && /(얼마|가격|비용|할인|견적)/.test(s)) return 'discount';
    let best = null, score = 0;
    KEYS.forEach(([k, words], order) => {
      let n = 0;
      words.forEach((w) => { if (s.includes(w.toLowerCase())) n += w.length > 2 ? 2 : 1; });
      if (n > score) { score = n; best = k; }
    });
    return best || 'unknown';
  }

  /* 화면 */
  const css = `
#sbBot{position:fixed;right:20px;bottom:20px;z-index:2147483000;font-family:'Pretendard',-apple-system,'Apple SD Gothic Neo',sans-serif;color:#0A0A0A;word-break:keep-all;transition:bottom .3s ease}
#sbBot *{box-sizing:border-box}
#sbBot .sb-fab{display:flex;align-items:center;gap:0;height:52px;padding:0;border:0;border-radius:26px;background:rgba(10,10,10,0);color:#fff;font:600 13px/1 'Pretendard',sans-serif;cursor:pointer;transition:background .35s ease,transform .3s,opacity .35s}
#sbBot .sb-fab .txt{display:inline-block;max-width:0;overflow:hidden;white-space:nowrap;opacity:0;transition:max-width .4s cubic-bezier(.2,.7,.2,1),opacity .25s,padding .4s cubic-bezier(.2,.7,.2,1)}
@media (hover:hover) and (pointer:fine){#sbBot .sb-fab:hover,#sbBot .sb-fab:focus-visible{background:#0A0A0A}#sbBot .sb-fab:hover .txt,#sbBot .sb-fab:focus-visible .txt{max-width:160px;opacity:1;padding:0 6px 0 22px;letter-spacing:-.01em}}
#sbBot .sb-fab .dot{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;background:#0A0A0A;box-shadow:0 10px 28px -12px rgba(10,10,20,.55),inset 0 0 0 1px rgba(255,255,255,.16);transition:box-shadow .3s}
@media (hover:hover) and (pointer:fine){#sbBot .sb-fab:hover .dot,#sbBot .sb-fab:focus-visible .dot{box-shadow:none}}
#sbBot .sb-fab .mark{width:24px;height:24px;animation:sbSpin 7s linear infinite;transition:transform .3s}
#sbBot .sb-fab:hover .mark{animation-duration:2.4s}
@keyframes sbSpin{to{transform:rotate(360deg)}}
#sbBot .sb-fab{box-shadow:none}
@media (hover:hover) and (pointer:fine){#sbBot .sb-fab:hover,#sbBot .sb-fab:focus-visible{box-shadow:0 10px 28px -12px rgba(10,10,20,.55)}}

#sbBot[data-open="true"] .sb-fab{display:none}
#sbBot.sb-hide .sb-fab{opacity:0;pointer-events:none;transform:translateY(12px)}
#sbBot .sb-panel{display:none;flex-direction:column;width:360px;height:min(560px,calc(100vh - 40px));background:#fff;border:1px solid #E4E4E7;box-shadow:0 24px 60px -24px rgba(10,10,40,.45);overflow:hidden}
#sbBot[data-open="true"] .sb-panel{display:flex;animation:sbIn .28s cubic-bezier(.2,.7,.2,1)}
@keyframes sbIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
#sbBot .sb-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px 14px 18px;border-bottom:1px solid #E4E4E7}
#sbBot .sb-head b{display:block;font-family:'Archivo',sans-serif;font-stretch:125%;font-weight:800;font-size:13px;letter-spacing:.02em}
#sbBot .sb-head span{display:block;margin-top:3px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#5C5C5C}
#sbBot .sb-x{width:36px;height:36px;border:0;background:none;font-size:20px;line-height:1;color:#0A0A0A;cursor:pointer}
#sbBot .sb-log{flex:1;overflow-y:auto;padding:16px 14px 8px;display:flex;flex-direction:column;gap:10px;background:#FAFAFB;overscroll-behavior:contain}
#sbBot .m{max-width:86%;padding:10px 13px;font-size:13px;line-height:1.65;white-space:pre-line}
#sbBot .m.bot{align-self:flex-start;background:#fff;border:1px solid #E4E4E7}
#sbBot .m.me{align-self:flex-end;background:#2B2BFF;color:#fff}
#sbBot .m .ln{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#sbBot .m .ln a{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;background:#0A0A0A;color:#fff;text-decoration:none;font-size:12px}
#sbBot .m .ln a:hover{background:#2B2BFF}
#sbBot .chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 4px}
#sbBot .chips button{height:30px;padding:0 11px;border:1px solid #D4D4D8;border-radius:15px;background:#fff;font:500 12px/1 'Pretendard',sans-serif;color:#0A0A0A;cursor:pointer;transition:border-color .2s,color .2s}
#sbBot .chips button:hover{border-color:#2B2BFF;color:#2B2BFF}
#sbBot .typing{align-self:flex-start;display:flex;gap:4px;padding:12px 13px;background:#fff;border:1px solid #E4E4E7}
#sbBot .typing i{width:5px;height:5px;border-radius:50%;background:#2B2BFF;animation:sbDot 1s infinite}
#sbBot .typing i:nth-child(2){animation-delay:.15s}#sbBot .typing i:nth-child(3){animation-delay:.3s}
@keyframes sbDot{0%,80%,100%{opacity:.25}40%{opacity:1}}
#sbBot form{display:flex;gap:6px;padding:10px;border-top:1px solid #E4E4E7;background:#fff}
#sbBot input{flex:1;min-width:0;height:42px;padding:0 12px;border:1px solid #D4D4D8;font:400 14px 'Pretendard',sans-serif;color:#0A0A0A;outline:none}
#sbBot input:focus{border-color:#2B2BFF}
#sbBot form button{flex:none;width:42px;height:42px;border:0;background:#2B2BFF;color:#fff;cursor:pointer}
#sbBot .sb-foot{padding:0 12px 10px;font-family:'IBM Plex Mono',monospace;font-size:9px;color:#9A9A9A;background:#fff}
@media (max-width:560px){
 #sbBot{right:14px;bottom:14px}
 #sbBot .sb-fab .txt{display:none}
 #sbBot[data-open="true"]{left:0;right:0;bottom:0 !important}
 #sbBot .sb-panel{width:100%;height:min(82vh,640px);height:min(82svh,640px);border-left:0;border-right:0;border-bottom:0}
 #sbBot form{padding:12px 16px 8px}
 #sbBot .sb-foot{padding:0 18px calc(22px + env(safe-area-inset-bottom, 0px));text-align:center}
 #sbBot .sb-log{padding:16px 16px 10px}
}
@media (prefers-reduced-motion:reduce){#sbBot .sb-panel,#sbBot .typing i,#sbBot .sb-fab .mark{animation:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const box = document.createElement('div');
  box.id = 'sbBot'; box.dataset.open = 'false';
  box.innerHTML = `
<button type="button" class="sb-fab" aria-label="궁금한 점 물어보기" aria-expanded="false"><span class="txt">궁금한 점 물어보기</span><span class="dot" aria-hidden="true"><svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.22" transform="rotate(0 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.29" transform="rotate(30 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.36" transform="rotate(60 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.43" transform="rotate(90 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.50" transform="rotate(120 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.57" transform="rotate(150 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.65" transform="rotate(180 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.72" transform="rotate(210 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.79" transform="rotate(240 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.86" transform="rotate(270 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="0.93" transform="rotate(300 32 32)"/><rect x="29" y="3" width="6" height="15" rx="3" fill="#2B2BFF" opacity="1.00" transform="rotate(330 32 32)"/></svg></span></button>
<div class="sb-panel" role="dialog" aria-label="스냅브랜더 안내 챗봇">
  <div class="sb-head"><div><b>SNAPBRANDER</b><span>무엇이든 물어보세요 · 안내 챗봇</span></div><button type="button" class="sb-x" aria-label="챗봇 닫기">×</button></div>
  <div class="sb-log" aria-live="polite"></div>
  <form><input type="text" placeholder="예) 옷 3벌이면 얼마예요?" aria-label="질문 입력" maxlength="200" autocomplete="off"><button type="submit" aria-label="보내기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button></form>
  <div class="sb-foot">자동 안내예요 · 자세한 상담은 담당자가 답해 드려요</div>
</div>`;
  const fab = box.querySelector('.sb-fab'), panel = box.querySelector('.sb-panel'), log = box.querySelector('.sb-log');
  const form = box.querySelector('form'), input = box.querySelector('input'), x = box.querySelector('.sb-x');

  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const scroll = () => { log.scrollTop = log.scrollHeight; };
  function say(who, text, links) {
    const d = document.createElement('div');
    d.className = 'm ' + who;
    d.innerHTML = esc(text) + (links && links.length ? '<div class="ln">' + links.map(([t, h]) => `<a href="${h.startsWith('mailto:') ? h : L(h)}">${esc(t)}</a>`).join('') + '</div>' : '');
    log.appendChild(d); scroll();
  }
  function chips(keys) {
    const old = log.querySelector('.chips:last-child'); if (old) old.remove();
    const c = document.createElement('div'); c.className = 'chips';
    keys.forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = CHIP[k]; b.onclick = () => ask(CHIP[k], k); c.appendChild(b); });
    if (!keys.includes('contact')) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '상담 남기기'; b.onclick = () => ask('상담 남기기', 'contact'); c.appendChild(b); }
    log.appendChild(c); scroll();
  }
  function answer(k) {
    const a = A[k] || A.unknown;
    const t = document.createElement('div'); t.className = 'typing'; t.innerHTML = '<i></i><i></i><i></i>';
    const old = log.querySelector('.chips:last-child'); if (old) old.remove();
    log.appendChild(t); scroll();
    setTimeout(() => { t.remove(); say('bot', a.text, a.links); chips(a.chips || ['price', 'steps', 'contact']); }, 420);
  }
  function ask(text, key) { say('me', text); answer(key || pick(text)); }

  let started = false;
  function open() {
    box.dataset.open = 'true'; fab.setAttribute('aria-expanded', 'true');
    if (!started) { started = true; answer('hello'); }
    setTimeout(() => { if (matchMedia('(min-width:561px)').matches) input.focus(); }, 60);
  }
  function close() { box.dataset.open = 'false'; fab.setAttribute('aria-expanded', 'false'); fab.focus(); }
  fab.onclick = open; x.onclick = close;
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.dataset.open === 'true') close(); });
  form.onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (!q) return; input.value = ''; ask(q); };

  /* 하단에 고정된 막대(신청 바 등)가 있으면 그 위로 비켜 앉는다 */
  const HIDE = (me && me.dataset.hideOver) || '';
  function heroOn() {
    if (!HIDE || box.dataset.open === 'true') return false;
    for (const sel of HIDE.split(',')) { const el = document.querySelector(sel.trim()); if (el && el.offsetParent !== null || (el && getComputedStyle(el).position === 'fixed')) { const r = el.getBoundingClientRect(); if (r.height && r.bottom > 80) return true; } }
    return false;
  }
  function lift() {
    box.classList.toggle('sb-hide', heroOn());
    if (box.dataset.open === 'true' && matchMedia('(max-width:560px)').matches) return;
    let off = 20;
    box.style.pointerEvents = 'none';
    for (const [px, py] of [[innerWidth - 40, innerHeight - 4], [innerWidth / 2, innerHeight - 4], [innerWidth - 40, innerHeight - 28], [innerWidth - 120, innerHeight - 28], [innerWidth - 40, innerHeight - 60], [innerWidth - 120, innerHeight - 60]]) {
      let el = document.elementFromPoint(px, py);
      while (el && el !== document.body && el !== document.documentElement) {
        if (box.contains(el)) break;
        const cs = getComputedStyle(el);
        if ((cs.position === 'fixed' || cs.position === 'sticky') && el.getBoundingClientRect().height < innerHeight * 0.5) {
          off = Math.max(off, innerHeight - el.getBoundingClientRect().top + 12); break;
        }
        el = el.parentElement;
      }
    }
    box.style.pointerEvents = '';
    box.style.bottom = off + 'px';
  }
  const mount = () => { document.body.appendChild(box); lift(); setInterval(lift, 1200); addEventListener('resize', lift); addEventListener('scroll', () => requestAnimationFrame(lift), { passive: true }); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
