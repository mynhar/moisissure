/* Moisissure.com — componentes de interfaz (los 14 de la guía) y formatos de Quebec.
   Las pantallas solo ensamblan estas piezas. */
(function () {
  'use strict';
  const H = Core.H;
  const TZ = 'America/Toronto';
  const LOC = { fr: 'fr-CA', en: 'en-CA', es: 'es-MX' };
  const L = () => Core.prefs.lang;

  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Formatos: «ven. 14 h», «620 $» ----------
  function money(n, lang) {
    lang = lang || L();
    const v = String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : '\u202f');
    return lang === 'en' ? '$' + v : v + '\u00a0$';
  }
  function hm(ms, lang) {
    lang = lang || L();
    if (lang === 'en') return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms));
    const h = +p.find(x => x.type === 'hour').value % 24; const m = p.find(x => x.type === 'minute').value;
    if (lang === 'es') return h + ':' + m;   // español: 11:02, 24 horas
    return m === '00' ? h + '\u00a0h' : h + '\u00a0h\u00a0' + m;
  }
  const fmt = (ms, o, lang) => new Intl.DateTimeFormat(LOC[lang || L()], Object.assign({ timeZone: TZ }, o)).format(new Date(ms));
  const whenShort = (ms, lang) => fmt(ms, { weekday: 'short' }, lang) + ' ' + hm(ms, lang);
  const when = (ms, lang) => fmt(ms, { weekday: 'short', day: 'numeric', month: 'short' }, lang) + ' · ' + hm(ms, lang);
  const dateOnly = (ms, lang) => fmt(ms, { weekday: 'short', day: 'numeric', month: 'short' }, lang);
  const monthName = (ms, lang) => fmt(ms, { month: 'long' }, lang);
  function dur(ms) {
    const neg = ms < 0; ms = Math.abs(ms);
    const h = Math.floor(ms / H), m = Math.floor((ms % H) / 60e3);
    const s = h ? h + ' h ' + String(m).padStart(2, '0') : m + ' min';
    return neg ? '−' + s : s;
  }

  // ---------- Iconos de trazo (2 px) ----------
  const ICONS = {
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    check: '<path d="M5 12l5 5L19 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    play: '<path d="M7 5l12 7-12 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    send: '<path d="M4 12l16-8-6 16-2-6z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    wifiOff: '<path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 12.5a10 10 0 015-2.6M14 10a10 10 0 015 2.5M12 20h.01"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'
  };
  const icon = (n, label) => `<svg class="icon" viewBox="0 0 24 24" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${ICONS[n] || ''}</svg>`;

  // ---------- Button ----------
  function attrs(o) {
    return Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== false)
      .map(([k, v]) => v === true ? k : `${k}="${esc(v)}"`).join(' ');
  }
  function btn(label, o) {
    o = o || {};
    const cls = ['btn', o.kind, o.small && 'small', o.loading && 'loading', o.iconOnly && 'icon-only', o.cls].filter(Boolean).join(' ');
    const content = (o.icon ? icon(o.icon) : '') + (o.iconOnly ? '' : esc(label));
    if (o.href) return `<a class="${cls}" href="${esc(o.href)}" ${attrs(o.attrs)}>${content}</a>`;
    return `<button class="${cls}" type="${o.type || 'button'}" ${attrs(Object.assign({ 'data-act': o.act, 'aria-label': o.iconOnly ? label : null, disabled: o.disabled, 'aria-pressed': o.pressed }, o.attrs))}>${content}</button>`;
  }

  // ---------- StatusChip y SlaChip ----------
  function stateLabel(c) {
    if (!c || !c.state) return '';
    if (c.state === 'closed') return t('state.closed') + ' · ' + t('close.' + (c.close_reason || 'completed'));
    return t('state.' + c.state);
  }
  function statusChip(c) {
    if (!c) return '';
    const cls = c.state === 'closed' || c.state === 'cancelled' ? 'closed' : ['delivered', 'planned', 'signed'].includes(c.state) ? 'done' : 'active';
    return `<span class="chip ${cls}"><span class="dot"></span>${esc(stateLabel(c))}</span>`;
  }
  function slaText(c) {
    const s = Core.sla(c); if (!s) return '';
    const word = t('sla.' + s.kind);
    if (s.kind === 'met' || s.kind === 'late') return word + ' · ' + whenShort(c.delivered_at);
    if (s.kind === 'breached') return word + ' · ' + whenShort(s.due);
    return word + ' · ' + t('sla.due', { when: whenShort(s.due), left: dur(s.left) });
  }
  function slaChip(c) {
    const s = Core.sla(c); if (!s) return '';
    return `<span class="chip sla ${s.kind}" data-sla="${esc(c.id)}">${icon('clock')}<span>${esc(slaText(c))}</span></span>`;
  }

  // ---------- CaseTimeline ----------
  const STATE_EVENT = { opened: 'case.opened', triaged: 'triage.completed', offered: 'offer.submitted', paid: 'payment.captured',
    booked: 'booking.confirmed', sampled: 'samples.dispatched', at_lab: 'lab.received', results_in: 'lab.results_published',
    signed: 'report.signed', delivered: 'report.delivered', planned: 'action_plan.issued', closed: 'case.closed' };
  function firstEvent(id, type) { return Core.caseEvents(id).find(e => e.type === type); }
  function timeline(c, audience) {
    const evs = Core.caseEvents(c.id);
    const stopped = ['closed', 'cancelled', 'no_test'].includes(c.state);
    let currentSet = false;
    const items = Core.STATES.map(s => {
      const ev = evs.find(e => e.type === STATE_EVENT[s]);
      let cls = ev ? 'done' : 'pending';
      if (s === 'booked' && c.state === 'paid' && ev) cls = 'pending';
      if (cls === 'pending' && !currentSet && !stopped) { cls = 'current'; currentSet = true; }
      const desc = audience === 'client' ? `<div class="support">${esc(t('tl.' + s))}</div>` : '';
      return `<li class="${cls}"><span class="mark"></span><strong>${esc(t('state.' + s))}</strong>${ev && cls === 'done' ? ` <span class="when">· ${esc(whenShort(Date.parse(ev.occurred_at)))}</span>` : ''}${cls === 'current' ? desc : ''}</li>`;
    });
    return `<ol class="timeline">${items.join('')}</ol>`;
  }

  // ---------- ChatThread ----------
  function chat(messages, typing) {
    const html = messages.map(m => {
      if (m.from === 'note') return `<p class="msg note">${m.html || esc(m.text)}</p>`;
      const who = m.from === 'bot' ? `<span class="who">${esc(t('chat.assistant'))}</span>` : '';
      return `<div class="msg ${m.from} ${m.error ? 'error' : ''}">${who}${m.html || esc(m.text)}</div>`;
    }).join('');
    const ty = typing ? `<div class="msg bot" aria-label="${esc(t('chat.typing'))}"><span class="typing"><i></i><i></i><i></i></span></div>` : '';
    return `<div class="chat" role="log" aria-live="polite">${html}${ty}</div>`;
  }

  // ---------- PhotoUploader ----------
  function photoUploader(photos, o) {
    o = o || {};
    const max = o.max || 5;
    const tiles = photos.map(p => `<div class="photo">${p.src ? `<img src="${p.src}" alt="${esc(t('photos.alt'))}">` : ''}
      ${o.readonly ? '' : btn(t('photos.remove'), { act: o.removeAct || 'photo-remove', iconOnly: true, icon: 'trash', attrs: { 'data-id': p.id } })}</div>`).join('');
    const full = photos.length >= max;
    return `<div class="stack">
      <div class="photos">${tiles}</div>
      ${o.readonly ? '' : `<div class="row">
        <label class="btn ${full ? '' : ''}" ${full ? 'aria-disabled="true"' : ''}>${icon('camera')}${esc(t('photos.take'))}
          <input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-file="${esc(o.fileAct || 'photo-add')}" ${full ? 'disabled' : ''}></label>
        ${btn(t('photos.demo'), { act: o.demoAct || 'photo-demo', disabled: full, kind: 'link' })}
      </div>
      <p class="hint">${esc(full ? t('photos.limit', { max }) : t('photos.count', { n: photos.length, max }))}</p>`}
    </div>`;
  }

  // ---------- OfferCard ----------
  function offerCard(o, opt) {
    const p = Core.db.providers[o.provider];
    const detail = opt.detail ? `<dl>
      <dt>${esc(t('offers.net'))}</dt><dd>${money(o.net)}</dd>
      <dt>${esc(t('offers.fee'))}</dt><dd>${money(o.fee)}</dd>
      ${o.supp ? `<dt>${esc(t('offers.supp'))}</dt><dd>${money(o.supp)}</dd>` : ''}
      <dt>${esc(t('offers.taxes'))}</dt><dd>${money(o.taxes)}</dd></dl>` : '';
    return `<article class="card offer ${opt.recommended ? 'recommended' : ''}">
      ${opt.recommended ? `<span class="chip done reco-tag"><span class="dot"></span>${esc(t('offers.recommended'))}</span>` : ''}
      <h3>${esc(p.name)}</h3>
      <div><p class="price">${money(o.total)}</p><p class="support">${esc(t('offers.taxesIncl'))}</p></div>
      <dl>
        <dt>${esc(t('offers.visit'))}</dt><dd>${esc(when(o.visit_at))}</dd>
        <dt>${esc(t('offers.report'))}</dt><dd>${esc(when(o.report_by))}</dd>
        <dt>${esc(t('offers.includes'))}</dt><dd>${esc(t('offers.includesList'))}</dd>
        <dt>${esc(t('offers.punctuality'))}</dt><dd>${p.ontime ? esc(p.ontime + ' %') : '—'}</dd>
      </dl>${detail}
      ${btn(opt.selected ? t('offers.selected') : t('offers.choose'), { act: 'pick-offer', pressed: opt.selected ? 'true' : 'false', attrs: { 'data-id': o.id } })}
    </article>`;
  }
  function offerPending(provider) {
    return `<article class="card offer unavailable" aria-busy="true">
      <h3>${esc(Core.db.providers[provider].name)}</h3>
      <div class="skeleton" style="height:40px"></div>
      <p class="support">${esc(t('offers.waiting'))}</p></article>`;
  }

  // ---------- ResultBars ----------
  function resultBars(a) {
    if (!a) return '';
    const max = Math.max(1, ...a.genus.map(g => Math.max(g.inside ? g.inside.n : 0, g.outside ? g.outside.n : 0)));
    const pct = n => Math.max(2, Math.round((n / max) * 100));
    return `<div class="bars">${a.genus.map(g => `
      <div class="bar-row ${g.elevated ? 'elevated' : ''}">
        <div class="bar-head"><strong>${esc(g.genus)}</strong><span class="word">${esc(t(g.elevated ? 'word.elevated' : 'word.normal'))}</span></div>
        <div class="bar-head support"><span>${esc(t('result.inside', { loc: g.inside ? t('loc.' + g.inside.loc) : '' }))}</span><span>${esc(Agents.fmtN(g.inside ? g.inside.n : 0))} ${esc(t('result.unit'))}</span></div>
        <div class="bar-track"><div class="bar-fill in" style="width:${pct(g.inside ? g.inside.n : 0)}%"></div></div>
        <div class="bar-head support"><span>${esc(t('result.outside'))}</span><span>${esc(Agents.fmtN(g.outside ? g.outside.n : 0))} ${esc(t('result.unit'))}</span></div>
        <div class="bar-track"><div class="bar-fill out" style="width:${pct(g.outside ? g.outside.n : 0)}%"></div></div>
      </div>`).join('')}</div>`;
  }

  // ---------- AudioExplainer ----------
  function audioExplainer(id, text, playing) {
    return `<div class="audio">
      <div class="audio-ctrl">
        ${btn(playing ? t('audio.pause') : t('audio.play'), { kind: 'primary', icon: playing ? 'pause' : 'play', act: 'audio', attrs: { 'data-id': id } })}
        <div class="audio-track" aria-hidden="true"><span data-audio-bar="${esc(id)}"></span></div>
      </div>
      <p class="support">${esc(t('audio.ai'))}</p>
      <div class="transcript"><p class="label">${esc(t('audio.transcript'))}</p><p>${esc(text)}</p></div>
    </div>`;
  }

  // ---------- AgentLog y AgentAlert ----------
  function agentLog(items) {
    if (!items || !items.length) return `<p class="support">${esc(t('agent.empty'))}</p>`;
    return `<ol class="agentlog">${items.map(i => `<li class="${i.status}"><span class="st" aria-hidden="true"></span>
      <div><span>${esc(t(i.key, i.vars))}</span>${i.src ? `<details data-k="${esc(i.id)}"><summary>${esc(t('agent.source'))}</summary><span class="src">${esc(i.src)}</span></details>` : ''}</div></li>`).join('')}</ol>`;
  }
  function agentAlert(a, o) {
    o = o || {};
    const resolved = a.status !== 'open';
    let foot = '';
    if (a.status === 'asking') foot = `<p>${esc(t('alert.asking'))}</p>`;
    else if (a.status === 'resolved') foot = `<p>${esc(t('alert.answered', { answer: a.answer === 'seed' ? t('alert.seedAnswer') : a.answer }))}</p>`;
    else if (a.status === 'ignored') foot = `<p>${esc(t('alert.ignoredWhy', { reason: a.reason }))}</p>`;
    else if (!o.readonly) foot = `<div class="row">
        ${btn(t('alert.ask'), { small: true, act: 'alert-ask', attrs: { 'data-id': a.id } })}
        ${btn(t('alert.ignore'), { small: true, kind: 'link', act: 'alert-ignore', attrs: { 'data-id': a.id } })}</div>`;
    return `<div class="agent-alert ${resolved && a.status !== 'asking' ? 'resolved' : ''}">
      <p><strong>${icon('alert')} ${esc(t(a.key))}</strong></p>${foot}</div>`;
  }

  // ---------- DataTable ----------
  function table(cols, rows, o) {
    o = o || {};
    if (!rows.length) return empty(o.empty || 'table.empty', o.emptyAction);
    return `<div class="table-wrap"><table class="data"><thead><tr>${cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr class="${r.cls || ''} ${r.href ? 'clickable' : ''}" ${r.id ? `id="${esc(r.id)}"` : ''} ${r.href ? `data-href="${esc(r.href)}" tabindex="0"` : ''} ${r.current ? 'aria-current="true"' : ''}>${r.cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---------- EventFeed ----------
  function actorLabel(a) {
    if (!a) return '';
    return a.kind + ':' + a.id + (a.name ? ' (' + a.name + ')' : '');
  }
  function eventFeed(events, o) {
    o = o || {};
    if (!events.length) return empty('feed.empty');
    return `<ul class="feed">${events.map(e => `<li>
      <span class="t">${esc(whenShort(Date.parse(e.occurred_at)))}</span>
      <div><span class="ty ${Core.NEW_EVENTS.includes(e.type) ? 'new' : ''}">${esc(e.type)}</span>
        ${o.showCase ? `<span> · ${esc(e.case_id)}</span>` : ''}
        <div class="act">${esc(actorLabel(e.actor))}</div>
        <details data-k="${esc(e.id)}"><summary>${esc(t('feed.envelope'))}</summary><pre>${esc(JSON.stringify(e, null, 2))}</pre></details></div></li>`).join('')}</ul>`;
  }

  // ---------- Documento del informe (mismo render en Report Studio y en la vista del cliente) ----------
  // Los títulos van en el idioma del documento, no en el de la interfaz.
  function reportDoc(caseId, sections, meta) {
    const lang = meta.lang;
    const c = Core.db.cases[caseId] || {};
    const prop = Core.db.properties[c.property_id] || {};
    const r = Core.db.lab_results[caseId] || { rows: [] };
    const n = Object.values(Core.db.samples).filter(s => s.case_id === caseId).length;
    const sec = (k, title) => `<section><h3>${esc(tl(lang, title))}</h3><p>${sections[k] || ''}</p>
      ${meta.edited && meta.edited[k] ? `<p class="hint">${esc(tl(lang, 'doc.editedNote'))}</p>
        <details data-k="es-${k}"><summary>${esc(tl(lang, 'doc.signedText'))}</summary><p lang="${esc(meta.from)}">${meta.signedSections[k]}</p></details>` : ''}</section>`;
    return `<article class="pdf" lang="${esc(lang)}">
      <header><div><strong>Moisissure.com</strong><div class="support">${esc(tl(lang, 'doc.title'))}</div></div>
        <div class="support">${esc(caseId)} · v${esc(meta.version)} · ${esc(meta.template || '')}<br>${esc(prop.area || '')} ${esc(prop.fsa || '')}</div></header>
      ${meta.note ? `<p class="trans-note">${meta.note}</p>` : ''}
      ${sec('summary', 'doc.summary')}
      ${sec('findings', 'doc.findings')}
      ${sec('recos', 'doc.recos')}
      <section><h3>${esc(tl(lang, 'doc.method'))}</h3><p>${esc(tl(lang, 'doc.methodText', { n, lab: 'Labo Nord (démo)', method: r.method || 'Air-O-Cell' }))}</p></section>
      <footer class="stack">${meta.signed
        ? `<span class="stamp">${esc(tl(lang, 'doc.signedBy', { name: meta.signed.signer, when: when(meta.signed.at, lang) }))}</span>
           <p class="mono">sha256 ${esc(meta.signed.hash.slice(0, 24))}…</p>`
        : `<span class="stamp">${esc(tl(lang, 'doc.draft'))}</span>`}
        <p class="hint">${esc(tl(lang, 'doc.aiNote'))}</p></footer>
    </article>`;
  }

  // ---------- Estados de pantalla ----------
  const skeleton = (n, h) => Array.from({ length: n || 1 }, () => `<div class="skeleton" style="height:${h || 96}px"></div>`).join('');
  function empty(key, action) {
    return `<div class="empty"><p>${esc(t(key))}</p>${action ? btn(t(action.label), action) : ''}</div>`;
  }
  function errorState(key, action) {
    return `<div class="error-state" role="alert"><p>${esc(t(key))}</p>${action ? btn(t(action.label), action) : ''}</div>`;
  }

  // ---------- Diálogo y avisos ----------
  function dialog(o) {
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      if (o.wide) d.classList.add('wide');
      d.innerHTML = `<form method="dialog" class="stack">
        <h3>${esc(o.title)}</h3>
        ${o.body ? `<div class="stack">${o.body}</div>` : ''}
        ${o.input ? `<label class="field"><span>${esc(o.input.label)}</span>
          ${o.input.multiline ? `<textarea name="v" rows="3" ${o.input.required ? 'required' : ''}>${esc(o.input.value || '')}</textarea>`
            : `<input type="${o.input.type || 'text'}" name="v" value="${esc(o.input.value || '')}" ${o.input.required ? 'required' : ''} autocomplete="off" aria-describedby="dlg-err">`}
          <span class="field-error" id="dlg-err" role="alert" hidden></span></label>` : ''}
        <div class="actions">
          ${o.cancel === false ? '' : `<button class="btn" type="button" data-dlg-cancel>${esc(o.cancelLabel || t('common.cancel'))}</button>`}
          ${o.confirm === false ? '' : `<button class="btn primary" value="ok">${esc(o.confirmLabel || t('common.confirm'))}</button>`}
        </div></form>`;
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) d.close(); });
      // Cancelar es type="button": así la tecla Entrar envía el botón principal, nunca cancela.
      const cancelBtn = d.querySelector('[data-dlg-cancel]');
      if (cancelBtn) cancelBtn.addEventListener('click', () => d.close('cancel'));
      // validate(valor) devuelve un mensaje: el diálogo queda abierto y lo muestra junto al campo.
      d.querySelector('form').addEventListener('submit', e => {
        if (!o.validate) return;
        const v = d.querySelector('[name=v]');
        const msg = o.validate(v ? v.value.trim() : true);
        const err = d.querySelector('#dlg-err');
        if (msg) {
          e.preventDefault();
          if (err) { err.textContent = msg; err.hidden = false; }
          if (v) { v.setAttribute('aria-invalid', 'true'); v.focus(); }
        }
      });
      d.addEventListener('close', () => {
        const ok = d.returnValue === 'ok';
        const v = d.querySelector('[name=v]');
        resolve(ok ? (v ? v.value.trim() : true) : null);
        d.remove();
      });
      d.showModal();
      const f = d.querySelector('[name=v]'); if (f) f.focus();
    });
  }
  function toast(text, sub) {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = esc(text) + (sub ? `<span class="mono">${esc(sub)}</span>` : '');
    box.appendChild(el);
    setTimeout(() => el.remove(), 5200);
  }

  // Foto de demostración dibujada en un lienzo (sin imágenes externas ni personas).
  function demoPhoto(seed) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 240;
    const x = c.getContext('2d');
    x.fillStyle = '#D8D2C4'; x.fillRect(0, 0, 240, 240);
    x.fillStyle = '#EFEBE1'; x.fillRect(0, 150, 240, 90);
    x.fillStyle = '#46524E';
    for (let i = 0; i < 26; i++) {
      const r = ((seed * 31 + i * 17) % 13) + 3;
      x.globalAlpha = 0.25 + ((i * 7) % 10) / 20;
      x.beginPath(); x.arc(40 + ((seed * 13 + i * 37) % 160), 30 + ((seed * 7 + i * 23) % 110), r, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    return c.toDataURL('image/jpeg', 0.7);
  }
  // Las fotos se reducen antes de guardarse (localStorage tiene poco espacio).
  function shrink(file) {
    return new Promise(resolve => {
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, 320 / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = () => resolve(null);
        img.src = r.result;
      };
      r.onerror = () => resolve(null);
      r.readAsDataURL(file);
    });
  }

  window.UI = {
    esc, money, when, whenShort, dateOnly, monthName, dur, hm, icon, btn, reportDoc, statusChip, stateLabel, slaChip, slaText, timeline, chat,
    photoUploader, offerCard, offerPending, resultBars, audioExplainer, agentLog, agentAlert, table, eventFeed,
    skeleton, empty, errorState, dialog, toast, demoPhoto, shrink, firstEvent, actorLabel
  };
})();
