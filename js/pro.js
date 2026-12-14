/* Moisissure.com — portal de la compañía.
   Bandeja de solicitudes, agenda, app de campo (sin conexión), Report Studio (flujo 3), pagos y perfil.
   La compañía activa se elige en el menú: las otras dos responden solas (simuladas). */
(function () {
  'use strict';
  const { esc, btn, icon, money, when } = UI;
  const db = () => Core.db;
  const H = Core.H;
  const me = () => Core.prefs.pro;
  const meP = () => db().providers[me()];
  const ACT = () => ({ kind: 'provider', id: me() });
  const ui = { studio: {}, field: {}, chg: {} };

  const prop = c => db().properties[c.property_id] || {};
  const areaOf = c => { const p = prop(c); return (p.area || '') + (p.fsa ? ' (' + p.fsa + ')' : ''); };
  const yearLabel = y => (typeof y === 'number' ? String(y) : t('q.year.' + y));
  const mine = () => Object.values(db().cases).filter(c => c.provider === me());
  const top = (label, title, right) => `<div class="p-top"><div><p class="label">${esc(label)}</p><h1>${esc(title)}</h1></div>${right ? `<div class="row">${right}</div>` : ''}</div>`;

  function requests() {
    return Object.values(db().cases).filter(c =>
      (c.requested || []).includes(me()) && ['triaged', 'offered'].includes(c.state) && !c.offer &&
      !Object.values(db().offers).some(o => o.case_id === c.id && o.provider === me()));
  }
  const drafts = () => mine().filter(c => c.state === 'results_in' && db().reports[c.id] && !isSigned(db().reports[c.id]));
  const isSigned = rep => !!(rep && rep.signed && rep.signed.version === rep.version);

  window.Pro = {
    counts: () => ({ requests: requests().length, drafts: drafts().length, confirm: mine().filter(c => c.state === 'paid').length })
  };

  function notMine(c) {
    return `<div class="stack">${UI.errorState('pro.notMine')}<p class="support">${esc(t('pro.notMineHow', { name: (db().providers[c.provider] || {}).name || '—' }))}</p>
      ${c.provider && db().providers[c.provider] ? btn(t('pro.switchTo', { name: db().providers[c.provider].name }), { act: 'pro-switch', attrs: { 'data-id': c.provider } }) : ''}</div>`;
  }

  function nextStep(c) {
    switch (c.state) {
      case 'paid': return btn(t('pro.confirm'), { small: true, act: 'pro-confirm', attrs: { 'data-id': c.id } });
      case 'booked': return btn(t('pro.openField'), { small: true, href: '#/pro/terrain/' + c.id });
      case 'sampled': case 'at_lab': return `<span class="support">${esc(t('pro.atLab'))}</span>`;
      case 'results_in': return btn(t('pro.signReport'), { small: true, href: '#/pro/rapports/' + c.id });
      default: return `<span class="support">${esc(UI.stateLabel(c))}</span>`;
    }
  }

  // ---------- Bandeja ----------
  function inbox() {
    const reqs = requests();
    const p = meP();
    const cards = reqs.map(c => {
      const tr = db().triage[c.id] || { answers: {}, photos: [] };
      const pr = prop(c);
      const slots = Agents.visitSlots(c.id, me());
      const photos = (tr.photos || []).slice(0, 4).map(ph => ph.src ? `<img src="${ph.src}" alt="">` : '<span aria-hidden="true"></span>').join('');
      return `<article class="card">
        <div class="stack">
          <div class="row between"><h3>${esc(c.id)} · ${esc(areaOf(c))}</h3>${c.urgent ? `<span class="chip active"><span class="dot"></span>${esc(t('pro.priority'))}</span>` : ''}</div>
          <dl class="kv">
            <dt>${esc(t('pro.reason'))}</dt><dd>${esc(t('q.objective.' + (tr.answers.objective || 'smell')))}</dd>
            <dt>${esc(t('track.property'))}</dt><dd>${esc(t('q.type.' + (pr.type || 'house')))} · ${esc(yearLabel(pr.year))}</dd>
            <dt>${esc(t('track.space'))}</dt><dd>${esc(t('loc.' + (pr.space || 'basement')))}</dd>
            <dt>${esc(t('pro.package'))}</dt><dd>${esc(t('pkg.' + (c.pkg || 'standard')))}</dd>
          </dl>
          <div class="mini-photos" aria-label="${esc(t('pro.photos', { n: (tr.photos || []).length }))}">${photos}</div>
          <p class="support">${esc(t('pro.answerBy', { when: UI.whenShort((c.requested_at || Core.Clock.now()) + 2 * H) }))}</p>
        </div>
        <form class="stack" data-form="pro-offer" data-id="${esc(c.id)}">
          <label class="field"><span>${esc(t('pro.net'))}</span>
            <input id="net-${esc(c.id)}" name="net" type="number" min="200" max="2000" step="5" value="${p.net}" required></label>
          <label class="field"><span>${esc(t('pro.slot'))}</span>
            <select id="slot-${esc(c.id)}" name="slot">${slots.map(s => `<option value="${s}">${esc(when(s))}</option>`).join('')}</select></label>
          <p class="hint">${esc(t('pro.clientSees'))}</p>
          <button class="btn" type="submit">${icon('send')}${esc(t('pro.send'))}</button>
        </form></article>`;
    }).join('');
    const active = mine().filter(c => !['closed', 'cancelled', 'no_test'].includes(c.state)).sort((a, b) => (a.updated_at || 0) - (b.updated_at || 0));
    const rows = active.map(c => {
      const s = Core.sla(c);
      return { cls: s && (s.kind === 'at_risk' || s.kind === 'breached') ? 'risk' : '', cells: [
        `<strong>${esc(c.id)}</strong>`, esc(areaOf(c)), UI.statusChip(c), UI.slaChip(c) || '—', nextStep(c)] };
    });
    return {
      title: t('nav.p.cases'),
      html: `<div class="stack-lg">${top(p.name, t('pro.inboxTitle'))}
        <section class="stack"><h2>${esc(t('pro.requests', { n: reqs.length }))}</h2>
          ${reqs.length ? `<div class="inbox">${cards}</div>` : UI.empty('pro.noRequests')}</section>
        <section class="stack"><h2>${esc(t('pro.active'))}</h2>
          ${UI.table([t('col.case'), t('col.area'), t('col.state'), t('col.sla'), t('col.next')], rows, { empty: 'pro.noActive' })}</section>
      </div>`
    };
  }

  // ---------- Agenda ----------
  function agenda() {
    const list = mine().filter(c => ['paid', 'booked'].includes(c.state)).map(c => {
      const o = db().offers[c.offer] || {};
      return { c, at: c.visit_at || o.visit_at || 0 };
    }).sort((a, b) => a.at - b.at);
    const rows = list.map(({ c, at }) => ({ cells: [
      `<strong>${esc(when(at))}</strong>`, esc(c.id), esc(areaOf(c)), UI.statusChip(c),
      `<div class="row">${c.state === 'paid' ? btn(t('pro.confirm'), { small: true, act: 'pro-confirm', attrs: { 'data-id': c.id } })
        : btn(t('pro.openField'), { small: true, href: '#/pro/terrain/' + c.id })}
        ${btn(t('pro.release'), { small: true, kind: 'link', act: 'pro-release', attrs: { 'data-id': c.id } })}</div>`] }));
    return {
      title: t('nav.p.agenda'),
      html: `<div class="stack-lg">${top(meP().name, t('nav.p.agenda'))}
        <p class="support">${esc(t('pro.agendaHelp'))}</p>
        ${UI.table([t('col.visit'), t('col.case'), t('col.area'), t('col.state'), t('col.actions')], rows, { empty: 'pro.noVisits' })}</div>`
    };
  }

  // ---------- App de campo (flujo 2) ----------
  const queued = (id, type) => db().queue.some(q => q.caseId === id && q.type === type);
  function emitOrQueue(type, id, payload) {
    if (Core.prefs.offline) { db().queue.push({ type, caseId: id, payload, at: Core.Clock.now(), actor: ACT() }); Core.touch(); }
    else Core.publish(type, id, payload, ACT());
  }
  function protocol(samples) {
    return [
      ['outdoor', samples.some(s => s.loc === 'outside')],
      ['indoor', samples.some(s => s.loc !== 'outside')],
      ['rh', samples.length > 0 && samples.every(s => s.rh !== null && s.rh !== '' && s.rh !== undefined)],
      ['photo', samples.length > 0 && samples.every(s => !!s.photo)]
    ];
  }
  function field({ id }) {
    const c = db().cases[id];
    if (!c) return { html: UI.errorState('err.noCase', { label: 'nav.p.agenda', href: '#/pro/agenda' }) };
    if (c.provider !== me()) return { html: top(t('pro.field'), id) + notMine(c) };
    const off = Core.prefs.offline;
    const q = db().queue.filter(x => x.caseId === id);
    const started = Core.hasEvent(id, 'visit.started') || queued(id, 'visit.started');
    const dispatched = !!c.sampled_at || queued(id, 'samples.dispatched');
    const samples = Object.values(db().samples).filter(s => s.case_id === id);
    const fs = ui.field[id] || (ui.field[id] = { loc: null, cassette: '', photo: null });
    const o = db().offers[c.offer] || {};
    let body;
    if (!['booked', 'sampled', 'at_lab', 'results_in'].includes(c.state) && !dispatched) {
      body = `<p>${esc(t('field.notBooked'))}</p>`;
    } else if (!started) {
      body = `<div class="card stack"><p class="label">${esc(t('field.visit'))}</p><h3>${esc(when(c.visit_at || o.visit_at))}</h3>
        <p>${esc(areaOf(c))} · ${esc(t('loc.' + (prop(c).space || 'basement')))}</p>
        <p class="support">${esc(t('field.addressNote'))}</p></div>
        ${btn(t('field.start'), { kind: 'primary', act: 'fs-start', attrs: { 'data-id': id } })}`;
    } else if (dispatched) {
      body = `<div class="card stack"><h3>${icon('check')} ${esc(t('field.dispatched'))}</h3>
        <p>${esc(t('field.clockStarted', { when: when(c.sampled_at ? c.sampled_at + 48 * H : Core.Clock.now() + 48 * H) }))}</p>
        <p class="support">${esc(t('field.manifest', { n: samples.length }))}</p></div>
        ${btn(t('nav.p.agenda'), { href: '#/pro/agenda' })}`;
    } else {
      const proto = protocol(samples);
      body = `<section class="stack"><h3>${esc(t('field.samples', { n: samples.length }))}</h3>
          ${samples.map(s => `<div class="card sample"><strong>${esc(s.cassette)} · ${esc(t('loc.' + s.loc))}</strong>
            <span class="support">${esc(t('field.sampleLine', { l: s.liters, rh: s.rh === null || s.rh === '' ? '—' : s.rh, temp: s.temp === null || s.temp === '' ? '—' : s.temp }))}${s.photo ? '' : ' · ' + esc(t('field.noPhoto'))}</span></div>`).join('')}
        </section>
        <form class="card stack" data-form="fs-sample" data-id="${esc(id)}">
          <p class="label">${esc(t('field.new'))}</p>
          <div class="field"><span id="loc-l">${esc(t('field.loc'))}</span>
            <div class="locs" role="group" aria-labelledby="loc-l">${Agents.LOCS.map(l => btn(t('loc.' + l), { small: true, act: 'fs-loc', pressed: String(fs.loc === l), attrs: { 'data-id': id, 'data-v': l } })).join('')}</div></div>
          <label class="field"><span>${esc(t('field.cassette'))}</span>
            <div class="row"><input id="fs-cas-${esc(id)}" name="cassette" type="text" required pattern="[A-Za-z]{2,4}-?[0-9]{4,6}" placeholder="AOC-40231" value="${esc(fs.cassette)}" style="flex:1">
            ${btn(t('field.scan'), { act: 'fs-scan', icon: 'qr', iconOnly: true, attrs: { 'data-id': id } })}</div></label>
          <div class="grid-2">
            <label class="field"><span>${esc(t('field.liters'))}</span><input id="fs-l-${esc(id)}" name="liters" type="number" min="25" max="300" value="75" required></label>
            <label class="field"><span>${esc(t('field.rh'))}</span><input id="fs-rh-${esc(id)}" name="rh" type="number" min="5" max="100" inputmode="numeric"></label>
            <label class="field"><span>${esc(t('field.temp'))}</span><input id="fs-t-${esc(id)}" name="temp" type="number" min="-40" max="45" inputmode="numeric"></label>
          </div>
          <div class="row">
            <label class="btn small">${icon('camera')}${esc(t(fs.photo ? 'field.photoOk' : 'field.photo'))}<input class="sr-only" type="file" accept="image/*" capture="environment" data-file="fs-photo" data-id="${esc(id)}"></label>
            ${fs.photo ? '' : btn(t('photos.demo'), { small: true, kind: 'link', act: 'fs-photo-demo', attrs: { 'data-id': id } })}
          </div>
          <button class="btn" type="submit">${esc(t('field.save'))}</button>
        </form>
        <section class="card stack"><h3>${esc(t('field.protocol'))}</h3>
          <ul class="protocol">${proto.map(([k, ok]) => `<li class="${ok ? '' : 'miss'}">${ok ? icon('check') : icon('alert')} ${esc(t('field.p.' + k))}</li>`).join('')}</ul></section>
        ${btn(t('field.dispatch'), { kind: 'primary', act: 'fs-dispatch', disabled: !samples.length, attrs: { 'data-id': id } })}`;
    }
    return {
      title: t('pro.field'),
      html: `<div class="stack">${top(t('pro.field'), id + ' · ' + areaOf(c), UI.statusChip(c) + UI.slaChip(c))}
        <div class="phone">
          <div class="bar"><strong>${esc(meP().name)}</strong>
            <button type="button" class="btn small" data-act="fs-net" aria-pressed="${off}">${icon(off ? 'wifiOff' : 'check')}${esc(t(off ? 'field.offline' : 'field.online'))}</button></div>
          ${off || q.length ? `<div class="offline" role="status">${esc(off ? t('field.queued', { n: q.length }) : t('field.syncing'))}</div>` : ''}
          <div class="body">${body}</div>
        </div></div>`
    };
  }

  // ---------- Report Studio (flujo 3) ----------
  const SECS = ['summary', 'findings', 'recos'];
  const refs = html => [...String(html || '').matchAll(/data-ref="(L\d+)"/g)].map(m => m[1]).sort().join(',');
  function clean(caseId, html) {
    const box = document.createElement('div'); box.innerHTML = html;
    const out = [];
    (function walk(n) {
      n.childNodes.forEach(ch => {
        if (ch.nodeType === 3) out.push(esc(ch.nodeValue));
        else if (ch.nodeName === 'BR') out.push('<br>');
        else if (ch.classList && ch.classList.contains('num') && ch.dataset.ref) out.push(Agents.numFor(caseId, ch.dataset.ref));
        else if (ch.nodeName === 'DIV' || ch.nodeName === 'P') { if (out.length) out.push('<br>'); walk(ch); }
        else walk(ch);
      });
    })(box);
    return out.join('');
  }
  function blockers(c, rep, lang) {
    const b = [];
    const open = rep.alerts.filter(a => a.status === 'open' || a.status === 'asking').length;
    if (open) b.push(t('studio.blockAlerts', { n: open }));
    SECS.forEach(k => { if (refs(rep.draft[lang][k]) !== refs(rep.original[lang][k])) b.push(t('studio.blockNums', { sec: t('doc.' + k) })); });
    if (c.provider !== me()) b.push(t('pro.notMine'));
    return b;
  }
  function reportsList() {
    const list = mine().filter(c => db().reports[c.id]).sort((a, b) => (b.results_at || 0) - (a.results_at || 0));
    const rows = list.map(c => {
      const rep = db().reports[c.id];
      return { href: '#/pro/rapports/' + c.id, cells: [`<strong>${esc(c.id)}</strong>`, esc(areaOf(c)), UI.statusChip(c), UI.slaChip(c) || '—',
        esc(isSigned(rep) ? t('studio.signedV', { v: rep.signed.version }) : t('studio.draftV', { v: rep.version, n: rep.alerts.filter(a => a.status === 'open').length }))] };
    });
    return { title: t('nav.p.reports'), html: `<div class="stack-lg">${top(meP().name, t('nav.p.reports'))}
      ${UI.table([t('col.case'), t('col.area'), t('col.state'), t('col.sla'), t('col.report')], rows, { empty: 'studio.none' })}</div>` };
  }
  function studio({ id }) {
    const c = db().cases[id];
    if (!c) return { html: UI.errorState('err.noCase', { label: 'nav.p.reports', href: '#/pro/rapports' }) };
    if (c.provider !== me()) return { html: top('Report Studio', id) + notMine(c) };
    const rep = db().reports[id];
    if (!rep) {
      return { title: 'Report Studio', html: `<div class="stack">${top('Report Studio', id + ' · ' + areaOf(c), UI.statusChip(c) + UI.slaChip(c))}
        ${c.state === 'results_in' ? `<div class="card stack"><p>${esc(t('studio.drafting'))}</p>${UI.agentLog(db().agentlog[id])}</div>` : UI.empty('studio.waitLab')}</div>` };
    }
    const st = ui.studio[id] || (ui.studio[id] = { tab: rep.signed ? rep.signed.lang : 'fr', lang: rep.signed ? rep.signed.lang : 'fr' });
    const signed = isSigned(rep);
    const lang = st.lang;
    const logs = (db().agentlog[id] || []).filter(l => l.agent === 'reports');
    const lab = db().lab_results[id] || { rows: [] };
    const labRows = lab.rows.map(r => ({ id: 'line-' + id + '-' + r.line, cells: [esc(r.line), esc(r.cassette), esc(t('loc.' + r.loc)), esc(r.genus), `<span class="mono">${esc(Agents.fmtN(r.n))}</span>`] }));
    const reqs = (rep.requests || []).map(r => r.status === 'proposed'
      ? `<div class="change"><p><strong>${esc(t('studio.proposal'))}</strong> · ${esc(t('doc.' + r.section))}</p><p>${esc(r.text)}</p>
          <p><ins>${r.add}</ins></p><div class="row">${btn(t('studio.accept'), { small: true, act: 'chg-accept', attrs: { 'data-id': id, 'data-r': r.id } })}
          ${btn(t('studio.reject'), { small: true, kind: 'link', act: 'chg-reject', attrs: { 'data-id': id, 'data-r': r.id } })}</div></div>`
      : `<p class="support">${esc(r.text)} — ${esc(t('studio.req.' + r.status))}</p>`).join('');
    const tabs = ['fr', 'en', 'pdf'].map(k => `<button type="button" role="tab" data-act="studio-tab" data-id="${esc(id)}" data-tab="${k}" aria-selected="${st.tab === k}">${esc(t('studio.tab.' + k))}</button>`).join('');
    let right;
    if (signed) {
      right = `<div class="card stack"><p>${icon('check')} <strong>${esc(t('studio.signedOn', { name: rep.signed.signer, when: when(rep.signed.at), v: rep.signed.version }))}</strong></p>
          <p class="support">${esc(t('studio.locked'))}</p>
          ${c.state !== 'closed' ? btn(t('studio.correct', { v: rep.version + 1 }), { act: 'studio-correct', attrs: { 'data-id': id } }) : ''}</div>
        ${UI.reportDoc(id, rep.signed.sections, { lang: rep.signed.lang, version: rep.signed.version, template: rep.template, signed: rep.signed })}`;
    } else if (st.tab === 'pdf') {
      right = UI.reportDoc(id, rep.draft[lang], { lang, version: rep.version, template: rep.template, signed: null });
    } else {
      right = `<div class="draft" lang="${lang}">${SECS.map(k => {
        const broken = refs(rep.draft[lang][k]) !== refs(rep.original[lang][k]);
        return `<section><h3 id="h-${k}">${esc(tl(lang, 'doc.' + k))}</h3>
          <div class="editable" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="h-${k}" data-input="studio-edit" data-id="${esc(id)}" data-sec="${k}" data-lang="${lang}">${rep.draft[lang][k]}</div>
          ${broken ? `<div class="agent-alert"><p>${icon('alert')} ${esc(t('studio.numRemoved'))}</p>${btn(t('studio.restore'), { small: true, act: 'studio-restore', attrs: { 'data-id': id, 'data-sec': k } })}</div>` : ''}</section>`;
      }).join('')}<p class="hint">${esc(t('studio.numsLocked'))}</p></div>`;
    }
    const block = signed ? [] : blockers(c, rep, lang);
    const opened = rep.alerts.filter(a => a.status === 'open' || a.status === 'asking').length;
    return {
      title: 'Report Studio',
      html: `<div class="stack">
        ${top('Report Studio · ' + t('studio.goal'), id + ' · ' + areaOf(c), UI.statusChip(c) + UI.slaChip(c))}
        <div class="studio">
          <div class="stack">
            <section class="card stack"><h3>${esc(t('agent.reports'))}</h3>${UI.agentLog(logs)}</section>
            <section class="stack"><h3>${esc(t('studio.alerts', { n: opened }))}</h3>
              ${rep.alerts.length ? rep.alerts.map(a => UI.agentAlert(a, { readonly: signed })).join('') : `<p class="support">${esc(t('studio.noAlerts'))}</p>`}</section>
            ${signed ? '' : `<section class="card stack"><h3>${esc(t('studio.ask'))}</h3>${reqs}
              <form class="stack" data-form="studio-chg" data-id="${esc(id)}">
                <label class="field"><span>${esc(t('studio.askLabel'))}</span><textarea id="chg-${esc(id)}" name="text" rows="2" required placeholder="${esc(t('studio.askPh'))}"></textarea></label>
                <button class="btn small" type="submit">${esc(t('studio.askSend'))}</button></form></section>`}
            <section class="stack"><h3>${esc(t('studio.lab'))}</h3><p class="support">${esc(t('studio.labHow'))}</p>
              ${UI.table([t('col.line'), t('col.cassette'), t('col.loc'), t('col.genus'), t('col.count')], labRows)}</section>
          </div>
          <div class="stack">
            ${signed ? '' : `<div class="tabs" role="tablist" aria-label="${esc(t('studio.version'))}">${tabs}</div>`}
            ${right}
            ${signed ? '' : `<div class="card stack">
              ${block.length ? `<ul class="support">${block.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : `<p class="support">${esc(t('studio.ready', { lang: t('langName.' + lang) }))}</p>`}
              ${btn(t('studio.sign'), { kind: 'primary', act: 'studio-sign', disabled: block.length > 0, attrs: { 'data-id': id } })}
              <p class="hint">${esc(t('studio.esNote'))}</p></div>`}
          </div>
        </div></div>`
    };
  }

  // ---------- Pagos ----------
  function payouts() {
    const list = mine().filter(c => c.delivered_at || c.payout_at).sort((a, b) => (b.delivered_at || 0) - (a.delivered_at || 0));
    const rows = list.map(c => {
      const o = db().offers[c.offer] || {};
      const status = c.payout_at ? t('pay.paidOn', { when: UI.dateOnly(c.payout_at) }) : t('pay.toPay');
      return { cells: [`<strong>${esc(c.id)}</strong>`, esc(UI.dateOnly(c.delivered_at)), money(o.net || meP().net), esc(status)] };
    });
    const total = list.filter(c => !c.payout_at).reduce((s, c) => s + ((db().offers[c.offer] || {}).net || 0), 0);
    return {
      title: t('nav.p.payouts'),
      html: `<div class="stack-lg">${top(meP().name, t('nav.p.payouts'))}
        <div class="card alert stack"><p class="label">${esc(t('pay.pendingDecision'))}</p><p>${esc(t('pay.termPending'))}</p></div>
        <div class="kpis"><div class="card"><span class="label">${esc(t('pay.waiting'))}</span><span class="n">${money(total)}</span></div></div>
        ${UI.table([t('col.case'), t('col.delivered'), t('col.net'), t('col.status')], rows, { empty: 'pay.none' })}</div>`
    };
  }

  // ---------- Puntualidad ----------
  function punctuality() {
    const p = meP();
    const cs = mine();
    const met = cs.filter(c => { const s = Core.sla(c); return s && s.kind === 'met'; }).length;
    const late = cs.filter(c => { const s = Core.sla(c); return s && (s.kind === 'late' || s.kind === 'breached'); }).length;
    const risk = Core.events.filter(e => e.type === 'sla.at_risk' && cs.some(c => c.id === e.case_id)).length;
    const base = p.ontime || 85;
    const hist = [-3, -2, -1, 0].map((k, i) => {
      const d = new Date(Core.Clock.now()); d.setUTCMonth(d.getUTCMonth() + k);
      return { m: UI.monthName(d.getTime()), v: Math.max(60, Math.min(100, base + [-4, 2, -1, 0][i])) };
    });
    return {
      title: t('nav.p.punctuality'),
      html: `<div class="stack-lg">${top(p.name, t('nav.p.punctuality'))}
        <div class="kpis">
          <div class="card"><span class="label">${esc(t('punct.ontime'))}</span><span class="n">${esc(base)} %</span></div>
          <div class="card"><span class="label">${esc(t('punct.sign'))}</span><span class="n">${esc(String(p.signHours).replace('.', Core.prefs.lang === 'en' ? '.' : ','))} h</span></div>
          <div class="card"><span class="label">${esc(t('punct.met'))}</span><span class="n">${met}</span></div>
          <div class="card"><span class="label">${esc(t('punct.risk'))}</span><span class="n">${risk}</span></div>
          <div class="card"><span class="label">${esc(t('punct.late'))}</span><span class="n">${late}</span></div>
        </div>
        <section class="card stack"><h3>${esc(t('punct.history'))}</h3>
          <div class="hbars">${hist.map(h => `<div class="hbar"><span>${esc(h.m)}</span><div class="bar-track"><div class="bar-fill" style="width:${h.v}%"></div></div><strong>${h.v} %</strong></div>`).join('')}</div>
          <p class="hint">${esc(t('punct.how'))}</p></section></div>`
    };
  }

  // ---------- Perfil ----------
  const FSAS = ['H1X', 'H1Y', 'H2G', 'H2S', 'H4A', 'H7N', 'H9R'];
  function profile() {
    const p = meP();
    const soon = p.insurance && Date.parse(p.insurance) - Core.Clock.now() < 60 * Core.DAY;
    return {
      title: t('nav.p.profile'),
      html: `<div class="stack-lg">${top(p.name, t('nav.p.profile'), `<span class="chip ${p.verified ? 'done' : 'active'}"><span class="dot"></span>${esc(t(p.verified ? 'prov.verified' : 'prov.toVerify'))}</span>`)}
        <form class="card stack" data-form="pro-profile" style="max-width:720px">
          <label class="field"><span>${esc(t('prof.signer'))}</span><input id="pf-signer" name="signer" type="text" required value="${esc(p.signer)}"></label>
          <label class="field"><span>${esc(t('pro.net'))}</span><input id="pf-net" name="net" type="number" min="200" max="2000" step="5" value="${p.net}" required></label>
          <label class="field"><span>${esc(t('prof.insurance'))}</span><input id="pf-ins" name="insurance" type="date" value="${esc(p.insurance || '')}" required></label>
          ${soon ? `<p class="trans-note">${esc(t('prof.insuranceSoon'))}</p>` : ''}
          <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="label">${esc(t('prof.zones'))}</legend>
            <div class="row">${FSAS.map(z => `<label class="check"><input id="pf-z-${z}" type="checkbox" name="z-${z}" ${p.zones.includes(z) ? 'checked' : ''}> ${z}</label>`).join('')}</div></fieldset>
          <button class="btn primary" type="submit">${esc(t('common.save'))}</button>
        </form></div>`
    };
  }

  // ---------- Widget ----------
  function widget() {
    const p = meP();
    const code = `<script src="https://moisissure.com/widget.js"\n        data-company="${p.id}"\n        data-lang="${Core.prefs.lang}" async></script>`;
    return {
      title: t('nav.p.widget'),
      html: `<div class="stack-lg">${top(p.name, t('nav.p.widget'))}
        <p class="intro">${esc(t('widget.intro'))}</p>
        <div class="grid-2">
          <section class="stack"><h3>${esc(t('widget.code'))}</h3><div class="snippet"><pre id="w-code">${esc(code)}</pre></div>
            ${btn(t('widget.copy'), { act: 'copy', icon: 'copy', attrs: { 'data-id': 'w-code' } })}</section>
          <section class="stack"><h3>${esc(t('widget.preview'))}</h3>
            <div class="card stack"><p class="label">${esc(p.name)}</p><h3>${esc(t('widget.title'))}</h3><p class="support">${esc(t('widget.text'))}</p>
              ${btn(t('home.cta'), { kind: 'primary', href: '#/diagnostic' })}<p class="hint">${esc(t('widget.powered'))}</p></div></section>
        </div></div>`
    };
  }

  // ---------- Acciones ----------
  const A = App.actions, F = App.forms, FI = App.files, I = App.inputs;
  A['pro-switch'] = el => { Core.setPref('pro', el.dataset.id); };
  F['pro-offer'] = (f, data) => {
    const id = f.dataset.id;
    const o = Agents.submitOffer(id, me(), Number(data.net), ACT(), Number(data.slot));
    if (o) UI.toast(t('pro.offerSent', { id }), 'offer.submitted');
  };
  A['pro-confirm'] = el => {
    const r = Agents.confirmBooking(el.dataset.id, ACT());
    if (r.already) UI.toast(t('pro.alreadyConfirmed', { who: r.by ? t('actor.' + r.by.kind) : '—' }), t('pro.nothingPublished'));
    else UI.toast(t('pro.confirmed'), 'booking.confirmed');
  };
  A['pro-release'] = async el => {
    const id = el.dataset.id;
    const reason = await UI.dialog({ title: t('pro.releaseTitle', { id }), body: `<p>${esc(t('pro.releaseBody'))}</p>`,
      input: { label: t('pro.releaseReason'), multiline: true, required: true }, confirmLabel: t('pro.release') });
    if (!reason) return;
    Core.publish('booking.cancelled', id, { reason, released_by: me() }, ACT());
    UI.toast(t('pro.released'), 'booking.cancelled');
  };

  A['fs-net'] = () => {
    const going = !Core.prefs.offline;
    Core.setPref('offline', going);
    if (!going) {
      const q = db().queue.splice(0);
      q.forEach(x => Core.publish(x.type, x.caseId, x.payload, x.actor, { at: x.at }));
      Core.touch();
      if (q.length) UI.toast(t('field.synced', { n: q.length }));
    }
  };
  A['fs-start'] = el => emitOrQueue('visit.started', el.dataset.id, {});
  A['fs-loc'] = el => { const fs = ui.field[el.dataset.id]; fs.loc = el.dataset.v; App.render(); };
  A['fs-scan'] = el => {
    const id = el.dataset.id;
    const n = Object.values(db().samples).length;
    const v = 'AOC-' + (40231 + n * 7);
    ui.field[id].cassette = v;
    const inp = document.getElementById('fs-cas-' + id); if (inp) inp.value = v;
    UI.toast(t('field.scanned', { v }));
  };
  FI['fs-photo'] = async (files, el) => { if (!files.length) return; ui.field[el.dataset.id].photo = await UI.shrink(files[0]); App.render(); };
  A['fs-photo-demo'] = el => { ui.field[el.dataset.id].photo = UI.demoPhoto(Object.keys(db().samples).length + 1); App.render(); };
  F['fs-sample'] = (f, data) => {
    const id = f.dataset.id; const fs = ui.field[id];
    if (!fs.loc) { UI.toast(t('field.needLoc')); return; }
    const num = v => (v === '' || v === undefined ? null : Number(v));
    const sid = Core.nextId('smp');
    const cas = String(data.cassette).toUpperCase();
    db().samples[sid] = { id: sid, case_id: id, cassette: cas, loc: fs.loc, liters: num(data.liters), rh: num(data.rh), temp: num(data.temp), photo: fs.photo || null, at: Core.Clock.now() };
    ui.field[id] = { loc: null, cassette: '', photo: null };
    ['fs-cas-', 'fs-rh-', 'fs-t-'].forEach(p => { const x = document.getElementById(p + id); if (x) { x.value = ''; } });
    emitOrQueue('sample.collected', id, { sample_id: sid, cassette: cas });
    Core.touch();
  };
  A['fs-dispatch'] = async el => {
    const id = el.dataset.id;
    const samples = Object.values(db().samples).filter(s => s.case_id === id);
    const missing = protocol(samples).filter(([, ok]) => !ok).map(([k]) => t('field.p.' + k));
    if (missing.length) {
      const ok = await UI.dialog({ title: t('field.incomplete'), body: `<p>${esc(t('field.incompleteBody'))}</p><ul>${missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`, confirmLabel: t('field.dispatchAnyway') });
      if (!ok) return;
    }
    emitOrQueue('samples.dispatched', id, { samples: samples.length, manifest: 'manifest/' + id + '.json' });
    UI.toast(t('field.dispatchedToast'), Core.prefs.offline ? t('field.queuedShort') : 'samples.dispatched');
  };

  A['studio-tab'] = el => {
    const st = ui.studio[el.dataset.id]; st.tab = el.dataset.tab;
    if (st.tab !== 'pdf') st.lang = st.tab;
    App.render();
  };
  I['studio-edit'] = el => {
    const rep = db().reports[el.dataset.id];
    rep.draft[el.dataset.lang][el.dataset.sec] = clean(el.dataset.id, el.innerHTML);
    Core.save();
  };
  A['studio-restore'] = el => {
    const rep = db().reports[el.dataset.id]; const lang = ui.studio[el.dataset.id].lang;
    rep.draft[lang][el.dataset.sec] = rep.original[lang][el.dataset.sec]; Core.touch();
  };
  A['alert-ask'] = el => {
    const caseId = App.path().split('/').pop();
    const rep = db().reports[caseId]; const a = rep && rep.alerts.find(x => x.id === el.dataset.id);
    if (!a) return;
    a.status = 'asking';
    Core.log(caseId, 'reports', 'log.rep.ask', {}, 'running', 'ask_technician');
    const g = Core.gen;
    setTimeout(() => {
      if (g !== Core.gen) return;
      a.status = 'resolved'; a.answer = t('alert.tech.' + a.key.split('.')[1]);
      const l = (db().agentlog[caseId] || []).filter(x => x.key === 'log.rep.ask').pop(); if (l) l.status = 'done';
      Core.touch();
    }, 3500);
  };
  A['alert-ignore'] = async el => {
    const caseId = App.path().split('/').pop();
    const rep = db().reports[caseId]; const a = rep && rep.alerts.find(x => x.id === el.dataset.id);
    if (!a) return;
    const reason = await UI.dialog({ title: t('alert.ignoreTitle'), body: `<p>${esc(t(a.key))}</p>`, input: { label: t('alert.ignoreReason'), multiline: true, required: true }, confirmLabel: t('alert.ignore') });
    if (!reason) return;
    a.status = 'ignored'; a.reason = reason; Core.touch();
  };
  F['studio-chg'] = (f, data) => {
    const id = f.dataset.id; const rep = db().reports[id]; const lang = ui.studio[id].lang;
    const text = String(data.text || '').trim(); if (!text) return;
    f.querySelector('textarea').value = '';
    const r = { id: Core.nextId('chg'), text, status: 'thinking', lang };
    rep.requests = rep.requests || []; rep.requests.push(r); Core.touch();
    setTimeout(() => {
      if (/(court|bref|short|corto|breve|simpl)/i.test(text)) {
        const first = rep.draft[lang].summary.split(/(?<=\.)\s/)[0];
        Object.assign(r, { section: 'summary', mode: 'replace', add: first });
      } else if (/(humid|\bhr\b|\brh\b|humedad)/i.test(text)) {
        Object.assign(r, { section: 'recos', mode: 'append', add: esc(tl(lang, 'draft.addHumidity')) });
      } else {
        Object.assign(r, { section: 'recos', mode: 'append', add: esc(tl(lang, 'draft.addNote', { text })) });
      }
      r.status = 'proposed'; Core.touch();
    }, 900);
  };
  A['chg-accept'] = el => {
    const rep = db().reports[el.dataset.id]; const r = rep.requests.find(x => x.id === el.dataset.r);
    rep.draft[r.lang][r.section] = r.mode === 'replace' ? r.add : rep.draft[r.lang][r.section] + ' ' + r.add;
    r.status = 'accepted'; Core.touch();
  };
  A['chg-reject'] = el => { const rep = db().reports[el.dataset.id]; rep.requests.find(x => x.id === el.dataset.r).status = 'rejected'; Core.touch(); };
  A['studio-sign'] = async el => {
    const id = el.dataset.id; const p = meP(); const lang = ui.studio[id].lang; const rep = db().reports[id];
    const name = await UI.dialog({ title: t('studio.signTitle'),
      body: `<p>${esc(t('studio.signBody', { lang: t('langName.' + lang), v: rep.version }))}</p><p class="support">${esc(t('studio.signAs', { name: p.signer }))}</p>`,
      input: { label: t('studio.signName'), required: true }, confirmLabel: t('studio.sign'),
      validate: v => v.toLowerCase() === p.signer.toLowerCase() ? null : t('studio.wrongName', { name: p.signer }) });
    if (!name) return;
    await Agents.sign(id, lang, p.signer);
    UI.toast(t('studio.signedToast'), 'report.signed');
  };
  A['studio-correct'] = el => {
    const id = el.dataset.id; const rep = db().reports[id];
    rep.version += 1;
    rep.draft[rep.signed.lang] = JSON.parse(JSON.stringify(rep.signed.sections));
    rep.original = JSON.parse(JSON.stringify(rep.original));
    rep.alerts = []; rep.requests = [];
    ui.studio[id] = { tab: rep.signed.lang, lang: rep.signed.lang };
    Core.touch();
  };
  F['pro-profile'] = (f, data) => {
    const p = meP();
    p.signer = data.signer.trim(); p.net = Number(data.net); p.insurance = data.insurance;
    p.zones = FSAS.filter(z => data['z-' + z] === 'on');
    Core.touch(); UI.toast(t('prof.saved'));
  };
  A.copy = el => {
    const txt = document.getElementById(el.dataset.id).textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => UI.toast(t('widget.copied')), () => UI.toast(t('widget.copyFail')));
  };
  // Los números del laboratorio llevan a su línea del certificado.
  document.addEventListener('click', e => {
    const n = e.target.closest('.num[data-ref]');
    if (!n || !App.path().startsWith('/pro/rapports/')) return;
    const id = App.path().split('/').pop();
    const row = document.getElementById('line-' + id + '-' + n.dataset.ref);
    if (row) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); row.classList.add('risk'); setTimeout(() => row.classList.remove('risk'), 1600); }
  });

  App.route('/pro', 'pro', () => ({ redirect: '#/pro/dossiers' }));
  App.route('/pro/dossiers', 'pro', inbox);
  App.route('/pro/agenda', 'pro', agenda);
  App.route('/pro/terrain/:id', 'pro', field);
  App.route('/pro/rapports', 'pro', reportsList);
  App.route('/pro/rapports/:id', 'pro', studio);
  App.route('/pro/paiements', 'pro', payouts);
  App.route('/pro/ponctualite', 'pro', punctuality);
  App.route('/pro/profil', 'pro', profile);
  App.route('/pro/widget', 'pro', widget);
})();
