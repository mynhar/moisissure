/* Moisissure.com — núcleo de eventos simulado.
   Reproduce en el navegador lo que en producción hace Supabase:
   - events: tabla de solo inserción (aquí, un arreglo que nunca se edita)
   - colas por consumidor con idempotencia (par evento|consumidor)
   - pg_cron: relojes de plazo revisados en cada tic del reloj simulado
   - Realtime: avisos a las pantallas cuando entra un evento
   Todo se guarda en localStorage para que el prototipo sobreviva a una recarga. */
(function () {
  'use strict';

  const KEY = 'moisissure-prototipo-v1';
  const H = 3600e3;
  const DAY = 24 * H;
  // Viernes 11 dic. 2026, 9:00 en Montreal: punto de partida del reloj simulado.
  const BASE = Date.parse('2026-12-11T09:00:00-05:00');

  // Catálogo v1 (23 eventos) + los dos aprobados el 14 dic.: case.closed y sla.escalated.
  const CATALOG = [
    'case.opened', 'triage.completed',
    'offer.requested', 'offer.submitted', 'offer.accepted',
    'payment.captured', 'refund.issued', 'payout.released',
    'booking.confirmed', 'booking.cancelled',
    'visit.started', 'sample.collected', 'samples.dispatched',
    'lab.received', 'lab.results_published',
    'report.drafted', 'report.signed', 'report.delivered',
    'sla.at_risk', 'sla.escalated', 'sla.breached',
    'action_plan.issued', 'referral.sent', 'product.ordered',
    'case.closed'
  ];
  const NEW_EVENTS = ['case.closed', 'sla.escalated'];
  const STATES = ['opened', 'triaged', 'offered', 'paid', 'booked', 'sampled',
    'at_lab', 'results_in', 'signed', 'delivered', 'planned', 'closed'];

  let S = null;
  let gen = 0;
  const scheduled = new Set();
  const listeners = [];
  const subs = [];
  const jobProviders = [];

  function fresh() {
    return {
      v: 1,
      seq: { evt: 1, case: 412, id: 1 },
      events: [],
      processed: {},
      clock: { sim: 0, rate: 60, running: true },
      prefs: { lang: 'fr', pro: 'air-laurentien', offline: false, draftCase: null },
      t: {
        properties: {}, cases: {}, triage: {}, providers: {}, offers: {}, bookings: {},
        samples: {}, lab_results: {}, reports: {}, consents: {}, payments: {},
        exceptions: {}, plans: {}, agentlog: {}, contacts: {}, notes: [], queue: []
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) return s; }
    } catch (e) { /* sin almacenamiento: el prototipo sigue en memoria */ }
    return null;
  }

  let saveTimer = null;
  function save(soon) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, soon ? 4000 : 150);
  }
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) {
      // Cuota llena: se descartan las fotos (son lo más pesado) y se reintenta.
      Object.values(S.t.triage).forEach(tr => (tr.photos || []).forEach(p => { p.src = null; }));
      Object.values(S.t.samples).forEach(s => { s.photo = s.photo ? 'demo' : null; });
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e2) { /* se queda en memoria */ }
    }
  }

  function emit(kind, data) { listeners.forEach(fn => { try { fn(kind, data); } catch (e) { console.error(e); } }); }

  // ---------- Reloj simulado ----------
  const Clock = {
    now: () => BASE + S.clock.sim,
    advance(ms) { S.clock.sim += ms; cron(); save(); emit('clock'); },
    toggle() { S.clock.running = !S.clock.running; save(); emit('clock'); },
    running: () => S.clock.running,
    rate: () => S.clock.rate
  };

  // ---------- Identificadores ----------
  function nextId(prefix) { return prefix + '_' + (S.seq.id++).toString(36).toUpperCase().padStart(4, '0'); }
  function nextCaseId() { return 'MTL-' + String(S.seq.case++).padStart(4, '0'); }

  // ---------- Publicar un evento ----------
  function publish(type, caseId, payload, actor, opts) {
    opts = opts || {};
    if (!CATALOG.includes(type)) throw new Error('Event not in catalog: ' + type);
    const at = opts.at != null ? Math.min(opts.at, Clock.now()) : Clock.now();
    const ev = {
      id: 'evt_' + String(S.seq.evt++).padStart(6, '0'),
      type,
      version: 1,
      occurred_at: new Date(at).toISOString(),
      case_id: caseId,
      actor: actor || { kind: 'system', id: 'core' },
      correlation_id: caseId,
      causation_id: opts.cause || null,
      pii: 'none',
      payload: payload || {}
    };
    S.events.push(ev);
    project(ev);
    if (opts.silent) S.processed[ev.id + '|*'] = 1;
    save();
    emit('event', ev);
    if (!opts.silent) dispatch(ev);
    return ev;
  }

  function subscribe(name, types, fn, delay) { subs.push({ name, types, fn, delay: delay || 0 }); }

  // Cada consumidor guarda el par evento|consumidor y salta los duplicados.
  // El par se marca al ejecutar: si la página se recarga antes, la entrega se repite.
  function dispatch(ev) {
    if (S.processed[ev.id + '|*']) return;
    const g = gen;
    subs.forEach(s => {
      if (!s.types.includes(ev.type) && !s.types.includes('*')) return;
      const k = ev.id + '|' + s.name;
      if (S.processed[k] || scheduled.has(k)) return;
      scheduled.add(k);
      setTimeout(() => {
        scheduled.delete(k);
        if (g !== gen || S.processed[k]) return;
        S.processed[k] = 1; save();
        try {
          const r = s.fn(ev);
          if (r && r.catch) r.catch(e => { console.error(e); emit('consumer-error', { consumer: s.name, ev, error: String(e) }); });
        } catch (e) { console.error(e); emit('consumer-error', { consumer: s.name, ev, error: String(e) }); }
      }, s.delay);
    });
  }

  // Tras una recarga, entrega lo que quedó sin procesar.
  function redispatch() { S.events.forEach(dispatch); }

  // ---------- Proyección de lectura: estado derivado del caso ----------
  function project(ev) {
    const p = ev.payload || {};
    const t = Date.parse(ev.occurred_at);
    const c = S.t.cases[ev.case_id] || (S.t.cases[ev.case_id] = { id: ev.case_id, state: null });
    c.updated_at = t;
    switch (ev.type) {
      case 'case.opened':
        Object.assign(c, { state: 'opened', opened_at: t, kind: p.kind || 'test', property_id: p.property_id,
          parent: p.parent_case_id || null, lang: p.lang || 'fr', owner: p.owner || null });
        if (p.parent_case_id && S.t.cases[p.parent_case_id]) S.t.cases[p.parent_case_id].child = ev.case_id;
        break;
      case 'triage.completed':
        Object.assign(c, { route: p.route, pkg: p.package, urgent: !!p.urgent });
        c.state = p.route === 'test' ? 'triaged' : 'no_test';
        break;
      case 'offer.requested': c.requested = (c.requested || []).concat(p.providers || []); c.requested_at = t; break;
      case 'offer.submitted': if (c.state === 'triaged') c.state = 'offered'; break;
      case 'offer.accepted': {
        const o = S.t.offers[p.offer_id];
        c.offer = p.offer_id; if (o) c.provider = o.provider;
        break;
      }
      case 'payment.captured': if (c.state === 'offered' || c.state === 'triaged') { c.state = 'paid'; c.paid_at = t; } c.deposit = p.amount; break;
      case 'booking.confirmed':
        if (c.state === 'paid') { c.state = 'booked'; c.confirmed_by = ev.actor; c.visit_at = p.visit_at ? Date.parse(p.visit_at) : null; }
        break;
      case 'booking.cancelled':
        if (ev.actor.kind === 'provider') { c.state = 'paid'; c.released = (c.released || []).concat(ev.actor.id); c.confirmed_by = null; }
        else c.state = 'cancelled';
        break;
      case 'visit.started': c.visit_started_at = t; break;
      case 'samples.dispatched': c.state = 'sampled'; c.sampled_at = t; c.due_at = t + 48 * H; break;
      case 'lab.received': c.state = 'at_lab'; c.lab_at = t; break;
      case 'lab.results_published': c.state = 'results_in'; c.results_at = t; break;
      case 'report.drafted': c.drafted_at = t; break;
      case 'report.signed': c.state = 'signed'; c.signed_at = t; break;
      case 'report.delivered': c.state = 'delivered'; c.delivered_at = t; break;
      case 'sla.at_risk': c.f_risk = t; break;
      case 'sla.escalated': c.f_esc = t; break;
      case 'sla.breached': c.f_breach = t; break;
      case 'refund.issued': c.refunds = (c.refunds || []).concat([{ kind: p.kind, amount: p.amount, at: t }]); break;
      case 'payout.released': c.payout_at = t; break;
      case 'action_plan.issued': c.state = 'planned'; c.planned_at = t; break;
      case 'referral.sent': case 'product.ordered': if (!c.acted) c.acted = t; break;
      case 'case.closed': c.state = 'closed'; c.closed_at = t; c.close_reason = p.reason; break;
    }
  }

  // Plazo de 48 h: a tiempo, en riesgo, vencido o cumplido.
  function sla(c) {
    if (!c || !c.sampled_at) return null;
    const due = c.sampled_at + 48 * H;
    if (c.delivered_at) return { kind: c.delivered_at <= due ? 'met' : 'late', due, left: 0 };
    if (c.state === 'closed' || c.state === 'cancelled') return null;
    const left = due - Clock.now();
    if (left <= 0) return { kind: 'breached', due, left };
    if (c.f_risk || c.f_esc || left <= 12 * H) return { kind: 'at_risk', due, left };
    return { kind: 'on_time', due, left };
  }

  // ---------- pg_cron simulado ----------
  // Cada tic busca el trabajo vencido más antiguo y lo ejecuta con su hora debida,
  // para que un salto de reloj deje los eventos en orden.
  function cron() {
    for (let guard = 0; guard < 400; guard++) {
      let best = null;
      const now = Clock.now();
      Object.values(S.t.cases).forEach(c => {
        jobProviders.forEach(fn => (fn(c) || []).forEach(j => {
          if (j.due <= now && (!best || j.due < best.due)) best = j;
        }));
      });
      if (!best) break;
      best.run();
    }
  }

  const CRON = { kind: 'system', id: 'pg_cron' };
  jobProviders.push(c => {
    const s = c.sampled_at;
    if (!s || c.delivered_at || c.state === 'closed' || c.state === 'cancelled') return [];
    const jobs = [];
    if (!c.signed_at && !c.f_risk) jobs.push({ due: s + 36 * H, run: () => publish('sla.at_risk', c.id, { hours: 36 }, CRON, { at: s + 36 * H }) });
    if (!c.f_esc) jobs.push({ due: s + 42 * H, run: () => publish('sla.escalated', c.id, { hours: 42 }, CRON, { at: s + 42 * H }) });
    if (!c.f_breach) jobs.push({ due: s + 48 * H, run: () => publish('sla.breached', c.id, { hours: 48 }, CRON, { at: s + 48 * H }) });
    return jobs;
  });

  setInterval(() => {
    if (!S || !S.clock.running) return;
    S.clock.sim += 1000 * S.clock.rate;
    cron();
    emit('clock');
    save(true);
  }, 1000);

  // ---------- API pública ----------
  window.Core = {
    H, DAY, BASE, CATALOG, NEW_EVENTS, STATES, Clock, CRON,
    init() { S = load() || fresh(); return !!S.seeded; },
    markSeeded() { S.seeded = true; save(); },
    reset() { gen++; scheduled.clear(); try { localStorage.removeItem(KEY); } catch (e) { /* nada */ } S = fresh(); emit('reset'); },
    get gen() { return gen; },
    consumers(type) { return subs.filter(s => s.types.includes(type)).map(s => s.name); },
    start() { redispatch(); cron(); },
    get db() { return S.t; },
    get prefs() { return S.prefs; },
    get events() { return S.events; },
    setPref(k, v) { S.prefs[k] = v; save(); emit('prefs', k); },
    publish, subscribe, nextId, nextCaseId, sla, save, cron,
    addJobs(fn) { jobProviders.push(fn); },
    on(fn) { listeners.push(fn); },
    emit,
    caseEvents(id) { return S.events.filter(e => e.case_id === id).sort((a, b) => a.occurred_at < b.occurred_at ? -1 : a.occurred_at > b.occurred_at ? 1 : 0); },
    hasEvent(id, type) { return S.events.some(e => e.case_id === id && e.type === type); },
    lastEvent(id, type) { for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.case_id === id && e.type === type) return e; } return null; },
    after(ev, minutes) { return Math.min(Clock.now(), Date.parse(ev.occurred_at) + minutes * 60e3); },
    note(caseId, to, channel, key, vars) {
      const n = { id: nextId('ntf'), case_id: caseId, to, channel, key, vars: vars || {}, at: Clock.now() };
      S.t.notes.push(n); save(); emit('note', n); return n;
    },
    log(caseId, agent, key, vars, status, src) {
      const list = S.t.agentlog[caseId] || (S.t.agentlog[caseId] = []);
      const item = { id: nextId('log'), agent, key, vars: vars || {}, status: status || 'done', src: src || null, at: Clock.now() };
      list.push(item); save(); emit('log', item); return item;
    },
    touch() { save(); emit('data'); }
  };
})();
