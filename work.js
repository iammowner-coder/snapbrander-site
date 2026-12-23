// 화면에 보일 때만 필름을 재생한다
(function () {
  function seen(el) { var r = el.getBoundingClientRect(); return !document.hidden && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('click', function (e) {
    var cell = e.target.closest && e.target.closest('.grid4 button');
    if (cell) {
      var was = cell.hasAttribute('data-zoom');
      [].forEach.call(cell.parentNode.children, function (x) { x.removeAttribute('data-zoom'); });
      if (!was) cell.setAttribute('data-zoom', '');
      return;
    }
    var v = e.target;
    if (!v.matches || !v.matches('.stage video')) return;
    if (v.paused) { v.removeAttribute('data-stop'); v.muted = true; v.play(); } else { v.setAttribute('data-stop', ''); v.pause(); }
  });
  // 필름 영상은 화면에 보일 때만 재생한다
  setInterval(function () {
    var films = document.querySelectorAll('video[src$="work/film.mp4"]');
    for (var i = 0; i < films.length; i++) {
      if (!seen(films[i])) films[i].pause();
      else if (films[i].paused) (films[i].muted = true, films[i].play()).catch(function () {});
    }
    // 세트 구역: 처음 보일 때 등장, 숏폼 탭에서만 영상 재생
    var secs = document.querySelectorAll('#set,#mset');
    for (var k = 0; k < secs.length; k++) {
      var st = secs[k].querySelector('.stage'); if (!st) continue;
      if (seen(st)) secs[k].setAttribute('data-in', '');
      if (st.getAttribute('data-tab') !== 'concept') [].forEach.call(st.querySelectorAll('[data-zoom]'), function (x) { x.removeAttribute('data-zoom'); });
      var v = st.querySelector('video'); if (!v) continue;
      var on = st.getAttribute('data-tab') === 'video' && seen(st);
      if (!on) { v.pause(); if (st.getAttribute('data-tab') !== 'video') v.removeAttribute('data-stop'); }
      else if (v.paused && !v.hasAttribute('data-stop') && !still) { v.muted = true; v.play().catch(function () {}); }
    }
  }, 400);
})();
