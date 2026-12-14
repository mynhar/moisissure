/* Moisissure.com — acceso a las traducciones.
   Francés por defecto; inglés y español con un clic. Ningún texto vive en el código:
   todo sale de js/i18n/fr.js, en.js y es.js. Si falta una clave, se usa el francés. */
(function () {
  'use strict';
  const missing = new Set();
  function get(lang, key) {
    const d = (window.I18N && I18N[lang]) || {};
    if (Object.prototype.hasOwnProperty.call(d, key)) return d[key];
    if (lang !== 'fr' && I18N.fr && Object.prototype.hasOwnProperty.call(I18N.fr, key)) { missing.add(lang + ':' + key); return I18N.fr[key]; }
    if (!missing.has(key)) { missing.add(key); console.warn('[i18n] clave sin traducir:', key); }
    return key;
  }
  function fill(s, vars) {
    if (!vars) return s;
    return String(s).replace(/\{(\w+)\}/g, (m, k) => Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m);
  }
  window.tl = (lang, key, vars) => fill(get(lang, key), vars);
  window.t = (key, vars) => window.tl(window.Core ? Core.prefs.lang : 'fr', key, vars);
  window.i18nMissing = missing;
})();
