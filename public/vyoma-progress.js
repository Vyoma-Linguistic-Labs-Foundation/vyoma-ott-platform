/*
 * Vyoma progress bridge: runs INSIDE an eBook (Flip PDF Professional) or game (Articulate
 * Storyline) package and tells the watch page what is on screen. The page forwards it to
 * /api/checkpoints, where the server decides what counts. Nothing here can complete a lesson.
 *
 * Added to each package's start page by scripts/inject-progress-bridge.py as
 *   <script src="https://<site>/vyoma-progress.js" defer></script>
 * Messages go only to the site this script was loaded from.
 */
(function () {
  'use strict';
  if (window.__vyomaProgressBridge) return;
  window.__vyomaProgressBridge = true;
  if (window.parent === window) return; // opened directly, not inside the player

  var script = document.currentScript;
  var siteOrigin;
  try { siteOrigin = new URL(script && script.src).origin; } catch (e) { return; }

  var HEARTBEAT_MS = 10000;
  var lastKey = '';
  var lastSent = 0;
  var slides = null; // Storyline slide list [{id,title}], loaded once
  var slidesSent = false;
  var pageCharsSent = false;

  function post(report) {
    var key = JSON.stringify(report);
    var now = Date.now();
    if (key === lastKey && now - lastSent < HEARTBEAT_MS) return;
    lastKey = key;
    lastSent = now;
    var msg = { source: 'vyoma-progress', v: 1 };
    for (var k in report) msg[k] = report[k];
    if (report.kind === 'slides' && slides && slides.length && !slidesSent) { msg.slides = slides; slidesSent = true; }
    if (report.kind === 'pages' && !pageCharsSent) {
      var chars = pageChars();
      if (chars) msg.pageChars = chars;
      pageCharsSent = true;
    }
    try { window.parent.postMessage(msg, siteOrigin); } catch (e) {}
  }

  // ---- Flip PDF Professional: page box shows "4-5/144" or "7/144" ----
  // Letters on each page, from the book's own search text (textForPages), so the server can ask
  // for longer on a dense page than on a picture. Sent once per visit.
  function pageChars() {
    var text = window.textForPages;
    if (!text || typeof text.length !== 'number' || !text.length) return null;
    var out = [];
    for (var i = 0; i < text.length; i++) out.push(String(text[i] || '').replace(/\s+/g, '').length);
    return out;
  }

  function flipbookReport() {
    if (typeof window.bookConfig === 'undefined') return null;
    var text = '';
    var box = document.querySelector('#tfPageIndex input');
    if (box) text = box.value;
    if (!text) {
      var inputs = document.getElementsByTagName('input');
      for (var i = 0; i < inputs.length; i++) {
        if (/^\s*\d+(\s*-\s*\d+)?\s*\/\s*\d+\s*$/.test(inputs[i].value)) { text = inputs[i].value; break; }
      }
    }
    var m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*\/\s*(\d+)\s*$/.exec(text || '');
    var total = parseInt(window.bookConfig.totalPageCount, 10) || (m ? parseInt(m[3], 10) : 0);
    var pages = [];
    if (m) {
      pages.push(parseInt(m[1], 10));
      if (m[2]) pages.push(parseInt(m[2], 10));
    } else {
      var h = /#p=(\d+)/.exec(location.hash || '');
      if (h) pages.push(parseInt(h[1], 10));
    }
    if (!pages.length || !total) return null;
    return { kind: 'pages', pages: pages, totalPages: total };
  }

  // ---- Articulate Storyline: the current slide carries a "cs-<slideId>" class ----
  function loadSlides() {
    if (slides !== null) return;
    slides = [];
    fetch('html5/data/js/data.js', { credentials: 'include' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (text) {
        if (!text) return;
        var data = null;
        // data.js is "window.globalProvideData('data', '<json>')": run it with our own receiver
        try {
          new Function('window', text)({ globalProvideData: function (name, json) { if (name === 'data') data = JSON.parse(json); } });
        } catch (e) { return; }
        var list = [];
        (data && data.scenes || []).forEach(function (scene) {
          (scene.slides || []).forEach(function (s) {
            if (s && s.id && !/PromptSlide$|ErrorSlide$/.test(s.id)) {
              list.push({ id: s.id, title: String(s.title || '').replace(/<[^>]*>/g, '').trim() });
            }
          });
        });
        slides = list;
      })
      .catch(function () {});
  }

  function storylineReport() {
    if (typeof window.GetPlayer !== 'function' && typeof window.globalProvideData !== 'function') return null;
    loadSlides();
    var el = document.querySelector('.slide-container .slide');
    if (!el) return null;
    var id = null;
    for (var i = 0; i < el.classList.length; i++) {
      if (el.classList[i].indexOf('cs-') === 0) { id = el.classList[i].slice(3); break; }
    }
    return id ? { kind: 'slides', slideId: id } : null;
  }

  function tick() {
    var report = flipbookReport() || storylineReport();
    if (report) post(report);
  }

  setInterval(tick, 1000);
})();
