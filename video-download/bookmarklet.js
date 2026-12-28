/* Video-Finder als Bookmarklet. Nach Aenderungen: node build.js
   Regeln fuer diese Datei: keine Zeilenkommentare, jedes Statement mit Semikolon,
   keine Raute und kein Prozentzeichen (beides macht eine javascript:-URL kaputt). */
(function () {
  var ID = 'vdl-overlay';
  var old = document.getElementById(ID);
  if (old) { old.remove(); return; }

  var seen = {}, files = [], streams = [], frames = [], blobs = 0;

  function add(url, forced) {
    if (!url) { return; }
    try { url = new URL(url, location.href).href; } catch (e) { return; }
    if (seen[url]) { return; }
    seen[url] = 1;
    if (url.indexOf('blob:') === 0) { blobs++; return; }
    if (!/^https?:/i.test(url)) { return; }
    if (/\.(m3u8|mpd)([?&]|$)/i.test(url)) { streams.push(url); return; }
    if (forced || /\.(mp4|webm|m4v|mov|mkv|ogv)([?&]|$)/i.test(url)) { files.push(url); }
  }

  function scan(doc) {
    doc.querySelectorAll('video').forEach(function (v) {
      add(v.currentSrc, true);
      add(v.getAttribute('src'), true);
      v.querySelectorAll('source').forEach(function (s) { add(s.getAttribute('src'), true); });
    });
    doc.querySelectorAll('a[href]').forEach(function (a) { add(a.href, false); });
    doc.querySelectorAll('meta[property^="og:video"]').forEach(function (m) { add(m.content, false); });
    doc.querySelectorAll('iframe').forEach(function (f) {
      var inner = null;
      try { inner = f.contentDocument; } catch (e) { inner = null; }
      if (inner) { scan(inner); return; }
      if (/^https?:/i.test(f.src) && f.offsetWidth > 150 && f.offsetHeight > 80) { frames.push(f.src); }
    });
  }

  scan(document);
  performance.getEntriesByType('resource').forEach(function (r) { add(r.name, false); });

  function el(tag, css, text) {
    var n = document.createElement(tag);
    n.style.cssText = css;
    if (text) { n.textContent = text; }
    return n;
  }

  var BTN = 'display:inline-block;margin:8px 8px 0 0;padding:10px 14px;border:0;border-radius:8px;font:600 15px sans-serif;text-decoration:none;color:white;background:';

  function copy(url, btn) {
    function done() { btn.textContent = 'Kopiert'; }
    function manual() { prompt('Link kopieren:', url); }
    if (navigator.clipboard) { navigator.clipboard.writeText(url).then(done, manual); }
    else { manual(); }
  }

  function row(url, label, save) {
    var r = el('div', 'margin:12px 0;padding:12px;border-radius:10px;background:rgb(42,42,50)');
    r.appendChild(el('div', 'font:13px sans-serif;color:rgb(205,205,215);word-break:break-all;max-height:55px;overflow:hidden', url));
    if (label) {
      var a = el('a', BTN + 'rgb(200,30,45)', label);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      if (save) { a.download = ''; }
      r.appendChild(a);
    }
    var c = el('button', BTN + 'rgb(85,85,98)', 'Link kopieren');
    c.onclick = function () { copy(url, c); };
    r.appendChild(c);
    return r;
  }

  var box = el('div', 'position:fixed;left:0;right:0;bottom:0;max-height:75vh;overflow:auto;z-index:2147483647;box-sizing:border-box;padding:16px;background:rgb(24,24,30);color:white;font:15px sans-serif;text-align:left;border-radius:16px 16px 0 0;box-shadow:0 0 30px black');
  box.id = ID;
  var x = el('button', BTN + 'rgb(85,85,98);float:right;margin:0', 'Zu');
  x.onclick = function () { box.remove(); };
  box.appendChild(x);
  box.appendChild(el('div', 'font:700 19px sans-serif;padding:8px 0', 'Gefundene Videos: ' + files.length));

  function section(title, items, label, save) {
    if (!items.length) { return; }
    if (title) { box.appendChild(el('div', 'margin-top:16px;color:rgb(205,205,215)', title)); }
    items.forEach(function (u) { box.appendChild(row(u, label, save)); });
  }

  section('', files, 'Herunterladen', true);
  section('Streams (keine einzelne Datei, Link in eine Downloader-App einfügen):', streams, '', false);
  section('Eingebettete Player (öffnen und das Lesezeichen dort nochmal starten):', frames, 'Player öffnen', false);

  if (!files.length && !streams.length && !frames.length) {
    box.appendChild(el('div', 'margin-top:12px;line-height:1.4', blobs
      ? 'Das Video wird hier nur stückweise gestreamt, es gibt keinen direkten Link.'
      : 'Nichts gefunden. Starte das Video kurz und versuch es dann nochmal.'));
  }
  document.documentElement.appendChild(box);
})();
