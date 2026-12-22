/* Inglés y español sin duplicar la aplicación.
   El código sigue escrito en español. Este archivo sustituye en pantalla cada texto español por el
   inglés de window.I18N_EN (translate-en.js) y vuelve a poner el original al elegir Español.
   - Inglés por defecto; el idioma se comparte con toda la web en localStorage «clindx-lang».
   - En las claves, {} es un hueco variable y {#} uno solo numérico: «Paso {#} de {#}». En el inglés, {} o {1}, {2}…
   - Coma decimal: «0,5» pasa a «0.5». Los miles («1.000 ml») necesitan entrada propia, porque en inglés
     «1.000» se leería como 1.
   - t("texto") da la traducción para lo que no pasa por la página: avisos, voz, lienzos o copias.
   - translate="no" excluye un bloque. Con ?i18n-debug, window.i18nMissing reúne lo que falta. */
(function () {
  "use strict";
  var KEY = "clindx-lang", ATTRS = ["aria-label", "placeholder", "title", "alt", "label"];
  var dict = window.I18N_EN || {}, exact = new Map(), patterns = [], cache = new Map();
  var debug = /[?&]i18n-debug/.test(location.search);
  var missing = (window.i18nMissing = new Set());
  var texts = new WeakMap(), attrs = new WeakMap(), lang = "en";
  function clean(text) { return text.replace(/\s+/g, " ").trim(); }
  Object.keys(dict).forEach(function (es) {
    if (!/\{#?\}/.test(es)) { exact.set(es, dict[es]); return; }
    var source = es.split(/(\{#?\})/).map(function (part) {
      return part === "{}" ? "(.*?)" : part === "{#}" ? "([\\d.,:/%–-]+)" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    patterns.push({ test: new RegExp("^" + source + "$"), en: dict[es], size: es.replace(/\{#?\}/g, "").length });
  });
  // Gana el patrón con más texto fijo.
  patterns.sort(function (a, b) { return b.size - a.size; });
  function decimals(text) { return text.replace(/(^|[^\d.,])(\d+),(\d+)(?![\d,]|\.\d)/g, "$1$2.$3"); }
  function translate(text, inner) {
    var es = clean(text);
    if (!es) return text;
    var before = text.match(/^\s*/)[0], after = text.match(/\s*$/)[0], en = cache.get(es);
    if (en === undefined) {
      en = exact.get(es);
      for (var i = 0; en === undefined && i < patterns.length; i++) {
        var hit = es.match(patterns[i].test);
        if (hit) en = fill(patterns[i].en, hit);
      }
      if (en === undefined && es.indexOf(" · ") > 0) en = es.split(" · ").map(function (part) { return translate(part, true); }).join(" · ");
      if (en === undefined) {
        en = decimals(es);
        if (debug && !inner && /\p{L}{2}/u.test(es)) missing.add(es);
      }
      if (cache.size > 5000) cache.clear();
      cache.set(es, en);
    }
    return before + en + after;
  }
  function fill(en, hit) {
    var next = 1;
    return en.replace(/\{(\d*)\}/g, function (all, n) {
      var value = hit[n ? +n : next++];
      return value === undefined ? all : translate(value, true);
    });
  }
  function shown(text) { return lang === "en" ? translate(text) : text; }
  // Se guarda el original de cada nodo; si la aplicación lo reescribe, el nuevo texto es el original.
  function doText(node) {
    var record = texts.get(node), es = record && record.shown === node.data ? record.es : node.data;
    var value = shown(es);
    texts.set(node, { es: es, shown: value });
    if (node.data !== value) node.data = value;
  }
  function doAttrs(node) {
    var records = attrs.get(node);
    ATTRS.forEach(function (name) {
      var now = node.getAttribute(name);
      if (now === null) return;
      if (!records) attrs.set(node, (records = {}));
      var record = records[name], es = record && record.shown === now ? record.es : now, value = shown(es);
      records[name] = { es: es, shown: value };
      if (now !== value) node.setAttribute(name, value);
    });
  }
  function skipped(node) { return node.closest("script, style, noscript, textarea, [translate=no], [contenteditable=true]"); }
  function walk(node) {
    if (node.nodeType === 3) { if (node.parentElement && !skipped(node.parentElement)) doText(node); return; }
    if (node.nodeType !== 1 || (skipped(node) && node.localName !== "textarea")) return;
    doAttrs(node);
    if (node.localName === "textarea") return;
    for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
  }
  function paintButtons() {
    document.querySelectorAll("[data-set-lang]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-lang") === lang));
    });
  }
  function read() {
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    return saved === "es" ? "es" : "en";
  }
  function apply(next) {
    lang = window.siteLang = next;
    document.documentElement.lang = next;
    walk(document.documentElement);
    paintButtons();
    document.dispatchEvent(new CustomEvent("sitelang", { detail: next }));
  }
  function start() {
    new MutationObserver(function (changes) {
      var added = false;
      changes.forEach(function (change) {
        if (change.type === "attributes") { if (!skipped(change.target) || change.target.localName === "textarea") doAttrs(change.target); }
        else if (change.type === "characterData") walk(change.target);
        else change.addedNodes.forEach(function (node) { if (node.isConnected) { walk(node); added = true; } });
      });
      if (added) paintButtons();
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    apply(read());
  }
  window.t = shown;
  window.setSiteLang = function (next) {
    try { localStorage.setItem(KEY, next); } catch (e) {}
    apply(next);
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-set-lang]");
    if (b) window.setSiteLang(b.getAttribute("data-set-lang"));
  });
  // Cambio de idioma hecho en otra pestaña o en la página que contiene esta.
  addEventListener("storage", function (e) { if (e.key === KEY && read() !== lang) apply(read()); });
  start();
})();
