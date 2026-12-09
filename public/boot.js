setTimeout(function () {
  if (!navigator.onLine) return;
  var root = document.getElementById('root');
  if (root && !root.querySelector('#boot')) return;
  try {
    var last = Number(sessionStorage.getItem('ac_blank_reload') || 0);
    if (Date.now() - last < 60000) return;
    sessionStorage.setItem('ac_blank_reload', String(Date.now()));
  } catch (e) {}
  var limpiar = Promise.resolve();
  if ('caches' in window) limpiar = caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); });
  limpiar
    .then(function () {
      return 'serviceWorker' in navigator
        ? navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister(); })); })
        : null;
    })
    .catch(function () {})
    .then(function () { location.reload(); });
}, 6000);
