/* Moisissure.com — torre de control del administrador.
   Casos, excepciones (flujo 4: decidir en menos de 1 min), compañías, eventos (con publicación manual) y calidad de la IA. */
(function () {
  'use strict';
  const { esc, btn, icon, money, when } = UI;
  const db = () => Core.db;
  const H = Core.H;
  const ADMIN = { kind: 'admin', id: 'admin-demo' };
  const ui = { filter: 'all', q: '', feedType: '', feedCase: '', manualErr: null };

  const prop = c => db().properties[c.property_id] || {};
  const areaOf = c => { const p = prop(c); return (p.area || '') + (p.fsa ? ' (' + p.fsa + ')' : ''); };
  const provName = id => (db().providers[id] || {}).name || '—';
  const top = (title, right) => `<div class="p-top"><h1>${esc(title)}</h1>${right ? `<div class="row">${right}</div>` : ''}</div>`;
  const risky = c => { const s = Core.sla(c); return !!s && (s.kind === 'at_risk' || s.kind === 'breached'); };
  const openExc = id => Object.values(db().exceptions).some(e => e.case_id === id && e.status === 'open');
  const lastEv = id => { const e = Core.caseEvents(id); return e[e.length - 1]; };

  // ---------- Casos ----------
  function casePanel(c) {
    const evs = Core.caseEvents(c.id).slice().reverse();
    const ct = c.owner ? db().contacts[c.owner] : null;
    const log = db().agentlog[c.id] || [];
    const acts = [];
    if (c.state === 'paid') acts.push(btn(t('adm.confirmPlatform'), { small: true, act: 'adm-confirm', attrs: { 'data-id': c.id } }));
    if (c.delivered_at && !c.payout_at) acts.push(btn(t('adm.releasePayout'), { small: true, act: 'adm-payout', attrs: { 'data-id': c.id } }));
    if (openExc(c.id)) acts.push(btn(t('adm.toExceptions'), { small: true, href: '#/admin/exceptions' }));
    return `<aside class="card stack" aria-labelledby="panel-h">
      <div class="row between"><h2 id="panel-h">${esc(c.id)}</h2>${btn(t('common.close'), { small: true, kind: 'link', href: '#/admin/cas', icon: 'x', iconOnly: true })}</div>
      <div class="row">${UI.statusChip(c)}${UI.slaChip(c)}</div>
      <dl class="kv">
        <dt>${esc(t('col.area'))}</dt><dd>${esc(areaOf(c))}</dd>
        <dt>${esc(t('col.provider'))}</dt><dd>${esc(provName(c.provider))}</dd>
        <dt>${esc(t('adm.contact'))}</dt><dd>${esc(ct ? ct.email : '—')}</dd>
        ${c.confirmed_by ? `<dt>${esc(t('adm.confirmedBy'))}</dt><dd>${esc(t('actor.' + c.confirmed_by.kind))}</dd>` : ''}
        ${c.parent ? `<dt>${esc(t('track.parent'))}</dt><dd><a href="#/admin/cas/${esc(c.parent)}">${esc(c.parent)}</a></dd>` : ''}
        ${c.child ? `<dt>${esc(t('adm.child'))}</dt><dd><a href="#/admin/cas/${esc(c.child)}">${esc(c.child)}</a></dd>` : ''}
      </dl>
      ${acts.length ? `<div class="row">${acts.join('')}</div>` : ''}
      <details data-k="tl-${esc(c.id)}"><summary>${esc(t('track.timeline'))}</summary>${UI.timeline(c)}</details>
      <details data-k="log-${esc(c.id)}"><summary>${esc(t('adm.agentLog', { n: log.length }))}</summary>${UI.agentLog(log)}</details>
      <h3>${esc(t('adm.events', { n: evs.length }))}</h3>${UI.eventFeed(evs)}
    </aside>`;
  }
  function cases({ id }) {
    const all = Object.values(db().cases).sort((a, b) => b.id.localeCompare(a.id));
    const open = all.filter(c => !['closed', 'cancelled', 'no_test'].includes(c.state));
    const delivered = all.filter(c => c.delivered_at);
    const onTime = delivered.filter(c => Core.sla(c).kind === 'met').length;
    const excN = Object.values(db().exceptions).filter(e => e.status === 'open').length;
    const q = ui.q.trim().toUpperCase();
    const list = all.filter(c => (ui.filter === 'all' || (ui.filter === 'risk' && risky(c)) || (ui.filter === 'exc' && openExc(c.id)) ||
      (ui.filter === 'open' && open.includes(c)) || (ui.filter === 'closed' && !open.includes(c))) && (!q || c.id.includes(q) || areaOf(c).toUpperCase().includes(q)));
    const rows = list.map(c => {
      const le = lastEv(c.id);
      return { href: '#/admin/cas/' + c.id, current: c.id === id, cls: risky(c) || openExc(c.id) ? 'risk' : '', cells: [
        `<strong>${esc(c.id)}</strong>`, esc(areaOf(c)), UI.statusChip(c), esc(provName(c.provider)), UI.slaChip(c) || '—',
        le ? `<span class="mono">${esc(le.type)}</span><br><span class="support">${esc(UI.whenShort(Date.parse(le.occurred_at)))}</span>` : '—'] };
    });
    const seg = ['all', 'open', 'risk', 'exc', 'closed'].map(f => btn(t('adm.f.' + f), { small: true, act: 'adm-filter', pressed: String(ui.filter === f), attrs: { 'data-id': f } })).join('');
    const sel = id && db().cases[id];
    const table = `<div class="stack"><div class="row between"><div class="row" role="group" aria-label="${esc(t('adm.filter'))}">${seg}</div>
        <label class="field" style="min-width:220px"><span class="sr-only">${esc(t('adm.search'))}</span><input id="a-search" type="text" data-input="adm-search" placeholder="${esc(t('adm.search'))}" value="${esc(ui.q)}"></label></div>
      ${UI.table([t('col.case'), t('col.area'), t('col.state'), t('col.provider'), t('col.sla'), t('col.last')], rows, { empty: 'adm.noCases' })}</div>`;
    return {
      title: t('nav.a.cases'),
      html: `<div class="stack-lg">${top(t('adm.casesTitle'))}
        <div class="kpis">
          <div class="card"><span class="label">${esc(t('adm.k.open'))}</span><span class="n">${open.length}</span></div>
          <div class="card"><span class="label">${esc(t('adm.k.risk'))}</span><span class="n">${open.filter(risky).length}</span></div>
          <div class="card"><span class="label">${esc(t('adm.k.exc'))}</span><span class="n">${excN}</span></div>
          <div class="card"><span class="label">${esc(t('adm.k.ontime'))}</span><span class="n">${delivered.length ? Math.round(onTime / delivered.length * 100) : 0} %</span></div>
        </div>
        ${sel ? `<div class="split">${table}${casePanel(sel)}</div>` : table}</div>`
    };
  }

  // ---------- Excepciones (flujo 4) ----------
  function excCard(e) {
    const c = db().cases[e.case_id] || { id: e.case_id };
    const evs = Core.caseEvents(c.id).slice(-4).reverse();
    const age = Core.Clock.now() - e.created_at;
    let actions = '';
    if (e.kind === 'cancel_refund') {
      actions = `<form class="row" data-form="exc-refund" data-id="${esc(e.id)}">
        <label class="field"><span>${esc(t('exc.amount'))}</span><input id="exc-amt-${esc(e.id)}" name="amount" type="number" min="0" max="${c.deposit || 1000}" value="${e.amount}" required style="max-width:140px"></label>
        <button class="btn" type="submit">${icon('check')}${esc(t('exc.approveRefund'))}</button>
        ${btn(t('exc.reject'), { kind: 'link', act: 'exc-reject', attrs: { 'data-id': e.id } })}</form>`;
    } else if (e.kind === 'sla_escalated') {
      actions = `<div class="row">${btn(t('exc.approvePlanB', { name: e.provider }), { act: 'exc-planb', attrs: { 'data-id': e.id }, icon: 'check' })}
        ${btn(t('exc.keepProvider'), { kind: 'link', act: 'exc-keep', attrs: { 'data-id': e.id } })}</div>`;
    } else {
      actions = btn(t('exc.callClient'), { act: 'exc-keep', attrs: { 'data-id': e.id } });
    }
    return `<article class="card alert exc">
      <div class="row between"><h3>${esc(t('exc.kind.' + e.kind))} · <a href="#/admin/cas/${esc(c.id)}">${esc(c.id)}</a></h3>
        <span class="support">${esc(t('exc.age', { d: UI.dur(age) }))}</span></div>
      <div class="row">${UI.statusChip(c)}${UI.slaChip(c)}</div>
      <p><span class="ai-tag">${esc(t('agent.coordination'))}</span> ${esc(t(e.proposal, { amount: money(e.amount || 0), provider: e.provider || '—' }))}</p>
      <dl class="kv"><dt>${esc(t('col.provider'))}</dt><dd>${esc(provName(c.provider))}</dd>
        <dt>${esc(t('track.deposit'))}</dt><dd>${c.deposit ? money(c.deposit) : '—'}</dd></dl>
      <details data-k="ev-${esc(e.id)}"><summary>${esc(t('exc.evidence', { n: evs.length }))}</summary>${UI.eventFeed(evs)}</details>
      ${actions}</article>`;
  }
  function exceptions() {
    const all = Object.values(db().exceptions).sort((a, b) => a.created_at - b.created_at);
    const open = all.filter(e => e.status === 'open');
    const done = all.filter(e => e.status !== 'open').reverse();
    return {
      title: t('nav.a.exceptions'),
      html: `<div class="stack-lg">${top(t('exc.title'))}
        <p class="intro">${esc(t('exc.intro'))}</p>
        ${open.length ? `<div class="stack">${open.map(excCard).join('')}</div>` : UI.empty('exc.none')}
        <div class="card stack"><p class="label">${esc(t('exc.gapLabel'))}</p><p>${esc(t('exc.gap'))}</p></div>
        ${done.length ? `<section class="stack"><h2>${esc(t('exc.decided'))}</h2>
          ${UI.table([t('col.case'), t('col.kind'), t('col.decision'), t('col.when')], done.map(e => ({ cells: [
            esc(e.case_id), esc(t('exc.kind.' + e.kind)), esc(t('exc.status.' + e.status)) + (e.note ? `<br><span class="support">${esc(e.note)}</span>` : ''), esc(UI.whenShort(e.decided_at))] })))}</section>` : ''}
      </div>`
    };
  }

  // ---------- Compañías ----------
  function providers() {
    const now = Core.Clock.now();
    const rows = Object.values(db().providers).map(p => {
      const soon = p.insurance && Date.parse(p.insurance) - now < 60 * Core.DAY;
      return { cls: soon || !p.verified ? 'risk' : '', cells: [
        `<strong>${esc(p.name)}</strong>`, esc(p.zones.join(' · ')), esc(p.signer || '—'),
        p.insurance ? esc(UI.dateOnly(Date.parse(p.insurance + 'T12:00:00-05:00'))) + (soon ? `<br><span class="support">${esc(t('prov.soon'))}</span>` : '') : '—',
        p.ontime ? esc(p.ontime + ' %') : '—', p.signHours ? esc(p.signHours + ' h') : '—',
        p.verified ? `<span class="chip done"><span class="dot"></span>${esc(t('prov.verified'))}</span>`
          : btn(t('prov.verify'), { small: true, act: 'prov-verify', attrs: { 'data-id': p.id } })] };
    });
    return {
      title: t('nav.a.providers'),
      html: `<div class="stack-lg">${top(t('prov.title'))}<p class="support">${esc(t('prov.intro'))}</p>
        ${UI.table([t('col.provider'), t('prof.zones'), t('prof.signer'), t('prof.insurance'), t('punct.ontime'), t('punct.sign'), t('col.status')], rows)}</div>`
    };
  }

  // ---------- Eventos ----------
  const TEMPLATES = {
    'booking.confirmed': {}, 'lab.received': { samples: 3 }, 'lab.results_published': { samples: 3, file: 'lab/{id}/cert.pdf', tat_hours: 22 },
    'sla.at_risk': { hours: 36 }, 'sla.escalated': { hours: 42 }, 'sla.breached': { hours: 48 },
    'refund.issued': { kind: 'cancellation', amount: 150 }, 'payout.released': { amount: 490 }, 'case.closed': { reason: 'completed' },
    'samples.dispatched': { samples: 3, manifest: 'manifest/{id}.json' }, 'referral.sent': { partner: 'decontamination-demo' }, 'product.ordered': { sku: 'dehumidifier-rental' }
  };
  function events() {
    let evs = Core.events.slice().reverse();
    if (ui.feedType) evs = evs.filter(e => e.type === ui.feedType);
    if (ui.feedCase) evs = evs.filter(e => e.case_id === ui.feedCase);
    const caseIds = Object.keys(db().cases).sort().reverse();
    const typeOpts = (sel, blank) => (blank ? `<option value="">${esc(t('ev.allTypes'))}</option>` : '') +
      Core.CATALOG.map(x => `<option value="${x}" ${sel === x ? 'selected' : ''}>${x}${Core.NEW_EVENTS.includes(x) ? ' (+)' : ''}</option>`).join('');
    const caseOpts = (sel, blank) => (blank ? `<option value="">${esc(t('ev.allCases'))}</option>` : '') + caseIds.map(x => `<option value="${x}" ${sel === x ? 'selected' : ''}>${x}</option>`).join('');
    const cat = Core.CATALOG.map(x => ({ cells: [`<span class="mono">${esc(x)}</span>${Core.NEW_EVENTS.includes(x) ? ` <span class="ai-tag">${esc(t('ev.new'))}</span>` : ''}`,
      esc(Core.consumers(x).map(n => t('consumer.' + n)).join(', ') || '—'), String(Core.events.filter(e => e.type === x).length)] }));
    return {
      title: t('nav.a.events'),
      html: `<div class="stack-lg">${top(t('ev.title'), `<span class="conn">${esc(t('ev.live'))}</span>`)}
        <div class="split">
          <section class="stack">
            <div class="row">
              <label class="field"><span>${esc(t('ev.type'))}</span><select id="f-type" data-input="ev-ftype">${typeOpts(ui.feedType, true)}</select></label>
              <label class="field"><span>${esc(t('col.case'))}</span><select id="f-case" data-input="ev-fcase">${caseOpts(ui.feedCase, true)}</select></label>
            </div>
            <p class="support">${esc(t('ev.count', { n: evs.length, total: Core.events.length }))}</p>
            ${UI.eventFeed(evs.slice(0, 120), { showCase: true })}
          </section>
          <div class="stack">
            <form class="card manual" data-form="ev-manual">
              <h3>${esc(t('ev.manual'))}</h3><p class="support">${esc(t('ev.manualHelp'))}</p>
              <label class="field"><span>${esc(t('col.case'))}</span><select id="m-case" name="case" required>${caseOpts('', false)}</select></label>
              <label class="field"><span>${esc(t('ev.type'))}</span><select id="m-type" name="type" required>${typeOpts('sla.escalated', false)}</select></label>
              <label class="field"><span>${esc(t('ev.payload'))}</span><textarea id="m-payload" name="payload" rows="4" class="mono" spellcheck="false">{"hours": 42}</textarea></label>
              ${btn(t('ev.template'), { kind: 'link', act: 'ev-template' })}
              ${ui.manualErr ? `<p class="trans-note" role="alert">${esc(ui.manualErr)}</p>` : ''}
              <p class="hint">${esc(t('ev.actor'))}</p>
              <button class="btn primary" type="submit">${esc(t('ev.publish'))}</button>
            </form>
            <section class="stack"><h3>${esc(t('ev.catalog', { n: Core.CATALOG.length }))}</h3>
              ${UI.table([t('ev.type'), t('ev.consumers'), t('ev.seen')], cat)}</section>
          </div>
        </div></div>`
    };
  }

  // ---------- Calidad de la IA ----------
  function text(html) { return Agents.plain(html); }
  function wordDiff(a, b) {
    const x = a.split(/\s+/).filter(Boolean), y = b.split(/\s+/).filter(Boolean);
    const n = x.length, m = y.length;
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n && j < m) {
      if (x[i] === y[j]) { out.push(esc(x[i])); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) out.push(`<del>${esc(x[i++])}</del>`);
      else out.push(`<ins>${esc(y[j++])}</ins>`);
    }
    while (i < n) out.push(`<del>${esc(x[i++])}</del>`);
    while (j < m) out.push(`<ins>${esc(y[j++])}</ins>`);
    return { html: out.join(' '), kept: n ? L[0][0] / n : 1 };
  }
  function quality({ id }) {
    const signed = Object.values(db().reports).filter(r => r.signed);
    const stats = signed.map(r => {
      const l = r.signed.lang;
      const parts = ['summary', 'findings', 'recos'].map(k => wordDiff(text(r.original[l][k]), text(r.signed.sections[k])));
      const kept = parts.reduce((s, p) => s + p.kept, 0) / parts.length;
      return { r, l, parts, kept, alerts: r.alerts.length, ignored: r.alerts.filter(a => a.status === 'ignored') };
    });
    const avg = stats.length ? Math.round(stats.reduce((s, x) => s + x.kept, 0) / stats.length * 100) : 0;
    const rows = stats.map(s => ({ href: '#/admin/qualite-ia/' + s.r.case_id, current: s.r.case_id === id, cells: [
      `<strong>${esc(s.r.case_id)}</strong>`, esc(s.r.template), String(s.alerts), String(s.ignored.length), esc(Math.round(s.kept * 100) + ' %'), esc(s.l.toUpperCase() + ' · v' + s.r.signed.version)] }));
    const sel = stats.find(s => s.r.case_id === id);
    const panel = sel ? `<aside class="card stack"><h2>${esc(sel.r.case_id)}</h2><p class="support">${esc(t('qual.diffHow'))}</p>
      ${['summary', 'findings', 'recos'].map((k, i) => `<section class="stack"><h3>${esc(tl(sel.l, 'doc.' + k))}</h3><p class="diff" lang="${sel.l}">${sel.parts[i].html}</p></section>`).join('')}
      <h3>${esc(t('qual.ignored'))}</h3>${sel.ignored.length ? `<ul>${sel.ignored.map(a => `<li>${esc(t(a.key))} — <em>${esc(a.reason)}</em></li>`).join('')}</ul>` : `<p class="support">${esc(t('qual.noIgnored'))}</p>`}
    </aside>` : '';
    const table = UI.table([t('col.case'), t('col.provider'), t('qual.alerts'), t('qual.ignoredCol'), t('qual.kept'), t('qual.lang')], rows, { empty: 'qual.none' });
    return {
      title: t('nav.a.quality'),
      html: `<div class="stack-lg">${top(t('qual.title'))}
        <div class="kpis">
          <div class="card"><span class="label">${esc(t('qual.k.signed'))}</span><span class="n">${signed.length}</span></div>
          <div class="card"><span class="label">${esc(t('qual.k.kept'))}</span><span class="n">${avg} %</span></div>
          <div class="card"><span class="label">${esc(t('qual.k.alerts'))}</span><span class="n">${stats.reduce((s, x) => s + x.alerts, 0)}</span></div>
          <div class="card"><span class="label">${esc(t('qual.k.ignored'))}</span><span class="n">${stats.reduce((s, x) => s + x.ignored.length, 0)}</span></div>
        </div>
        ${sel ? `<div class="split">${table}${panel}</div>` : table}</div>`
    };
  }

  // ---------- Acciones ----------
  const A = App.actions, F = App.forms, I = App.inputs;
  A['adm-filter'] = el => { ui.filter = el.dataset.id; App.render(); };
  I['adm-search'] = el => { ui.q = el.value; App.render(); };
  A['adm-confirm'] = el => {
    const r = Agents.confirmBooking(el.dataset.id, ADMIN);
    if (r.already) UI.toast(t('pro.alreadyConfirmed', { who: r.by ? t('actor.' + r.by.kind) : '—' }), t('pro.nothingPublished'));
    else UI.toast(t('pro.confirmed'), 'booking.confirmed');
  };
  A['adm-payout'] = async el => {
    const c = db().cases[el.dataset.id]; const o = db().offers[c.offer] || {};
    const ok = await UI.dialog({ title: t('adm.releasePayout'), body: `<p>${esc(t('adm.payoutBody', { amount: money(o.net || 0), name: provName(c.provider) }))}</p><p class="trans-note">${esc(t('pay.termPending'))}</p>` });
    if (ok) Core.publish('payout.released', c.id, { amount: o.net || 0, manual: true }, ADMIN);
  };
  function decide(e, status, note) { e.status = status; e.decided_at = Core.Clock.now(); e.by = ADMIN.id; e.note = note || null; Core.touch(); }
  F['exc-refund'] = (f, data) => {
    const e = db().exceptions[f.dataset.id];
    const amount = Number(data.amount);
    decide(e, 'approved');
    Core.publish('refund.issued', e.case_id, { kind: 'cancellation', amount }, ADMIN);
    UI.toast(t('exc.refunded', { amount: money(amount) }), 'refund.issued → case.closed');
  };
  A['exc-reject'] = async el => {
    const e = db().exceptions[el.dataset.id];
    const note = await UI.dialog({ title: t('exc.reject'), input: { label: t('exc.why'), multiline: true, required: true }, confirmLabel: t('exc.reject') });
    if (note) decide(e, 'rejected', note);
  };
  A['exc-planb'] = el => {
    const e = db().exceptions[el.dataset.id];
    const pb = Object.values(db().providers).find(p => p.name === e.provider);
    decide(e, 'approved');
    if (pb) Core.note(e.case_id, 'provider:' + pb.id, 'email+sms', 'n.planB', { id: e.case_id });
    Core.log(e.case_id, 'coordination', 'log.coord.planB', { provider: e.provider }, 'done', 'notify');
    UI.toast(t('exc.planBDone', { name: e.provider }));
  };
  A['exc-keep'] = el => { decide(db().exceptions[el.dataset.id], 'kept'); };
  A['prov-verify'] = async el => {
    const p = db().providers[el.dataset.id];
    const date = await UI.dialog({ title: t('prov.verifyTitle', { name: p.name }), body: `<p>${esc(t('prov.verifyBody'))}</p>`, input: { label: t('prof.insurance'), type: 'date', required: true }, confirmLabel: t('prov.verify') });
    if (!date) return;
    p.insurance = date; p.verified = true; p.signer = p.signer || 'Dominique Lavoie'; p.ontime = p.ontime || 88; p.signHours = p.signHours || 6;
    Core.touch(); UI.toast(t('prov.verifiedToast', { name: p.name }));
  };
  I['ev-ftype'] = el => { ui.feedType = el.value; App.render(); };
  I['ev-fcase'] = el => { ui.feedCase = el.value; App.render(); };
  A['ev-template'] = () => {
    const type = document.getElementById('m-type').value; const id = document.getElementById('m-case').value;
    document.getElementById('m-payload').value = JSON.stringify(TEMPLATES[type] || {}, null, 1).replace(/\{id\}/g, id);
  };
  F['ev-manual'] = async (f, data) => {
    let payload;
    try { payload = JSON.parse(data.payload || '{}'); if (typeof payload !== 'object' || Array.isArray(payload) || payload === null) throw new Error('obj'); }
    catch (e) { ui.manualErr = t('ev.badJson'); App.render(); return; }
    ui.manualErr = null;
    const ok = await UI.dialog({ title: t('ev.confirmTitle'), body: `<p>${esc(t('ev.confirmBody', { type: data.type, id: data.case }))}</p>`, confirmLabel: t('ev.publish') });
    if (!ok) return;
    const ev = Core.publish(data.type, data.case, payload, ADMIN);
    UI.toast(t('ev.published', { type: ev.type }), ev.id);
  };

  App.route('/admin', 'admin', () => ({ redirect: '#/admin/cas' }));
  App.route('/admin/cas', 'admin', cases);
  App.route('/admin/cas/:id', 'admin', cases);
  App.route('/admin/exceptions', 'admin', exceptions);
  App.route('/admin/fournisseurs', 'admin', providers);
  App.route('/admin/evenements', 'admin', events);
  App.route('/admin/qualite-ia', 'admin', quality);
  App.route('/admin/qualite-ia/:id', 'admin', quality);
})();
