/* Moisissure.com — enrutador, marcos de pantalla, barra de demostración y refresco en vivo.
   Rutas por hash (#/dossier/MTL-0412/offres) para que el prototipo funcione abriendo index.html. */
(function () {
  'use strict';
  const { esc, btn, icon } = UI;
  const routes = [];
  const actions = {}, forms = {}, files = {}, inputs = {};
  const lastByArea = { client: '#/', pro: '#/pro/dossiers', admin: '#/admin/cas' };
  let current = null;
  let dirty = false;
  let timer = null;

  function route(pattern, area, view) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (m, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    routes.push({ pattern, area, view, re, keys });
  }
  function match(p) {
    for (const r of routes) {
      const m = r.re.exec(p);
      if (m) { const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); return { r, params }; }
    }
    return null;
  }
  const path = () => (location.hash || '#/').slice(1) || '/';
  const areaOf = p => p.startsWith('/pro') ? 'pro' : p.startsWith('/admin') ? 'admin' : 'client';
  function go(h) { if (location.hash === h) render(); else location.hash = h; }

  // ---------- Marcos ----------
  function langSwitch() {
    return `<div class="lang" role="group" aria-label="${esc(t('lang.label'))}">${['fr', 'en', 'es'].map(l =>
      `<button type="button" data-act="lang" data-id="${l}" aria-pressed="${Core.prefs.lang === l}" lang="${l}" aria-label="${esc(t('lang.' + l))}">${l.toUpperCase()}</button>`).join('')}</div>`;
  }
  function clockText() {
    return UI.when(Core.Clock.now()) + (Core.Clock.running() ? ' · ×' + Core.Clock.rate() : ' · ' + t('demo.paused'));
  }
  function demoBar(area) {
    const seg = ['client', 'pro', 'admin'].map(a =>
      `<button type="button" data-act="area" data-id="${a}" aria-pressed="${a === area}">${esc(t('demo.' + a))}</button>`).join('');
    return `<div class="demo" role="region" aria-label="${esc(t('demo.region'))}"><div class="in">
      <strong>${esc(t('demo.badge'))}</strong>
      <div class="seg" role="group" aria-label="${esc(t('demo.view'))}">${seg}</div>
      <span class="grow"></span>
      ${icon('clock')}<span class="clock" id="demo-clock">${esc(clockText())}</span>
      <button type="button" class="tool" data-act="clock-toggle" aria-label="${esc(Core.Clock.running() ? t('demo.pause') : t('demo.play'))}">${icon(Core.Clock.running() ? 'pause' : 'play')}</button>
      <button type="button" class="tool" data-act="clock-add" data-h="1">+1 h</button>
      <button type="button" class="tool" data-act="clock-add" data-h="6">+6 h</button>
      <button type="button" class="tool" data-act="clock-add" data-h="12">+12 h</button>
      <button type="button" class="tool" data-act="demo-guide">${esc(t('demo.guide'))}</button>
      <button type="button" class="tool" data-act="demo-reset">${esc(t('demo.reset'))}</button>
    </div></div>`;
  }
  const navLink = (href, key, p, count, cls) => {
    const on = p === href.slice(1) || (href !== '#/' && p.startsWith(href.slice(1) + '/'));
    return `<a href="${href}" class="${cls || ''}" ${on ? 'aria-current="page"' : ''}><span>${esc(t(key))}</span>${count ? `<span class="count" aria-label="${esc(t('nav.pending', { n: count }))}">${count}</span>` : ''}</a>`;
  };
  function clientShell(p, out) {
    return `<header class="c-head"><div class="in">
        <a class="logo" href="#/">Moisissure<b>.com</b></a>
        <nav class="c-nav" aria-label="${esc(t('nav.main'))}">
          ${navLink('#/', 'nav.tests', p, 0, 'opt')}
          ${navLink('#/rapport-externe', 'nav.understand', p, 0, 'opt')}
          ${navLink('#/compte', 'nav.cases', p)}
          ${langSwitch()}
        </nav></div></header>
      <main id="main" class="c-main ${out.decision ? 'has-decision-bar' : ''}">${out.html}</main>`;
  }
  function proShell(p, out) {
    const me = Core.prefs.pro;
    const counts = Pro.counts();
    const opts = Object.values(Core.db.providers).filter(x => x.verified).map(x =>
      `<option value="${esc(x.id)}" ${x.id === me ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    return `<div class="p-shell">
      <aside class="p-side">
        <a class="logo" href="#/pro/dossiers">Moisissure<small>&nbsp;Pro</small></a>
        <nav aria-label="${esc(t('nav.pro'))}">
          ${navLink('#/pro/dossiers', 'nav.p.cases', p, counts.requests)}
          ${navLink('#/pro/agenda', 'nav.p.agenda', p, counts.confirm)}
          ${navLink('#/pro/rapports', 'nav.p.reports', p, counts.drafts)}
          ${navLink('#/pro/paiements', 'nav.p.payouts', p)}
          ${navLink('#/pro/ponctualite', 'nav.p.punctuality', p)}
          ${navLink('#/pro/profil', 'nav.p.profile', p)}
          ${navLink('#/pro/widget', 'nav.p.widget', p)}
        </nav>
        <div class="who">
          <label class="field"><span>${esc(t('pro.account'))}</span>
            <select id="pro-account" data-input="pro-account">${opts}</select></label>
          ${langSwitch()}
        </div>
      </aside>
      <main id="main" class="p-main">${out.html}</main></div>`;
  }
  function adminShell(p, out) {
    const exc = Object.values(Core.db.exceptions).filter(e => e.status === 'open').length;
    return `<header class="a-head"><div class="in">
        <a class="logo" href="#/admin/cas">Moisissure<small>&nbsp;${esc(t('nav.a.tower'))}</small></a>
        <nav aria-label="${esc(t('nav.admin'))}">
          ${navLink('#/admin/cas', 'nav.a.cases', p)}
          ${navLink('#/admin/exceptions', 'nav.a.exceptions', p, exc)}
          ${navLink('#/admin/fournisseurs', 'nav.a.providers', p)}
          ${navLink('#/admin/evenements', 'nav.a.events', p)}
          ${navLink('#/admin/qualite-ia', 'nav.a.quality', p)}
        </nav>
        ${langSwitch()}</div></header>
      <main id="main" class="a-main">${out.html}</main>`;
  }

  function notFound() {
    return { title: t('err.404'), html: `<div class="c-narrow">${UI.errorState('err.404', { label: 'common.home', href: '#/' })}</div>` };
  }

  // ---------- Render con estado conservado ----------
  function snapshot() {
    const main = document.getElementById('app');
    const vals = {};
    main.querySelectorAll('input[id], textarea[id], select[id]').forEach(el => {
      if (el.type === 'file') return;
      vals[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? { c: el.checked } : { v: el.value };
    });
    const open = [...main.querySelectorAll('details[data-k]')].filter(d => d.open).map(d => d.dataset.k);
    const a = document.activeElement;
    let focus = null;
    if (a && main.contains(a) && a !== document.body) {
      focus = { id: a.id, act: a.dataset && a.dataset.act, did: a.dataset && a.dataset.id, s: a.selectionStart, e: a.selectionEnd };
    }
    return { vals, open, focus };
  }
  function restore(s) {
    const main = document.getElementById('app');
    Object.entries(s.vals).forEach(([id, v]) => {
      const el = document.getElementById(id);
      if (!el || el.dataset.fresh === '1') return;
      if ('c' in v) el.checked = v.c; else if (el.tagName === 'SELECT') { if ([...el.options].some(o => o.value === v.v)) el.value = v.v; } else el.value = v.v;
    });
    s.open.forEach(k => { const d = main.querySelector(`details[data-k="${CSS.escape(k)}"]`); if (d) d.open = true; });
    if (s.focus) {
      let el = s.focus.id ? document.getElementById(s.focus.id) : null;
      if (!el && s.focus.act) el = main.querySelector(`[data-act="${CSS.escape(s.focus.act)}"]${s.focus.did ? `[data-id="${CSS.escape(s.focus.did)}"]` : ''}`);
      if (el) {
        el.focus({ preventScroll: true });
        try { if (s.focus.s != null && el.setSelectionRange) el.setSelectionRange(s.focus.s, s.focus.e); } catch (e) { /* no aplica */ }
      }
    }
  }
  function render() {
    clearTimeout(timer);
    const p = path();
    const m = match(p) || { r: { area: areaOf(p), view: notFound }, params: {} };
    const area = m.r.area;
    const isNav = !current || current.path !== p;
    let out;
    try { out = m.r.view(m.params) || {}; }
    catch (e) { console.error(e); out = { html: UI.errorState('err.view', { label: 'common.reload', act: 'reload' }) }; }
    if (out.redirect) { go(out.redirect); return; }
    const snap = isNav ? null : snapshot();
    const shell = area === 'pro' ? proShell : area === 'admin' ? adminShell : clientShell;
    document.getElementById('app').innerHTML = demoBar(area) + shell(p, out);
    document.title = (out.title ? out.title + ' · ' : '') + 'Moisissure.com';
    document.documentElement.lang = Core.prefs.lang;
    document.body.dataset.area = area;
    if (snap) restore(snap);
    current = { path: p, area };
    lastByArea[area] = '#' + p;
    if (isNav) {
      window.scrollTo(0, 0);
      const h = document.querySelector('main h1');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    if (out.after) out.after(isNav);
    dirty = false;
  }
  const editing = () => { const a = document.activeElement; return !!(a && a.isContentEditable); };
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (editing()) { dirty = true; return; } render(); }, 60);
  }

  // Cada segundo: reloj y chips de plazo, sin rehacer la pantalla.
  function tick() {
    const el = document.getElementById('demo-clock');
    if (el) el.textContent = clockText();
    document.querySelectorAll('[data-sla]').forEach(chip => {
      const c = Core.db.cases[chip.dataset.sla]; const s = Core.sla(c);
      if (!s) return;
      chip.className = 'chip sla ' + s.kind;
      chip.lastElementChild.textContent = UI.slaText(c);
    });
  }

  function toastNote(n) {
    const area = current && current.area;
    const c = Core.db.cases[n.case_id] || {};
    const mine = (area === 'client' && n.to === 'client' && c.owner === 'client-demo') ||
      (area === 'pro' && n.to === 'provider:' + Core.prefs.pro) || (area === 'admin' && n.to === 'admin');
    if (mine) UI.toast(t(n.key, n.vars), t('ch.' + n.channel) + ' · ' + n.case_id);
  }

  // ---------- Delegación de eventos del DOM ----------
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (a && !a.disabled && a.getAttribute('aria-disabled') !== 'true') {
      const fn = actions[a.dataset.act];
      if (fn) { e.preventDefault(); fn(a, e); return; }
    }
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a, button, input, select, textarea, summary')) go(tr.dataset.href);
  });
  document.addEventListener('keydown', e => {
    const tr = e.target.closest && e.target.closest('tr[data-href]');
    if (tr && e.target === tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(tr.dataset.href); }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = forms[f.dataset.form];
    if (fn) fn(f, Object.fromEntries(new FormData(f)), e);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset && el.dataset.file && files[el.dataset.file]) files[el.dataset.file](Array.from(el.files || []), el);
  });
  document.addEventListener('input', e => {
    const el = e.target.closest('[data-input]');
    if (el && inputs[el.dataset.input]) inputs[el.dataset.input](el, e);
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (dirty && !editing()) render(); }, 0));
  window.addEventListener('hashchange', render);

  // ---------- Acciones comunes ----------
  Object.assign(actions, {
    lang(el) { Core.setPref('lang', el.dataset.id); },
    area(el) { go(lastByArea[el.dataset.id]); },
    reload() { location.reload(); },
    'clock-toggle'() { Core.Clock.toggle(); render(); },
    'clock-add'(el) { Core.Clock.advance(Number(el.dataset.h) * Core.H); UI.toast(t('demo.advanced', { h: el.dataset.h })); },
    async 'demo-reset'() {
      const ok = await UI.dialog({ title: t('demo.resetTitle'), body: `<p>${esc(t('demo.resetBody'))}</p>`, confirmLabel: t('demo.reset') });
      if (ok) Core.reset();
    },
    'demo-guide'() {
      const items = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map(k =>
        `<li><a href="${esc(t('guide.' + k + '.href'))}">${esc(t('guide.' + k))}</a><div class="support">${esc(t('guide.' + k + '.how'))}</div></li>`).join('');
      UI.dialog({ title: t('demo.guide'), wide: true, confirm: false, cancelLabel: t('common.close'),
        body: `<p class="support">${esc(t('guide.intro'))}</p><ol class="stack">${items}</ol>` });
    }
  });
  inputs['pro-account'] = el => { Core.setPref('pro', el.value); UI.toast(t('pro.switched', { name: Core.db.providers[el.value].name })); };

  Core.on((kind, data) => {
    if (kind === 'clock') return tick();
    if (kind === 'reset') { Seed(); Core.start(); go('#/'); return; }
    if (kind === 'note') toastNote(data);
    if (kind === 'consumer-error') UI.toast(t('err.consumer', { name: data.consumer }));
    schedule();
  });

  window.App = {
    route, go, render, actions, forms, files, inputs, path,
    start() {
      if (!Core.init()) Seed();
      Core.start();
      render();
    }
  };
})();
