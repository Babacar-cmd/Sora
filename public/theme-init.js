(function () {
  try {
    var t = localStorage.getItem('sora-theme');
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', '#0E1113');
    }
  } catch (e) {}
})();
