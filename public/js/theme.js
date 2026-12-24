/* ============================================================================
   Kumar Shourya — Theme & typeface switcher
   Applies an accent-colour and font pairing as data-attributes on <html>
   (see the CSS custom properties in styles.css) and persists the choice in
   localStorage so it follows the visitor across pages.
   Pattern: CSS custom properties + setProperty, per common theme-switcher
   implementations (e.g. mxb.dev / webdevpuneet colour-theme-switcher).
   ========================================================================= */
(function () {
  'use strict';

  var ACCENTS = [
    { id: 'gold', color: '#c9a852', name: 'Gold' },
    { id: 'emerald', color: '#0f8f63', name: 'Emerald' },
    { id: 'royal', color: '#2f5bd0', name: 'Royal blue' },
    { id: 'crimson', color: '#a82b45', name: 'Crimson' },
    { id: 'ocean', color: '#0d7ea3', name: 'Ocean' },
    { id: 'copper', color: '#b06a35', name: 'Copper' },
  ];
  var FONTS = [
    { id: 'classic', name: 'Classic', sample: 'Playfair Display' },
    { id: 'editorial', name: 'Editorial', sample: 'Cormorant Garamond' },
    { id: 'modern', name: 'Modern', sample: 'Space Grotesk' },
    { id: 'contemporary', name: 'Contemporary', sample: 'Fraunces' },
  ];

  var root = document.documentElement;
  var KEY_A = 'ks-accent';
  var KEY_F = 'ks-font';
  var ids = function (arr) { return arr.map(function (x) { return x.id; }); };

  function read(key, allowed, fallback) {
    try {
      var v = localStorage.getItem(key);
      return allowed.indexOf(v) > -1 ? v : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  var state = {
    accent: read(KEY_A, ids(ACCENTS), 'gold'),
    font: read(KEY_F, ids(FONTS), 'classic'),
  };

  function paint() {
    root.setAttribute('data-accent', state.accent);
    root.setAttribute('data-font', state.font);
  }
  paint();

  function init() {
    var dock = document.getElementById('themeDock');
    if (!dock) return;

    var btn = document.getElementById('themeDockBtn');
    var swatchBox = document.getElementById('themeSwatches');
    var fontBox = document.getElementById('themeFonts');

    if (btn && window.icon) btn.innerHTML = window.icon('sparkles');

    if (swatchBox) {
      swatchBox.innerHTML = ACCENTS.map(function (a) {
        return '<button type="button" class="swatch' + (a.id === state.accent ? ' active' : '') +
          '" data-value="' + a.id + '" style="background:' + a.color + '" title="' + a.name +
          '" aria-label="' + a.name + ' accent"></button>';
      }).join('');
      swatchBox.addEventListener('click', function (e) {
        var b = e.target.closest('.swatch');
        if (!b) return;
        state.accent = b.getAttribute('data-value');
        save(KEY_A, state.accent);
        paint();
        sync();
      });
    }

    if (fontBox) {
      fontBox.innerHTML = FONTS.map(function (f) {
        return '<button type="button" class="fontopt' + (f.id === state.font ? ' active' : '') +
          '" data-value="' + f.id + '"><span>' + f.name + '</span><small>' + f.sample + '</small></button>';
      }).join('');
      fontBox.addEventListener('click', function (e) {
        var b = e.target.closest('.fontopt');
        if (!b) return;
        state.font = b.getAttribute('data-value');
        save(KEY_F, state.font);
        paint();
        sync();
      });
    }

    function sync() {
      if (swatchBox) [].forEach.call(swatchBox.children, function (c) {
        c.classList.toggle('active', c.getAttribute('data-value') === state.accent);
      });
      if (fontBox) [].forEach.call(fontBox.children, function (c) {
        c.classList.toggle('active', c.getAttribute('data-value') === state.font);
      });
    }

    if (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = dock.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    document.addEventListener('click', function (e) {
      if (!dock.contains(e.target)) dock.classList.remove('open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') dock.classList.remove('open');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
