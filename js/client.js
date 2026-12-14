/* Moisissure.com — pantallas del cliente.
   Flujo 1: inicio → chat (≤ 8 preguntas) → fotos → recomendación → contacto → ofertas → depósito.
   El cliente solo ve sus propios dossiers (como la RLS en producción). */
(function () {
  'use strict';
  const { esc, btn, icon, money, when } = UI;
  const db = () => Core.db;
  const ME = { kind: 'client', id: 'client-demo' };
  const H = Core.H;
  const AREAS = { H1X: 'Rosemont', H1Y: 'Rosemont', H2G: 'Rosemont', H2S: 'Petite-Patrie', H7N: 'Laval', H4A: 'Notre-Dame-de-Grâce', H9R: 'Pointe-Claire' };

  const QUESTIONS = [
    { k: 'objective', opts: ['smell', 'water', 'stains', 'purchase', 'tal', 'insurance', 'after_works'] },
    { k: 'type', opts: ['condo', 'house', 'plex', 'apartment'] },
    { k: 'year', opts: ['pre1950', '1950_1979', '1980_1999', '2000'] },
    { k: 'water', opts: ['recent', 'old', 'none'] },
    { k: 'visible', opts: ['none', 'small', 'large'] },
    { k: 'odor', opts: ['yes', 'no'] },
    { k: 'space', opts: ['basement', 'living', 'bedroom', 'kitchen', 'bathroom', 'attic'] },
    { k: 'fsa', input: true }
  ];

  // Estado de pantalla (no va al núcleo de eventos).
  const ui = { sel: {}, detail: false, paying: {}, payErr: {}, audio: null, refused: {}, typing: {}, ext: null, fsaErr: false };

  const own = c => c && c.owner === ME.id;
  const prop = c => db().properties[c.property_id] || {};
  const areaOf = c => { const p = prop(c); return (p.area || '') + (p.fsa ? ' (' + p.fsa + ')' : ''); };
  const offerOf = c => c && db().offers[c.offer];
  const provName = id => (db().providers[id] || {}).name || '—';
  const head = (label, title, extra) => `<div class="case-head"><p class="label">${esc(label)}</p><h1>${esc(title)}</h1>${extra || ''}</div>`;

  function guard(id) {
    const c = db().cases[id];
    if (!c) return { html: `<div class="c-narrow">${UI.errorState('err.noCase', { label: 'nav.cases', href: '#/compte' })}</div>` };
    if (!own(c)) return { html: `<div class="c-narrow">${UI.errorState('err.notYours', { label: 'nav.cases', href: '#/compte' })}</div>` };
    return null;
  }

  // ---------- Inicio ----------
  function home() {
    const steps = ['s1', 's2', 's3'].map((k, i) => `<div class="card"><span class="n">0${i + 1}</span><h3>${esc(t('home.' + k + '.t'))}</h3><p class="support">${esc(t('home.' + k + '.d'))}</p></div>`).join('');
    return {
      title: t('home.title'),
      html: `<div class="stack-lg">
        <section class="hero">
          <div class="copy">
            <p class="label">${esc(t('home.kicker'))}</p>
            <h1 class="display">${esc(t('home.title'))}</h1>
            <p class="intro">${esc(t('home.intro'))}</p>
            <div class="row">${btn(t('home.cta'), { kind: 'primary', href: '#/diagnostic', icon: 'arrow' })}
              ${btn(t('home.secondary'), { href: '#/rapport-externe' })}</div>
            <p class="support">${esc(t('home.reassure'))}</p>
          </div>
          <img src="img/hero.jpg" alt="${esc(t('home.imgAlt'))}" width="698" height="772">
        </section>
        <section class="steps3" aria-label="${esc(t('home.stepsLabel'))}">${steps}</section>
        <section class="grid-2">
          <div class="card dark"><h3>${esc(t('home.promise.t'))}</h3><p>${esc(t('home.promise.d'))}</p></div>
          <div class="card"><h3>${esc(t('home.ai.t'))}</h3><p class="support">${esc(t('home.ai.d'))}</p></div>
        </section>
      </div>`
    };
  }

  // ---------- Diagnóstico ----------
  function freshDiag() { return { answers: {}, photos: [], consent: false, train: false, case: null }; }
  function diag() { if (!Core.prefs.diag) Core.prefs.diag = freshDiag(); return Core.prefs.diag; }
  const saveDiag = () => Core.setPref('diag', diag());

  function aiHead() {
    return `<div class="ai-head"><h1>${esc(t('diag.title'))}</h1><span class="ai-tag">${esc(t('common.ai'))}</span>
      ${btn(t('diag.human'), { small: true, act: 'human', icon: 'user', cls: 'human' })}</div>`;
  }

  function estimate(fsa, urgent) {
    const ps = Object.values(db().providers).filter(p => p.verified);
    const inZone = ps.filter(p => p.zones.includes(fsa));
    const totals = (inZone.length ? inZone : ps).map(p => Agents.quote(p.net, urgent).total);
    return { min: Math.min(...totals), max: Math.max(...totals) };
  }

  function recoCard(c, tr) {
    const r = tr.result || { route: c.route, why: 'hidden', pkg: c.pkg, urgent: c.urgent };
    const route = c.route;
    if (route !== 'test') {
      return `<div class="card alert reco">
        <p class="label">${esc(t('reco.label'))}</p>
        <h2>${esc(t('reco.' + route + '.title'))}</h2>
        <p>${esc(t('reco.why.' + r.why))}</p>
        <p>${esc(t('reco.' + route + '.next'))}</p>
        <p class="support">${esc(t('reco.closedNoTest'))}</p>
        <p class="support">${esc(t('reco.ai'))}</p>
      </div>
      <div class="row">${btn(t('diag.restart'), { act: 'diag-restart' })}${btn(t('common.home'), { kind: 'link', href: '#/' })}</div>`;
    }
    const est = estimate(prop(c).fsa, c.urgent);
    return `<div class="card alert reco">
      <p class="label">${esc(t('reco.label'))}</p>
      <h2>${esc(t('reco.test.title'))}</h2>
      <p>${esc(t('reco.why.' + r.why))}</p>
      <dl class="kv">
        <dt>${esc(t('reco.pkg'))}</dt><dd>${esc(t('pkg.' + c.pkg))}</dd>
        <dt>${esc(t('reco.estimate'))}</dt><dd>${esc(t('reco.range', { min: money(est.min), max: money(est.max) }))}</dd>
        ${c.urgent ? `<dt>${esc(t('reco.priority'))}</dt><dd>${esc(t('reco.priorityNote', { amount: money(Agents.PRICING.supplement) }))}</dd>` : ''}
      </dl>
      <p class="support">${esc(t('reco.ai'))}</p>
    </div>`;
  }

  function contactForm(c) {
    const ct = db().contacts[ME.id] || {};
    return `<form class="card stack" data-form="diag-contact" data-id="${esc(c.id)}">
      <h3>${esc(t('contact.title'))}</h3>
      <p class="support">${esc(t('contact.why'))}</p>
      <label class="field"><span>${esc(t('contact.email'))}</span>
        <input id="ct-email" name="email" type="email" required autocomplete="email" placeholder="nom@exemple.test" value="${esc(ct.email || '')}"></label>
      <label class="field"><span>${esc(t('contact.tel'))}</span>
        <input id="ct-tel" name="tel" type="tel" required autocomplete="tel" placeholder="514 555-0123" value="${esc(ct.tel || '')}"></label>
      <label class="check"><input id="ct-ok" type="checkbox" name="ok" required> <span>${esc(t('contact.consent'))}</span></label>
      ${btn(t('contact.demo'), { kind: 'link', act: 'contact-demo' })}
      <div class="decision-bar"><button class="btn primary" type="submit">${esc(t('contact.submit'))}</button></div>
    </form>`;
  }

  function diagnostic() {
    const d = diag();
    const msgs = [{ from: 'bot', text: t('diag.hello') }];
    let i = 0;
    for (; i < QUESTIONS.length; i++) {
      const q = QUESTIONS[i];
      if (d.answers[q.k] === undefined) break;
      msgs.push({ from: 'bot', text: t('q.' + q.k) });
      msgs.push({ from: 'me', text: q.input ? d.answers[q.k] : t('q.' + q.k + '.' + d.answers[q.k]) });
    }
    let tail = '';
    let typing = false;
    let decision = false;
    const c = d.case && db().cases[d.case];
    if (i < QUESTIONS.length) {
      const q = QUESTIONS[i];
      if (ui.typing.diag) typing = true;
      else {
        msgs.push({ from: 'bot', text: t('q.' + q.k) });
        tail = q.input
          ? `<form class="composer" data-form="diag-fsa" novalidate>
              <label class="sr-only" for="fsa">${esc(t('diag.fsaLabel'))}</label>
              <input id="fsa" name="fsa" type="text" maxlength="3" autocomplete="postal-code" placeholder="H2G" aria-describedby="fsa-hint" ${ui.fsaErr ? 'aria-invalid="true"' : ''}>
              <button class="btn primary" type="submit">${icon('send')}${esc(t('diag.send'))}</button></form>
            <p class="hint" id="fsa-hint">${esc(ui.fsaErr ? t('diag.fsaError') : t('diag.fsaHint'))}</p>`
          : `<div class="quick" role="group" aria-label="${esc(t('q.' + q.k))}">${q.opts.map(o =>
              btn(t('q.' + q.k + '.' + o), { small: true, act: 'diag-answer', attrs: { 'data-k': q.k, 'data-v': o } })).join('')}</div>`;
      }
      tail += `<div class="row between"><p class="support">${esc(t('diag.step', { n: i + 1, total: QUESTIONS.length }))}</p>
        ${i > 0 ? btn(t('diag.back'), { kind: 'link', act: 'diag-back', icon: 'back' }) : ''}</div>`;
    } else if (!c) {
      msgs.push({ from: 'bot', text: t('diag.photos') });
      const ready = d.photos.length >= 1 && d.consent;
      tail = `<div class="card stack">
        ${UI.photoUploader(d.photos, { fileAct: 'diag-photo', demoAct: 'diag-photo-demo', removeAct: 'diag-photo-remove' })}
        <label class="check"><input id="cs-photos" type="checkbox" data-input="diag-consent" ${d.consent ? 'checked' : ''}> <span>${esc(t('diag.consentPhotos'))}</span></label>
        <label class="check"><input id="cs-train" type="checkbox" data-input="diag-train" ${d.train ? 'checked' : ''}> <span>${esc(t('diag.consentTrain'))}</span></label>
        <div class="row">${btn(t('diag.analyze'), { kind: 'primary', act: 'diag-analyze', disabled: !ready })}
          ${btn(t('diag.back'), { kind: 'link', act: 'diag-back', icon: 'back' })}</div>
        ${ready ? '' : `<p class="hint">${esc(t('diag.needPhoto'))}</p>`}
      </div>`;
    } else {
      msgs.push({ from: 'me', text: t('diag.photosSent', { n: d.photos.length }) });
      const tr = db().triage[c.id] || {};
      if (!c.route) {
        typing = true;
        tail = `<div class="card stack"><p class="label">${esc(t('agent.triage'))}</p>${UI.agentLog(db().agentlog[c.id])}</div>`;
      } else {
        tail = `<div class="stack">${recoCard(c, tr)}${c.route === 'test' ? contactForm(c) : ''}</div>`;
        decision = c.route === 'test';
      }
    }
    return {
      title: t('diag.title'), decision,
      html: `<div class="c-narrow stack">${aiHead()}
        <div class="chat-box stack">${UI.chat(msgs, typing)}${tail}</div></div>`,
      after(isNav) { if (!isNav) { const last = document.querySelector('.chat-box > :last-child'); if (last) last.scrollIntoView({ block: 'nearest' }); } }
    };
  }

  // ---------- Ofertas ----------
  function offers({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    if (c.route && c.route !== 'test') return { redirect: '#/dossier/' + id };
    const done = !['opened', 'triaged', 'offered'].includes(c.state);
    const list = Object.values(db().offers).filter(o => o.case_id === id && o.priced);
    const pending = (c.requested || []).filter(p => !list.some(o => o.provider === p));
    const reco = list.slice().sort((a, b) => (db().providers[b.provider].ontime || 0) - (db().providers[a.provider].ontime || 0) || a.total - b.total)[0];
    if (!ui.sel[id] && c.offer && list.some(o => o.id === c.offer)) ui.sel[id] = c.offer;
    const sel = list.find(o => o.id === ui.sel[id]);
    const late = !list.length && c.requested_at && Core.Clock.now() > c.requested_at + 2 * H;
    let body;
    if (late) body = UI.errorState('offers.late');
    else if (!list.length && !pending.length) body = `<div class="offers">${UI.skeleton(3, 320)}</div><p class="support">${esc(t('offers.searching'))}</p>`;
    else body = `<div class="offers">${list.map(o => UI.offerCard(o, { recommended: reco && o.id === reco.id, selected: sel && o.id === sel.id, detail: ui.detail })).join('')}
      ${pending.map(UI.offerPending).join('')}</div>`;
    const recoP = reco && db().providers[reco.provider];
    const aside = `<div class="card stack">
      <div class="ai-head"><strong>${esc(t('diag.title'))}</strong><span class="ai-tag">${esc(t('common.ai'))}</span></div>
      ${UI.chat([
        ...((c.requested || []).length ? [{ from: 'bot', text: t('offers.aiIntro', { n: c.requested.length }) }] : [{ from: 'bot', text: t('offers.searching') }]),
        ...(recoP ? [{ from: 'bot', text: t('offers.aiReco', { name: recoP.name, p: recoP.ontime }) }] : []),
        ...(c.urgent ? [{ from: 'bot', text: t('offers.aiPriority', { amount: money(Agents.PRICING.supplement) }) }] : [])
      ])}
      ${btn(t('diag.human'), { small: true, act: 'human', icon: 'user' })}
    </div>`;
    return {
      title: t('offers.title'), decision: !done,
      html: `<div class="stack-lg">
        ${head(id + ' · ' + areaOf(c), t('offers.title'), `<p class="label">${esc(t('offers.demoLabel'))}</p>`)}
        ${done ? `<div class="card stack"><p>${esc(t('offers.already', { name: provName(c.provider) }))}</p>${btn(t('offers.toTracking'), { kind: 'primary', href: '#/dossier/' + id })}</div>` : ''}
        <div class="case-grid">${aside}
          <div class="stack">${body}
            ${list.length ? btn(ui.detail ? t('offers.detailHide') : t('offers.detailShow'), { kind: 'link', act: 'offer-detail' }) : ''}
          </div></div>
        ${done ? '' : `<div class="decision-bar">${btn(sel ? t('offers.continue', { name: provName(sel.provider) }) : t('offers.pickFirst'), { kind: 'primary', act: 'offer-continue', disabled: !sel, attrs: { 'data-id': id } })}</div>`}
      </div>`
    };
  }

  // ---------- Pago (simulado: no hay campos de tarjeta) ----------
  function payment({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    const o = offerOf(c);
    if (!o) return { redirect: '#/dossier/' + id + '/offres' };
    if (c.state !== 'offered' && c.state !== 'triaged') {
      return { html: `<div class="c-narrow stack">${head(id, t('pay.title'))}<div class="card stack"><p>${esc(t('pay.already'))}</p>${btn(t('offers.toTracking'), { kind: 'primary', href: '#/dossier/' + id })}</div></div>` };
    }
    const dep = Agents.PRICING.deposit;
    return {
      title: t('pay.title'), decision: true,
      html: `<div class="c-narrow stack-lg">
        ${head(id + ' · ' + areaOf(c), t('pay.title'))}
        <div class="card stack">
          <h3>${esc(t('pay.summary'))}</h3>
          <dl class="kv">
            <dt>${esc(t('pay.provider'))}</dt><dd>${esc(provName(o.provider))}</dd>
            <dt>${esc(t('pay.visit'))}</dt><dd>${esc(when(o.visit_at))}</dd>
            <dt>${esc(t('offers.report'))}</dt><dd>${esc(when(o.report_by))}</dd>
            ${o.supp ? `<dt>${esc(t('pay.supp'))}</dt><dd>${money(o.supp)}</dd>` : ''}
            <dt>${esc(t('pay.total'))}</dt><dd>${money(o.total)}</dd>
          </dl>
          ${o.supp ? `<p class="support">${esc(t('pay.suppNote'))}</p>` : ''}
        </div>
        <div class="card pay-box">
          <div><p class="label">${esc(t('pay.depositNow'))}</p><p class="big-price">${money(dep)}</p>
            <p class="support">${esc(t('pay.balance', { amount: money(o.total - dep) }))}</p></div>
          <div class="stripe"><strong>${esc(t('pay.stripeTitle'))}</strong><p class="support">${esc(t('pay.stripeNote'))}</p></div>
          ${ui.payErr[id] ? UI.errorState('pay.fail') : ''}
          <div class="decision-bar">${btn(t('pay.cta', { amount: money(dep) }), { kind: 'primary', act: 'pay', loading: ui.paying[id], attrs: { 'data-id': id } })}</div>
          ${btn(t('pay.simFail'), { kind: 'link', act: 'pay-fail', attrs: { 'data-id': id } })}
        </div>
      </div>`
    };
  }

  // ---------- Seguimiento ----------
  function nextCard(c) {
    const o = offerOf(c);
    const id = c.id;
    const cancelLink = ['paid', 'booked'].includes(c.state) ? btn(t('cancel.link'), { kind: 'link', href: '#/dossier/' + id + '/annuler' }) : '';
    const by = c.confirmed_by ? t('actor.' + c.confirmed_by.kind) : '';
    switch (c.state) {
      case 'opened': case 'triaged':
        return `<p>${esc(t('track.searching'))}</p>${btn(t('offers.title'), { href: '#/dossier/' + id + '/offres' })}`;
      case 'offered':
        return `<p>${esc(t('track.offersReady'))}</p>${btn(t('track.seeOffers'), { kind: 'primary', href: '#/dossier/' + id + '/offres' })}`;
      case 'paid':
        return `${c.released && c.released.length ? `<p class="support">${esc(t('track.reassigned', { name: provName(c.provider) }))}</p>` : ''}
          <p>${esc(t('track.waitConfirm', { name: provName(c.provider) }))}</p>
          ${o ? `<p class="support">${esc(t('track.proposed', { when: when(o.visit_at) }))}</p>` : ''}${cancelLink}`;
      case 'booked':
        return `<p><strong>${esc(t('track.visit', { when: when(c.visit_at || (o && o.visit_at)) }))}</strong></p>
          <p class="support">${esc(t('track.confirmedBy', { who: by }))}</p>
          <ul class="support">${['p1', 'p2', 'p3'].map(k => `<li>${esc(t('track.prep.' + k))}</li>`).join('')}</ul>${cancelLink}`;
      case 'sampled': case 'at_lab': case 'results_in': case 'signed': {
        const s = Core.sla(c);
        return `<p>${esc(t('track.lab.' + c.state))}</p>
          ${s ? `<p><strong>${esc(t('track.promise', { when: when(s.due) }))}</strong></p>` : ''}
          <p class="support">${esc(t('track.promiseNote'))}</p>`;
      }
      case 'delivered': case 'planned':
        return `<p>${esc(t('track.ready'))}</p><div class="row">${btn(t('track.seeReport'), { kind: 'primary', href: '#/dossier/' + id + '/rapport' })}
          ${c.state === 'planned' ? btn(t('track.seePlan'), { href: '#/dossier/' + id + '/plan' }) : ''}</div>`;
      case 'cancelled': {
        const ex = Object.values(db().exceptions).find(e => e.case_id === id && e.kind === 'cancel_refund');
        return `<p>${esc(t('track.cancelled'))}</p><p class="support">${esc(t(ex && ex.status === 'rejected' ? 'track.refundRejected' : 'track.refundReview'))}</p>`;
      }
      case 'no_test': case 'closed':
        return `<p>${esc(t('track.closed.' + (c.close_reason || 'no_test')))}</p>
          ${c.delivered_at ? btn(t('track.seeReport'), { href: '#/dossier/' + id + '/rapport' }) : ''}
          ${c.child ? `<p>${esc(t('track.child'))} <a href="#/dossier/${esc(c.child)}">${esc(c.child)}</a></p>` : ''}`;
      default: return '';
    }
  }
  function tracking({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    const o = offerOf(c);
    const p = prop(c);
    const refunds = (c.refunds || []).map(r => `<li>${esc(t('track.refund.' + r.kind, { amount: money(r.amount) }))} · ${esc(when(r.at))}</li>`).join('');
    const notes = db().notes.filter(n => n.case_id === id && n.to === 'client').slice(-6).reverse();
    return {
      title: id,
      html: `<div class="stack-lg">
        ${head(areaOf(c), t('track.title', { id }), `<div class="row">${UI.statusChip(c)}${UI.slaChip(c)}</div>`)}
        <div class="case-grid">
          <section class="card" aria-labelledby="tl-h"><h2 class="sr-only" id="tl-h">${esc(t('track.timeline'))}</h2>${UI.timeline(c, 'client')}</section>
          <div class="stack">
            <section class="card stack"><p class="label">${esc(t('track.now'))}</p>${nextCard(c)}</section>
            ${refunds ? `<section class="card stack"><h3>${esc(t('track.refunds'))}</h3><ul>${refunds}</ul></section>` : ''}
            <section class="card stack"><h3>${esc(t('track.details'))}</h3>
              <dl class="kv">
                <dt>${esc(t('track.property'))}</dt><dd>${esc(t('q.type.' + (p.type || 'house')))} · ${esc(typeof p.year === 'number' ? p.year : t('q.year.' + (p.year || '2000')))}</dd>
                <dt>${esc(t('track.space'))}</dt><dd>${esc(t('loc.' + (p.space || 'basement')))}</dd>
                <dt>${esc(t('pay.provider'))}</dt><dd>${esc(c.provider ? provName(c.provider) : '—')}</dd>
                ${o ? `<dt>${esc(t('pay.total'))}</dt><dd>${money(o.total)}</dd>` : ''}
                ${c.deposit ? `<dt>${esc(t('track.deposit'))}</dt><dd>${money(c.deposit)}</dd>` : ''}
                ${c.parent ? `<dt>${esc(t('track.parent'))}</dt><dd><a href="#/dossier/${esc(c.parent)}">${esc(c.parent)}</a></dd>` : ''}
              </dl></section>
            <section class="card stack"><h3>${esc(t('track.messages'))}</h3>
              ${notes.length ? `<ul class="stack">${notes.map(n => `<li><span class="support">${esc(t('ch.' + n.channel))} · ${esc(UI.whenShort(n.at))}</span><br>${esc(t(n.key, n.vars))}</li>`).join('')}</ul>` : `<p class="support">${esc(t('track.noMessages'))}</p>`}
            </section>
          </div>
        </div></div>`
    };
  }

  // ---------- Cancelación (decisión del 14 dic.) ----------
  function cancel({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    if (!['paid', 'booked'].includes(c.state)) {
      return { html: `<div class="c-narrow stack">${head(id, t('cancel.title'))}<div class="card stack"><p>${esc(t('cancel.notAllowed'))}</p>${btn(t('offers.toTracking'), { href: '#/dossier/' + id })}</div></div>` };
    }
    const reasons = ['changed', 'resolved', 'date', 'other'];
    return {
      title: t('cancel.title'), decision: true,
      html: `<div class="c-narrow stack-lg">
        ${head(id + ' · ' + areaOf(c), t('cancel.title'))}
        <div class="card stack">
          <p>${esc(t('cancel.what'))}</p>
          <ol class="support"><li>${esc(t('cancel.step1'))}</li><li>${esc(t('cancel.step2'))}</li><li>${esc(t('cancel.step3'))}</li></ol>
          <p class="trans-note">${esc(t('cancel.policyPending'))}</p>
        </div>
        <form class="card stack" data-form="cancel" data-id="${esc(id)}">
          <label class="field"><span>${esc(t('cancel.reason'))}</span>
            <select id="cancel-reason" name="reason">${reasons.map(r => `<option value="${r}">${esc(t('cancel.r.' + r))}</option>`).join('')}</select></label>
          <label class="check"><input id="cancel-ok" type="checkbox" name="ok" required> <span>${esc(t('cancel.confirm'))}</span></label>
          <div class="decision-bar row"><button class="btn primary" type="submit">${esc(t('cancel.cta'))}</button>
            ${btn(t('cancel.keep'), { kind: 'link', href: '#/dossier/' + id })}</div>
        </form></div>`
    };
  }

  // ---------- Informe ----------
  function plainSummary(c) {
    const a = Agents.analyze(c.id);
    if (!a) return '';
    const w = a.worst;
    let s = w ? t('plain.elevated', { loc: t('loc.' + w.inside.loc), genus: w.genus, ratio: w.ratio ? Math.round(w.ratio) : '—' }) : t('plain.normal');
    if (a.genus.some(g => g.indicator && g.elevated)) s += ' ' + t('plain.indicator');
    return s + ' ' + t('plain.next');
  }
  function report({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    const rep = db().reports[id];
    if (!c.delivered_at || !rep || !rep.signed) {
      return { html: `<div class="c-narrow stack">${head(id, t('report.title'))}${UI.empty('report.notYet', { label: 'offers.toTracking', href: '#/dossier/' + id })}</div>` };
    }
    const lang = Core.prefs.lang;
    const s = rep.signed;
    let doc;
    if (lang === 'es' && s.lang !== 'es') {
      const es = Agents.spanish(id);
      const note = esc(tl('es', 'doc.transNote', { lang: tl('es', 'langName.' + s.lang), hash: s.hash.slice(0, 12), v: s.version }));
      doc = UI.reportDoc(id, es.sections, { lang: 'es', version: s.version, template: rep.template, signed: s, note, edited: es.edited, from: s.lang, signedSections: s.sections });
    } else {
      const note = s.lang !== lang ? esc(t('report.signedIn', { lang: t('langName.' + s.lang) })) : '';
      doc = UI.reportDoc(id, s.sections, { lang: s.lang, version: s.version, template: rep.template, signed: s, note });
    }
    const summary = plainSummary(c);
    const qa = rep.qa || [];
    const msgs = [{ from: 'bot', text: t('qa.hello') }].concat(qa);
    if (ui.refused[id]) msgs.push({ from: 'me', text: ui.refused[id] }, { from: 'note', text: t('qa.notStored') }, { from: 'bot', text: t('qa.medical') });
    return {
      title: t('report.title'), decision: c.state === 'planned',
      html: `<div class="stack-lg">
        ${head(id + ' · ' + areaOf(c), t('report.title'), `<div class="row">${UI.statusChip(c)}${UI.slaChip(c)}</div>`)}
        <div class="case-grid">
          <div class="stack">
            <section class="card stack"><div class="ai-head"><h3>${esc(t('report.plain'))}</h3><span class="ai-tag">${esc(t('common.ai'))}</span></div>
              ${UI.audioExplainer(id, summary, ui.audio === id)}</section>
            <section class="card stack"><h3>${esc(t('report.results'))}</h3><p class="support">${esc(t('report.resultsHow'))}</p>${UI.resultBars(Agents.analyze(id))}</section>
            <section class="card stack" aria-labelledby="qa-h"><h3 id="qa-h">${esc(t('report.ask'))}</h3>
              ${UI.chat(msgs, ui.typing[id])}
              <form class="composer" data-form="qa" data-id="${esc(id)}">
                <label class="sr-only" for="qa-in">${esc(t('report.askLabel'))}</label>
                <input id="qa-in" name="q" type="text" autocomplete="off" placeholder="${esc(t('report.askPh'))}" required>
                <button class="btn" type="submit" aria-label="${esc(t('diag.send'))}">${icon('send')}</button></form>
              <p class="hint">${esc(t('qa.privacy'))}</p></section>
          </div>
          <div class="stack">
            <div class="row between"><h2>${esc(t('report.signed'))}</h2>${btn(t('report.download'), { small: true, act: 'print', icon: 'file' })}</div>
            ${doc}
          </div>
        </div>
        ${c.state === 'planned' || c.planned_at ? `<div class="decision-bar">${btn(t('track.seePlan'), { kind: 'primary', href: '#/dossier/' + id + '/plan' })}</div>` : ''}
      </div>`
    };
  }

  // ---------- Plan de acción ----------
  function plan({ id }) {
    const g = guard(id); if (g) return g;
    const c = db().cases[id];
    const pl = db().plans[id];
    if (!pl) return { html: `<div class="c-narrow stack">${head(id, t('plan.title'))}${UI.empty('plan.notYet', { label: 'offers.toTracking', href: '#/dossier/' + id })}</div>` };
    const evs = Core.caseEvents(id);
    const chosen = { diy: evs.some(e => e.type === 'product.ordered'), pro: evs.some(e => e.type === 'referral.sent'), retest: !!c.child };
    const closed = c.state === 'closed';
    const cards = pl.options.map(o => {
      const price = o.kind === 'pro' ? t('plan.range', { min: money(o.min), max: money(o.max) })
        : o.kind === 'diy' ? t('plan.perWeek', { amount: money(o.price) }) : money(o.price);
      const done = chosen[o.kind];
      return `<article class="card ${o.recommended ? 'recommended' : ''}">
        ${o.recommended ? `<span class="chip done reco-tag"><span class="dot"></span>${esc(t('offers.recommended'))}</span>` : ''}
        <h3>${esc(t('plan.' + o.kind + '.t'))}</h3>
        <p class="support">${esc(t('plan.' + o.kind + '.d'))}</p>
        <p class="big-price">${esc(price)}</p>
        <p class="support">${esc(t('plan.when', { when: UI.dateOnly(o.date) }))}</p>
        ${done ? `<p><strong>${icon('check')} ${esc(t('plan.done.' + o.kind))}</strong>${o.kind === 'retest' ? ` <a href="#/dossier/${esc(c.child)}">${esc(c.child)}</a>` : ''}</p>`
          : btn(t('plan.' + o.kind + '.cta'), { kind: o.recommended ? 'primary' : '', act: 'plan-pick', disabled: closed, attrs: { 'data-id': id, 'data-kind': o.kind } })}
      </article>`;
    }).join('');
    return {
      title: t('plan.title'),
      html: `<div class="stack-lg">
        ${head(id + ' · ' + areaOf(c), t('plan.title'), `<div class="row">${UI.statusChip(c)}</div>`)}
        <p class="intro">${esc(pl.elevated ? t('plan.introElevated', { loc: t('loc.' + pl.loc) }) : t('plan.introNormal'))}</p>
        <div class="plan-opts">${cards}</div>
        <p class="support">${esc(t('plan.disclaimer'))}</p>
        ${btn(t('track.seeReport'), { kind: 'link', href: '#/dossier/' + id + '/rapport' })}
      </div>`
    };
  }

  // ---------- Informe externo ("Comprendre mon rapport") ----------
  const EXT = {
    genus: [
      { genus: 'Penicillium/Aspergillus', inside: { n: 1650, loc: 'basement' }, outside: { n: 120 }, elevated: true },
      { genus: 'Cladosporium', inside: { n: 140, loc: 'basement' }, outside: { n: 380 }, elevated: false },
      { genus: 'Alternaria', inside: { n: 0, loc: 'basement' }, outside: { n: 27 }, elevated: false },
      { genus: 'Stachybotrys', inside: { n: 0, loc: 'basement' }, outside: { n: 0 }, elevated: false }
    ]
  };
  function external() {
    let body;
    if (!ui.ext) {
      body = `<div class="card stack">
        <label class="btn">${icon('upload')}${esc(t('ext.upload'))}<input class="sr-only" type="file" accept="application/pdf" data-file="ext-file"></label>
        ${btn(t('ext.sample'), { kind: 'link', act: 'ext-sample' })}
        <p class="hint">${esc(t('ext.privacy'))}</p></div>`;
    } else if (ui.ext === 'loading') {
      body = `<div class="card stack" aria-busy="true"><p>${esc(t('ext.reading'))}</p>${UI.skeleton(3, 48)}</div>`;
    } else {
      body = `<div class="card alert stack"><p class="label">${esc(t('ext.summaryLabel'))}</p>
          <p>${esc(t('plain.elevated', { loc: t('loc.basement'), genus: 'Penicillium/Aspergillus', ratio: 14 }))} ${esc(t('plain.next'))}</p>
          <p class="support">${esc(t('ext.disclaimer'))}</p></div>
        <div class="card stack"><h3>${esc(t('report.results'))}</h3>${UI.resultBars(EXT)}</div>
        <div class="decision-bar row">${btn(t('ext.cta'), { kind: 'primary', href: '#/diagnostic' })}${btn(t('ext.again'), { kind: 'link', act: 'ext-reset' })}</div>`;
    }
    return {
      title: t('ext.title'), decision: ui.ext && ui.ext !== 'loading',
      html: `<div class="c-narrow stack-lg"><div class="case-head"><p class="label">${esc(t('ext.kicker'))}</p><h1>${esc(t('ext.title'))}</h1><p class="intro">${esc(t('ext.intro'))}</p></div>${body}</div>`
    };
  }

  // ---------- Cuenta ----------
  function account() {
    const mine = Object.values(db().cases).filter(own).sort((a, b) => (b.opened_at || 0) - (a.opened_at || 0));
    const ct = db().contacts[ME.id] || {};
    const cards = mine.map(c => {
      const target = c.state === 'offered' || c.state === 'triaged' ? '/offres' : '';
      return `<a class="card stack" href="#/dossier/${esc(c.id)}${target}" style="text-decoration:none;color:inherit">
        <div class="row between"><strong>${esc(c.id)}</strong>${UI.statusChip(c)}</div>
        <p class="support">${esc(areaOf(c))} · ${esc(t('account.opened', { when: UI.dateOnly(c.opened_at) }))}</p>${UI.slaChip(c)}</a>`;
    }).join('');
    return {
      title: t('account.title'),
      html: `<div class="stack-lg">
        <div class="case-head"><p class="label">${esc(t('account.kicker'))}</p><h1>${esc(t('account.title'))}</h1></div>
        ${mine.length ? `<div class="offers">${cards}</div>` : UI.empty('account.empty', { label: 'home.cta', href: '#/diagnostic', kind: 'primary' })}
        <section class="card stack"><h3>${esc(t('account.contact'))}</h3>
          <dl class="kv"><dt>${esc(t('contact.email'))}</dt><dd>${esc(ct.email || '—')}</dd><dt>${esc(t('contact.tel'))}</dt><dd>${esc(ct.tel || '—')}</dd></dl>
          <p class="support">${esc(t('account.privacy'))}</p></section>
        ${mine.length ? btn(t('account.new'), { href: '#/diagnostic', icon: 'arrow' }) : ''}
      </div>`
    };
  }

  // ---------- Acciones ----------
  const A = App.actions, F = App.forms, FI = App.files, I = App.inputs;
  A['diag-answer'] = el => {
    const d = diag(); d.answers[el.dataset.k] = el.dataset.v; ui.typing.diag = true; saveDiag();
    setTimeout(() => { ui.typing.diag = false; App.render(); }, 450);
  };
  A['diag-back'] = () => {
    const d = diag();
    const answered = QUESTIONS.filter(q => d.answers[q.k] !== undefined);
    if (answered.length) delete d.answers[answered[answered.length - 1].k];
    ui.fsaErr = false; saveDiag();
  };
  A['diag-restart'] = () => { Core.setPref('diag', freshDiag()); };
  F['diag-fsa'] = (f, data) => {
    const v = String(data.fsa || '').trim().toUpperCase();
    if (!/^[A-Z]\d[A-Z]$/.test(v)) { ui.fsaErr = true; App.render(); document.getElementById('fsa').focus(); return; }
    ui.fsaErr = false;
    f.querySelector('input').value = '';
    const d = diag(); d.answers.fsa = v; saveDiag();
  };
  FI['diag-photo'] = async files => {
    const d = diag();
    for (const file of files.slice(0, 5 - d.photos.length)) {
      const src = await UI.shrink(file);
      if (src) d.photos.push({ id: Core.nextId('pho'), src });
    }
    saveDiag();
  };
  A['diag-photo-demo'] = () => { const d = diag(); if (d.photos.length < 5) d.photos.push({ id: Core.nextId('pho'), src: UI.demoPhoto(d.photos.length + 3) }); saveDiag(); };
  A['diag-photo-remove'] = el => { const d = diag(); d.photos = d.photos.filter(p => p.id !== el.dataset.id); saveDiag(); };
  I['diag-consent'] = el => { diag().consent = el.checked; saveDiag(); };
  I['diag-train'] = el => { diag().train = el.checked; saveDiag(); };
  A['diag-analyze'] = () => {
    const d = diag(); const a = d.answers;
    const id = Core.nextCaseId();
    const pid = 'prop-' + id;
    db().properties[pid] = { id: pid, owner: ME.id, type: a.type, year: a.year, fsa: a.fsa, area: AREAS[a.fsa] || a.fsa, space: a.space };
    db().triage[id] = { case_id: id, answers: Object.assign({}, a), photos: d.photos.map(p => ({ id: p.id, src: p.src })), step: 99 };
    db().consents[id] = { photos: true, ai_training: !!d.train, at: Core.Clock.now() };
    d.case = id; saveDiag();
    Core.publish('case.opened', id, { property_id: pid, kind: 'test', lang: Core.prefs.lang, owner: ME.id }, ME);
  };
  A['contact-demo'] = () => {
    const e = document.getElementById('ct-email'), p = document.getElementById('ct-tel');
    if (e) e.value = 'client@exemple.test'; if (p) p.value = '514 555-0123';
  };
  F['diag-contact'] = (f, data) => {
    db().contacts[ME.id] = { email: data.email.trim(), tel: data.tel.trim() };
    Core.touch();
    const id = f.dataset.id;
    Core.setPref('diag', freshDiag());
    App.go('#/dossier/' + id + '/offres');
  };
  A.human = () => UI.dialog({ title: t('human.title'), body: `<p>${esc(t('human.body'))}</p>`, confirm: false, cancelLabel: t('common.close') });

  A['pick-offer'] = el => { const o = db().offers[el.dataset.id]; if (o) { ui.sel[o.case_id] = o.id; App.render(); } };
  A['offer-detail'] = () => { ui.detail = !ui.detail; App.render(); };
  A['offer-continue'] = el => {
    const id = el.dataset.id; const o = db().offers[ui.sel[id]];
    if (!o) return;
    const c = db().cases[id];
    if (c.offer !== o.id) Core.publish('offer.accepted', id, { offer_id: o.id }, ME);
    App.go('#/dossier/' + id + '/paiement');
  };
  A.pay = el => {
    const id = el.dataset.id;
    ui.paying[id] = true; ui.payErr[id] = false; App.render();
    setTimeout(() => {
      ui.paying[id] = false;
      Core.publish('payment.captured', id, { amount: Agents.PRICING.deposit, method: 'card', test: true }, { kind: 'stripe', id: 'webhook' });
      App.go('#/dossier/' + id);
    }, 1100);
  };
  A['pay-fail'] = el => { ui.payErr[el.dataset.id] = true; App.render(); };
  F.cancel = (f, data) => {
    const id = f.dataset.id;
    Core.publish('booking.cancelled', id, { reason: data.reason }, ME);
    UI.toast(t('cancel.sent'));
    App.go('#/dossier/' + id);
  };

  // Voz: usa la síntesis del navegador si existe; si no, solo avanza la barra.
  let audioTimer = null;
  A.audio = el => {
    const id = el.dataset.id;
    const stop = () => { clearInterval(audioTimer); if (window.speechSynthesis) speechSynthesis.cancel(); ui.audio = null; App.render(); };
    if (ui.audio === id) return stop();
    const text = plainSummary(db().cases[id]);
    const total = Math.max(8000, text.length * 65); const start = Date.now();
    ui.audio = id; App.render();
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = { fr: 'fr-CA', en: 'en-CA', es: 'es-MX' }[Core.prefs.lang];
        u.rate = 0.95; u.onend = stop; speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) { /* sin voz: la barra avanza igual */ }
    }
    clearInterval(audioTimer);
    audioTimer = setInterval(() => {
      const bar = document.querySelector(`[data-audio-bar="${CSS.escape(id)}"]`);
      const k = Math.min(1, (Date.now() - start) / total);
      if (bar) bar.style.width = Math.round(k * 100) + '%';
      if (k >= 1) stop();
    }, 200);
  };
  A.print = () => window.print();

  // Preguntas sobre el informe: los mensajes con síntomas no se guardan.
  const MEDICAL = /(sympt|toux|tousse|mal de t[eê]te|asthm|allerg|malade|enceinte|b[ée]b[ée] .*malade|m[ée]decin|cough|headache|sick|pregnan|s[ií]ntoma|\btos\b|dolor de cabeza|asma|enferm|embaraz)/i;
  F.qa = (f, data) => {
    const id = f.dataset.id; const q = String(data.q || '').trim();
    if (!q) return;
    f.querySelector('input').value = '';
    if (MEDICAL.test(q)) { ui.refused[id] = q; App.render(); return; }
    ui.refused[id] = null;
    const rep = db().reports[id]; rep.qa = rep.qa || [];
    rep.qa.push({ from: 'me', text: q });
    ui.typing[id] = true; Core.touch();
    setTimeout(() => {
      ui.typing[id] = false;
      const key = /(ratio|compar|ext[ée]rieur|outside|outdoor|exterior|afuera)/i.test(q) ? 'qa.ratio'
        : /(stachy|noir|black|negr)/i.test(q) ? 'qa.stachy'
        : /(faire|next|do now|qu[ée] hago|hacer|plan)/i.test(q) ? 'qa.next' : 'qa.default';
      rep.qa.push({ from: 'bot', text: t(key) });
      Core.touch();
    }, 900);
  };

  A['plan-pick'] = async el => {
    const id = el.dataset.id; const kind = el.dataset.kind;
    const c = db().cases[id]; const pl = db().plans[id];
    const o = pl.options.find(x => x.kind === kind);
    const ok = await UI.dialog({ title: t('plan.' + kind + '.cta'), body: `<p>${esc(t('plan.' + kind + '.confirm'))}</p>`, confirmLabel: t('common.confirm') });
    if (!ok) return;
    if (kind === 'diy') Core.publish('product.ordered', id, { sku: 'dehumidifier-rental', price: o.price }, ME);
    else if (kind === 'pro') Core.publish('referral.sent', id, { partner: 'decontamination-demo', min: o.min, max: o.max }, ME);
    else {
      const nid = Core.nextCaseId();
      const parentTr = db().triage[id] || { answers: {} };
      db().triage[nid] = { case_id: nid, kind: 'retest', answers: Object.assign({}, parentTr.answers), photos: [], step: 99 };
      db().consents[nid] = Object.assign({}, db().consents[id] || { photos: true }, { at: Core.Clock.now() });
      Core.publish('case.opened', nid, { property_id: c.property_id, kind: 'retest', lang: Core.prefs.lang, owner: ME.id, parent_case_id: id }, ME);
      UI.toast(t('plan.retestOpened', { id: nid }));
      App.go('#/dossier/' + nid + '/offres');
    }
  };

  FI['ext-file'] = files => { if (files.length) A['ext-sample'](); };
  A['ext-sample'] = () => { ui.ext = 'loading'; App.render(); setTimeout(() => { ui.ext = 'done'; App.render(); }, 1400); };
  A['ext-reset'] = () => { ui.ext = null; App.render(); };

  App.route('/', 'client', home);
  App.route('/diagnostic', 'client', diagnostic);
  App.route('/dossier/:id/offres', 'client', offers);
  App.route('/dossier/:id/paiement', 'client', payment);
  App.route('/dossier/:id/annuler', 'client', cancel);
  App.route('/dossier/:id/rapport', 'client', report);
  App.route('/dossier/:id/plan', 'client', plan);
  App.route('/dossier/:id', 'client', tracking);
  App.route('/rapport-externe', 'client', external);
  App.route('/compte', 'client', account);
})();
