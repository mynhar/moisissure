/* Moisissure.com — agentes y actores simulados.
   Regla: un agente nunca llama a otro. Reacciona a un evento del núcleo y publica el suyo.
   Los números los calcula el código; los textos salen de los archivos de traducción. */
(function () {
  'use strict';
  const H = Core.H, DAY = Core.DAY;
  const db = () => Core.db;
  const AG = id => ({ kind: 'agent', id });
  const LAB = { kind: 'lab', id: 'labo-nord' };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // Supuestos de precio del prototipo: la comisión (15 %) y el depósito están por decidir.
  const PRICING = { fee: 0.15, tax: 0.14975, supplement: 75, deposit: 150 };
  function quote(net, urgent) {
    const fee = net * PRICING.fee;
    const supp = urgent ? PRICING.supplement : 0;
    const sub = net + fee + supp;
    const taxes = sub * PRICING.tax;
    return { net, fee: Math.round(fee), supp, taxes: Math.round(taxes), total: Math.round(sub + taxes) };
  }

  // Hora de Montreal en diciembre: UTC-5.
  function slot(now, lead, hour) {
    const d = new Date(now - 5 * H); d.setUTCHours(0, 0, 0, 0);
    let t = d.getTime() + lead * DAY;
    while (new Date(t).getUTCDay() === 0) t += DAY;
    return t + hour * H + 5 * H;
  }

  function exception(caseId, kind, data) {
    const id = Core.nextId('exc');
    db().exceptions[id] = Object.assign({ id, case_id: caseId, kind, status: 'open', created_at: Core.Clock.now() }, data || {});
    Core.touch();
    return db().exceptions[id];
  }

  // ---------- Laboratorio (actor externo) ----------
  const GENERA = ['Penicillium/Aspergillus', 'Cladosporium', 'Alternaria', 'Stachybotrys'];
  const PROFILE = { outside: [90, 420, 30, 0], basement: [1850, 160, 10, 40], other: [140, 110, 10, 0] };
  function jitter(n, seed) { return n === 0 ? 0 : Math.round(n * (0.92 + (seed % 17) / 100)); }
  // Muestras de relleno para un caso llevado a mano desde el visor de eventos.
  function demoSamples(caseId, at, opts) {
    opts = opts || {};
    const locs = ['outside', 'basement', 'living'];
    const rh = opts.rh || [58, 71, 49];
    locs.forEach((loc, i) => {
      const id = Core.nextId('smp');
      db().samples[id] = { id, case_id: caseId, cassette: 'AOC-' + (40210 + i + caseId.length * 7 + parseInt(caseId.slice(-2), 10) * 3),
        loc, liters: 75, rh: rh[i], temp: [4, 19, 21][i], photo: 'demo', at: at || Core.Clock.now() };
    });
  }
  function genResults(caseId) {
    if (!Object.values(db().samples).some(s => s.case_id === caseId)) demoSamples(caseId);
    const samples = Object.values(db().samples).filter(s => s.case_id === caseId);
    const seed = parseInt(caseId.replace(/\D/g, ''), 10) || 1;
    let line = 1;
    const rows = [];
    samples.forEach((s, i) => {
      const prof = s.loc === 'outside' ? PROFILE.outside : s.loc === 'basement' ? PROFILE.basement : PROFILE.other;
      GENERA.forEach((g, k) => rows.push({ sample_id: s.id, cassette: s.cassette, loc: s.loc, genus: g,
        n: jitter(prof[k], seed + i * 7 + k), lod: 13, line: 'L' + (line++) }));
    });
    db().lab_results[caseId] = { rows, tat_hours: 22, file: 'lab/' + caseId + '/cert.pdf', method: 'Air-O-Cell' };
    return rows;
  }
  Core.addJobs(c => {
    const s = c.sampled_at; const jobs = [];
    if (c.state === 'sampled' && s) jobs.push({ due: s + 3.5 * H, run: () => Core.publish('lab.received', c.id, { samples: count(c.id) }, LAB, { at: s + 3.5 * H }) });
    if (c.state === 'at_lab' && s) jobs.push({ due: s + 22 * H, run: () => {
      genResults(c.id);
      Core.publish('lab.results_published', c.id, { samples: count(c.id), file: 'lab/' + c.id + '/cert.pdf', tat_hours: 22 },
        { kind: 'lab', id: 'labo-nord', via: 'inbound-email' }, { at: s + 22 * H });
    } });
    // Cierre por plazo: 30 días después del plan, si ya se pagó al proveedor y el cliente no actuó.
    if (c.state === 'planned' && c.payout_at && !c.acted && c.planned_at && !retestPending(c)) {
      const due = Math.max(c.planned_at + 30 * DAY, c.payout_at);
      jobs.push({ due, run: () => Core.publish('case.closed', c.id, { reason: 'completed', rule: '30_days' }, AG('coordination'), { at: due }) });
    }
    return jobs;
  });
  function count(caseId) { return Object.values(db().samples).filter(s => s.case_id === caseId).length; }

  // ---------- Agente de triage ----------
  const Triage = {
    decide(a) {
      const urgent = a.water === 'recent' || a.objective === 'purchase';
      const pkg = ['house', 'plex'].includes(a.type) ? 'extended' : 'standard';
      let route, why;
      if (a.visible === 'large') { route = 'none'; why = 'large'; }
      else if (['purchase', 'tal', 'insurance', 'after_works'].includes(a.objective)) { route = 'test'; why = 'document'; }
      else if (a.water === 'recent' && a.visible === 'none' && a.odor === 'no') { route = 'rental'; why = 'dry'; }
      else if (a.visible === 'small' && a.odor === 'no') { route = 'kit'; why = 'small'; }
      else if (a.odor === 'yes' || a.water === 'old') { route = 'test'; why = 'hidden'; }
      else { route = 'none'; why = 'nothing'; }
      return { route, why, urgent: route === 'test' && urgent, pkg };
    },
    complete(caseId) {
      const tr = db().triage[caseId];
      const d = tr.kind === 'retest' ? { route: 'test', why: 'retest', urgent: false, pkg: 'retest' } : Triage.decide(tr.answers);
      tr.result = d;
      Core.log(caseId, 'triage', 'log.tri.photos', { n: (tr.photos || []).length }, 'done', 'photos');
      Core.log(caseId, 'triage', 'log.tri.route', { route: d.route }, 'done', 'decide_route');
      return Core.publish('triage.completed', caseId,
        { route: d.route, package: d.pkg, urgent: d.urgent, photos: (tr.photos || []).length }, AG('triage'));
    }
  };
  Core.subscribe('triage', ['case.opened'], async ev => {
    const g = Core.gen;
    if (!db().triage[ev.case_id]) return;
    const it = Core.log(ev.case_id, 'triage', 'log.tri.read', {}, 'running', 'case.opened');
    await sleep(900);
    if (g !== Core.gen) return;
    it.status = 'done';
    Triage.complete(ev.case_id);
  }, 300);

  // ---------- Proveedores: oferta y confirmación (portal o simulados) ----------
  const LEAD = { 'air-laurentien': [1, 10], 'air-boreal': [2, 9], 'clair-habitat': [1, 14], 'qualite-ouest': [2, 11] };
  function visitSlots(caseId, providerId) {
    const c = db().cases[caseId] || {};
    const [lead, hour] = LEAD[providerId] || [2, 10];
    const first = c.urgent ? 1 : lead;
    return [0, 1, 2].map(i => slot(Core.Clock.now(), first + i, i === 1 ? 13 : hour));
  }
  function submitOffer(caseId, providerId, net, actor, visitAt) {
    const exists = Object.values(db().offers).find(o => o.case_id === caseId && o.provider === providerId);
    if (exists) return exists;
    const c = db().cases[caseId];
    if (!c) return null;
    const visit = visitAt || visitSlots(caseId, providerId)[0];
    const id = Core.nextId('off');
    db().offers[id] = { id, case_id: caseId, provider: providerId, net: Number(net), visit_at: visit, report_by: visit + 48 * H, created_at: Core.Clock.now() };
    Core.publish('offer.submitted', caseId, { offer_id: id }, actor || { kind: 'provider', id: providerId });
    return db().offers[id];
  }
  // Los dos pueden confirmar: vale la primera confirmación; la segunda no publica nada.
  function confirmBooking(caseId, actor) {
    const c = db().cases[caseId];
    if (!c || c.state !== 'paid') return { already: true, by: c && c.confirmed_by };
    const o = db().offers[c.offer];
    return { ev: Core.publish('booking.confirmed', caseId, { offer_id: c.offer, provider: c.provider, visit_at: o ? new Date(o.visit_at).toISOString() : null }, actor) };
  }

  // Compañías simuladas: las que no se están usando en el portal responden solas.
  Core.subscribe('sim-providers', ['offer.requested', 'payment.captured', 'offer.accepted'], ev => {
    const c = db().cases[ev.case_id];
    const me = Core.prefs.pro;
    if (ev.type === 'offer.requested') {
      const g = Core.gen;
      (ev.payload.providers || []).filter(p => p !== me).forEach((p, i) =>
        setTimeout(() => { if (g === Core.gen && db().providers[p]) submitOffer(ev.case_id, p, db().providers[p].net); }, 1400 + i * 1100));
    } else if (c && c.provider && c.provider !== me && c.state === 'paid' &&
      (ev.type === 'payment.captured' || ev.payload.reason === 'reassigned')) {
      const g = Core.gen;
      setTimeout(() => { if (g === Core.gen) confirmBooking(ev.case_id, { kind: 'provider', id: c.provider }); }, 2600);
    }
  });

  // ---------- Agente de coordinación ----------
  // Un re-test abre un dossier hijo (parent_case_id). Mientras su visita no se haya hecho, el padre no se cierra.
  function retestPending(c) {
    const ch = c.child && db().cases[c.child];
    return !!ch && !ch.sampled_at && !['closed', 'cancelled', 'no_test'].includes(ch.state);
  }
  function closeCheck(id, cause) {
    const c = db().cases[id];
    if (!c || c.state !== 'planned' || !c.payout_at || retestPending(c)) return;
    const timeout = c.planned_at && Core.Clock.now() >= c.planned_at + 30 * DAY;
    if (c.acted || timeout) {
      Core.log(id, 'coordination', 'log.coord.close', {}, 'done', 'case.closed');
      Core.publish('case.closed', id, { reason: 'completed' }, AG('coordination'), { cause });
    }
  }
  const coord = {
    'triage.completed'(ev) {
      const id = ev.case_id; const c = db().cases[id];
      if (ev.payload.route !== 'test') {
        Core.log(id, 'coordination', 'log.coord.noTest', {}, 'done', 'case.closed');
        Core.publish('case.closed', id, { reason: 'no_test' }, AG('coordination'), { cause: ev.id });
        return;
      }
      const parent = c.parent && db().cases[c.parent];
      const prop = db().properties[c.property_id] || {};
      const verified = Object.values(db().providers).filter(p => p.verified);
      const inZone = verified.filter(p => (p.zones || []).includes(prop.fsa));
      const providers = parent && parent.provider ? [parent.provider]
        : (inZone.length ? inZone : verified).map(p => p.id).slice(0, 3);
      Core.log(id, 'coordination', 'log.coord.request', { n: providers.length }, 'done', 'match_providers');
      Core.publish('offer.requested', id, { providers, deadline_hours: 2 }, AG('coordination'), { cause: ev.id });
    },
    'offer.submitted'(ev) {
      const o = db().offers[ev.payload.offer_id]; const c = db().cases[ev.case_id];
      if (!o || !c) return;
      Object.assign(o, quote(o.net, c.urgent), { priced: true });
      Core.log(ev.case_id, 'coordination', 'log.coord.priced', { provider: db().providers[o.provider].name, total: o.total }, 'done', 'price_total');
      Core.touch();
    },
    'payment.captured'(ev) {
      Core.log(ev.case_id, 'coordination', 'log.coord.askConfirm', {}, 'done', 'notify');
    },
    'booking.cancelled'(ev) {
      const id = ev.case_id; const c = db().cases[id];
      if (ev.actor.kind === 'provider') {
        const next = Object.values(db().offers)
          .filter(o => o.case_id === id && o.priced && !(c.released || []).includes(o.provider))
          .sort((a, b) => a.total - b.total)[0];
        if (next) {
          Core.log(id, 'coordination', 'log.coord.reassign', { provider: db().providers[next.provider].name }, 'done', 'reassign');
          Core.publish('offer.accepted', id, { offer_id: next.id, reason: 'reassigned' }, AG('coordination'), { cause: ev.id });
        } else {
          exception(id, 'no_provider', { proposal: 'exc.prop.noProvider' });
        }
      } else {
        const amount = c.deposit || PRICING.deposit;
        Core.log(id, 'coordination', 'log.coord.cancel', { amount }, 'done', 'propose_refund');
        exception(id, 'cancel_refund', { proposal: 'exc.prop.refund', amount });
      }
    },
    'sla.at_risk'(ev) {
      Core.log(ev.case_id, 'coordination', 'log.coord.atRisk', {}, 'alert', 'sla.at_risk');
    },
    'sla.escalated'(ev) {
      const c = db().cases[ev.case_id];
      const planB = Object.values(db().providers).find(p => p.verified && p.id !== c.provider);
      Core.log(ev.case_id, 'coordination', 'log.coord.escalate', {}, 'alert', 'sla.escalated');
      exception(ev.case_id, 'sla_escalated', { proposal: 'exc.prop.planB', provider: planB ? planB.name : '—' });
    },
    'refund.issued'(ev) {
      if (ev.payload.kind === 'cancellation') {
        Core.publish('case.closed', ev.case_id, { reason: 'cancelled' }, AG('coordination'), { cause: ev.id });
      }
    },
    'report.signed'(ev) {
      Core.log(ev.case_id, 'coordination', 'log.coord.deliver', {}, 'done', 'report.delivered');
      Core.publish('report.delivered', ev.case_id, { version: ev.payload.version, lang: ev.payload.lang, hash: ev.payload.hash },
        { kind: 'platform', id: 'report-studio' }, { cause: ev.id });
    },
    'action_plan.issued'(ev) { closeCheck(ev.case_id, ev.id); },
    'samples.dispatched'(ev) { const c = db().cases[ev.case_id]; if (c && c.parent) closeCheck(c.parent, ev.id); },
    'case.closed'(ev) { const c = db().cases[ev.case_id]; if (c && c.parent) closeCheck(c.parent, ev.id); },
    'referral.sent'(ev) { closeCheck(ev.case_id, ev.id); },
    'product.ordered'(ev) { closeCheck(ev.case_id, ev.id); },
    'payout.released'(ev) { closeCheck(ev.case_id, ev.id); }
  };
  Core.subscribe('coordination', Object.keys(coord), ev => coord[ev.type](ev), 500);

  // ---------- Pagos: el suplemento se reembolsa solo si se vence el plazo ----------
  Core.subscribe('payments', ['sla.breached'], ev => {
    const c = db().cases[ev.case_id];
    const o = c && db().offers[c.offer];
    if (!o || !o.supp) return;
    if ((c.refunds || []).some(r => r.kind === 'urgency_supplement')) return;
    const amount = Math.round(o.supp * (1 + PRICING.tax));
    Core.publish('refund.issued', ev.case_id, { kind: 'urgency_supplement', amount }, { kind: 'system', id: 'payments' }, { cause: ev.id, at: Core.after(ev, 1) });
  });

  // ---------- Avisos por correo y SMS ----------
  const NOTES = {
    'triage.completed': ev => ev.payload.route === 'test' && ['client', 'email', 'n.offersSoon'],
    'payment.captured': () => ['client', 'email', 'n.paid'],
    'booking.confirmed': () => ['client', 'email+sms', 'n.booked'],
    'samples.dispatched': () => ['client', 'sms', 'n.clock'],
    'report.drafted': ev => ['provider', 'email+sms', 'n.draftReady'],
    'report.delivered': () => ['client', 'email+sms', 'n.delivered'],
    'sla.at_risk': () => ['provider', 'email+sms', 'n.atRisk'],
    'sla.escalated': () => ['admin', 'email', 'n.escalated'],
    'refund.issued': () => ['client', 'email', 'n.refund'],
    'payout.released': () => ['provider', 'email', 'n.payout'],
    'offer.requested': () => ['providers', 'email+sms', 'n.request'],
    'booking.cancelled': ev => ev.actor.kind === 'provider' ? ['client', 'email', 'n.reassign'] : ['admin', 'email', 'n.cancel']
  };
  Core.subscribe('notifications', Object.keys(NOTES), ev => {
    const r = NOTES[ev.type](ev); if (!r) return;
    const c = db().cases[ev.case_id] || {};
    if (r[0] === 'providers') (ev.payload.providers || []).forEach(p => Core.note(ev.case_id, 'provider:' + p, r[1], r[2], { id: ev.case_id }));
    else Core.note(ev.case_id, r[0] === 'provider' ? 'provider:' + c.provider : r[0], r[1], r[2], { id: ev.case_id });
  }, 200);

  // ---------- Agente de informes ----------
  function analyze(caseId) {
    const r = db().lab_results[caseId]; if (!r) return null;
    const samples = Object.values(db().samples).filter(s => s.case_id === caseId);
    const out = samples.find(s => s.loc === 'outside');
    const genus = GENERA.map(g => {
      const o = out ? r.rows.find(x => x.sample_id === out.id && x.genus === g) : null;
      const inside = r.rows.filter(x => x.genus === g && x.loc !== 'outside').sort((a, b) => b.n - a.n)[0];
      const ratio = o && o.n > 0 && inside ? inside.n / o.n : null;
      const indicator = g === 'Stachybotrys';
      const elevated = !!inside && ((ratio !== null && ratio > 2 && inside.n >= 100) || (indicator && inside.n > 0));
      return { genus: g, inside, outside: o, ratio, elevated, indicator };
    });
    const worst = genus.filter(x => x.elevated).sort((a, b) => b.inside.n - a.inside.n)[0] || null;
    return { genus, worst, out, samples, rows: r.rows };
  }
  const fmtN = n => n === 0 ? 'ND' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const num = row => row ? `<span class="num" contenteditable="false" data-ref="${row.line}">${fmtN(row.n)}<sup>${row.line}</sup></span>` : '—';

  function buildDraft(caseId, lang) {
    const a = analyze(caseId); if (!a) return null;
    const w = a.worst;
    const loc = w ? tl(lang, 'loc.' + w.inside.loc) : '';
    const summary = w
      ? tl(lang, 'draft.sumElevated', { loc, genus: w.genus, inN: num(w.inside), outN: num(w.outside), ratio: w.ratio ? Math.round(w.ratio) : '—' })
      : tl(lang, 'draft.sumNormal');
    const findings = a.genus.map(g => tl(lang, 'draft.finding', {
      genus: g.genus, inN: num(g.inside), outN: num(g.outside),
      word: tl(lang, g.elevated ? 'word.elevated' : 'word.normal')
    })).join('<br>');
    let recos = w ? tl(lang, 'draft.recoElevated', { loc }) : tl(lang, 'draft.recoNormal');
    if (a.genus.some(g => g.indicator && g.elevated)) recos += ' ' + tl(lang, 'draft.recoIndicator');
    return { summary, findings, recos };
  }
  function protocolAlerts(caseId) {
    const a = analyze(caseId); const alerts = [];
    const push = key => alerts.push({ id: Core.nextId('alr'), key, status: 'open', answer: null, reason: null });
    if (!a.out) push('alert.noOutdoor');
    if (a.samples.some(s => s.rh === null || s.rh === '' || s.rh === undefined)) push('alert.noHumidity');
    if (a.samples.some(s => !s.photo)) push('alert.noPhoto');
    if (a.genus.some(g => g.indicator && g.inside && g.inside.n > 0)) push('alert.indicator');
    return alerts;
  }
  function makeReport(caseId) {
    const c = db().cases[caseId];
    const draft = { fr: buildDraft(caseId, 'fr'), en: buildDraft(caseId, 'en') };
    db().reports[caseId] = {
      case_id: caseId, version: 1, template: db().providers[c.provider] ? db().providers[c.provider].name : '',
      draft, original: JSON.parse(JSON.stringify(draft)), alerts: protocolAlerts(caseId),
      requests: [], signed: null, translations: {}
    };
    return db().reports[caseId];
  }
  async function runReport(ev) {
    const id = ev.case_id; const c = db().cases[id];
    if (!db().lab_results[id]) genResults(id);
    const steps = [
      ['log.rep.wake', {}, 'lab.results_published'],
      ['log.rep.gather', { n: count(id) }, 'get_case · list_samples'],
      ['log.rep.read', { n: (db().lab_results[id] || { rows: [] }).rows.length }, 'parse_lab_pdf · cert.pdf'],
      ['log.rep.compute', {}, 'compute_comparison'],
      ['log.rep.guide', { n: 3 }, 'search_guidance · INSPQ, Santé Canada'],
      ['log.rep.draft', { provider: db().providers[c.provider] ? db().providers[c.provider].name : '' }, 'save_draft v1']
    ];
    const g = Core.gen;
    for (const [k, v, src] of steps) {
      const it = Core.log(id, 'reports', k, v, 'running', src);
      await sleep(650); if (g !== Core.gen) return;
      it.status = 'done'; Core.touch();
    }
    const rep = makeReport(id);
    Core.log(id, 'reports', 'log.rep.check', { n: rep.alerts.length }, rep.alerts.length ? 'alert' : 'done', 'check_protocol');
    await sleep(500);
    Core.log(id, 'reports', 'log.rep.handoff', {}, 'done', 'emit_event');
    Core.publish('report.drafted', id, { version: 1, alerts: rep.alerts.length }, AG('reports'), { cause: ev.id, at: Core.after(ev, 5) });
  }
  Core.subscribe('reports', ['lab.results_published'], runReport, 300);

  // Firma: el profesional firma la versión FR o EN; la versión ES se genera desde la firmada.
  async function hash(text) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      let h1 = 0x811c9dc5, h2 = 0x01000193;
      for (let i = 0; i < text.length; i++) { h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619); h2 = Math.imul(h2 + text.charCodeAt(i), 2246822507); }
      return ((h1 >>> 0).toString(16) + (h2 >>> 0).toString(16)).padEnd(64, '0');
    }
  }
  async function sign(caseId, lang, signer) {
    const rep = db().reports[caseId]; const c = db().cases[caseId];
    const sections = rep.draft[lang];
    const h = await hash(JSON.stringify(sections));
    if (rep.signed) (rep.history || (rep.history = [])).push(rep.signed);
    rep.signed = { version: rep.version, lang, sections: JSON.parse(JSON.stringify(sections)), hash: h, signer, at: Core.Clock.now() };
    rep.translations = {};
    if (c.lang === 'es') spanish(caseId);
    Core.publish('report.signed', caseId, { version: rep.version, lang, hash: h },
      { kind: 'provider', id: c.provider, role: 'professional', name: signer });
    return rep.signed;
  }

  // Versión ES: se genera a partir de la versión firmada (FR o EN) y lleva su huella.
  // Las secciones que el profesional cambió se marcan y su texto firmado se adjunta tal cual.
  function plain(html) { return String(html || '').replace(/<sup>.*?<\/sup>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
  function spanish(caseId) {
    const rep = db().reports[caseId];
    if (!rep || !rep.signed) return null;
    const s = rep.signed;
    if (rep.translations.es && rep.translations.es.hash === s.hash) return rep.translations.es;
    const es = buildDraft(caseId, 'es');
    const orig = rep.original[s.lang] || {};
    const edited = {};
    ['summary', 'findings', 'recos'].forEach(k => { edited[k] = plain(orig[k]) !== plain(s.sections[k]); });
    rep.translations.es = { from: s.lang, hash: s.hash, version: s.version, sections: es, edited, at: Core.Clock.now() };
    Core.save();
    return rep.translations.es;
  }
  function numFor(caseId, line) {
    const r = db().lab_results[caseId];
    return num(r && r.rows.find(x => x.line === line));
  }

  // ---------- Agente intérprete ----------
  function buildPlan(caseId) {
    const a = analyze(caseId); const c = db().cases[caseId];
    const now = Core.Clock.now();
    const elevated = !!(a && a.worst);
    const net = (db().providers[c.provider] || { net: 490 }).net;
    return {
      case_id: caseId, elevated,
      loc: elevated ? a.worst.inside.loc : null, genus: elevated ? a.worst.genus : null,
      options: [
        { kind: 'diy', price: Math.round(39 * (1 + PRICING.tax)), unit: 'week', date: slot(now, 1, 12), recommended: !elevated },
        { kind: 'pro', min: 2500, max: 4500, date: slot(now, 2, 17), recommended: elevated },
        { kind: 'retest', price: quote(Math.round(net * 0.55), false).total, date: slot(now, 14, 10), recommended: false }
      ]
    };
  }
  async function runPlan(ev) {
    const id = ev.case_id;
    const g = Core.gen;
    const steps = [['log.int.read', {}, 'report.signed v' + (ev.payload.version || 1)], ['log.int.plan', {}, 'price_options'], ['log.int.voice', { lang: (db().cases[id] || {}).lang || 'fr' }, 'tts']];
    for (const [k, v, src] of steps) {
      const it = Core.log(id, 'interpreter', k, v, 'running', src);
      await sleep(500); if (g !== Core.gen) return;
      it.status = 'done'; Core.touch();
    }
    db().plans[id] = buildPlan(id);
    Core.publish('action_plan.issued', id, { options: 3 }, AG('interpreter'), { cause: ev.id, at: Core.after(ev, 2) });
  }
  Core.subscribe('interpreter', ['report.delivered'], runPlan, 400);

  window.Agents = {
    PRICING, GENERA, quote, slot, exception, genResults, demoSamples, analyze, buildDraft, makeReport, protocolAlerts,
    buildPlan, sign, hash, submitOffer, visitSlots, confirmBooking, Triage, fmtN, spanish, numFor, plain, retestPending,
    LOCS: ['outside', 'basement', 'living', 'bedroom', 'kitchen', 'bathroom', 'attic']
  };
})();
