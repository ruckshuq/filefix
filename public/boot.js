/* FileFix boot: runs before paint. Kept as a same-origin file so the strict CSP
   needs no 'unsafe-inline'. 1) force HTTPS outside localhost, 2) apply theme. */
(function () {
  var h = location.hostname;
  var local = h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local');
  if (location.protocol === 'http:' && !local) {
    location.replace('https://' + location.host + location.pathname + location.search + location.hash);
    return;
  }
  try {
    var t = JSON.parse(localStorage.getItem('ff:theme') || 'null');
    var dark = t ? t === 'dark' : true; // dark by default
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  } catch (e) { /* storage blocked – keep dark default */ }
})();
