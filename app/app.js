(function () {
  var tabs = ['home', 'books', 'apply', 'lab', 'about'];

  function current() {
    var id = (location.hash || '').replace('#', '');
    if (id === 'library' || /^read-[1-7]$/.test(id)) return 'books';
    return tabs.indexOf(id) >= 0 ? id : 'home';
  }

  function mark() {
    var id = current();
    var links = document.querySelectorAll('.tabbar a');
    for (var i = 0; i < links.length; i++) {
      var on = links[i].getAttribute('href') === '#' + id;
      if (on) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
  }

  window.addEventListener('hashchange', function () {
    mark();
    window.scrollTo(0, 0);
  });
  mark();

  var offline = document.getElementById('offline');
  function net() {
    if (!offline) return;
    offline.hidden = navigator.onLine;
  }
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  net();

  var promptEvent = null;
  var installBtn = document.getElementById('install-btn');
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    promptEvent = event;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!promptEvent) return;
      promptEvent.prompt();
      promptEvent.userChoice.then(function () {
        promptEvent = null;
        installBtn.hidden = true;
      });
    });
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(function () {});
  }
})();
