'use strict';
/* Licencias Caremi — Panel privado de Alfredo (Caremi Sistems Technology) */

const LS_URL = 'caremiLicenciasUrl';
const LS_SESSION = 'caremiLicenciasSession';
const PLANES = {
  esencial: { nombre: 'Esencial', mensual: 199, anual: 1990, dispositivos: 1 },
  negocio: { nombre: 'Negocio', mensual: 299, anual: 2990, dispositivos: 3 },
  plus: { nombre: 'Plus', mensual: 499, anual: 4990, dispositivos: 5 }
};
const ESTADOS = { activa: 'Activa', prueba: 'En prueba', vencida: 'Vencida', suspendida: 'Suspendida', pendiente: 'Pendiente' };

let backendUrl = localStorage.getItem(LS_URL) || '';
let session = null;
try { session = JSON.parse(localStorage.getItem(LS_SESSION) || 'null'); } catch (e) { session = null; }
let businesses = [];
let dashboard = null;

const $ = sel => document.querySelector(sel);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 });
const fmtDate = iso => iso ? new Date(iso).toLocaleDateString('es-MX',
  { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtDateTime = iso => iso ? new Date(iso).toLocaleString('es-MX',
  { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const newRequestId = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'req-' + Date.now() + '-' + Math.random().toString(16).slice(2));

function toast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error-toast' : '');
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, isError ? 5200 : 3200);
}

/* ---------- API ---------- */
async function api(action, extra = {}, withSession = true) {
  if (!backendUrl) throw new Error('Falta la URL del backend');
  const body = { action, ...extra };
  if (withSession) {
    if (!session || !session.session) throw new Error('Sesión vencida, inicia sesión de nuevo');
    body.session = session.session;
  }
  let res;
  try {
    res = await fetch(backendUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw new Error('No se pudo conectar con el backend. Revisa la URL y tu conexión.');
  }
  let data;
  try { data = await res.json(); } catch (e) {
    throw new Error('El backend no respondió como Licencias Caremi. Revisa la URL /exec.');
  }
  if (!data.ok) {
    if (/sesión/i.test(data.error || '')) logout(data.error);
    throw new Error(data.error || 'Error del servidor');
  }
  return data;
}

/* ---------- sesión ---------- */
function showLogin(message) {
  $('#appView').hidden = true;
  $('#loginView').hidden = false;
  $('#loginUrl').value = backendUrl;
  const err = $('#loginError');
  err.textContent = message || '';
  err.hidden = !message;
}
function logout(message) {
  session = null;
  localStorage.removeItem(LS_SESSION);
  showLogin(message || '');
}
async function enterApp() {
  $('#loginView').hidden = true;
  $('#appView').hidden = false;
  await refresh();
}
$('#loginForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  backendUrl = $('#loginUrl').value.trim();
  const btn = $('#loginBtn');
  btn.disabled = true; btn.textContent = 'Entrando…';
  try {
    const r = await api('adminLogin', { accessKey: $('#loginKey').value }, false);
    session = { session: r.session, expiresAt: r.expiresAt };
    localStorage.setItem(LS_URL, backendUrl);
    localStorage.setItem(LS_SESSION, JSON.stringify(session));
    $('#loginKey').value = '';
    await enterApp();
  } catch (e) {
    showLogin(e.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Entrar';
  }
});
$('#btnLogout').addEventListener('click', () => logout(''));
$('#btnRefresh').addEventListener('click', () => refresh().then(() => toast('Actualizado')));

/* ---------- datos / render ---------- */
async function refresh() {
  const [dash, list] = await Promise.all([api('getDashboard'), api('listBusinesses')]);
  dashboard = dash;
  businesses = list.businesses || [];
  renderStats(); renderUpcoming(); renderRecent(); renderBusinesses();
}
function renderStats() {
  const c = dashboard.counts;
  const stats = [
    [c.activas, 'Licencias activas'], [c.pruebas, 'En prueba'],
    [c.vencenPronto, 'Vencen pronto'], [c.vencidas, 'Vencidas'],
    [money(dashboard.ingresosMes), 'Ingresos del mes'],
    [c.dispositivosActivos, 'Dispositivos activos']
  ];
  $('#stats').innerHTML = stats.map(([n, l]) =>
    `<div class="stat"><div class="stat-num">${esc(n)}</div><div class="stat-label">${esc(l)}</div></div>`).join('');
}
function renderUpcoming() {
  const rows = dashboard.vencimientosProximos || [];
  $('#upcoming').innerHTML = rows.length ? rows.map(v => `
    <div class="mini-row">
      <div>${esc(v.nombre)}${v.sucursal ? ' · ' + esc(v.sucursal) : ''}
        <small>${esc(PLANES[v.plan]?.nombre || v.plan)} · ${ESTADOS[v.status] || v.status} · vence ${fmtDate(v.expiresAt)}</small></div>
      <div class="mini-amount">${v.daysRemaining <= 0 ? 'hoy' : v.daysRemaining + ' días'}</div>
    </div>`).join('')
    : '<p class="hint">Ninguna licencia vence en los próximos ' + dashboard.avisoVencimientoDias + ' días.</p>';
}
function businessName(id) {
  const b = businesses.find(x => x.businessId === id);
  return b ? b.nombre + (b.sucursal ? ' · ' + b.sucursal : '') : '';
}
function renderRecent() {
  const rows = dashboard.pagosRecientes || [];
  $('#recentPayments').innerHTML = rows.length ? rows.map(p => `
    <div class="mini-row">
      <div>${esc(p.concepto || 'Pago')}<small>${esc(businessName(p.businessId))} · ${fmtDate(p.fecha || p.creadoEn)}${p.metodo ? ' · ' + esc(p.metodo) : ''}</small></div>
      <div class="mini-amount">${money(p.monto)}</div>
    </div>`).join('')
    : '<p class="hint">Todavía no hay pagos registrados.</p>';
}
function diasTexto(l) {
  if (l.daysRemaining === null || l.daysRemaining === undefined) return '—';
  if (l.status === 'vencida') return 'vencida';
  if (l.daysRemaining < 0) return 'en gracia';
  if (l.daysRemaining === 0) return 'vence hoy';
  return l.daysRemaining + (l.daysRemaining === 1 ? ' día' : ' días');
}
function renderBusinesses() {
  const q = $('#search').value.trim().toLowerCase();
  const filter = $('#statusFilter').value;
  const visible = businesses.filter(b => {
    const text = (b.nombre + ' ' + b.sucursal + ' ' + b.contacto + ' ' + b.telefono).toLowerCase();
    if (q && !text.includes(q)) return false;
    if (filter && !b.licenses.some(l => l.status === filter)) return false;
    return true;
  });
  $('#businesses').innerHTML = visible.map(b => `
    <article class="business ${b.activo ? '' : 'inactive'}">
      <div class="business-head">
        <div>
          <h3>${esc(b.nombre)}${b.sucursal ? ' · ' + esc(b.sucursal) : ''}${b.activo ? '' : ' (desactivado)'}</h3>
          <div class="business-meta">${[b.contacto, b.telefono, b.email].filter(Boolean).map(esc).join(' · ') || 'Sin contacto'}</div>
        </div>
        <div class="license-actions">
          <button class="btn btn-sm" data-act="edit-business" data-b="${b.businessId}">Editar negocio</button>
          <button class="btn btn-sm" data-act="new-license" data-b="${b.businessId}">+ Licencia</button>
          ${b.activo
            ? `<button class="btn btn-sm btn-danger" data-act="deactivate-business" data-b="${b.businessId}">Desactivar</button>`
            : `<button class="btn btn-sm" data-act="activate-business" data-b="${b.businessId}">Reactivar</button>`}
        </div>
      </div>
      ${b.licenses.length ? b.licenses.map(l => licenseHtml(b, l)).join('')
        : '<p class="hint" style="margin-top:12px">Sin licencia. Agrega una con “+ Licencia”.</p>'}
    </article>`).join('');
  const empty = $('#emptyState');
  empty.hidden = visible.length > 0;
  empty.textContent = businesses.length
    ? 'Ningún negocio coincide con la búsqueda o el filtro.'
    : 'Todavía no hay negocios. Crea el primero con “+ Nuevo negocio”.';
}
function licenseHtml(b, l) {
  const activos = l.devices.filter(d => d.estado === 'activo').length;
  return `
  <div class="license">
    <div class="license-top">
      <span class="plan">${esc(PLANES[l.plan]?.nombre || l.plan)}</span>
      <span class="badge ${l.status}">${ESTADOS[l.status] || l.status}</span>
      ${l.periodo ? `<span class="hint">${esc(l.periodo)}</span>` : ''}
    </div>
    <div class="license-data">
      <div><small>Vence</small>${fmtDate(l.expiresAt)} (${diasTexto(l)})</div>
      <div><small>Dispositivos</small>${activos} de ${l.deviceLimit}</div>
      <div><small>Precio</small>${money(l.precioMensual)}/mes · ${money(l.precioAnual)}/año</div>
      <div><small>Gracia</small>${l.graceDays} días${l.graceUntil ? ' · hasta ' + fmtDate(l.graceUntil) : ''}</div>
    </div>
    <div class="license-actions">
      ${l.status !== 'prueba' && l.status !== 'activa'
        ? `<button class="btn btn-sm btn-primary" data-act="trial" data-b="${b.businessId}" data-l="${l.licenseId}">Activar prueba 15 días</button>` : ''}
      <button class="btn btn-sm btn-primary" data-act="extend" data-b="${b.businessId}" data-l="${l.licenseId}">Extender / cobrar</button>
      <button class="btn btn-sm" data-act="payment" data-b="${b.businessId}" data-l="${l.licenseId}">Registrar pago</button>
      <button class="btn btn-sm" data-act="devices" data-b="${b.businessId}" data-l="${l.licenseId}">Dispositivos (${activos}/${l.deviceLimit})</button>
      <button class="btn btn-sm" data-act="edit-license" data-b="${b.businessId}" data-l="${l.licenseId}">Editar licencia</button>
      ${l.status === 'suspendida'
        ? `<button class="btn btn-sm" data-act="reactivate" data-b="${b.businessId}" data-l="${l.licenseId}">Reactivar</button>`
        : `<button class="btn btn-sm btn-danger" data-act="suspend" data-b="${b.businessId}" data-l="${l.licenseId}">Suspender</button>`}
      <button class="btn btn-sm" data-act="history" data-b="${b.businessId}" data-l="${l.licenseId}">Historial</button>
    </div>
  </div>`;
}
$('#search').addEventListener('input', renderBusinesses);
$('#statusFilter').addEventListener('change', renderBusinesses);

function findBusiness(id) { return businesses.find(b => b.businessId === id); }
function findLicense(bid, lid) {
  const b = findBusiness(bid);
  return b ? b.licenses.find(l => l.licenseId === lid) : null;
}

/* ---------- modal ---------- */
function openModal(title, html) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = html;
  $('#modalBackdrop').hidden = false; $('#modalBackdrop').style.display = 'grid';
  const first = $('#modalBody input, #modalBody select, #modalBody textarea, #modalBody button');
  if (first) first.focus();
}
function closeModal() { $('#modalBackdrop').hidden = true; $('#modalBackdrop').style.display = 'none'; $('#modalBody').innerHTML = ''; }
$('#modalClose').addEventListener('click', closeModal);
$('#modalBackdrop').addEventListener('click', ev => { if (ev.target.id === 'modalBackdrop') closeModal(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeModal(); });

async function submitForm(form, fn) {
  const btn = form.querySelector('[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await fn(new FormData(form));
    closeModal();
    await refresh();
  } catch (e) {
    toast(e.message, true);
    if (btn) btn.disabled = false;
  }
}
function planOptions(selected) {
  return Object.entries(PLANES).map(([key, p]) =>
    `<option value="${key}" ${key === selected ? 'selected' : ''}>${p.nombre} — ${money(p.mensual)}/mes · ${money(p.anual)}/año · ${p.dispositivos} disp.</option>`).join('');
}
function businessFields(b = {}) {
  return `
    <div class="form-grid">
      <label class="full">Nombre del negocio *
        <input name="nombre" required value="${esc(b.nombre || '')}" placeholder="Miscelánea La Nueva"></label>
      <label>Sucursal <input name="sucursal" value="${esc(b.sucursal || '')}"></label>
      <label>Contacto <input name="contacto" value="${esc(b.contacto || '')}"></label>
      <label>Teléfono <input name="telefono" inputmode="tel" value="${esc(b.telefono || '')}"></label>
      <label>Email <input name="email" type="email" value="${esc(b.email || '')}"></label>
      <label class="full">Notas <textarea name="notas">${esc(b.notas || '')}</textarea></label>
    </div>`;
}
const businessPayload = fd => ({
  nombre: fd.get('nombre').trim(), sucursal: fd.get('sucursal').trim(),
  contacto: fd.get('contacto').trim(), telefono: fd.get('telefono').trim(),
  email: fd.get('email').trim(), notas: fd.get('notas').trim()
});

/* ---------- acciones ---------- */
$('#btnNewBusiness').addEventListener('click', () => {
  openModal('Nuevo negocio', `
    <form id="f">
      ${businessFields()}
      <label>Paquete <select name="plan">${planOptions('negocio')}</select></label>
      <label class="check"><input type="checkbox" name="trial" checked> Activar prueba de 15 días al crear</label>
      <div class="modal-actions">
        <button class="btn" type="button" onclick="document.querySelector('#modalBackdrop').hidden=true;document.querySelector('#modalBackdrop').style.display='none'">Cancelar</button>
        <button class="btn btn-primary" type="submit">Crear negocio</button>
      </div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      const r = await api('saveBusiness', businessPayload(fd));
      const lic = await api('saveLicense', { businessId: r.business.businessId, plan: fd.get('plan') });
      if (fd.get('trial')) await api('activateTrial', { licenseId: lic.license.licenseId });
      toast(fd.get('trial') ? 'Negocio creado con prueba de 15 días' : 'Negocio creado');
    });
  });
});

function editBusiness(b) {
  openModal('Editar negocio', `
    <form id="f">${businessFields(b)}
      <div class="modal-actions">
        <button class="btn btn-primary" type="submit">Guardar</button>
      </div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      await api('saveBusiness', { businessId: b.businessId, activo: b.activo, ...businessPayload(fd) });
      toast('Negocio guardado');
    });
  });
}
function newLicense(b) {
  openModal('Nueva licencia — ' + b.nombre, `
    <form id="f">
      <label>Paquete <select name="plan">${planOptions('negocio')}</select></label>
      <label>Límite de dispositivos (vacío = el del paquete)
        <input name="deviceLimit" type="number" min="1" step="1"></label>
      <label class="check"><input type="checkbox" name="trial" checked> Activar prueba de 15 días</label>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Crear licencia</button></div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      const payload = { businessId: b.businessId, plan: fd.get('plan') };
      if (fd.get('deviceLimit')) payload.deviceLimit = Number(fd.get('deviceLimit'));
      const lic = await api('saveLicense', payload);
      if (fd.get('trial')) await api('activateTrial', { licenseId: lic.license.licenseId });
      toast('Licencia creada');
    });
  });
}
function editLicense(b, l) {
  const toLocal = iso => iso ? iso.slice(0, 10) : '';
  openModal('Editar licencia — ' + b.nombre, `
    <form id="f">
      <div class="form-grid">
        <label class="full">Paquete <select name="plan">${planOptions(l.plan)}</select></label>
        <label>Límite de dispositivos
          <input name="deviceLimit" type="number" min="1" step="1" value="${l.deviceLimit}" required></label>
        <label>Días de gracia
          <input name="graceDays" type="number" min="0" step="1" value="${l.graceDays}" required></label>
        <label>Precio mensual <input name="precioMensual" type="number" min="0" step="1" value="${l.precioMensual}"></label>
        <label>Precio anual <input name="precioAnual" type="number" min="0" step="1" value="${l.precioAnual}"></label>
        <label>Inicio <input name="startsAt" type="date" value="${toLocal(l.startsAt)}"></label>
        <label>Vencimiento <input name="expiresAt" type="date" value="${toLocal(l.expiresAt)}"></label>
        <label class="full">Notas <textarea name="notas">${esc(l.notas || '')}</textarea></label>
      </div>
      <p class="hint">En Plus el límite es configurable; en Esencial y Negocio normalmente es el del paquete.</p>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Guardar licencia</button></div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      await api('saveLicense', {
        licenseId: l.licenseId, plan: fd.get('plan'),
        deviceLimit: Number(fd.get('deviceLimit')), graceDays: Number(fd.get('graceDays')),
        precioMensual: Number(fd.get('precioMensual')), precioAnual: Number(fd.get('precioAnual')),
        startsAt: fd.get('startsAt') ? fd.get('startsAt') + 'T12:00:00.000Z' : '',
        expiresAt: fd.get('expiresAt') ? fd.get('expiresAt') + 'T12:00:00.000Z' : '',
        notas: fd.get('notas')
      });
      toast('Licencia guardada');
    });
  });
}
function extendLicense(b, l) {
  const requestId = newRequestId();
  openModal('Extender / cobrar — ' + b.nombre, `
    <form id="f">
      <div class="segmented">
        <label><input type="radio" name="period" value="mensual" checked>
          Mensual<small>${money(l.precioMensual)} · +1 mes</small></label>
        <label><input type="radio" name="period" value="anual">
          Anual<small>${money(l.precioAnual)} · +12 meses</small></label>
      </div>
      <p class="hint">Vence actualmente: ${fmtDate(l.expiresAt)}. La extensión corre desde el vencimiento vigente o desde hoy si ya venció.</p>
      <div class="form-grid">
        <label>Monto cobrado <input name="amount" type="number" min="0" step="1" value="${l.precioMensual}"></label>
        <label>Método
          <select name="method">
            <option value="">—</option><option>efectivo</option><option>transferencia</option>
            <option>tarjeta</option><option>otro</option>
          </select></label>
        <label class="full">Referencia <input name="reference" placeholder="Folio o nota del pago"></label>
      </div>
      <label class="check"><input type="checkbox" name="withPayment" checked> Registrar el pago</label>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Extender licencia</button></div>
    </form>`);
  const form = $('#f');
  form.querySelectorAll('[name="period"]').forEach(radio => radio.addEventListener('change', () => {
    form.amount.value = radio.value === 'anual' ? l.precioAnual : l.precioMensual;
  }));
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(form, async fd => {
      const payload = { licenseId: l.licenseId, period: fd.get('period'), requestId };
      payload.payment = fd.get('withPayment')
        ? { amount: Number(fd.get('amount')), method: fd.get('method'), reference: fd.get('reference') }
        : false;
      const r = await api('extendLicense', payload);
      toast(r.duplicate ? 'Esa extensión ya estaba registrada' :
        'Licencia extendida hasta el ' + fmtDate(r.license.expiresAt));
    });
  });
}
function recordPayment(b, l) {
  const requestId = newRequestId();
  openModal('Registrar pago — ' + b.nombre, `
    <form id="f">
      <div class="form-grid">
        <label>Monto <input name="amount" type="number" min="0" step="1" required></label>
        <label>Método
          <select name="method">
            <option value="">—</option><option>efectivo</option><option>transferencia</option>
            <option>tarjeta</option><option>otro</option>
          </select></label>
        <label class="full">Concepto <input name="concept" required placeholder="Instalación, mensualidad…"></label>
        <label class="full">Referencia <input name="reference"></label>
      </div>
      <p class="hint">Este pago solo se registra; no mueve el vencimiento. Para cobrar y extender usa “Extender / cobrar”.</p>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Registrar pago</button></div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      const r = await api('recordPayment', {
        licenseId: l.licenseId, amount: Number(fd.get('amount')), method: fd.get('method'),
        concept: fd.get('concept'), reference: fd.get('reference'), requestId
      });
      toast(r.duplicate ? 'Ese pago ya estaba registrado' : 'Pago registrado');
    });
  });
}
function devicesModal(b, l) {
  const others = businesses.flatMap(x => x.licenses
    .filter(o => o.licenseId !== l.licenseId)
    .map(o => ({ id: o.licenseId, label: x.nombre + (x.sucursal ? ' · ' + x.sucursal : '') +
      ' — ' + (PLANES[o.plan]?.nombre || o.plan) })));
  openModal('Dispositivos — ' + b.nombre, `
    <p class="hint">Plan ${esc(PLANES[l.plan]?.nombre || l.plan)}: ${l.devices.filter(d => d.estado === 'activo').length} de ${l.deviceLimit} dispositivos activos. El código de instalación lo muestra Tendex en el celular del cliente.</p>
    <div>${l.devices.length ? l.devices.map(d => `
      <div class="device-row">
        <div>
          <span class="${d.estado === 'revocado' ? 'revoked' : ''}"><strong>${esc(d.label || 'Sin etiqueta')}</strong></span>
          <div class="mono">${esc(d.deviceId)}</div>
          <small class="hint">${d.estado} · registrado ${fmtDate(d.registradoEn)} · última validación ${fmtDateTime(d.ultimaValidacion)}</small>
        </div>
        <div class="license-actions">
          ${d.estado === 'activo' ? `<button class="btn btn-sm btn-danger" data-dev="revoke" data-id="${esc(d.deviceId)}">Revocar</button>` : ''}
          ${others.length ? `<button class="btn btn-sm" data-dev="transfer" data-id="${esc(d.deviceId)}">Transferir…</button>` : ''}
        </div>
      </div>`).join('') : '<p class="hint">Sin dispositivos registrados.</p>'}
    </div>
    <form id="f" style="margin-top:16px">
      <div class="form-grid">
        <label class="full">Código de instalación del dispositivo *
          <input name="deviceId" required placeholder="Pega aquí el código que te mandó el cliente"></label>
        <label class="full">Etiqueta <input name="label" placeholder="Celular de caja, tablet…"></label>
      </div>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Registrar dispositivo</button></div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    submitForm(ev.target, async fd => {
      await api('registerDevice', {
        licenseId: l.licenseId, deviceId: fd.get('deviceId').trim(), label: fd.get('label').trim()
      });
      toast('Dispositivo registrado');
    });
  });
  $('#modalBody').querySelectorAll('[data-dev]').forEach(btn => btn.addEventListener('click', async () => {
    const deviceId = btn.dataset.id;
    if (btn.dataset.dev === 'revoke') {
      if (!confirm('¿Revocar este dispositivo? Dejará de validar la licencia.')) return;
      try {
        await api('revokeDevice', { deviceId });
        closeModal(); await refresh(); toast('Dispositivo revocado');
      } catch (e) { toast(e.message, true); }
    } else {
      openModal('Transferir dispositivo', `
        <form id="f">
          <p class="hint mono">${esc(deviceId)}</p>
          <label>Licencia destino
            <select name="toLicenseId">${others.map(o =>
              `<option value="${o.id}">${esc(o.label)}</option>`).join('')}</select></label>
          <div class="modal-actions"><button class="btn btn-primary" type="submit">Transferir</button></div>
        </form>`);
      $('#f').addEventListener('submit', ev => {
        ev.preventDefault();
        submitForm(ev.target, async fd => {
          await api('transferDevice', { deviceId, toLicenseId: fd.get('toLicenseId') });
          toast('Dispositivo transferido');
        });
      });
    }
  }));
}
async function historyModal(b, l) {
  openModal('Historial — ' + b.nombre, '<p class="hint">Cargando…</p>');
  try {
    const [ev, pay] = await Promise.all([
      api('listEvents', { licenseId: l.licenseId, limit: 60 }),
      api('listPayments', { licenseId: l.licenseId, limit: 60 })
    ]);
    openModal('Historial — ' + b.nombre, `
      <h3>Pagos</h3>
      ${pay.payments.length ? pay.payments.map(p => `
        <div class="history-row">
          <div>${esc(p.concepto || 'Pago')}<br>
            <small class="hint">${fmtDate(p.fecha || p.creadoEn)}${p.metodo ? ' · ' + esc(p.metodo) : ''}${p.referencia ? ' · ' + esc(p.referencia) : ''}</small></div>
          <strong>${money(p.monto)}</strong>
        </div>`).join('') : '<p class="hint">Sin pagos.</p>'}
      <h3 style="margin-top:18px">Eventos</h3>
      ${ev.events.length ? ev.events.map(e => `
        <div class="history-row">
          <div>${esc(e.detalle || e.tipo)}<br>
            <small class="hint">${fmtDateTime(e.creadoEn)}</small></div>
        </div>`).join('') : '<p class="hint">Sin eventos.</p>'}`);
  } catch (e) { toast(e.message, true); closeModal(); }
}
$('#btnChangeKey').addEventListener('click', () => {
  openModal('Cambiar clave de acceso', `
    <form id="f">
      <label>Clave nueva (mínimo 10 caracteres)
        <input name="newAccessKey" type="password" autocomplete="new-password" minlength="10" required></label>
      <label>Repite la clave nueva
        <input name="confirmKey" type="password" autocomplete="new-password" required></label>
      <p class="hint">Al cambiarla se cierran todas las sesiones abiertas del Panel.</p>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">Cambiar clave</button></div>
    </form>`);
  $('#f').addEventListener('submit', ev => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    if (fd.get('newAccessKey') !== fd.get('confirmKey')) { toast('Las claves no coinciden', true); return; }
    submitForm(ev.target, async () => {
      await api('changeAccessKey', { newAccessKey: fd.get('newAccessKey') });
      toast('Clave cambiada. Inicia sesión de nuevo.');
      setTimeout(() => logout(''), 600);
    });
  });
});

