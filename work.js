// 화면에 보일 때만 필름을 재생한다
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
})();
