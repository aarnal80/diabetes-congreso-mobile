/* Inglés y español sin duplicar la aplicación.
   El código sigue escrito en español. Este archivo sustituye en pantalla cada texto español por el
   inglés de window.I18N_EN (translate-en.js) y vuelve a poner el original al elegir Español.
   - Inglés por defecto; el idioma se comparte con toda la web en localStorage «clindx-lang».
   - En las claves, {} es un hueco variable y {#} uno solo numérico: «Paso {#} de {#}». En el inglés, {} o {1}, {2}…
   - Coma decimal: «0,5» y «0'5» pasan a «0.5». Los miles («1.000 ml») necesitan entrada propia, porque en inglés
     «1.000» se leería como 1.
   - t("texto") da la traducción para lo que no pasa por la página: avisos, voz, lienzos o copias.
   - translate="no" o el selector window.I18N_SKIP excluyen un bloque; window.I18N_DEFAULT cambia el idioma inicial.
   - data-en="texto" en un elemento con un solo texto fija su inglés, para palabras sueltas que dependen de la frase.
   - ?lang=en o ?lang=es en la dirección manda sobre el idioma guardado mientras dure la pestaña. Con window.I18N_URL el idioma vive solo en la
     dirección: es lo que usan las presentaciones, para que siempre se abran en español. withLang(url) añade el idioma
     actual a un enlace.
   - Con ?i18n-debug, window.i18nMissing reúne lo que falta. */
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
  function decimals(text) { return text.replace(/(\d)['’´](?=\d)/g, "$1.").replace(/(^|[^\d.,])(\d+),(\d+)(?![\d,]|\.\d)/g, "$1$2.$3").replace(/(\d)\s%/g, "$1%"); }
  function translate(text, inner) {
    var es = clean(text);
    if (!es) return text;
    var before = text.match(/^\s*/)[0], after = text.match(/\s*$/)[0], en = cache.get(es), hit;
    if (en === undefined) {
      en = exact.get(es);
      for (var i = 0; en === undefined && i < patterns.length; i++) {
        hit = es.match(patterns[i].test);
        if (hit) en = fill(patterns[i].en, hit);
      }
      if (en === undefined && es.indexOf(" · ") > 0) en = es.split(" · ").map(function (part) { return translate(part, inner || "parte"); }).join(" · ");
      // Líneas de registro, «[12:30:05] texto», y fármaco seguido de su dosis.
      if (en === undefined && (hit = es.match(/^((?:\[[^\]]*\] )+)(.+)$/))) en = hit[1] + translate(hit[2], inner);
      if (en === undefined && inner) en = startsWith(es);
      if (en === undefined) {
        en = decimals(es);
        if (debug && inner !== true && /\p{L}{2}/u.test(es)) missing.add(es);
      }
      if (cache.size > 5000) cache.clear();
      cache.set(es, en);
    }
    return before + en + after;
  }
  function startsWith(es) {
    for (var cut = es.lastIndexOf(" "); cut > 0; cut = es.lastIndexOf(" ", cut - 1)) {
      var head = exact.get(es.slice(0, cut));
      if (head !== undefined && /^[^\p{L}]|^\p{Lu}+$/u.test(es.slice(cut + 1))) return head + " " + decimals(es.slice(cut + 1));
    }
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
    var only = node.parentElement && node.parentElement.childNodes.length === 1 && node.parentElement.getAttribute("data-en");
    var value = typeof only === "string" && lang === "en" ? only : shown(es);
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
  var SKIP = "script, style, noscript, textarea, [translate=no], [contenteditable=true]" + (window.I18N_SKIP ? ", " + window.I18N_SKIP : "");
  function skipped(node) { return node.closest(SKIP); }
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
  function asked() {
    var hit = location.search.match(/[?&]lang=(en|es)\b/);
    return hit && hit[1];
  }
  function withLang(url, next) {
    var out = new URL(url, location.href);
    if (next === null) out.searchParams.delete("lang"); else out.searchParams.set("lang", next || lang);
    return out.href;
  }
  function read() {
    var saved = null;
    if (window.I18N_URL) return asked() || window.I18N_DEFAULT || "en";
    try {
      if (asked()) sessionStorage.setItem(KEY, asked());
      saved = asked() || sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
    } catch (e) { saved = asked(); }
    return saved === "es" || saved === "en" ? saved : window.I18N_DEFAULT || "en";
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
  window.t = function (text) { return String(text).split("\n").map(shown).join("\n"); };
  window.withLang = function (url) { return withLang(url); };
  window.setSiteLang = function (next) {
    if (!window.I18N_URL) try { localStorage.setItem(KEY, next); sessionStorage.removeItem(KEY); } catch (e) {}
    if (asked() || window.I18N_URL) try { history.replaceState(history.state, "", withLang(location.href, window.I18N_URL ? next : null)); } catch (e) {}
    apply(next);
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-set-lang]");
    if (b) window.setSiteLang(b.getAttribute("data-set-lang"));
  });
  // Cambio de idioma hecho en otra pestaña o en la página que contiene esta.
  addEventListener("storage", function (e) { if (e.key === KEY && read() !== lang) apply(read()); });
  // En las presentaciones el selector solo se ve mientras se mueve el ratón o se toca la pantalla.
  if (window.I18N_URL) {
    var hide;
    ["pointermove", "pointerdown"].forEach(function (type) {
      addEventListener(type, function () {
        document.documentElement.classList.add("lang-on");
        clearTimeout(hide);
        hide = setTimeout(function () { document.documentElement.classList.remove("lang-on"); }, 2500);
      }, true);
    });
  }
  start();
})();