/* delegación de acciones en tarjetas */
$('#businesses').addEventListener('click', async ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const b = findBusiness(btn.dataset.b);
  const l = btn.dataset.l ? findLicense(btn.dataset.b, btn.dataset.l) : null;
  try {
    switch (btn.dataset.act) {
      case 'edit-business': editBusiness(b); break;
      case 'new-license': newLicense(b); break;
      case 'deactivate-business':
        if (confirm('¿Desactivar ' + b.nombre + '? Sus licencias quedarán suspendidas. No se borra nada.')) {
          await api('deleteBusiness', { businessId: b.businessId });
          await refresh(); toast('Negocio desactivado');
        } break;
      case 'activate-business':
        await api('saveBusiness', { ...b, activo: true });
        await refresh(); toast('Negocio reactivado'); break;
      case 'trial':
        if (confirm('¿Activar la prueba de 15 días para ' + b.nombre + '? El reloj corre desde ahora.')) {
          const r = await api('activateTrial', { licenseId: l.licenseId });
          await refresh(); toast('Prueba activa hasta el ' + fmtDate(r.license.expiresAt));
        } break;
      case 'extend': extendLicense(b, l); break;
      case 'payment': recordPayment(b, l); break;
      case 'devices': devicesModal(b, l); break;
      case 'edit-license': editLicense(b, l); break;
      case 'suspend':
        if (confirm('¿Suspender la licencia de ' + b.nombre + '? Tendex dejará de validar como activa.')) {
          await api('suspendLicense', { licenseId: l.licenseId });
          await refresh(); toast('Licencia suspendida');
        } break;
      case 'reactivate':
        await api('reactivateLicense', { licenseId: l.licenseId });
        await refresh(); toast('Licencia reactivada'); break;
      case 'history': historyModal(b, l); break;
    }
  } catch (e) { toast(e.message, true); }
});

/* ---------- arranque ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (session && session.session && backendUrl &&
    (!session.expiresAt || new Date(session.expiresAt) > new Date())) {
  enterApp().catch(e => showLogin(e.message));
} else {
  showLogin('');
}
