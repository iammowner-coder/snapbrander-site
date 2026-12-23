/* 디자인 템플릿({{값}}, sc-for, sc-if)을 그려 주는 작은 실행기 */
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(s) { Object.assign(this.state, s); if (this._draw) this._schedule(); }
  _schedule() { if (this._q) return; this._q = true; queueMicrotask(() => { this._q = false; this._draw(); }); }
}
(() => {
  const EVENTS = { onclick: 'click', onchange: 'input', ontimeupdate: 'timeupdate', onloadedmetadata: 'loadedmetadata' };
  const WHOLE = /^\s*\{\{\s*([\w.]+)\s*\}\}\s*$/;
  const get = (scope, path) => path === 'true' ? true : path === 'false' ? false : path.split('.').reduce((o, k) => o == null ? o : o[k], scope);
  const text = (s, scope) => s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p) => { const v = get(scope, p); return v == null || v === false ? '' : v; });
  // 비교용 사본은 비활성 문서에서 만든다. 화면 문서에서 만들면 붙이지 않은 <video>도 내려받아 풀기 시작해,
  // 다시 그릴 때마다 영상 재생기가 쌓여 메모리가 폭주했다(2026-12-23).
  const inert = document.implementation.createHTMLDocument('');
  function build(node, scope, out) {
    if (node.nodeType === 3) { out.append(inert.createTextNode(text(node.data, scope))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    if (tag === 'sc-if') { const m = (node.getAttribute('value') || '').match(WHOLE); if (m && get(scope, m[1])) node.childNodes.forEach(c => build(c, scope, out)); return; }
    if (tag === 'sc-for') {
      const list = get(scope, node.getAttribute('list').match(WHOLE)[1]) || [], as = node.getAttribute('as');
      list.forEach(item => node.childNodes.forEach(c => build(c, { ...scope, [as]: item }, out))); return;
    }
    const el = inert.createElementNS(node.namespaceURI, tag); el._h = {};
    for (const a of node.attributes) {
      const whole = a.value.match(WHOLE), name = a.name;
      if (name === 'ref') { el._ref = whole && get(scope, whole[1]); continue; }
      if (name.startsWith('on')) { if (whole && EVENTS[name]) el._h[EVENTS[name]] = get(scope, whole[1]); continue; }
      if (name.startsWith('hint-')) continue;
      if (whole) { const v = get(scope, whole[1]); if (v === false || v == null) continue; el.setAttribute(name, v === true ? '' : v); }
      else el.setAttribute(name, text(a.value, scope));
    }
    node.childNodes.forEach(c => build(c, scope, el));
    out.append(el);
  }
  function listen(el) { for (const type in el._h) if (!el._on?.[type]) { (el._on ||= {})[type] = true; el.addEventListener(type, e => el._h[type]?.(e)); } }
  function mount(node) { if (node.nodeType !== 1) return; listen(node); node._attrs = [...node.attributes].map(a => a.name); node.childNodes.forEach(mount); if (node._ref) node._ref(node); }
  function morph(parent, next) {
    const olds = [...parent.childNodes], news = [...next.childNodes];
    news.forEach((n, i) => {
      const o = olds[i];
      if (!o) { parent.append(n); mount(n); return; }
      if (o.nodeType !== n.nodeType || o.localName !== n.localName) { parent.replaceChild(n, o); mount(n); return; }
      if (n.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
      for (const name of o._attrs || []) if (!n.hasAttribute(name)) o.removeAttribute(name);
      for (const a of n.attributes) if (o.getAttribute(a.name) !== a.value) { o.setAttribute(a.name, a.value); if (a.name === 'value') o.value = a.value; }
      o._attrs = [...n.attributes].map(a => a.name);
      o._h = n._h; listen(o); o._ref = n._ref;
      morph(o, n);
    });
    olds.slice(news.length).forEach(o => o.remove());
  }
  window.DCLogic = DCLogic;
  window.dcMount = (templates, logics) => {
    const small = matchMedia('(max-width: 820px)');
    const key = small.matches ? 'm' : 'pc', tpl = document.getElementById('tpl-' + key).content;
    small.addEventListener('change', () => location.reload());
    const root = document.getElementById('app'), logic = new logics[key]();
    let mounted = false;
    logic._draw = () => {
      const out = inert.createDocumentFragment(), scope = logic.renderVals();
      tpl.childNodes.forEach(c => build(c, scope, out));
      if (mounted) morph(root, out); else { root.append(out); [...root.childNodes].forEach(mount); mounted = true; }
    };
    logic._draw();
    logic.componentDidMount?.();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  };
})();
