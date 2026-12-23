// 누끼 원: 커서를 따라가고, 손대지 않을 때는 천천히 옷 위를 오간다
(function () {
  function seen(el) { var r = el.getBoundingClientRect(); return !document.hidden && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  // 필름 영상은 화면에 보일 때만 재생한다
  setInterval(function () {
    var films = document.querySelectorAll('video[src$="work/film.mp4"]');
    for (var i = 0; i < films.length; i++) {
      if (!seen(films[i])) films[i].pause();
      else if (films[i].paused) (films[i].muted = true, films[i].play()).catch(function () {});
    }
  }, 400);
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function place(el, x, y) { el.style.setProperty('--x', x); el.style.setProperty('--y', y); }
  function follow(e) {
    var el = e.target.closest && e.target.closest('.reveal');
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.dataset.hold = String(Date.now() + (e.pointerType === 'mouse' ? 600000 : 2500));
    place(el, (e.clientX - r.left) + 'px', (e.clientY - r.top) + 'px');
  }
  document.addEventListener('pointermove', follow, { passive: true });
  document.addEventListener('pointerdown', follow, { passive: true });
  document.addEventListener('pointerout', function (e) {
    var el = e.target.closest && e.target.closest('.reveal');
    if (el && !el.contains(e.relatedTarget) && e.pointerType === 'mouse') el.dataset.hold = '0';
  });
  if (still) return;
  (function drift(t) {
    var list = document.getElementsByClassName('reveal');
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].dataset.hold || 0) > Date.now() || !seen(list[i])) continue;
      place(list[i], (50 + 16 * Math.sin(t / 1700)) + '%', (46 + 14 * Math.sin(t / 1100)) + '%');
    }
    requestAnimationFrame(drift);
  })(0);
})();
