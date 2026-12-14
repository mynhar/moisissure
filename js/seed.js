/* Moisissure.com — datos de demostración.
   Casos ficticios: ninguna persona, dirección ni empresa real. Solo zonas postales (3 caracteres)
   y barrios, como pide la guía. Los eventos se insertan con su hora y sin despertar a los agentes. */
(function () {
  'use strict';
  const H = Core.H, DAY = Core.DAY, B = Core.BASE;
  const db = () => Core.db;
  const CLIENT = { kind: 'client', id: 'client-demo' };
  const OTHER = { kind: 'client', id: 'client-other' };
  const prov = id => ({ kind: 'provider', id });
  const ag = id => ({ kind: 'agent', id });
  const P = (type, id, payload, actor, at) => Core.publish(type, id, payload, actor, { at, silent: true });
  const syncHash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0).toString(16) + '9f3c'.repeat(14)).slice(0, 64); };

  function providers() {
    Object.assign(db().providers, {
      'air-laurentien': { id: 'air-laurentien', name: 'Air Laurentien', zones: ['H1X', 'H1Y', 'H2G', 'H2S'], net: 490, signer: 'Camille Roy', insurance: '2027-06-30', verified: true, ontime: 94, signHours: 3.2 },
      'air-boreal': { id: 'air-boreal', name: 'Air Boréal', zones: ['H1X', 'H2G', 'H7N'], net: 450, signer: 'Alex Martin', insurance: '2027-03-31', verified: true, ontime: 81, signHours: 9.5 },
      'clair-habitat': { id: 'clair-habitat', name: 'Clair Habitat', zones: ['H1Y', 'H2G', 'H2S', 'H7N'], net: 525, signer: 'Sam Côté', insurance: '2027-01-15', verified: true, ontime: 90, signHours: 5.1 },
      'qualite-ouest': { id: 'qualite-ouest', name: 'Qualité Air Ouest', zones: ['H4A', 'H9R'], net: 470, signer: '', insurance: null, verified: false, ontime: null, signHours: null }
    });
  }

  const PROPS = {
    P1: { type: 'condo', year: 1987, fsa: 'H7N', area: 'Laval', space: 'living' },
    P2: { type: 'house', year: 1948, fsa: 'H1X', area: 'Rosemont', space: 'basement' },
    P3: { type: 'plex', year: 1925, fsa: 'H2S', area: 'Petite-Patrie', space: 'basement' },
    P4: { type: 'house', year: 1962, fsa: 'H1Y', area: 'Rosemont', space: 'basement' },
    P5: { type: 'condo', year: 2004, fsa: 'H2G', area: 'Rosemont', space: 'bedroom' },
    P6: { type: 'plex', year: 1931, fsa: 'H2G', area: 'Rosemont', space: 'basement' },
    P7: { type: 'house', year: 1978, fsa: 'H1X', area: 'Mercier', space: 'basement' }
  };

  const ORDER = ['opened', 'triaged', 'offered', 'paid', 'booked', 'sampled', 'at_lab', 'results_in', 'drafted', 'signed', 'delivered', 'planned', 'payout', 'acted', 'closed'];

  // Lleva un caso hasta la etapa "upto". S = hora de entrega al courier.
  function seedCase(o) {
    const id = o.id; const until = ORDER.indexOf(o.upto);
    const reach = st => ORDER.indexOf(st) <= until;
    const owner = o.owner || OTHER;
    const t0 = o.S - (o.visitIn + 0.75) * H;
    const visit = t0 + o.visitIn * H;
    const S = o.S;
    const prop = 'prop-' + o.prop;
    db().properties[prop] = Object.assign({ id: prop, owner: owner.id }, PROPS[o.prop]);
    const answers = { objective: o.objective || 'smell', type: PROPS[o.prop].type, year: PROPS[o.prop].year < 1950 ? 'pre1950' : PROPS[o.prop].year < 1980 ? '1950_1979' : PROPS[o.prop].year < 2000 ? '1980_1999' : '2000', water: 'old', visible: 'none', odor: 'yes', fsa: PROPS[o.prop].fsa };
    db().triage[id] = { case_id: id, answers, photos: [{ id: id + '-a', src: null }, { id: id + '-b', src: null }], step: 99, result: { route: 'test', why: 'hidden', urgent: !!o.urgent, pkg: 'standard' } };
    db().consents[id] = { photos: true, ai_training: false, at: t0 };

    P('case.opened', id, { property_id: prop, kind: 'test', lang: o.lang || 'fr', owner: owner.id }, owner, t0);
    P('triage.completed', id, { route: 'test', package: 'standard', urgent: !!o.urgent, photos: 2 }, ag('triage'), t0 + 0.1 * H);
    if (!reach('offered')) return;
    const requested = ['air-laurentien', 'air-boreal', 'clair-habitat'];
    P('offer.requested', id, { providers: requested, deadline_hours: 2 }, ag('coordination'), o.requestedAt || t0 + 0.15 * H);
    const offers = {};
    requested.filter(p => !(o.pending || []).includes(p)).forEach((p, i) => {
      const oid = Core.nextId('off');
      const pv = db().providers[p];
      const vis = p === o.provider ? visit : visit + (i + 1) * 5 * H;
      db().offers[oid] = Object.assign({ id: oid, case_id: id, provider: p, net: pv.net, visit_at: vis, report_by: vis + 48 * H, created_at: (o.requestedAt || t0) + (0.3 + i * 0.2) * H, priced: true }, Agents.quote(pv.net, !!o.urgent));
      offers[p] = oid;
      P('offer.submitted', id, { offer_id: oid }, prov(p), (o.requestedAt || t0) + (0.3 + i * 0.2) * H);
    });
    if (!reach('paid')) return;
    P('offer.accepted', id, { offer_id: offers[o.provider] }, owner, t0 + 1 * H);
    P('payment.captured', id, { amount: Agents.PRICING.deposit, method: 'card' }, { kind: 'stripe', id: 'webhook' }, t0 + 1.05 * H);
    if (!reach('booked')) return;
    P('booking.confirmed', id, { offer_id: offers[o.provider], provider: o.provider, visit_at: new Date(visit).toISOString() }, prov(o.provider), t0 + 2 * H);
    if (!reach('sampled')) return;
    P('visit.started', id, {}, prov(o.provider), visit);
    Agents.demoSamples(id, visit + 0.3 * H, { rh: o.rh });
    Object.values(db().samples).filter(s => s.case_id === id).forEach((s, i) =>
      P('sample.collected', id, { sample_id: s.id, cassette: s.cassette }, prov(o.provider), visit + (0.2 + i * 0.15) * H));
    P('samples.dispatched', id, { samples: 3, manifest: 'manifest/' + id + '.json' }, prov(o.provider), S);
    if (!reach('at_lab')) return;
    P('lab.received', id, { samples: 3 }, { kind: 'lab', id: 'labo-nord' }, S + 3.5 * H);
    if (!reach('results_in')) return;
    Agents.genResults(id);
    P('lab.results_published', id, { samples: 3, file: 'lab/' + id + '/cert.pdf', tat_hours: 22 }, { kind: 'lab', id: 'labo-nord', via: 'inbound-email' }, S + 22 * H);
    if (!reach('drafted')) return;
    const rep = Agents.makeReport(id);
    ['log.rep.wake', 'log.rep.gather', 'log.rep.read', 'log.rep.compute', 'log.rep.guide', 'log.rep.draft', 'log.rep.check', 'log.rep.handoff'].forEach((k, i) => {
      const src = ['lab.results_published', 'get_case · list_samples', 'parse_lab_pdf · cert.pdf', 'compute_comparison', 'search_guidance · INSPQ, Santé Canada', 'save_draft v1', 'check_protocol', 'emit_event'][i];
      const it = Core.log(id, 'reports', k, { n: k === 'log.rep.check' ? rep.alerts.length : k === 'log.rep.read' ? 12 : 3, provider: db().providers[o.provider].name }, k === 'log.rep.check' && rep.alerts.length ? 'alert' : 'done', src);
      it.at = S + 22 * H + i * 30e3;
    });
    P('report.drafted', id, { version: 1, alerts: rep.alerts.length }, ag('reports'), S + 22.1 * H);
    if (o.risk) P('sla.at_risk', id, { hours: 36 }, Core.CRON, S + 36 * H);
    if (!reach('signed')) return;
    if (o.edit) rep.draft.fr.summary += ' ' + o.edit;
    rep.alerts.forEach(a => { a.status = 'resolved'; a.answer = 'seed'; });
    const h = syncHash(JSON.stringify(rep.draft.fr));
    rep.signed = { version: 1, lang: 'fr', sections: JSON.parse(JSON.stringify(rep.draft.fr)), hash: h, signer: db().providers[o.provider].signer, at: S + 25 * H };
    P('report.signed', id, { version: 1, lang: 'fr', hash: h }, { kind: 'provider', id: o.provider, role: 'professional', name: db().providers[o.provider].signer }, S + 25 * H);
    if (!reach('delivered')) return;
    P('report.delivered', id, { version: 1, lang: 'fr', hash: h }, { kind: 'platform', id: 'report-studio' }, S + 25.08 * H);
    if (!reach('planned')) return;
    db().plans[id] = Agents.buildPlan(id);
    P('action_plan.issued', id, { options: 3 }, ag('interpreter'), S + 25.12 * H);
    if (!reach('payout')) return;
    P('payout.released', id, { amount: db().providers[o.provider].net }, { kind: 'system', id: 'payments' }, S + 72 * H);
    if (!reach('acted')) return;
    P('product.ordered', id, { sku: 'dehumidifier-rental' }, owner, S + 30 * H);
    if (!reach('closed')) return;
    P('case.closed', id, { reason: 'completed' }, ag('coordination'), S + 72.1 * H);
  }

  window.Seed = function () {
    providers();
    seedCase({ id: 'MTL-0398', owner: CLIENT, prop: 'P1', provider: 'clair-habitat', S: B - 13 * DAY, visitIn: 26, upto: 'closed', objective: 'smell' });
    seedCase({ id: 'MTL-0405', owner: CLIENT, prop: 'P2', provider: 'air-laurentien', S: B - 3 * DAY, visitIn: 22, upto: 'planned', urgent: true, objective: 'water',
      edit: 'Le technicien a noté une ancienne infiltration d’eau près du mur nord.' });
    seedCase({ id: 'MTL-0407', prop: 'P3', provider: 'air-boreal', S: B + 2 * DAY, visitIn: 60, upto: 'paid', objective: 'tal' });
    P('booking.cancelled', 'MTL-0407', { reason: 'client_request' }, OTHER, B - 2 * H);
    Agents.exception('MTL-0407', 'cancel_refund', { proposal: 'exc.prop.refund', amount: Agents.PRICING.deposit, created_at: B - 2 * H + 60e3 });
    seedCase({ id: 'MTL-0409', prop: 'P4', provider: 'air-laurentien', S: B - 26 * H, visitIn: 20, upto: 'drafted', objective: 'smell', rh: [62, null, 47] });
    seedCase({ id: 'MTL-0410', prop: 'P5', provider: 'clair-habitat', S: B - 37 * H, visitIn: 18, upto: 'drafted', objective: 'insurance', risk: true, urgent: true });
    seedCase({ id: 'MTL-0411', prop: 'P6', provider: 'air-laurentien', S: B + 5.75 * H, visitIn: 52, upto: 'booked', objective: 'purchase', urgent: true });
    seedCase({ id: 'MTL-0408', prop: 'P7', provider: 'air-laurentien', S: B + 3 * DAY, visitIn: 72.25, upto: 'offered', objective: 'after_works', requestedAt: B - 0.5 * H, pending: ['air-laurentien'] });
    Core.markSeeded();
  };
})();
