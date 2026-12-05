/*
 * XManagmentStudio 1.1.6 - Modulo 1, Mi cuenta.
 * Corre en x.com dentro de la sesion del usuario. Requiere window.XMS_CONFIG (config.js).
 * No usa la API de X ni credenciales. Lee y actua sobre el DOM.
 */
(function () {
  'use strict';

  var C = window.XMS_CONFIG;
  if (!C) {
    window.alert('XManagmentStudio: falta config.js.');
    return;
  }
  if (!/(^|\.)(x|twitter)\.com$/.test(location.hostname)) {
    window.alert('XManagmentStudio: Abrí x.com con tu sesión iniciada.');
    return;
  }
  // Instancia previa en la misma pestana. Si es la misma version, se muestra.
  // Si es otra, se detiene, se quita su panel y sigue la instancia nueva.
  var replacedVersion = null;
  if (window.__XMS__) {
    var old = window.__XMS__;
    if (old.version === C.version) {
      old.show();
      return;
    }
    replacedVersion = { version: old.version || 'desconocida', clean: !!old.timers };
    try { if (old.stop) old.stop(); } catch (e) { /* instancia vieja */ }
    if (old.timers) {
      Object.keys(old.timers).forEach(function (k) {
        if (old.timers[k]) clearInterval(old.timers[k]);
      });
    }
    var oldHosts = document.querySelectorAll('#' + C.ui.rootId);
    for (var oh = 0; oh < oldHosts.length; oh++) oldHosts[oh].parentNode.removeChild(oldHosts[oh]);
    window.__XMS__ = undefined;
  }

  var SEL = C.selectors;
  var K = C.storage;
  var T = C.timing;
  var INSTANCE_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ------------------------------------------------------------------ */
  /* Errores de control                                                  */
  /* ------------------------------------------------------------------ */

  function WarnError(reason) { this.name = 'WarnError'; this.message = reason; }
  WarnError.prototype = Object.create(Error.prototype);

  // Parada pedida. kind 'user' es el boton Detener, el unico que dice "Detenido por el usuario".
  // kind 'replaced' es otra version cargada en la misma pestana.
  // kind 'lock' (1.1.6): otro proceso tomo el bloqueo mientras este corria.
  var STOP_TEXT = { user: 'Detenido por el usuario', replaced: 'Reemplazado por otra versión', lock: 'Otro proceso tomó el bloqueo' };

  function StopError(kind) {
    this.name = 'StopError';
    this.kind = STOP_TEXT[kind] ? kind : 'user';
    this.message = STOP_TEXT[this.kind];
  }
  StopError.prototype = Object.create(Error.prototype);

  // B1 de 1.1.6: el escaneo no suma cuentas en stallRounds rondas seguidas sin llegar al total.
  // Pausa con el parcial guardado. withRetry no lo reintenta.
  function ScanStallError(reason) { this.name = 'ScanStallError'; this.message = reason; }
  ScanStallError.prototype = Object.create(Error.prototype);

  // La pestana de X quedo oculta durante un proceso. Pausa, no es error ni advertencia.
  function HiddenError() { this.name = 'HiddenError'; this.message = 'Pestaña oculta'; }
  HiddenError.prototype = Object.create(Error.prototype);

  // D-28: error de red en una lectura (GET) durante la cola, fuera de la fase de escritura.
  // No es advertencia: withRetry lo reintenta y, si sigue, la cola pausa con paused_error.
  function ReadNetError(reason, operation) {
    this.name = 'ReadNetError';
    this.message = reason;
    this.operation = operation || '';
  }
  ReadNetError.prototype = Object.create(Error.prototype);

  // Errores que cortan el proceso. withRetry solo reintenta ReadNetError entre ellos.
  function isControlError(e) {
    return e instanceof WarnError || e instanceof StopError || e instanceof HiddenError || e instanceof ReadNetError;
  }

  /* ------------------------------------------------------------------ */
  /* Almacenamiento                                                      */
  /* ------------------------------------------------------------------ */

  function load(key, fallback, store) {
    try {
      var raw = (store || localStorage).getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function save(key, value, store) {
    try {
      (store || localStorage).setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      logMsg('No se pudo guardar ' + key + ': ' + e.message);
      return false;
    }
  }

  function todayKey() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getDaily() {
    var d = load(K.daily, null);
    if (!d || d.date !== todayKey()) {
      d = { date: todayKey(), count: 0 };
      save(K.daily, d);
    }
    return d;
  }

  function incDaily() {
    var d = getDaily();
    d.count += 1;
    save(K.daily, d);
    return d.count;
  }

  function getSessionCount() {
    var s = load(K.session, { count: 0 }, sessionStorage);
    return s.count || 0;
  }

  function incSession() {
    var n = getSessionCount() + 1;
    save(K.session, { count: n }, sessionStorage);
    return n;
  }

  function getHistory() { return load(K.history, []); }

  function addHistory(user, action, status, detail) {
    var h = getHistory();
    h.push({ user: user, action: action, status: status, detail: detail || '', at: new Date().toISOString() });
    if (h.length > C.historyMax) h = h.slice(h.length - C.historyMax);
    return save(K.history, h);
  }

  // Estados que cierran una cuenta: no se vuelve a actuar sobre ella.
  // omitida_te_sigue (B3 de 1.1.6) reemplaza a mutual en las entradas nuevas. mutual sigue
  // valiendo para el historial anterior.
  var FINAL_STATUSES = { ok: true, already: true, mutual: true, omitida_te_sigue: true };

  function doneSet() {
    var set = {};
    getHistory().forEach(function (e) {
      if (e.action === 'unfollow' && FINAL_STATUSES[e.status]) set[e.user.toLowerCase()] = e.status;
    });
    return set;
  }

  function logError(context, message) {
    var list = load(K.errors, []);
    list.push({ context: context, message: message, at: new Date().toISOString() });
    if (list.length > C.errorsMax) list = list.slice(list.length - C.errorsMax);
    save(K.errors, list);
  }

  var scanCache;

  function getScan() {
    if (scanCache === undefined) scanCache = load(K.scan, null);
    return scanCache;
  }

  function getQueue() { return load(K.queue, null); }

  // La cola solo se borra si se descarta o si se queda sin cuentas. reason va al log.
  function saveQueue(q, reason) {
    if (!q || !q.items || q.items.length === 0) {
      var existed = false;
      try {
        existed = localStorage.getItem(K.queue) !== null;
        localStorage.removeItem(K.queue);
      } catch (e) { /* sin acceso */ }
      if (existed) logMsg('Cola borrada: ' + (reason || 'sin cuentas pendientes') + '.');
      return;
    }
    save(K.queue, q);
  }

  // Quita de la cola lo que el historial ya da por cerrado.
  function reconcileQueue() {
    var q = getQueue();
    if (!q) return null;
    var done = doneSet();
    q.items = q.items.filter(function (u) { return !done[u.toLowerCase()]; });
    saveQueue(q, 'todas sus cuentas figuran como cerradas en el historial');
    return q.items.length ? q : null;
  }

  function getPState() {
    return load(K.state, { status: 'idle', reason: '', sinceCooldown: 0, cooldownAt: 0 });
  }

  function setPState(patch) {
    var s = getPState();
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    save(K.state, s);
    return s;
  }

  /* ------------------------------------------------------------------ */
  /* Bloqueo: un solo proceso activo                                     */
  /* ------------------------------------------------------------------ */

  // Ids de los intervalos activos. Se exponen en window.__XMS__ para poder
  // detenerlos si otra version reemplaza a esta instancia.
  var timers = { render: null, heartbeat: null };

  // A2 de 1.1.6: el bloqueo es un latido. xms.lock guarda { owner, ts }. El dueno lo renueva
  // cada LOCK_RENEW_MS. Vale solo si ts tiene menos de LOCK_VALID_MS y el dueno contesta un
  // ping por BroadcastChannel en LOCK_PING_MS. Al contestar, el dueno renueva ts: una pestana
  // oculta con temporizadores frenados sigue siendo duena si esta viva.
  // Reemplaza a C.lockStaleMs, que queda sin uso.
  var LOCK_RENEW_MS = 5000;
  var LOCK_VALID_MS = 15000;
  var LOCK_PING_MS = 700;
  var LOCK_CHANNEL = 'xms.lock';
  var LOCK_STALE_MSG = 'Lock vencido borrado: el proceso anterior no respondía.';
  var lockHeld = false;
  var pongWait = null;

  // owner desde 1.1.6. id en las versiones anteriores.
  function lockOwner(l) { return l ? String(l.owner || l.id || '') : ''; }

  function writeLock() { save(K.lock, { owner: INSTANCE_ID, ts: Date.now() }); }

  function postLock(msg) {
    try { if (PAGE.chan) PAGE.chan.postMessage(msg); } catch (e) { /* canal cerrado */ }
  }

  // Mensajes del canal del bloqueo. Contesta solo si esta instancia tiene el bloqueo y un proceso activo.
  function onLockMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'ping' && m.owner === INSTANCE_ID) {
      if (!lockHeld || !run.active) return;
      writeLock();
      postLock({ type: 'pong', owner: INSTANCE_ID, nonce: m.nonce });
    } else if (m.type === 'pong' && pongWait && m.nonce === pongWait.nonce && m.owner === pongWait.owner) {
      var done = pongWait.resolve;
      pongWait = null;
      done(true);
    }
  }

  // true si owner contesta, false si no, null si no hay canal para preguntar.
  function pingOwner(owner) {
    if (!PAGE.chan) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var nonce = INSTANCE_ID + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      pongWait = { nonce: nonce, owner: owner, resolve: resolve };
      postLock({ type: 'ping', owner: owner, nonce: nonce });
      setTimeout(function () {
        if (pongWait && pongWait.nonce === nonce) { pongWait = null; resolve(false); }
      }, LOCK_PING_MS);
    });
  }

  function lockFresh(l) { return !!l && typeof l.ts === 'number' && Date.now() - l.ts < LOCK_VALID_MS; }

  // 'free': no hay bloqueo. 'mine': lo tiene este proceso. 'busy': lo tiene otro proceso vivo.
  // 'stale': vencido (sin latido reciente o sin respuesta del dueno).
  async function lockState() {
    var l = load(K.lock, null);
    if (!l) return 'free';
    var owner = lockOwner(l);
    if (owner === INSTANCE_ID) return lockHeld && run.active ? 'mine' : 'stale';
    var answer = await pingOwner(owner);
    // Se relee: el dueno pudo liberarlo o renovarlo mientras se esperaba la respuesta.
    var now = load(K.lock, null);
    if (!now) return 'free';
    if (lockOwner(now) !== owner) return 'busy';
    if (answer === null) return lockFresh(now) ? 'busy' : 'stale';
    return answer && lockFresh(now) ? 'busy' : 'stale';
  }

  function clearStaleLock() {
    try { localStorage.removeItem(K.lock); } catch (e) { /* sin acceso */ }
    logMsg(LOCK_STALE_MSG);
  }

  function stopHeartbeat() {
    if (timers.heartbeat) clearInterval(timers.heartbeat);
    timers.heartbeat = null;
  }

  function startHeartbeat() {
    stopHeartbeat();
    timers.heartbeat = setInterval(function () {
      if (!lockHeld || !run.active) { stopHeartbeat(); return; }
      var cur = load(K.lock, null);
      if (cur && lockOwner(cur) !== INSTANCE_ID) {
        // Otro proceso lo dio por vencido y lo tomo: este proceso se pausa sin pisarlo.
        lockHeld = false;
        stopHeartbeat();
        logMsg('Otro proceso tomó el bloqueo. Se pausa este proceso.');
        if (!run.pause) run.pause = 'lock';
        return;
      }
      writeLock();
    }, LOCK_RENEW_MS);
  }

  async function acquireLock() {
    var st = await lockState();
    if (st === 'busy') return false;
    if (st === 'stale') clearStaleLock();
    writeLock();
    lockHeld = true;
    startHeartbeat();
    return true;
  }

  // Se llama en Detener, en el fin de cada proceso (pausa por error, fin de cola, cualquier
  // corte) y en pagehide. Solo borra el bloqueo si es de esta instancia.
  function releaseLock() {
    stopHeartbeat();
    lockHeld = false;
    var l = load(K.lock, null);
    if (l && lockOwner(l) === INSTANCE_ID) {
      try { localStorage.removeItem(K.lock); } catch (e) { /* sin acceso */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Observacion de red                                                  */
  /* ------------------------------------------------------------------ */

  // kind: 'network' (error de red) o '429'. Durante un escaneo, los errores de red
  // no frenan el proceso: los toma scanPass y reintenta.
  // read: error de red en una lectura (D-28). op: operacion (ultimo tramo de la URL).
  var net = { watching: false, flag: null, kind: null, read: false, op: '' };

  function watchedUrl(url) {
    url = String(url || '');
    return C.network.watchPatterns.some(function (p) { return url.indexOf(p) !== -1; });
  }

  // D-28: una llamada es lectura si es GET y no ocurre entre el click de dejar de seguir y
  // su verificacion. Cualquier otro metodo, o cualquier llamada en esa fase, es escritura.
  function isReadCall(method) {
    return String(method || 'GET').toUpperCase() === 'GET' && !(run && run.writing);
  }

  // Prioridad de lo pendiente: 429, despues error de red en escritura, despues en lectura.
  function netRank(kind, read) { return kind === '429' ? 3 : (read ? 1 : 2); }

  function flagNet(reason, kind, read, op) {
    if (!net.watching) return;
    read = kind === 'network' && !!read;
    if (!net.flag || netRank(kind, read) > netRank(net.kind, net.read)) {
      net.flag = reason;
      net.kind = kind;
      net.read = read;
      net.op = op || '';
    }
  }

  function clearNetFlag() { net.flag = null; net.kind = null; net.read = false; net.op = ''; }

  // Error de lectura pendiente durante la cola (D-28). Lo consume y lo devuelve, o null.
  function takeQueueReadError() {
    if (run.kind !== 'queue' || !net.flag || net.kind !== 'network' || !net.read) return null;
    var e = new ReadNetError(net.flag, net.op);
    clearNetFlag();
    return e;
  }

  // Error de red pendiente durante un escaneo. Lo consume y lo devuelve, o null.
  function takeScanNetError() {
    if (run.kind !== 'scan' || !net.flag || net.kind !== 'network') return null;
    var r = net.flag;
    clearNetFlag();
    return r;
  }

  // Observacion de una llamada de red. null si la URL no se vigila. La fase se toma al enviar:
  // una lectura enviada antes del click sigue siendo lectura.
  function netTap(url, method) {
    if (!watchedUrl(url)) return null;
    var read = isReadCall(method);
    return {
      status: function (s) { if (s === 429) flagNet('HTTP 429 en ' + shortUrl(url), '429'); },
      error: function () { flagNet('Error de red en ' + shortUrl(url), 'network', read && !(run && run.writing), shortUrl(url)); }
    };
  }

  /* Enganches de pagina (A2 de 1.1.6) -------------------------------- */

  // Los listeners de la pagina (visibilitychange, pagehide, pageshow), el canal del bloqueo y el
  // parche de fetch y XMLHttpRequest se crean una sola vez por pagina y quedan en
  // window.__xmsActive. Cada instancia nueva solo se anota en window.__xmsActive.inst: volver a
  // cargar el script, o arrancar y detener procesos, no duplica nada.
  function installPageHooks() {
    var A = window.__xmsActive;
    if (A && A.installed) return A;
    A = { installed: true, inst: null, chan: null };
    window.__xmsActive = A;
    var call = function (name, arg) {
      var i = A.inst;
      if (i && typeof i[name] === 'function') return i[name](arg);
      return null;
    };
    document.addEventListener('visibilitychange', function () { call('onVisibility'); });
    window.addEventListener('pagehide', function () { call('onPageHide'); });
    window.addEventListener('pageshow', function (ev) { call('onPageShow', ev); });
    try {
      if (typeof window.BroadcastChannel === 'function') {
        A.chan = new window.BroadcastChannel(LOCK_CHANNEL);
        A.chan.onmessage = function (ev) { call('onLockMsg', ev && ev.data); };
      }
    } catch (e) { A.chan = null; }
    var origFetch = window.fetch;
    if (origFetch) {
      window.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && input.url);
        var method = (init && init.method) || (input && typeof input !== 'string' && input.method) || 'GET';
        var tap = call('netTap', { url: url, method: method });
        var p = origFetch.apply(this, arguments);
        if (!tap) return p;
        return p.then(function (res) {
          if (res) tap.status(res.status);
          return res;
        }, function (err) {
          if (err && err.name !== 'AbortError') tap.error();
          throw err;
        });
      };
    }
    var XO = XMLHttpRequest.prototype.open;
    var XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__xmsUrl = url;
      this.__xmsMethod = method;
      return XO.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var xhr = this;
      var tap = call('netTap', { url: xhr.__xmsUrl, method: xhr.__xmsMethod });
      if (tap) {
        xhr.addEventListener('load', function () { tap.status(xhr.status); });
        xhr.addEventListener('error', function () { tap.error(); });
      }
      return XS.apply(this, arguments);
    };
    return A;
  }

  var PAGE = installPageHooks();
  PAGE.inst = {
    id: INSTANCE_ID,
    onVisibility: function () { onVisibilityChange(); },
    onPageHide: function () { onPageHide(); },
    onPageShow: function (ev) { onPageShow(ev); },
    onLockMsg: function (m) { onLockMsg(m); },
    netTap: function (o) { return netTap(o.url, o.method); }
  };

  function shortUrl(url) {
    try {
      var u = new URL(url, location.origin);
      return u.pathname.split('/').slice(-1)[0] || u.pathname;
    } catch (e) {
      return String(url).slice(0, 60);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Deteccion de advertencias                                           */
  /* ------------------------------------------------------------------ */

  var blockedRe = C.blockedPaths.map(function (p) { return new RegExp(p, 'i'); });
  var warnTexts = C.warningTexts.map(function (t) { return t.toLowerCase(); });

  function detectWarning() {
    // En el escaneo, un error de red no es advertencia: lo reintenta scanPass.
    // En la cola, un error de red en una lectura tampoco (D-28): lo toma guard(true) como
    // ReadNetError. Los errores de red en escrituras y los 429 siguen frenando como antes.
    if (net.flag && !(run.kind === 'scan' && net.kind === 'network') &&
      !(run.kind === 'queue' && net.kind === 'network' && net.read)) return net.flag;
    var path = location.pathname;
    for (var i = 0; i < blockedRe.length; i++) {
      if (blockedRe[i].test(path)) return 'Redirección a ' + path;
    }
    var nodes = document.querySelectorAll([SEL.toast, SEL.alert, SEL.sheetDialog, SEL.errorDetail].join(','));
    for (var j = 0; j < nodes.length; j++) {
      if (nodes[j].closest('#' + C.ui.rootId)) continue;
      var text = (nodes[j].textContent || '').toLowerCase();
      for (var k = 0; k < warnTexts.length; k++) {
        if (text.indexOf(warnTexts[k]) !== -1) return 'Mensaje de X: "' + text.trim().slice(0, 120) + '"';
      }
    }
    return null;
  }

  // run.pause guarda la primera causa de pausa: 'hidden', 'user' o 'replaced'.
  // reading: la espera es una lectura de la pagina (waitFor). Solo ahi un error de lectura
  // pendiente corta como ReadNetError. En las esperas fijas (sleep) queda pendiente y lo toma
  // la siguiente lectura, que es la que se reintenta.
  function guard(reading) {
    if (run.pause === 'hidden') throw new HiddenError();
    if (run.pause) throw new StopError(run.pause);
    var w = detectWarning();
    if (w) throw new WarnError(w);
    if (reading) {
      var rn = takeQueueReadError();
      if (rn) throw rn;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Esperas                                                             */
  /* ------------------------------------------------------------------ */

  function rand(range) {
    return Math.floor(range.min + Math.random() * (range.max - range.min + 1));
  }

  // D-35: registro de precision de las esperas. vis.changes cuenta los cambios de visibilidad
  // para saber si la pestana estuvo oculta en algun momento de una espera o de una vuelta.
  var vis = { changes: 0 };
  var TIMER_LATE_VISIBLE = 1500;
  var TIMER_LATE_HIDDEN = 65000;

  function tabHidden() { return document.visibilityState === 'hidden'; }

  function clockText(ts) {
    var d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // Una linea por espera con etiqueta: inicio, duracion planeada, duracion real y pestana oculta.
  function logWait(label, start, planned, real, hidden, cut) {
    logMsg('Espera "' + label + '": inicio ' + clockText(start) + ', planeada ' + Math.round(planned) + ' ms, real ' + Math.round(real) +
      ' ms, pestaña oculta en algún momento: ' + (hidden ? 'sí' : 'no') + '.' + (cut ? ' Cortada: ' + cut + '.' : ''));
  }

  // quiet: la espera es parte de una ventana mas larga que registra su propia linea (writeDelay
  // con verificacion). El control de retraso de temporizador corre igual.
  function sleep(ms, label, quiet) {
    var start = Date.now();
    var end = start + ms;
    var ch0 = vis.changes;
    var hid0 = tabHidden();
    if (label) { run.waitUntil = end; run.waitLabel = label; }
    return new Promise(function (resolve, reject) {
      var last = start;
      var lastCh = ch0;
      var lastHid = hid0;
      var finish = function (cut) {
        if (label && !quiet) logWait(label, start, ms, Date.now() - start, hid0 || tabHidden() || vis.changes !== ch0, cut);
      };
      (function tick() {
        var now = Date.now();
        if (label) {
          // Retraso de temporizador: una vuelta que tarda mucho mas que los 250 ms pedidos.
          var hidTick = lastHid || tabHidden() || vis.changes !== lastCh;
          var gap = now - last;
          if (gap > (hidTick ? TIMER_LATE_HIDDEN : TIMER_LATE_VISIBLE)) {
            logMsg('Retraso de temporizador: ' + gap + ' ms en una vuelta de la espera "' + label + '" (pestaña ' + (hidTick ? 'oculta' : 'visible') + ').');
          }
          last = now;
          lastCh = vis.changes;
          lastHid = tabHidden();
        }
        try { guard(); } catch (e) { clearWait(label); finish(e.message || 'parada'); reject(e); return; }
        var left = end - Date.now();
        if (left <= 0) { clearWait(label); finish(); resolve(); return; }
        setTimeout(tick, Math.min(250, left));
      })();
    });
  }

  function clearWait(label) {
    if (label) { run.waitUntil = 0; run.waitLabel = ''; }
  }

  function waitFor(fn, timeout, what) {
    var end = Date.now() + timeout;
    return new Promise(function (resolve, reject) {
      (function tick() {
        try { guard(true); } catch (e) { reject(e); return; }
        var v;
        try { v = fn(); } catch (e) { v = null; }
        if (v) { resolve(v); return; }
        if (Date.now() > end) { reject(new Error('Tiempo agotado esperando ' + what)); return; }
        setTimeout(tick, 250);
      })();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Navegacion dentro de la SPA                                          */
  /* ------------------------------------------------------------------ */

  function route(name, user) {
    return C.routes[name].replace('{user}', user);
  }

  function samePath(a, b) {
    return a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();
  }

  function navigate(path) {
    if (samePath(location.pathname, path)) return;
    var link = document.querySelector(SEL.linkByHref.replace('{path}', path));
    if (link && !link.closest('#' + C.ui.rootId)) {
      link.click();
      if (samePath(location.pathname, path)) return;
    }
    history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }

  /* ------------------------------------------------------------------ */
  /* Usuario propio y chequeo de sesion                                  */
  /* ------------------------------------------------------------------ */

  var handleRe = new RegExp(C.handlePattern);
  var reserved = {};
  C.reservedPaths.forEach(function (p) { reserved[String(p).toLowerCase()] = true; });
  var profileLabels = C.profileLabels.map(function (t) { return String(t).trim().toLowerCase(); });

  // Un handle vale solo si cumple handlePattern y no es una ruta reservada.
  function handleFromHref(href) {
    var m = String(href || '').match(handleRe);
    if (!m) return null;
    return reserved[m[1].toLowerCase()] ? null : m[1];
  }

  function toArray(list) { return Array.prototype.slice.call(list || []); }

  // Handles distintos (sin distinguir mayusculas) de los enlaces que pasan el filtro.
  function collectHandles(roots, filter) {
    var found = {};
    roots.forEach(function (root) {
      var links = root.querySelectorAll(SEL.navLink);
      for (var i = 0; i < links.length; i++) {
        var a = links[i];
        if (a.closest('#' + C.ui.rootId) || !filter(a)) continue;
        var handle = handleFromHref(a.getAttribute('href'));
        if (handle) found[handle.toLowerCase()] = handle;
      }
    });
    return Object.keys(found).map(function (k) { return found[k]; });
  }

  // Devuelve { handle } si hay un solo candidato. Si hay cero o varios, handle es null.
  function findMe() {
    var navs = toArray(document.querySelectorAll(SEL.nav));
    var heads = toArray(document.querySelectorAll(SEL.header));
    var byLabel = collectHandles(navs.concat(heads), function (a) {
      return profileLabels.indexOf((a.getAttribute('aria-label') || '').trim().toLowerCase()) !== -1;
    });
    if (byLabel.length === 1) return { handle: byLabel[0], candidates: byLabel };
    if (byLabel.length > 1) return { handle: null, candidates: byLabel };
    var inNav = collectHandles(navs, function () { return true; });
    return { handle: inNav.length === 1 ? inNav[0] : null, candidates: inNav };
  }

  var PF_MSG = {
    host: 'Abrí x.com con tu sesión iniciada.',
    blocked: 'X pidió iniciar sesión o verificar la cuenta. Resolvelo y volvé a ejecutar.',
    nav: 'No se encontró la navegación. Recargá x.com con tu sesión iniciada.',
    me: 'No se encontró el enlace a tu perfil. Revisá que estés logueado y que la ventana no sea muy angosta.'
  };

  function preflight() {
    if (!/(^|\.)(x|twitter)\.com$/.test(location.hostname)) return { ok: false, step: 'host', message: PF_MSG.host };
    var path = location.pathname;
    for (var i = 0; i < blockedRe.length; i++) {
      if (blockedRe[i].test(path)) return { ok: false, step: 'blocked', message: PF_MSG.blocked };
    }
    if (!document.querySelector(SEL.nav)) return { ok: false, step: 'nav', message: PF_MSG.nav };
    var me = findMe();
    if (!me.handle) return { ok: false, step: 'me', message: PF_MSG.me, candidates: me.candidates };
    return { ok: true, step: 'ok', handle: me.handle, message: 'Sesión detectada: @' + me.handle + '.' };
  }

  var pf = null;
  var pfKey = '';

  // Corre el chequeo y lo registra en el log solo cuando cambia el resultado.
  function refreshPreflight() {
    var r = preflight();
    var key = r.ok ? 'ok:' + r.handle.toLowerCase() : r.step;
    if (key !== pfKey) {
      pfKey = key;
      logMsg(r.message);
      if (r.step === 'me' && r.candidates && r.candidates.length > 1) {
        logMsg('Hay más de un perfil posible: @' + r.candidates.join(', @') + '. No se eligió ninguno.');
      }
    }
    pf = r;
    return r;
  }

  /* ------------------------------------------------------------------ */
  /* Escaneo                                                             */
  /* ------------------------------------------------------------------ */

  var followsYouLabels = C.followsYouLabels.map(function (t) { return String(t).trim(); });

  function isFollowsYouText(t) { return followsYouLabels.indexOf(t) !== -1; }

  // Primer elemento dentro de root cuyo texto, sin espacios en los bordes, cumple test.
  // Recorre nodos de texto para no calcular textContent de cada ancestro.
  function findExactText(root, test) {
    if (!root) return null;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var t = (node.nodeValue || '').trim();
      if (!t || !test(t)) continue;
      var el = node.parentElement;
      if (!el || el.closest('#' + C.ui.rootId)) continue;
      if (test((el.textContent || '').trim())) return el;
    }
    return null;
  }

  // Handle de un avatar: primero el alt "@handle", si no sirve el href del enlace mas cercano.
  function avatarHandle(img) {
    var alt = (img.getAttribute('alt') || '').trim();
    if (alt.charAt(0) === '@') {
      var fromAlt = handleFromHref('/' + alt.slice(1));
      if (fromAlt) return fromAlt;
    }
    var a = img.closest('a');
    return a ? handleFromHref(a.getAttribute('href')) : null;
  }

  // Cantidad de handles distintos entre los avatares de el.
  function countHandles(el) {
    var seen = {};
    var n = 0;
    var imgs = el.querySelectorAll(SEL.avatarImg);
    for (var i = 0; i < imgs.length; i++) {
      var hd = avatarHandle(imgs[i]);
      if (hd && !seen[hd.toLowerCase()]) { seen[hd.toLowerCase()] = true; n++; }
    }
    return n;
  }

  // Contenedor de la cuenta: el ancestro mas alto, dentro de main, con un solo handle distinto.
  function cellContainer(img, main) {
    var node = img;
    while (node.parentElement && node.parentElement !== main && main.contains(node.parentElement)) {
      if (countHandles(node.parentElement) > 1) break;
      node = node.parentElement;
    }
    return node;
  }

  // Nombre visible: texto no vacio de un enlace al handle dentro del contenedor.
  function cellName(box, key) {
    var links = box.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      var hd = handleFromHref(links[i].getAttribute('href'));
      var text = (links[i].textContent || '').trim();
      if (hd && hd.toLowerCase() === key && text) return text;
    }
    return '';
  }

  var followingLabels = C.followingLabels.map(function (t) { return String(t).trim(); });
  var ROW_ANCESTORS = 8;

  // La fila es de la lista si, subiendo hasta ocho ancestros sin salir del contenedor
  // de la cuenta, hay un boton o enlace con texto exacto "Siguiendo".
  function hasFollowingButton(img, box) {
    var node = img;
    for (var i = 0; i < ROW_ANCESTORS && node !== box; i++) {
      node = node.parentElement;
      if (!node) break;
    }
    var els = node ? node.querySelectorAll('button, a, [role="button"]') : [];
    for (var j = 0; j < els.length; j++) {
      if (followingLabels.indexOf((els[j].textContent || '').trim()) !== -1) return true;
    }
    return false;
  }

  // ignored (opcional) junta los handles de avatares descartados por no tener el boton.
  function readCells(into, ignored) {
    var main = document.querySelector(SEL.main);
    if (!main) return 0;
    var imgs = main.querySelectorAll(SEL.avatarImg);
    var added = 0;
    for (var i = 0; i < imgs.length; i++) {
      if (imgs[i].closest('#' + C.ui.rootId)) continue;
      var handle = avatarHandle(imgs[i]);
      if (!handle) continue;
      var key = handle.toLowerCase();
      var box = cellContainer(imgs[i], main);
      if (!hasFollowingButton(imgs[i], box)) {
        if (ignored) ignored[key] = handle;
        continue;
      }
      var followsYou = !!findExactText(box, isFollowsYouText);
      if (!into[key]) {
        into[key] = { handle: handle, name: cellName(box, key), followsYou: followsYou };
        added++;
      } else {
        if (followsYou) into[key].followsYou = true;
        if (!into[key].name) into[key].name = cellName(box, key);
      }
    }
    return added;
  }

  // Sin stats revisa el DOM de la lista. Con stats resume la verificacion del escaneo.
  function cellDiag(label, stats) {
    var pre = 'Diagnóstico (' + label + '): ';
    if (!stats) {
      var main = document.querySelector(SEL.main);
      if (!main) return pre + 'main (' + SEL.main + ') no encontró nada.';
      var imgs = main.querySelectorAll(SEL.avatarImg);
      if (imgs.length === 0) return pre + 'avatarImg (' + SEL.avatarImg + ') no encontró nada dentro de main.';
      var valid = 0;
      for (var i = 0; i < imgs.length; i++) if (avatarHandle(imgs[i])) valid++;
      if (valid === 0) return pre + 'avatarImg encontró ' + imgs.length + ' avatares, pero ninguno tiene un handle válido en alt ni en el enlace.';
      return pre + 'main y avatarImg encontraron ' + imgs.length + ' avatares, ' + valid + ' con handle válido.';
    }
    var parts = [stats.read + ' cuentas leídas', stats.marks + ' con marca "' + followsYouLabels.join('" o "') + '"'];
    parts.push(stats.profileCount === null ? 'contador de Siguiendo no leído' : 'contador de Siguiendo ' + stats.profileCount);
    if (stats.marks === 0) parts.push('ninguna marca encontrada');
    return pre + parts.join(', ') + '.';
  }

  // Digitos iniciales del texto, sin puntos, comas ni espacios. "1.234 Siguiendo" da 1234.
  function parseCount(text) {
    var m = String(text || '').replace(/[.,\s]/g, '').match(/^\d+/);
    return m ? parseInt(m[0], 10) : null;
  }

  async function readFollowingCount(me) {
    var path = route('profile', me);
    var target = route('following', me);
    navigate(path);
    // Se espera un enlace con numero. Al venir de la lista de following, X puede seguir
    // mostrando la pestana "Siguiendo" (mismo href, sin numero) antes de dibujar el perfil.
    var count = await waitFor(function () {
      if (!samePath(location.pathname, path)) return null;
      var main = document.querySelector(SEL.main);
      if (!main) return null;
      var links = main.querySelectorAll(SEL.followingCountLink);
      for (var i = 0; i < links.length; i++) {
        if (!samePath(links[i].getAttribute('href') || '', target)) continue;
        var n = parseCount(links[i].textContent);
        if (n !== null) return { n: n };
      }
      return null;
    }, T.navTimeout, 'el contador de Siguiendo en tu perfil');
    return count.n;
  }

  // Copia src en dst por handle, sin la cuenta propia. Si una fila se relee en otra ronda,
  // la marca "Te sigue" y el nombre se completan. Devuelve cuantas cuentas nuevas sumo.
  function mergeAccounts(dst, src, skipKey) {
    var added = 0;
    Object.keys(src).forEach(function (key) {
      if (key === skipKey) return;
      var s = src[key];
      var d = dst[key];
      if (!d) {
        dst[key] = { handle: s.handle, name: s.name, followsYou: s.followsYou };
        added++;
        return;
      }
      if (s.followsYou) d.followsYou = true;
      if (!d.name && s.name) d.name = s.name;
    });
    return added;
  }

  function isAtBottom() {
    return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 100;
  }

  function fmtTotal(total) { return total === null || total === undefined ? '?' : String(total); }

  // B1 de 1.1.6: rondas sin cuentas nuevas antes de pausar un escaneo que no llego al total.
  function stallRounds() { return C.scan.stallRounds > 0 ? C.scan.stallRounds : 8; }

  // La unica pasada del escaneo, desde el inicio de la pagina hasta el final.
  // Devuelve { seen, incomplete }: incomplete es true si se agotaron los reintentos de red.
  // Con resume (estado parcial) arranca con las cuentas ya leidas y sigue la numeracion de
  // rondas. Mientras recorre cuentas ya leidas sin llegar al final, esas rondas no cuentan
  // como rondas sin cuentas nuevas.
  async function scanPass(pass, all, total, me, resume) {
    var tag = 'Pasada ' + pass;
    var seen = resume ? copyAccounts(resume.accounts) : {};
    var ignored = {};
    var skipKey = me.toLowerCase();
    delete seen[skipKey];
    mergeAccounts(all, seen, skipKey);
    // Devuelve cuantas cuentas lleva leidas esta pasada.
    var read = function () {
      readCells(seen, ignored);
      delete seen[skipKey];
      mergeAccounts(all, seen, skipKey);
      return Object.keys(seen).length;
    };
    // Fin de cada ronda: se guarda el estado parcial y se repinta el contador y la lista.
    var progress = function (r) {
      run.scanCount = Object.keys(all).length;
      if (job) { job.round = r; savePartial(); }
      render();
    };

    window.scrollTo(0, 0);
    await sleep(rand(T.readDelay));

    var stall = 0;
    // B1 de 1.1.6: rondas de la racha sin avance en las que el scroll no se movio.
    var stallScroll = 0;
    var lastScrollY = null;
    var extra = 0;
    var netTries = 0;
    var lastSeen = Object.keys(seen).length;
    var incomplete = false;
    var startRound = resume ? (resume.round || 0) + 1 : 1;
    var catchUp = lastSeen > 0;
    if (catchUp) {
      logMsg(tag + ': se reanuda en la ronda ' + startRound + ' con ' + lastSeen + ' cuentas ya leídas. ' +
        'Se recorre la lista desde arriba hasta encontrar cuentas nuevas.');
    }
    var reason = 'corte de seguridad (' + C.scan.maxRounds + ' rondas)';
    var round = startRound - 1;
    for (round = startRound; round <= C.scan.maxRounds; round++) {
      // Error de red pendiente: se espera y se vuelve a leer la misma posicion.
      var netErr = takeScanNetError();
      if (netErr) {
        netTries++;
        if (netTries > C.scan.networkRetries) {
          incomplete = true;
          reason = 'error de red repetido, se agotaron los ' + C.scan.networkRetries + ' reintentos';
          logMsg(tag + ', ronda ' + round + ': ' + netErr + '. Sin reintentos disponibles. La pasada queda incompleta.');
          break;
        }
        logMsg(tag + ', ronda ' + round + ': ' + netErr + '. Reintento de red ' + netTries + ' de ' + C.scan.networkRetries + '.');
        await sleep(rand(C.scan.networkWaitRange), 'Reintento de red');
        continue;
      }

      var nowSeen = read();
      var added = nowSeen - lastSeen;
      lastSeen = nowSeen;
      netTries = 0;
      progress(round);
      var atBottom = isAtBottom();
      if (added > 0) catchUp = false;
      // Al reanudar, recorrer cuentas ya leidas no es estar trabado, salvo al final de la pagina.
      var counts = !(catchUp && !atBottom);
      if (added === 0) { if (counts) stall++; } else { stall = 0; stallScroll = 0; }
      var sy = Math.round(window.scrollY || 0);
      if (added === 0 && counts) {
        if (lastScrollY !== null && sy === lastScrollY) stallScroll++;
        var pageH = document.documentElement.scrollHeight;
        var mainEl = document.querySelector(SEL.main);
        var listH = mainEl ? mainEl.scrollHeight : null;
        logMsg(tag + ', ronda ' + round + ' sin cuentas nuevas: leídas ' + nowSeen + ' de ' + fmtTotal(total) +
          ', al final: ' + (atBottom ? 'sí' : 'no') + ', scroll ' + sy + ' px, altura ' + pageH + ' px.');
        diagWrite('scan_stall', { round: round, read: nowSeen, total: total, atBottom: atBottom, scrollY: sy, pageHeight: pageH, listHeight: listH });
      }
      lastScrollY = sy;
      // a. Llego al contador (o lo paso) y la ultima ronda no agrego cuentas.
      if (total !== null && nowSeen >= total && added === 0) {
        reason = nowSeen === total ? 'la cantidad llegó al contador' : 'la cantidad pasó el contador';
        break;
      }
      if (stall >= C.scan.maxStallRounds && atBottom) {
        if (total !== null && extra < C.scan.endRetries) {
          extra++;
          window.scrollTo(0, document.documentElement.scrollHeight);
          await sleep(rand(C.scan.endWaitRange), 'Espera al final');
          if (net.flag && net.kind === 'network') { stall = 0; continue; }
          var got = read() - lastSeen;
          lastSeen += got;
          progress(round);
          logMsg(tag + ', intento extra ' + extra + ' de ' + C.scan.endRetries + ': ' + got + ' cuentas nuevas en la pasada, leídas ' +
            lastSeen + ' de ' + fmtTotal(total) + '.');
          if (got > 0) stall = 0;
          continue;
        }
        // b. Al final de la pagina, sin intentos extra disponibles (o sin contador).
        reason = total === null ? 'llegó al final, sin contador para comparar' : 'llegó al final y se agotaron los intentos extra';
        break;
      }
      // B1 de 1.1.6: sin avance en stallRounds rondas seguidas y sin llegar al total. Se pausa
      // con el parcial guardado, sin reintentar. Al final de la pagina rigen los intentos extra
      // de arriba, que cortan antes.
      if (total !== null && nowSeen < total && stall >= stallRounds()) {
        throw new ScanStallError('El escaneo no avanza: ' + Object.keys(all).length + ' cuentas leídas de ' + total +
          '. Scroll sin cambios en ' + stallScroll + ' rondas.');
      }
      if (stall >= C.scan.maxStallRounds * 3) {
        reason = C.scan.maxStallRounds * 3 + ' rondas sin cuentas nuevas sin llegar al final';
        break;
      }
      window.scrollBy(0, Math.floor(window.innerHeight * C.scan.scrollFactor));
      await sleep(rand(T.readDelay), 'Lectura');
    }
    if (!incomplete) read();
    progress(Math.min(round, C.scan.maxRounds));

    var n = Object.keys(seen).length;
    var ign = Object.keys(ignored).filter(function (k) { return !seen[k]; }).length;
    logMsg(tag + ' terminada: ' + n + ' cuentas leídas en la pasada, ' + Object.keys(all).length + ' en total, contador ' +
      fmtTotal(total) + '. Motivo: ' + reason + '.');
    logMsg(tag + ': ' + ign + ' avatares ignorados sin botón "' + followingLabels.join('" o "') + '" en su fila.');
    if (total !== null && n > total) {
      logMsg(tag + ': leídas ' + n + ', contador ' + total + ', exceso ' + (n - total) + '.');
    }
    return { seen: seen, incomplete: incomplete };
  }

  // Devuelve { found, incomplete }. resume es el estado parcial, o null.
  async function scanList(kind, me, total, resume) {
    var path = route(kind, me);
    var label = kind;
    navigate(path);
    await waitFor(function () { return samePath(location.pathname, path); }, T.navTimeout, 'la ruta ' + path);
    await sleep(rand(T.readDelay));
    try {
      await waitFor(function () {
        var main = document.querySelector(SEL.main);
        return main && main.querySelector(SEL.avatarImg);
      }, T.navTimeout, 'la lista de ' + label);
    } catch (e) {
      if (!isControlError(e)) logMsg(cellDiag(label));
      throw e;
    }

    // Copia del estado parcial antes de apuntar job.accounts al objeto nuevo.
    resume = resume ? { accounts: copyAccounts(resume.accounts), round: resume.round } : null;
    var found = {};
    // El estado parcial guarda las cuentas leidas en job.accounts, que es este mismo objeto.
    if (job) job.accounts = found;
    run.scanLabel = label;
    // Una sola pasada. Las marcas "Te sigue" se leen en las filas a medida que pasan.
    var p = await scanPass(1, found, total, me, resume);
    if (Object.keys(found).length === 0) logMsg(cellDiag(label));
    return { found: found, incomplete: p.incomplete };
  }

  async function withRetry(context, fn) {
    var attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (e) {
        // Una cuenta sin verificar no se reintenta: se salta. Un click sin confirmacion
        // verificable tampoco: un reintento volveria a hacer click.
        // Un error de lectura (D-28) si se reintenta: solo ocurre antes del click.
        var readErr = e instanceof ReadNetError;
        // La verificacion posterior (D-36) tampoco: ya hubo un click.
        // Un escaneo trabado (B1 de 1.1.6) tampoco: pausa sin reintentar en silencio.
        if (!readErr && (isControlError(e) || e instanceof UnverifiedError || e instanceof UnconfirmedError || e instanceof VerifyError ||
          e instanceof ScanStallError)) throw e;
        if (attempt >= T.maxRetries) {
          // El error de lectura lo registra processQueue al pausar la cola.
          if (!readErr) logError(context, e.message);
          throw e;
        }
        var wait = T.retryBase * Math.pow(T.retryFactor, attempt);
        attempt++;
        logMsg(context + ': ' + e.message + '. Reintento ' + attempt + ' de ' + T.maxRetries + '.');
        await sleep(wait, 'Reintento');
      }
    }
  }

  // Lee el contador sin cortar el escaneo si falla. Devuelve el numero o null.
  async function tryFollowingCount(me) {
    try {
      return await readFollowingCount(me);
    } catch (e) {
      if (isControlError(e)) throw e;
      logMsg('No se pudo leer el contador de Siguiendo: ' + e.message);
      return null;
    }
  }

  /* Estado parcial del escaneo ---------------------------------------- */

  // Escaneo en curso. Se guarda en xms.scan como parcial al final de cada ronda,
  // y queda guardado si el escaneo se pausa, se detiene o se corta.
  // phase: 'list' mientras se lee la lista, 'end' cuando la pasada ya termino.
  var job = null;

  function copyAccounts(src) {
    var out = {};
    Object.keys(src || {}).forEach(function (k) {
      var s = src[k];
      out[k] = { handle: s.handle, name: s.name, followsYou: !!s.followsYou };
    });
    return out;
  }

  // Non-mutuals de un conjunto de cuentas, ordenados por handle.
  function splitAccounts(accounts) {
    var keys = Object.keys(accounts);
    var mutuals = 0;
    var nonMutuals = [];
    keys.forEach(function (key) {
      var f = accounts[key];
      if (f.followsYou) { mutuals++; return; }
      nonMutuals.push({ handle: f.handle, name: f.name });
    });
    nonMutuals.sort(function (a, b) { return a.handle.toLowerCase() < b.handle.toLowerCase() ? -1 : 1; });
    return { read: keys.length, mutuals: mutuals, nonMutuals: nonMutuals };
  }

  function partialReason(read, total) {
    return 'Escaneo parcial: leídas ' + read + ' de ' + fmtTotal(total) +
      '. Apretá Reanudar escaneo para seguir o Escanear following para arrancar de cero.';
  }

  // Escribe el estado parcial en xms.scan. extra agrega campos (pausedReason, pendingCount).
  function savePartial(extra) {
    if (!job) return;
    var acc = copyAccounts(job.accounts);
    delete acc[job.me.toLowerCase()];
    var sp = splitAccounts(acc);
    var scan = {
      me: job.me,
      at: job.startedAt,
      updatedAt: new Date().toISOString(),
      partial: true,
      phase: job.phase,
      pass: job.pass,
      round: job.round,
      incomplete: !!job.incomplete,
      accounts: acc,
      followingCount: sp.read,
      followersCount: null,
      mutualsCount: sp.mutuals,
      profileFollowingCount: job.profileCount,
      profileFollowingCountEnd: null,
      baseChanged: job.baseChanged || null,
      nonMutuals: sp.nonMutuals,
      verified: false,
      verifyReason: partialReason(sp.read, job.profileCount)
    };
    if (extra) Object.keys(extra).forEach(function (k) { scan[k] = extra[k]; });
    save(K.scan, scan);
    scanCache = scan;
    return scan;
  }

  function jobFromScan(scan) {
    return {
      me: scan.me,
      startedAt: scan.at,
      profileCount: scan.profileFollowingCount,
      pass: scan.pass || 1,
      round: scan.round || 0,
      phase: scan.phase === 'end' ? 'end' : 'list',
      incomplete: !!scan.incomplete,
      baseChanged: scan.baseChanged || null,
      accounts: copyAccounts(scan.accounts)
    };
  }

  // Pausa o corte de un escaneo: el parcial queda guardado con el motivo.
  function keepPartial(reason) {
    if (!job) return null;
    var scan = savePartial({ pausedReason: reason, pausedAt: new Date().toISOString() });
    logMsg('Escaneo parcial guardado: ' + scan.followingCount + ' cuentas leídas de ' + fmtTotal(scan.profileFollowingCount) +
      ', pasada ' + scan.pass + ', ronda ' + scan.round + '. Motivo: ' + reason + '.');
    job = null;
    return scan;
  }

  // resumeFrom es el escaneo parcial guardado, o null para arrancar de cero.
  async function doScan(resumeFrom) {
    var me = run.me;
    if (!me) throw new Error(PF_MSG.me);
    // El contador se lee antes de escanear: da el total para el progreso y los intentos extra.
    run.scanLabel = 'contador';
    if (!resumeFrom) {
      var prev = getScan();
      if (prev && prev.partial) {
        logMsg('Se descarta el escaneo parcial anterior (' + prev.followingCount + ' cuentas leídas). Se arranca de cero.');
      }
      // El parcial vacio reemplaza al anterior desde el primer momento.
      job = { me: me, startedAt: new Date().toISOString(), profileCount: null, pass: 1, round: 0, phase: 'list',
        incomplete: false, baseChanged: null, accounts: {} };
      savePartial();
      logMsg('Leyendo el contador de Siguiendo de tu perfil.');
      var firstCount = await tryFollowingCount(me);
      job.profileCount = firstCount;
      savePartial();
      logMsg('Contador de Siguiendo: ' + fmtTotal(firstCount) + '. Escaneando following de @' + me + '.');
    } else {
      job = jobFromScan(resumeFrom);
      run.scanCount = Object.keys(job.accounts).length;
      run.scanTotal = job.profileCount;
      logMsg('Releyendo el contador de Siguiendo para reanudar el escaneo.');
      var nowCount = await tryFollowingCount(me);
      var read0 = Object.keys(job.accounts).length;
      if (read0 === 0 && job.round === 0 && job.phase === 'list') {
        // Pausa antes de leer cuentas: no hay nada que mezclar, se toma el contador de ahora.
        logMsg('Contador al reanudar: ' + fmtTotal(nowCount) + '. Todavía no había cuentas leídas, se toma este contador.');
        job.profileCount = nowCount;
      } else if (nowCount !== null && nowCount === job.profileCount) {
        logMsg('Contador al reanudar: ' + nowCount + ', igual al inicial. Se sigue desde las ' + read0 + ' cuentas ya leídas.');
      } else if (resumeFrom.pendingCount !== undefined && nowCount === resumeFrom.pendingCount) {
        // Segundo toque de Reanudar escaneo con el mismo contador: el usuario eligio continuar.
        job.baseChanged = { from: job.profileCount, to: nowCount };
        logMsg('Elegiste continuar con las ' + read0 + ' cuentas ya leídas. El contador de referencia pasa de ' +
          fmtTotal(job.profileCount) + ' a ' + fmtTotal(nowCount) + '.');
        job.profileCount = nowCount;
      } else {
        // El contador cambio entre la pausa y la reanudacion: no se sigue sin preguntar.
        var ask = 'El contador de Siguiendo cambió entre la pausa y la reanudación: ' + fmtTotal(job.profileCount) +
          ' al empezar, ' + fmtTotal(nowCount) + ' ahora. No se sigue sin tu decisión. ' +
          'Tocá Escanear following para arrancar de cero, o Reanudar escaneo otra vez para continuar con las ' +
          read0 + ' cuentas ya leídas.';
        savePartial({ pendingCount: nowCount, pausedReason: resumeFrom.pausedReason || '', pausedAt: resumeFrom.pausedAt || '' });
        job = null;
        setStatus('scan_check', ask);
        return;
      }
    }
    var profileCount = job.profileCount;
    run.scanTotal = profileCount;
    savePartial();

    var result;
    if (job.phase === 'list') {
      // Cada intento, incluido un reintento por error, sigue desde las cuentas ya leidas.
      result = await withRetry('Escaneo following', function () {
        var hasData = Object.keys(job.accounts).length > 0 || job.round > 0;
        return scanList('following', me, profileCount, hasData ? job : null);
      });
      job.incomplete = result.incomplete;
      job.phase = 'end';
      savePartial();
    } else {
      logMsg('La pasada ya había terminado antes de la pausa. Se sigue con el contador final.');
      result = { found: job.accounts, incomplete: job.incomplete };
    }
    var following = result.found;
    // La cuenta propia no cuenta como seguida.
    delete following[me.toLowerCase()];

    var keys = Object.keys(following);
    var mutuals = 0;
    var nonMutuals = [];
    keys.forEach(function (key) {
      var f = following[key];
      if (f.followsYou) { mutuals++; return; }
      nonMutuals.push({ handle: f.handle, name: f.name });
    });
    nonMutuals.sort(function (a, b) { return a.handle.toLowerCase() < b.handle.toLowerCase() ? -1 : 1; });
    logMsg('Following: ' + keys.length + ' cuentas, ' + mutuals + ' te siguen.');

    // Contador al final, para detectar cambios durante el escaneo.
    run.scanLabel = 'contador';
    logMsg('Releyendo el contador de Siguiendo de tu perfil.');
    var endCount = await tryFollowingCount(me);
    logMsg('Contador al inicio: ' + fmtTotal(profileCount) + '. Contador al final: ' + fmtTotal(endCount) + '.');

    // Verificacion de cordura, despues de la pasada y de los intentos extra.
    // Las cuentas leidas tienen que ser exactamente iguales al contador del inicio, y el
    // contador final tiene que coincidir con el del inicio.
    var reasons = [];
    if (mutuals === 0) reasons.push(VERIFY_MSG.noMarks);
    if (result.incomplete) reasons.push(VERIFY_MSG.network);
    if (profileCount === null || endCount === null) reasons.push(VERIFY_MSG.noCount);
    else {
      if (profileCount !== keys.length) {
        reasons.push('Se leyeron ' + keys.length + ' cuentas y tu perfil dice ' + profileCount + ' siguiendo. Revisá antes de actuar.');
      }
      if (endCount !== profileCount) reasons.push(VERIFY_MSG.countChanged);
    }
    logMsg(cellDiag('following', { read: keys.length, marks: mutuals, profileCount: profileCount }));

    var scan = {
      me: me,
      at: new Date().toISOString(),
      followingCount: keys.length,
      followersCount: null,
      mutualsCount: mutuals,
      profileFollowingCount: profileCount,
      profileFollowingCountEnd: endCount,
      nonMutuals: nonMutuals,
      baseChanged: job.baseChanged || null,
      verified: reasons.length === 0,
      verifyReason: reasons.join(' ')
    };
    save(K.scan, scan);
    scanCache = scan;
    job = null;
    selected = {};
    if (scan.verified) logMsg('Escaneo verificado. Non-mutuals: ' + nonMutuals.length + '.');
    else logMsg('Escaneo sin verificar. ' + scan.verifyReason);
  }

  var VERIFY_MSG = {
    noMarks: "No se encontró ninguna marca 'Te sigue'. Sin esa marca no se puede verificar a los mutuals.",
    noCount: 'No se pudo leer el contador de Siguiendo de tu perfil. Revisá antes de actuar.',
    oldScan: 'El escaneo guardado es de una versión anterior y no está verificado. Escaneá de nuevo.',
    network: 'Error de red repetido al leer la lista.',
    countChanged: 'El contador de Siguiendo cambió durante el escaneo. Volvé a escanear.'
  };

  // Motivo por el que el escaneo no habilita acciones, o '' si esta verificado.
  function verifyReason(scan) {
    if (!scan) return 'Primero escaneá tu cuenta.';
    if (scan.verified === true) return '';
    return scan.verifyReason || VERIFY_MSG.oldScan;
  }

  /* ------------------------------------------------------------------ */
  /* Dejar de seguir                                                     */
  /* ------------------------------------------------------------------ */

  function isDisabled(btn) {
    return btn.disabled || btn.getAttribute('aria-disabled') === 'true';
  }

  // Cuenta que no se pudo verificar: se saca de la cola actual sin click y sin sumar a nada.
  function UnverifiedError(detail) { this.name = 'UnverifiedError'; this.message = detail; }
  UnverifiedError.prototype = Object.create(Error.prototype);

  // Click de dejar de seguir sin confirmacion verificable: el dialogo no aparecio tras el click,
  // o tras confirmar la cuenta sigue con su disparador. No se reintenta (un reintento seria un
  // segundo click): la cola queda en pausa por error.
  function UnconfirmedError(detail) { this.name = 'UnconfirmedError'; this.message = detail; }
  UnconfirmedError.prototype = Object.create(Error.prototype);

  // Verificacion posterior sin evidencia positiva de "dejada de seguir" (D-36): la cola queda en
  // pausa por error, sin mas clicks. No se reintenta.
  function VerifyError(detail) { this.name = 'VerifyError'; this.message = detail; }
  VerifyError.prototype = Object.create(Error.prototype);

  var VERIFY_AMBIGUOUS = 'No se pudo verificar después de dejar de seguir. Revisar a mano.';
  var VERIFY_NOFOLLOW = 'No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir.';

  var UNVERIFIED_RESUME = 'No se pudo verificar al reanudar. Revisar a mano.';
  var UNVERIFIED_ACTION = 'No se encontró el botón de dejar de seguir en el perfil. Revisar a mano.';

  var unfollowPrefixes = C.unfollowAriaPrefixes.map(function (t) { return String(t).toLowerCase(); });
  var confirmLabels = C.confirmUnfollowLabels.map(function (t) { return String(t).trim(); });
  var cancelLabels = C.cancelLabels.map(function (t) { return String(t).trim(); });
  var followLabels = (C.followLabels || []).map(function (t) { return String(t).trim(); });

  function btnText(b) { return (b.textContent || '').trim(); }

  // Botones "Seguir" dentro de main (texto exacto de followLabels). Solo se leen como evidencia:
  // nunca se hace click en ellos, porque seguirian a la cuenta.
  function followButtons() {
    var main = document.querySelector(SEL.main);
    if (!main) return [];
    return toArray(main.querySelectorAll(SEL.button)).filter(function (b) {
      return !b.closest('#' + C.ui.rootId) && followLabels.indexOf(btnText(b)) !== -1;
    });
  }

  // Botones de dejar de seguir dentro de main: texto exacto de followingLabels y aria-label
  // que empieza con un prefijo de unfollowAriaPrefixes. Devuelve [{ btn, handle }].
  function unfollowTriggers() {
    var main = document.querySelector(SEL.main);
    if (!main) return [];
    var out = [];
    var btns = main.querySelectorAll(SEL.button);
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.closest('#' + C.ui.rootId)) continue;
      if (followingLabels.indexOf(btnText(b)) === -1) continue;
      var label = (b.getAttribute('aria-label') || '').trim();
      for (var j = 0; j < unfollowPrefixes.length; j++) {
        if (label.toLowerCase().indexOf(unfollowPrefixes[j]) !== 0) continue;
        var hd = label.slice(unfollowPrefixes[j].length).trim();
        out.push({ btn: b, handle: hd });
        break;
      }
    }
    return out;
  }

  // { trigger, others }: trigger es el boton cuyo handle coincide con la cuenta objetivo.
  // others son los handles de disparadores que no coinciden.
  function findTrigger(handle) {
    var key = handle.toLowerCase();
    var res = { trigger: null, others: [] };
    unfollowTriggers().forEach(function (t) {
      if (t.handle.toLowerCase() === key) { if (!res.trigger) res.trigger = t.btn; }
      else res.others.push(t.handle);
    });
    return res;
  }

  // Dialogo de confirmacion abierto: [role="dialog"] con un boton de confirmLabels.
  function confirmDialog() {
    var dialogs = document.querySelectorAll(SEL.dialog);
    for (var i = 0; i < dialogs.length; i++) {
      if (dialogs[i].closest('#' + C.ui.rootId)) continue;
      var btns = dialogs[i].querySelectorAll(SEL.button);
      var confirm = null;
      var cancel = null;
      for (var j = 0; j < btns.length; j++) {
        var t = btnText(btns[j]);
        if (!confirm && confirmLabels.indexOf(t) !== -1) confirm = btns[j];
        if (!cancel && cancelLabels.indexOf(t) !== -1) cancel = btns[j];
      }
      if (confirm) return { dialog: dialogs[i], confirm: confirm, cancel: cancel };
    }
    return null;
  }

  // Cierra el dialogo de confirmacion con "Cancelar". Si no esta ese boton, no hace ningun
  // click y devuelve false: la cola queda en pausa por error.
  async function cancelDialog(handle) {
    var d = confirmDialog();
    if (!d) return true;
    if (!d.cancel) {
      logMsg('Diálogo de confirmación abierto al reanudar, sin botón "' + cancelLabels.join('" ni "') + '". No se hace ningún click.');
      return false;
    }
    logMsg('Diálogo de confirmación abierto al reanudar. Se toca "' + btnText(d.cancel) + '". Motivo: la acción sobre @' + handle +
      ' no se confirmó, la cuenta sigue seguida y se repite la acción completa.');
    diagClick('cancel', d.cancel, handle);
    d.cancel.click();
    try {
      await waitFor(function () { return !confirmDialog(); }, T.elementTimeout, 'que se cierre el diálogo de confirmación');
      logMsg('Diálogo de confirmación cerrado.');
      return true;
    } catch (e) {
      if (isControlError(e)) throw e;
      return false;
    }
  }

  // Espera el perfil de handle: ruta, "@handle" exacto en main y un disparador (propio o ajeno).
  // Devuelve { found, others, followsYou }. found false: el perfil cargo sin disparador propio.
  // Si el perfil no carga, lanza error comun (reintentos).
  async function openProfile(handle) {
    var path = route('profile', handle);
    var at = '@' + handle.toLowerCase();
    var isHandleText = function (t) { return t.toLowerCase() === at; };
    var loaded = function () {
      if (!samePath(location.pathname, path)) return false;
      var main = document.querySelector(SEL.main);
      return !!(main && findExactText(main, isHandleText));
    };
    navigate(path);
    await waitFor(loaded, T.navTimeout, 'el perfil de @' + handle);
    var f;
    try {
      await waitFor(function () {
        if (!loaded()) return false;
        f = findTrigger(handle);
        return f.trigger || f.others.length;
      }, T.navTimeout, 'el botón de dejar de seguir de @' + handle);
    } catch (e) {
      if (isControlError(e)) throw e;
    }
    f = findTrigger(handle);
    return {
      found: !!f.trigger,
      others: f.others,
      followsYou: !!findExactText(document.querySelector(SEL.main), isFollowsYouText)
    };
  }

  function mismatchError(handle, others) {
    var msg = 'El botón de dejar de seguir de @' + handle + ' no coincide: el aria-label nombra a @' + others.join(', @') +
      '. No se hizo click.';
    logError('Disparador', msg);
    return new Error(msg);
  }

  // Devuelve { result: 'mutual' } (sin escritura) o { result: 'ok', detail, win } solo con
  // evidencia positiva de que la cuenta se dejo de seguir (D-36). win es la ventana de writeDelay
  // de la ultima confirmacion: processQueue espera lo que le falte antes de la siguiente cuenta.
  // Lanza UnverifiedError si el perfil cargo sin el boton de dejar de seguir.
  async function unfollowOne(handle) {
    var p = await openProfile(handle);
    // Verificacion previa: la marca "Te sigue" en el perfil la vuelve mutual, sin click.
    if (p.followsYou) return { result: 'mutual' };
    if (!p.found && p.others.length) throw mismatchError(handle, p.others);
    if (!p.found) throw new UnverifiedError(UNVERIFIED_ACTION);

    // B4 de 1.1.6: antes del click, lo que falte de writeDelay desde el ultimo click que escribio,
    // tambien despues de Reanudar o de recargar. En el flujo normal ya paso y no espera nada.
    await waitWriteGap();
    var trigger = findTrigger(handle).trigger;
    if (!trigger) throw new Error('El botón de dejar de seguir de @' + handle + ' desapareció antes del click.');
    if (isDisabled(trigger)) throw new WarnError('Botón de dejar de seguir deshabilitado en @' + handle);

    // Una lectura fallida pendiente se reintenta antes del click, nunca despues.
    guard(true);
    // Fase de escritura (D-28): desde el click hasta la verificacion, cualquier error de red
    // cuenta como escritura y frena como advertencia, igual que antes.
    run.writing = true;
    try {
      var retries = 0;
      var win = await clickAndConfirm(handle, trigger);
      for (;;) {
        // D-36: la verificacion corre dentro de la espera de writeDelay que empezo con la confirmacion.
        var v = await verifyAfterUnfollow(handle);
        if (v.state === 'unfollowed') {
          logMsg('@' + handle + ': verificado. Evidencia: botón "' + v.label + '" en el perfil y ningún botón de dejar de seguir de @' + handle +
            '. Clicks de reintento: ' + retries + '.');
          return { result: 'ok', detail: 'evidencia: followLabels en main, sin disparador de @' + handle + ', reintentos: ' + retries, win: win };
        }
        if (v.state === 'ambiguous') {
          if (v.noFollow) logMsg('@' + handle + ': ' + VERIFY_NOFOLLOW);
          logMsg('@' + handle + ': verificación sin resultado claro: ' + v.why + '. No se hace ningún click.');
          throw new VerifyError('@' + handle + ': ' + VERIFY_AMBIGUOUS);
        }
        // 'following': el disparador del mismo handle sigue en el perfil.
        if (retries >= 1) {
          throw new VerifyError('@' + handle + ': después del reintento la cuenta sigue con el botón "' + followingLabels.join('" o "') +
            '" de @' + handle + '. No se hacen más clicks.');
        }
        logMsg('@' + handle + ': después de confirmar sigue seguida. Evidencia: botón "' + followingLabels.join('" o "') + '" con aria-label "' +
          C.unfollowAriaPrefixes[0] + handle + '". Se reintenta el click una sola vez, después de la espera.');
        // Cada click que escribe pasa por la espera de writeDelay antes del siguiente.
        await finishWriteWindow(win);
        await waitWriteGap();
        var again = findTrigger(handle).trigger;
        if (!again) {
          logMsg('@' + handle + ': el botón de dejar de seguir ya no está antes del reintento. No se hace ningún click.');
          throw new VerifyError('@' + handle + ': ' + VERIFY_AMBIGUOUS);
        }
        if (isDisabled(again)) throw new WarnError('Botón de dejar de seguir deshabilitado en @' + handle);
        retries++;
        logMsg('@' + handle + ': reintento ' + retries + ' de 1 del click de dejar de seguir.');
        win = await clickAndConfirm(handle, again);
      }
    } finally {
      run.writing = false;
    }
  }

  // Click en el disparador y en "Dejar de seguir" del dialogo. Espera que el dialogo se cierre.
  // Devuelve la ventana de writeDelay que arranca con la confirmacion: { start, planned, ch0, hid0 }.
  async function clickAndConfirm(handle, trigger) {
    diagClick('trigger', trigger, handle);
    trigger.click();
    await sleep(rand(T.clickSettle));
    var d;
    try {
      d = await waitFor(confirmDialog, T.elementTimeout, 'el diálogo de confirmación de X');
    } catch (e) {
      if (isControlError(e)) throw e;
      throw new UnconfirmedError('@' + handle + ': después del click en "' + btnText(trigger) + '" no apareció el diálogo de confirmación de X.');
    }
    if (isDisabled(d.confirm)) throw new WarnError('Confirmación deshabilitada en @' + handle);
    diagClick('confirm', d.confirm, handle);
    d.confirm.click();
    var win = { start: Date.now(), planned: rand(T.writeDelay), ch0: vis.changes, hid0: tabHidden() };
    // B4 de 1.1.6: el click que escribe queda en xms.state con su writeDelay.
    setPState({ lastWriteAt: win.start, lastWriteDelay: win.planned });
    run.waitUntil = win.start + win.planned;
    run.waitLabel = 'Próxima acción';

    // El dialogo tiene que cerrarse. Si sigue abierto, no se reintenta (D-25).
    try {
      await waitFor(function () { return !confirmDialog(); }, T.confirmTimeout, 'que se cierre el diálogo de confirmación de @' + handle);
    } catch (e) {
      if (isControlError(e)) throw e;
      throw new UnconfirmedError('@' + handle + ': después de confirmar en el diálogo, el diálogo de confirmación siguió abierto.');
    }
    return win;
  }

  // D-36: lee el perfil despues de confirmar, sin clicks. 'unfollowed' apenas hay evidencia
  // positiva: boton de followLabels en main y ningun disparador de handle. Si no aparece en
  // confirmTimeout, se clasifica lo ultimo que se vio: solo el disparador es 'following';
  // cualquier otra cosa es 'ambiguous'.
  async function verifyAfterUnfollow(handle) {
    var path = route('profile', handle);
    var at = '@' + handle.toLowerCase();
    var isHandleText = function (t) { return t.toLowerCase() === at; };
    var snap = null;
    var look = function () {
      var main = document.querySelector(SEL.main);
      var loaded = samePath(location.pathname, path) && !!(main && findExactText(main, isHandleText));
      var fb = loaded ? followButtons() : [];
      snap = { loaded: loaded, follow: fb.length ? btnText(fb[0]) : '', trigger: loaded && !!findTrigger(handle).trigger };
      return snap.loaded && snap.follow && !snap.trigger;
    };
    navigate(path);
    try {
      await waitFor(look, T.confirmTimeout, 'la evidencia de dejar de seguir en @' + handle);
      return { state: 'unfollowed', label: snap.follow };
    } catch (e) {
      if (isControlError(e)) throw e;
    }
    look();
    if (!snap.loaded) return { state: 'ambiguous', why: 'el perfil no cargó' };
    if (snap.trigger && !snap.follow) return { state: 'following' };
    if (snap.trigger) return { state: 'ambiguous', why: 'aparecen el botón de seguir y el de dejar de seguir' };
    return { state: 'ambiguous', noFollow: true, why: 'no aparece ni el botón de seguir ni el de dejar de seguir' };
  }

  // Termina la ventana de writeDelay de una confirmacion: espera lo que falte (nunca la acorta)
  // y registra la espera completa, con la verificacion adentro.
  async function finishWriteWindow(win) {
    var left = win.start + win.planned - Date.now();
    if (left > 0) await sleep(left, 'Próxima acción', true);
    clearWait('Próxima acción');
    var real = Date.now() - win.start;
    logWait('Próxima acción', win.start, win.planned, real, win.hid0 || tabHidden() || vis.changes !== win.ch0);
    noteWriteWait(real);
  }

  // B4 de 1.1.6: espera hasta lastWriteAt + writeDelay de ese click (xms.state). Nunca mas que
  // writeDelay.max, por si el reloj cambio. Devuelve los ms esperados.
  async function waitWriteGap() {
    var s = getPState();
    if (!s.lastWriteAt) return 0;
    var gap = typeof s.lastWriteDelay === 'number' ? s.lastWriteDelay : T.writeDelay.min;
    var left = Math.min(s.lastWriteAt + gap - Date.now(), T.writeDelay.max);
    if (left <= 0) return 0;
    logMsg('Falta completar writeDelay desde el último click que escribió (' + clockText(s.lastWriteAt) + '): se esperan ' + Math.round(left) + ' ms antes del click.');
    await sleep(left, 'Próxima acción');
    return left;
  }

  // Mediciones del proceso para el tiempo total aproximado (D-37).
  function noteWriteWait(ms) {
    run.writeWaits.push(ms);
    if (run.writeWaits.length > 10) run.writeWaits = run.writeWaits.slice(-10);
  }

  // Solo lectura, para la cuenta interrumpida. 'following' solo si aparece el disparador con
  // el handle correcto. Cualquier otro resultado es 'unknown': nunca devuelve "ya no la seguis".
  async function readFollowState(handle) {
    var t0 = Date.now();
    logMsg('Revisando el perfil de @' + handle + ' antes de retomar la acción.');
    var p;
    try {
      p = await openProfile(handle);
    } catch (e) {
      if (isControlError(e)) throw e;
      logMsg('@' + handle + ': el perfil no cargó (' + e.message + ').');
      return 'unknown';
    }
    var secs = Math.round((Date.now() - t0) / 1000);
    if (p.found) {
      logMsg('@' + handle + ': todavía la seguís. Evidencia: botón "' + followingLabels.join('" o "') + '" con aria-label "' +
        C.unfollowAriaPrefixes[0] + handle + '". ' + secs + ' s.');
      return 'following';
    }
    logMsg('@' + handle + ': sin evidencia del estado. ' + (p.others.length ? 'Disparadores de otras cuentas: @' + p.others.join(', @') + '. ' : 'Sin botón de dejar de seguir. ') + secs + ' s.');
    return 'unknown';
  }

  function buildTargets(mode) {
    var scan = getScan();
    if (!scan) return null;
    var done = doneSet();
    var pending = scan.nonMutuals.filter(function (u) { return !done[u.handle.toLowerCase()]; });
    if (mode === 'all') return pending.map(function (u) { return u.handle; });
    if (mode === 'selected') return pending.filter(function (u) { return selected[u.handle.toLowerCase()]; }).map(function (u) { return u.handle; });
    if (mode === 'except') return pending.filter(function (u) { return !selected[u.handle.toLowerCase()]; }).map(function (u) { return u.handle; });
    return [];
  }

  // Cuenta una accion ok para el cooldown.
  function countForCooldown() {
    return setPState({ sinceCooldown: (getPState().sinceCooldown || 0) + 1 });
  }

  // Corte de seguridad: cuentas de accion normal seguidas sin boton de dejar de seguir.
  // No es un tope: frena la cola para que revises la pestana.
  var UNVERIFIED_RUN_MAX = 3;
  var NOBUTTON_MSG = 'Pausado: 3 cuentas seguidas sin botón de dejar de seguir. Revisá la pestaña y reanudá.';

  // D-28: pausa por una lectura que siguio fallando. La cola guardada no se toca.
  function pauseOnReadError(e) {
    var op = e.operation || e.message;
    logError('Lectura ' + op, e.message);
    setStatus('paused_error', 'Pausado por error de lectura: ' + op + '. La cola queda guardada. Revisá la pestaña y apretá Reanudar cola.');
  }

  // opts.resumed: la cola arranco desde Reanudar cola. Solo en ese caso, y solo antes de
  // la primera accion, se revisa si el dialogo de confirmacion quedo abierto.
  async function processQueue(opts) {
    var checkSheet = !!(opts && opts.resumed);
    var ps = getPState();
    if (!ps.cooldownAt) ps = setPState({ sinceCooldown: 0, cooldownAt: rand(T.cooldownEvery) });

    for (;;) {
      var q = reconcileQueue();
      if (!q) break;

      var handle = q.items[0];
      setStatus('running', 'Procesando @' + handle + '. Quedan ' + q.items.length + '.');

      // Se reinicia en cada vuelta: con var y sin valor, conservaria el de la cuenta anterior
      // y se saltaria unfollowOne (bug de 1.0.6).
      var result = null;
      var detail = '';
      var win = null;
      var inAction = false;
      var wasInterrupted = false;
      try {
        // Si la pestana ya esta oculta o hubo Detener, se pausa antes de empezar la accion.
        guard();
        // Al reanudar, un dialogo de confirmacion abierto se cancela antes de seguir. Cancelar
        // deja la cuenta seguida: nunca se registra ok por esa revision, se repite la accion.
        var sheetOpen = checkSheet && !!confirmDialog();
        checkSheet = false;
        if (sheetOpen && !(await cancelDialog(handle))) {
          var sheetMsg = 'Pausado por error: el diálogo de confirmación de X sigue abierto antes de procesar @' + handle +
            ' y no apareció "' + cancelLabels.join('" ni "') + '". No se hace ningún click. Cerralo a mano y apretá Reanudar cola.';
          logError('Diálogo de confirmación', sheetMsg);
          setStatus('paused_error', sheetMsg);
          return;
        }
        inAction = true;
        // Un dialogo cancelado cuenta como accion interrumpida aunque la cola no lo marque.
        wasInterrupted = sheetOpen || !!(q.interrupted && q.interrupted.toLowerCase() === handle.toLowerCase());
        if (wasInterrupted) {
          // Accion interrumpida por una parada: se revisa el perfil antes de repetirla.
          // Es una lectura: un error de red se reintenta igual que en la accion (D-28).
          var state = await withRetry('Revisar @' + handle, function () { return readFollowState(handle); });
          if (state === 'following') {
            logMsg('@' + handle + ': la acción interrumpida no se completó. Se repite completa: click, confirmación y verificación.');
          } else {
            result = 'unverified';
            detail = UNVERIFIED_RESUME;
          }
        }
        if (!result) {
          var r = await withRetry('Dejar de seguir @' + handle, function () { return unfollowOne(handle); });
          result = r.result;
          detail = r.detail || '';
          win = r.win || null;
        }
      } catch (e) {
        // D-28: lectura fallida tras los reintentos. Fue antes de cualquier click, asi que la
        // cuenta queda primera tal como estaba: sin historial, sin contadores y sin marca.
        if (e instanceof ReadNetError) {
          pauseOnReadError(e);
          return;
        }
        // Parada en medio de una accion (pestana oculta, Detener o advertencia): queda
        // interrumpida y se revisa al reanudar. Desde 1.1.5 una advertencia despues de
        // confirmar ya no registra ok: falta la evidencia positiva de D-36.
        if (isControlError(e) && inAction) {
          var why = e instanceof HiddenError || e instanceof StopError ? e.message : 'Advertencia';
          addHistory(handle, 'unfollow', 'interrupted', why);
          // B2 de 1.1.6: el resultado va al log antes de guardar la cola.
          logMsg('@' + handle + ': acción interrumpida (' + why.toLowerCase() + '). Queda primera en la cola.');
          q.interrupted = handle;
          saveQueue(q);
          throw e;
        }
        if (e instanceof HiddenError) throw e;
        if (e instanceof WarnError || e instanceof StopError) throw e;
        if (e instanceof UnverifiedError) {
          result = 'unverified';
          // En una cuenta interrumpida, el disparador ausente despues de la revision se
          // informa como falta de verificacion al reanudar.
          detail = wasInterrupted ? UNVERIFIED_RESUME : e.message;
        } else if (e instanceof VerifyError) {
          // D-36: sin evidencia positiva despues del click. Sin mas clicks y sin ok.
          // La cuenta queda primera en la cola.
          logError('Dejar de seguir @' + handle, e.message);
          addHistory(handle, 'unfollow', 'error', e.message);
          setStatus('paused_error', 'Pausado por error: ' + e.message + ' No se hacen más clicks. Revisá el perfil y apretá Reanudar cola.');
          return;
        } else if (e instanceof UnconfirmedError) {
          // Sin reintento y sin otro click. La cuenta queda primera en la cola.
          var unconfMsg = 'Pausado por error: ' + e.message + ' No se reintenta ni se vuelve a hacer click. Revisá el perfil y apretá Reanudar cola.';
          logError('Dejar de seguir @' + handle, e.message);
          addHistory(handle, 'unfollow', 'error', e.message);
          setStatus('paused_error', unconfMsg);
          return;
        } else {
          addHistory(handle, 'unfollow', 'error', e.message);
          setStatus('paused_error', 'Falló @' + handle + ' tras ' + T.maxRetries + ' reintentos: ' + e.message);
          return;
        }
      }

      // Primero el historial, despues la cola. Si algo corta entre ambos,
      // reconcileQueue limpia la cola en la siguiente vuelta. unverified no es estado final:
      // se saca de esta cola, pero una cola nueva la vuelve a incluir.
      // B3 de 1.1.6: la cuenta que te sigue queda como omitida_te_sigue (antes mutual).
      addHistory(handle, 'unfollow', result === 'mutual' ? 'omitida_te_sigue' : result, detail);
      // R5 de 1.1.5 y B2 de 1.1.6: la linea del resultado (ok, sin verificar u omitida) va antes
      // de saveQueue, que escribe "Cola borrada" si la cola se vacia.
      if (result === 'ok') {
        logMsg('Dejaste de seguir a @' + handle + '.');
      } else if (result === 'unverified') {
        logMsg('@' + handle + ': cuenta sin verificar, se salta. Motivo: ' + detail + ' Queda en el historial como unverified y no suma a ningún contador.');
      } else {
        logMsg('@' + handle + ' te sigue. Se omite.');
      }
      q.items.shift();
      delete q.interrupted;
      saveQueue(q, 'cola terminada');
      if (result !== 'unverified') markRow(handle, result);

      // Contador del corte de seguridad. Solo cuentan las acciones normales: una interrumpida
      // no suma ni lo vuelve a 0.
      var run3 = 0;
      if (!wasInterrupted) {
        run3 = result === 'unverified' ? (getPState().unverifiedRun || 0) + 1 : 0;
        setPState({ unverifiedRun: run3 });
      }

      if (result === 'ok') {
        incSession();
        incDaily();
        ps = countForCooldown();
        // D-37: contador "Durante unfollow" de la cola actual.
        setPState({ queueOk: (getPState().queueOk || 0) + 1 });
      } else if (result === 'unverified') {
        // Resumen de la cola (B3 de 1.1.6). No es un contador de acciones.
        setPState({ queueUnverified: (getPState().queueUnverified || 0) + 1 });
      } else {
        setPState({ queueFollowsYou: (getPState().queueFollowsYou || 0) + 1 });
      }
      render();

      var pending = reconcileQueue();

      // Corte de seguridad antes de la siguiente cuenta. No toca el cooldown. Reanudar sigue
      // con la siguiente cuenta y el contador arranca de 0. Rige tambien si la tercera era la
      // ultima de la cola (D-24): en ese caso la cola queda en pausa por error.
      if (run3 >= UNVERIFIED_RUN_MAX) {
        setPState({ unverifiedRun: 0 });
        logMsg('Corte de seguridad: ' + UNVERIFIED_RUN_MAX + ' cuentas seguidas sin botón de dejar de seguir (la última, @' + handle +
          '). Motivo: puede haber cambiado la interfaz, el idioma o la sesión. La cola queda en pausa.');
        setStatus(pending ? 'paused_nobutton' : 'paused_error', NOBUTTON_MSG);
        return;
      }

      if (!pending) break;

      // D-36: la espera de writeDelay arranco con la confirmacion y tiene la verificacion
      // adentro. Aca corre lo que le falte: nunca termina antes de writeDelay.
      if (result === 'ok' && win) await finishWriteWindow(win);

      if (result === 'ok' && ps.sinceCooldown >= ps.cooldownAt) {
        var cd = rand(T.cooldownDuration);
        setStatus('cooldown', 'Cooldown de ' + fmtTime(cd) + ' después de ' + ps.sinceCooldown + ' acciones.');
        var cdStart = Date.now();
        await sleep(cd, 'Cooldown');
        run.cooldowns.push(Date.now() - cdStart);
        ps = setPState({ sinceCooldown: 0, cooldownAt: rand(T.cooldownEvery) });
        logMsg('Cooldown terminado. Próximo cooldown en ' + ps.cooldownAt + ' acciones.');
        setStatus('running', '');
        // D-14: la espera base corre tambien despues de un cooldown.
        var baseStart = Date.now();
        await sleep(rand(T.writeDelay), 'Próxima acción');
        noteWriteWait(Date.now() - baseStart);
      } else if (result !== 'ok') {
        await sleep(rand(T.readDelay), 'Lectura');
      }
    }
    setStatus('idle', 'Cola terminada. ' + queueSummary());
  }

  // Resumen de la cola actual (B3 de 1.1.6), desde los contadores de xms.state.
  function queueSummary() {
    var s = getPState();
    return 'Resumen: ' + (s.queueOk || 0) + ' dejadas de seguir, ' + (s.queueFollowsYou || 0) + ' omitidas porque te siguen, ' +
      (s.queueUnverified || 0) + ' sin verificar.';
  }

  /* ------------------------------------------------------------------ */
  /* Ejecucion de procesos                                               */
  /* ------------------------------------------------------------------ */

  var run = {
    active: false,
    starting: false,      // pidiendo el bloqueo (A2 de 1.1.6)
    kind: '',
    pause: null,          // primera causa de pausa: 'hidden', 'user' (Detener) o 'replaced'
    writing: false,       // entre el click de dejar de seguir y su verificacion (D-28)
    waitUntil: 0,
    waitLabel: '',
    scanCount: 0,
    scanLabel: '',
    scanTotal: null,
    me: null,
    writeWaits: [],       // duraciones reales de las ultimas 10 esperas de writeDelay (D-37)
    cooldowns: []         // duraciones reales de los cooldowns de este proceso (D-37)
  };

  var selected = {};

  function setStatus(status, reason) {
    setPState({ status: status, reason: reason || '' });
    if (reason) logMsg(reason);
    render();
  }

  // Como llego un click, para el log: mouse, teclado o sintetico (no lo hizo una persona).
  function clickVia(ev) {
    if (!ev) return 'sin evento';
    if (ev.isTrusted === false) return 'click sintético';
    return ev.detail === 0 ? 'teclado' : 'mouse';
  }

  // Unico camino para iniciar un escaneo. Solo lo llaman los botones
  // "Escanear following" y "Reanudar escaneo".
  var SCAN_ORIGINS = { 'Escanear following': true, 'Reanudar escaneo': true };
  var scanToken = null;

  function startScan(origin, ev) {
    if (!SCAN_ORIGINS[origin]) { logMsg('Inicio de escaneo rechazado: origen no permitido (' + origin + ').'); return; }
    if (run.active) { logMsg('Ya hay un proceso activo.'); return; }
    var resumeFrom = null;
    if (origin === 'Reanudar escaneo') {
      var scan = getScan();
      if (!scan || !scan.partial) { logMsg('No hay escaneo parcial para reanudar.'); render(); return; }
      var check = refreshPreflight();
      if (check.ok && scan.me.toLowerCase() !== check.handle.toLowerCase()) {
        logMsg('No se puede reanudar: el escaneo parcial es de @' + scan.me + ' y la sesión es de @' + check.handle + '.');
        return;
      }
      resumeFrom = scan;
      logMsg('Botón Reanudar escaneo (' + clickVia(ev) + '). Escaneo parcial: ' + scan.followingCount + ' cuentas leídas de ' +
        fmtTotal(scan.profileFollowingCount) + ', pasada ' + (scan.pass || 1) + ', ronda ' + (scan.round || 0) + '.');
    } else {
      logMsg('Botón Escanear following (' + clickVia(ev) + ').');
    }
    scanToken = origin;
    startProcess('scan', function () { return doScan(resumeFrom); });
  }

  async function startProcess(kind, fn) {
    // Un escaneo solo arranca con el token que deja startScan.
    var token = scanToken;
    scanToken = null;
    if (kind === 'scan' && !token) { logMsg('Inicio de escaneo rechazado: no vino de Escanear following ni de Reanudar escaneo.'); return; }
    if (run.active || run.starting) { logMsg('Ya hay un proceso activo.'); return; }
    var check = refreshPreflight();
    if (!check.ok) { logMsg('No se puede iniciar: ' + check.message); render(); return; }
    run.me = check.handle;
    if (isHidden()) { logMsg('No se puede iniciar con la pestaña de X oculta.'); return; }
    // El bloqueo puede preguntar al dueno (A2 de 1.1.6): mientras tanto no arranca otro proceso.
    run.starting = true;
    render();
    var got = false;
    try { got = await acquireLock(); } finally { run.starting = false; }
    if (!got) { logMsg('Hay otro proceso activo en otra pestaña.'); render(); return; }
    run.active = true;
    run.kind = kind;
    run.pause = null;
    run.writeWaits = [];
    run.cooldowns = [];
    clearNetFlag();
    net.watching = true;
    // A1 de 1.1.6: el tipo de proceso queda en xms.state para la reconciliacion al recargar.
    setPState({ kind: kind });
    setStatus('running', '');
    diagStart();
    try {
      await fn();
      if (getPState().status === 'running') setStatus('idle', kind === 'scan' ? 'Escaneo terminado.' : '');
    } catch (e) {
      // Un escaneo que no termino deja su estado parcial guardado, con el motivo.
      var kept = kind === 'scan' ? keepPartial(e.message || 'error') : null;
      var partialTxt = kept ? ' Se guardó el escaneo parcial (' + kept.followingCount + ' cuentas leídas). Apretá Reanudar escaneo para seguir.' : '';
      if (e instanceof WarnError) {
        setStatus('stopped_warning', 'Detenido por advertencia: ' + e.message + '. Revisá tu cuenta antes de reanudar.' + partialTxt);
        logError(kind, e.message);
      } else if (e instanceof ScanStallError) {
        // B1 de 1.1.6: pausa sin reintento, con el parcial guardado.
        setStatus('paused_error', e.message + partialTxt);
        logError(kind, e.message);
      } else if (e instanceof StopError && e.kind === 'lock') {
        setStatus('paused_error', 'Pausado: otro proceso tomó el bloqueo.' + (kind === 'scan' ? partialTxt : ' La cola queda guardada. Apretá Reanudar cola para seguir.'));
      } else if (e instanceof StopError && e.kind === 'replaced') {
        setStatus('paused_replaced', 'Pausado: se cargó otra versión en esta pestaña.' +
          (kind === 'scan' ? partialTxt : ' La cola queda guardada.'));
      } else if (e instanceof StopError) {
        // Detener pausa: la cola o el escaneo parcial quedan guardados y se reanudan con su boton.
        setStatus('paused_user', kind === 'scan'
          ? 'Escaneo detenido por el usuario (Detener).' + partialTxt
          : 'Detenido por el usuario (Detener). La cola queda guardada. Apretá Reanudar cola para seguir.');
      } else if (e instanceof ReadNetError) {
        // Lectura fallida fuera de una cuenta (D-28): misma pausa que dentro de processQueue.
        pauseOnReadError(e);
      } else if (e instanceof HiddenError) {
        setStatus('paused_hidden', kind === 'scan' ? HIDDEN_MSG.scan + partialTxt : HIDDEN_MSG.queue);
      } else {
        setStatus('paused_error', 'Error: ' + e.message + partialTxt);
        logError(kind, e.message);
      }
    } finally {
      // C8 de 1.1.6: el diagnostico se apaga en Detener, pausa por error y fin de cola: todos pasan por aca.
      diagStop();
      job = null;
      net.watching = false;
      run.active = false;
      run.kind = '';
      run.pause = null;
      run.writing = false;
      run.waitUntil = 0;
      run.scanCount = 0;
      run.scanTotal = null;
      run.scanLabel = '';
      releaseLock();
      render();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pausa por pestana oculta                                            */
  /* ------------------------------------------------------------------ */

  var HIDDEN_MSG = {
    scan: 'Pausado por pestaña oculta durante el escaneo.',
    queue: 'Pausado por pestaña oculta. La cola queda guardada. Volvé a la pestaña y apretá Reanudar cola.',
    notice: 'Si salís de la pestaña de X, el proceso se pausa.'
  };

  function pauseOnHidden() { return !!(C.behavior && C.behavior.pauseOnHidden); }

  function isHidden() { return pauseOnHidden() && document.visibilityState === 'hidden'; }

  // D-35: cada cambio de visibilidad cuenta para el registro de esperas y, con un proceso
  // activo, queda en el log con la hora.
  // D-07 (inactivo con behavior.pauseOnHidden en false): al ocultarse la pestana se marca la
  // pausa. La toma guard() antes de la siguiente lectura o accion. Volver a la pestana no
  // reanuda nada: se reanuda con el boton.
  // Desde 1.1.6 el listener es el de la pagina (installPageHooks), creado una sola vez.
  function onVisibilityChange() {
    vis.changes++;
    diagWrite('visibility', { visibilityState: document.visibilityState });
    if (run.active) logMsg(tabHidden() ? 'Pestaña oculta.' : 'Pestaña visible.');
    if (!isHidden() || !run.active || run.pause) return;
    run.pause = 'hidden';
    logMsg('La pestaña de X quedó oculta durante ' + (run.kind === 'scan' ? 'el escaneo' : 'la cola de acciones') +
      '. Se pausa el proceso. Motivo: pestaña oculta.');
  }

  // A2 de 1.1.6: al salir de la pagina (recarga, cierre) se libera el bloqueo y se apaga el
  // diagnostico. xms.state queda como estaba: la pagina siguiente lo reconcilia (A1).
  function onPageHide() {
    diagStop();
    releaseLock();
  }

  // Pagina restaurada desde la cache del navegador con un proceso vivo: vuelve a tomar el bloqueo.
  function onPageShow(ev) {
    if (!ev || !ev.persisted || !run.active || lockHeld) return;
    writeLock();
    lockHeld = true;
    startHeartbeat();
  }

  /* ------------------------------------------------------------------ */
  /* Diagnostico del segundo plano (C de 1.1.6)                          */
  /* ------------------------------------------------------------------ */

  // Solo registra. No hace clicks, no llama a focus() ni a scrollIntoView(), no modifica el DOM
  // de X y no cambia esperas ni estados (C10). Se crea al arrancar un proceso y se apaga al
  // terminar (C8). Los registros van a localStorage xms.diag.
  var DG = C.diagnostics || {};
  var DIAG_KEY = 'xms.diag';
  var DIAG_ANIM_MAX = 50;
  var DIAG_AFTER_MS = [500, 8000];
  var ANIM_EVENTS = ['transitionstart', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationcancel'];
  var diag = { on: false, observer: null, animOn: false, animCount: 0, probe: null, rafId: null, rafTimer: null, timers: [] };

  function msClock() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + '.' + String(d.getMilliseconds()).padStart(3, '0');
  }

  // Una entrada { t, ev, hidden, ...datos }. Descarta las mas viejas por encima de maxEntries.
  function diagWrite(ev, data) {
    if (!diag.on) return;
    try {
      var raw = localStorage.getItem(DIAG_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      var e = { t: msClock(), ev: ev, hidden: tabHidden() };
      if (data) Object.keys(data).forEach(function (k) { e[k] = data[k]; });
      list.push(e);
      var max = DG.maxEntries > 0 ? DG.maxEntries : 400;
      if (list.length > max) list = list.slice(list.length - max);
      localStorage.setItem(DIAG_KEY, JSON.stringify(list));
    } catch (err) { /* sin espacio o sin acceso: el diagnostico no frena nada */ }
  }

  function dialogNodes() {
    return toArray(document.querySelectorAll(SEL.dialog)).filter(function (d) { return !d.closest('#' + C.ui.rootId); });
  }

  function shortText(el, n) { return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, n); }

  function dialogsIn(node) {
    if (!node || node.nodeType !== 1) return [];
    if (node.matches && node.matches(SEL.dialog)) return [node];
    return node.querySelectorAll ? toArray(node.querySelectorAll(SEL.dialog)) : [];
  }

  // C5: dialogos que entran y salen del DOM. C6: con algun dialogo presente se escuchan las animaciones.
  function onDiagMutations(records) {
    if (!diag.on) return;
    try {
      records.forEach(function (r) {
        toArray(r.addedNodes).forEach(function (n) {
          dialogsIn(n).forEach(function (d) {
            diag.animCount = 0;
            diagWrite('dialog_add', { dialogCount: dialogNodes().length, text: shortText(d, 60) });
          });
        });
        toArray(r.removedNodes).forEach(function (n) {
          dialogsIn(n).forEach(function (d) {
            diagWrite('dialog_remove', { dialogCount: dialogNodes().length, text: shortText(d, 60) });
          });
        });
      });
      if (dialogNodes().length) animOn(); else animOff();
    } catch (e) { /* el diagnostico no frena nada */ }
  }

  function onDiagAnim(e) {
    if (!diag.on || diag.animCount >= DIAG_ANIM_MAX) return;
    diag.animCount++;
    var t = e.target;
    var cls = t && t.getAttribute ? (t.getAttribute('class') || '') : '';
    diagWrite('anim', { type: e.type, className: String(cls).slice(0, 60) });
  }

  function animOn() {
    if (diag.animOn) return;
    ANIM_EVENTS.forEach(function (n) { document.addEventListener(n, onDiagAnim, true); });
    diag.animOn = true;
  }

  function animOff() {
    if (!diag.animOn) return;
    ANIM_EVENTS.forEach(function (n) { document.removeEventListener(n, onDiagAnim, true); });
    diag.animOn = false;
  }

  // C4: sonda de requestAnimationFrame con setTimeout encadenado. Sin respuesta en rafTimeoutMs,
  // rafDelayMs null.
  function probeRaf() {
    diag.probe = null;
    if (!diag.on) return;
    var t0 = Date.now();
    var done = false;
    var finish = function (delay) {
      if (done) return;
      done = true;
      if (diag.rafTimer) { clearTimeout(diag.rafTimer); diag.rafTimer = null; }
      if (delay === null && diag.rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        try { window.cancelAnimationFrame(diag.rafId); } catch (e) { /* sin raf */ }
      }
      diag.rafId = null;
      diagWrite('raf', { rafDelayMs: delay });
      if (diag.on) diag.probe = setTimeout(probeRaf, DG.probeEveryMs > 0 ? DG.probeEveryMs : 2000);
    };
    diag.rafTimer = setTimeout(function () { diag.rafTimer = null; finish(null); }, DG.rafTimeoutMs > 0 ? DG.rafTimeoutMs : 5000);
    try {
      diag.rafId = window.requestAnimationFrame(function () { finish(Date.now() - t0); });
    } catch (e) { diag.rafId = null; }
  }

  // C7: antes de cada click que escribe, y a los 500 y 8000 ms, el estado del dialogo y de los botones.
  function diagClick(label, btn, handle) {
    if (!diag.on) return;
    try {
      diagWrite('click', { label: label, dialogPresent: dialogNodes().length > 0 });
      DIAG_AFTER_MS.forEach(function (ms) {
        var id = setTimeout(function () {
          diag.timers = diag.timers.filter(function (x) { return x !== id; });
          if (!diag.on) return;
          var cd = confirmDialog();
          diagWrite('click_after', {
            label: label,
            afterMs: ms,
            dialogPresent: dialogNodes().length > 0,
            triggerPresent: !!(handle && findTrigger(handle).trigger),
            confirmBtnPresent: !!(cd && cd.confirm),
            btnConnected: !!(btn && btn.isConnected),
            btnDisabled: !!(btn && btn.isConnected && isDisabled(btn)),
            confirmBtnDisabled: !!(cd && cd.confirm && isDisabled(cd.confirm))
          });
        }, ms);
        diag.timers.push(id);
      });
    } catch (e) { /* el diagnostico no frena nada */ }
  }

  // C8: window.__xmsDiagActive evita dos diagnosticos a la vez en la pagina.
  function diagStart() {
    if (!DG.enabled || diag.on) return;
    var prev = window.__xmsDiagActive;
    if (prev && prev.owner !== INSTANCE_ID && typeof prev.stop === 'function') {
      try { prev.stop(); } catch (e) { /* instancia vieja */ }
    }
    diag.on = true;
    diag.animCount = 0;
    window.__xmsDiagActive = { owner: INSTANCE_ID, stop: diagStop };
    try {
      diag.observer = new MutationObserver(onDiagMutations);
      diag.observer.observe(document.body, { childList: true, subtree: true });
    } catch (e) { diag.observer = null; }
    if (dialogNodes().length) animOn();
    diag.probe = setTimeout(probeRaf, DG.probeEveryMs > 0 ? DG.probeEveryMs : 2000);
    logMsg('Diagnóstico activo: registros en localStorage xms.diag.');
    diagWrite('diag_on', { kind: run.kind });
  }

  function diagStop() {
    if (!diag.on) return;
    diagWrite('diag_off', { kind: run.kind });
    diag.on = false;
    if (diag.observer) { try { diag.observer.disconnect(); } catch (e) { /* sin observer */ } }
    diag.observer = null;
    animOff();
    if (diag.probe) clearTimeout(diag.probe);
    diag.probe = null;
    if (diag.rafTimer) clearTimeout(diag.rafTimer);
    diag.rafTimer = null;
    if (diag.rafId !== null && typeof window.cancelAnimationFrame === 'function') {
      try { window.cancelAnimationFrame(diag.rafId); } catch (e) { /* sin raf */ }
    }
    diag.rafId = null;
    diag.timers.forEach(function (id) { clearTimeout(id); });
    diag.timers = [];
    if (window.__xmsDiagActive && window.__xmsDiagActive.owner === INSTANCE_ID) window.__xmsDiagActive = null;
    logMsg('Diagnóstico apagado.');
  }

  var MODE_TEXT = { all: 'todos los non-mutuals', selected: 'solo los seleccionados', except: 'todos menos los seleccionados' };

  // Crear una cola con otra pendiente pide confirmacion, con el mismo esquema que Descartar:
  // el primer toque arma (8 s) y el segundo toque del mismo boton borra la anterior y crea la nueva.
  var replaceArmed = null;
  var replaceMode = null;
  var START_TEXT = {
    all: 'Dejar de seguir a todos los non-mutuals',
    selected: 'Dejar de seguir a los seleccionados',
    except: 'Dejar de seguir a todos menos los seleccionados'
  };
  var START_BTN = { all: 'btnAll', selected: 'btnSel', except: 'btnExc' };

  function cancelReplace() {
    if (replaceArmed) clearTimeout(replaceArmed);
    replaceArmed = null;
    replaceMode = null;
    Object.keys(START_BTN).forEach(function (m) { if (ui[START_BTN[m]]) ui[START_BTN[m]].textContent = START_TEXT[m]; });
    if (ui.replaceMsg) ui.replaceMsg.textContent = '';
  }

  // Rotulo de una cola parcial (D-27): N non-mutuals en la cola, M del contador del perfil.
  function partialQueueLabel(q) {
    return 'Cola parcial: ' + q.total + ' de ' + fmtTotal(q.source.total);
  }

  function startQueue(mode) {
    if (run.active) { cancelReplace(); logMsg('Ya hay un proceso activo.'); return; }
    var confirmed = !!replaceArmed && replaceMode === mode;
    cancelReplace();
    var check = refreshPreflight();
    if (!check.ok) { logMsg('No se puede iniciar: ' + check.message); render(); return; }
    var scan = getScan();
    // D-27: un escaneo parcial con non-mutuals leidas alcanza para crear una cola parcial.
    var partial = !!(scan && scan.partial);
    if (partial) {
      if (!scan.nonMutuals || scan.nonMutuals.length === 0) { logMsg('No hay non-mutuals leídas en el escaneo parcial.'); render(); return; }
    } else {
      var vr = verifyReason(scan);
      if (vr) { logMsg('No se puede iniciar: ' + vr); render(); return; }
    }
    var targets = buildTargets(mode);
    if (!targets) { logMsg('Primero escaneá tu cuenta.'); return; }
    if (targets.length === 0) { logMsg('No hay cuentas para procesar con esa opción.'); return; }
    var prev = reconcileQueue();
    if (prev && !confirmed) {
      cancelDiscard();
      replaceMode = mode;
      ui[START_BTN[mode]].textContent = 'Confirmar';
      ui.replaceMsg.textContent = 'Hay una cola pendiente de ' + prev.items.length + ' cuentas (modo ' +
        (MODE_TEXT[prev.mode] || prev.mode) + '). Crear una nueva la borra. Tocá Confirmar para continuar.';
      replaceArmed = setTimeout(cancelReplace, 8000);
      return;
    }
    if (prev) saveQueue(null, 'reemplazada por una nueva (' + prev.items.length + ' cuentas pendientes)');
    // Referencia del escaneo de origen: Reanudar cola valida contra esto, no contra xms.scan.
    // Una cola parcial guarda ademas el contador del perfil (M de "Cola parcial: N de M").
    // Terminar el escaneo despues no la amplia: para el resto hay que crear otra cola.
    var source = { me: scan.me, at: scan.at, nonMutuals: scan.nonMutuals.length };
    if (partial) {
      source.partial = true;
      source.total = scan.profileFollowingCount === undefined ? null : scan.profileFollowingCount;
    }
    var nq = { mode: mode, items: targets, total: targets.length, createdAt: new Date().toISOString(), source: source };
    saveQueue(nq);
    setPState({ unverifiedRun: 0, queueOk: 0, queueFollowsYou: 0, queueUnverified: 0 });
    logMsg('Cola creada: ' + targets.length + ' cuentas, modo ' + MODE_TEXT[mode] + '.' + (partial ? ' ' + partialQueueLabel(nq) +
      '. Sale de un escaneo parcial: terminar el escaneo no la amplía.' : ''));
    startProcess('queue', function () { return processQueue({ resumed: false }); });
  }

  // Reanuda desde cualquier pausa. Limpia los estados residuales antes de arrancar.
  // Nunca inicia un escaneo: solo arranca processQueue.
  function resumeQueue(ev) {
    if (run.active) { logMsg('No se puede reanudar: hay un proceso activo.'); return; }
    run.pause = null;
    clearNetFlag();
    cancelDiscard();
    cancelReplace();
    logMsg('Botón Reanudar cola (' + clickVia(ev) + ').');
    var raw = getQueue();
    if (raw && raw.source) {
      // La cola valida contra su escaneo de origen: un escaneo parcial guardado despues no la bloquea.
      var check = refreshPreflight();
      if (!check.ok) { logMsg('No se puede reanudar: ' + check.message); render(); return; }
      if (String(raw.source.me).toLowerCase() !== check.handle.toLowerCase()) {
        logMsg('No se puede reanudar: la cola salió del escaneo de @' + raw.source.me + ' y la sesión es de @' + check.handle + '.');
        render(); return;
      }
    } else if (raw) {
      // Cola sin referencia (versiones anteriores): criterio de la 1.1.1.
      var vr = verifyReason(getScan());
      if (vr) { logMsg('No se puede reanudar: ' + vr); render(); return; }
    }
    var q = reconcileQueue();
    if (!q) { logMsg('No hay cola pendiente.'); render(); return; }
    logMsg('Reanudando la cola: ' + q.items.length + ' cuentas pendientes' + (q.interrupted ? ', con @' + q.interrupted + ' interrumpida' : '') + '.');
    startProcess('queue', function () { return processQueue({ resumed: true }); });
  }

  // Descartar pide confirmacion en el panel: el primer toque arma, el segundo borra.
  var discardArmed = null;

  function cancelDiscard() {
    if (discardArmed) clearTimeout(discardArmed);
    discardArmed = null;
    if (ui.btnDiscard) ui.btnDiscard.textContent = 'Descartar cola';
    if (ui.discardMsg) ui.discardMsg.textContent = '';
  }

  function discardQueue() {
    if (run.active) return;
    var q = getQueue();
    if (!q || !q.items || !q.items.length) { cancelDiscard(); return; }
    cancelReplace();
    if (!discardArmed) {
      ui.btnDiscard.textContent = 'Confirmar descarte';
      ui.discardMsg.textContent = 'Se borran ' + q.items.length + ' cuentas pendientes. Tocá "Confirmar descarte" para seguir.';
      discardArmed = setTimeout(cancelDiscard, 8000);
      return;
    }
    cancelDiscard();
    saveQueue(null, 'descartada por el usuario');
    selected = {};
    renderList();
    setStatus('idle', 'Cola descartada.');
  }

  // Detener: el unico camino que escribe "Detenido por el usuario".
  // Si ya habia otra causa de pausa (pestana oculta), se conserva la primera.
  function stopProcess(ev) {
    if (!run.active) return;
    logMsg('Botón Detener (' + clickVia(ev) + ').');
    if (!run.pause) run.pause = 'user';
    // A2 de 1.1.6: Detener libera el bloqueo en el acto, sin esperar que el proceso termine de cortar.
    releaseLock();
  }

  // Otra version cargada en la misma pestana detiene esta instancia con su propio motivo.
  function stopReplaced() {
    if (!run.active) return;
    logMsg('Se cargó otra versión en esta pestaña. Se pausa el proceso. Motivo: reemplazo de versión.');
    if (!run.pause) run.pause = 'replaced';
  }

  /* ------------------------------------------------------------------ */
  /* Interfaz                                                            */
  /* ------------------------------------------------------------------ */

  var ui = {};

  // Log persistente: ultimas logMax lineas en localStorage (xms.log).
  function loadLog() {
    var l = load(K.log, []);
    return Array.isArray(l) ? l.slice(-C.logMax) : [];
  }

  var logLines = loadLog();

  function pad2(n) { return String(n).padStart(2, '0'); }

  function logMsg(text) {
    var d = new Date();
    var ts = pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + ' ' +
      pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    var line = ts + '  ' + text;
    // Se relee antes de escribir por si otra pestana agrego lineas.
    logLines = loadLog();
    logLines.push(line);
    if (logLines.length > C.logMax) logLines = logLines.slice(logLines.length - C.logMax);
    // Sin save(): si falla, save llama a logMsg y entraria en bucle.
    try { localStorage.setItem(K.log, JSON.stringify(logLines)); } catch (e) { /* sin espacio o sin acceso */ }
    renderLog();
  }

  function renderLog() {
    if (!ui.log) return;
    ui.log.textContent = logLines.join('\n');
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function copyLog() {
    var text = loadLog().join('\n');
    var fail = function () {
      try {
        var sel = window.getSelection();
        sel.removeAllRanges();
        var range = document.createRange();
        range.selectNodeContents(ui.log);
        sel.addRange(range);
      } catch (e) { /* sin seleccion */ }
      ui.copyMsg.textContent = 'No se pudo copiar. Seleccioná el texto del log y apretá Ctrl+C.';
    };
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fail(); return; }
      navigator.clipboard.writeText(text).then(function () {
        ui.copyMsg.textContent = 'Log copiado.';
      }, fail);
    } catch (e) {
      fail();
    }
  }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') el.textContent = attrs[k];
        else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { el.addEventListener(ev, attrs.on[ev]); });
        else el.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}',
    '.p{position:fixed;top:12px;right:12px;width:' + C.ui.width + 'px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:#000;color:#E7E9EA;border:1px solid #1E3558;border-radius:10px;font-size:13px;line-height:1.4;box-shadow:0 8px 32px rgba(0,0,0,.6);overflow-x:hidden;overflow-y:auto}',
    '.hd{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:#0B1F3A;border-bottom:1px solid #1E3558}',
    '.hd b{font-size:14px;font-weight:600;letter-spacing:.2px}',
    '.hd span{color:#8FA3BF;font-size:12px;margin-left:6px}',
    '.x{background:none;border:0;color:#8FA3BF;cursor:pointer;font-size:16px;padding:0 4px}',
    '.x:hover{color:#E7E9EA}',
    '.st{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;padding:10px 12px;border-bottom:1px solid #16263F}',
    '.st div{display:flex;justify-content:space-between;gap:8px}',
    '.st em{font-style:normal;color:#8FA3BF}',
    '.st .full{grid-column:1 / -1}',
    '.s-running{color:#7FB3FF}.s-warn{color:#FF8A80}.s-pause{color:#E6C27A}',
    '.sec{padding:10px 12px;border-bottom:1px solid #16263F}',
    '.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
    '.muted{color:#8FA3BF;font-size:12px}',
    'button.b{background:#0B1F3A;color:#E7E9EA;border:1px solid #23406B;border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer}',
    'button.b:hover:not(:disabled){background:#123058}',
    'button.b:disabled{opacity:.4;cursor:default}',
    'button.w{width:100%;text-align:left;margin-top:6px}',
    'button.stop{border-color:#5A2A2A}',
    '.list{flex:1;min-height:80px;max-height:260px;overflow-y:auto;border-top:1px solid #16263F;border-bottom:1px solid #16263F}',
    '.list label{display:flex;align-items:center;gap:8px;padding:5px 12px;cursor:pointer;border-bottom:1px solid #0C1626}',
    '.list label:hover{background:#06101F}',
    '.list input{accent-color:#2F5C99;margin:0}',
    '.list .n{color:#8FA3BF;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:right}',
    '.list .done{opacity:.35;text-decoration:line-through}',
    '.empty{padding:12px;color:#8FA3BF}',
    'input.num{width:64px;background:#000;color:#E7E9EA;border:1px solid #23406B;border-radius:4px;padding:4px 6px;font-size:12px}',
    'pre{margin:0;padding:8px 12px;font-family:ui-monospace,Consolas,monospace;font-size:11px;color:#8FA3BF;white-space:pre-wrap;flex-shrink:0;min-height:120px;max-height:35vh;overflow-y:auto;background:#030a14;user-select:text}',
    '.loghd{display:flex;align-items:center;gap:8px;padding:6px 12px;border-top:1px solid #16263F}',
    'details summary{cursor:pointer;color:#8FA3BF;font-size:12px}'
  ].join('');

  var STATUS_TEXT = {
    idle: ['Inactivo', ''],
    running: ['Activo', 's-running'],
    long_pause: ['Pausado (pausa larga)', 's-pause'],
    cooldown: ['Pausado (cooldown)', 's-pause'],
    paused_error: ['Pausado (error)', 's-pause'],
    paused_nobutton: ['Pausado (sin botón de dejar de seguir)', 's-pause'],
    stopped_warning: ['Detenido (advertencia)', 's-warn'],
    stopped_cap: ['Detenido (tope)', 's-warn'],
    stopped_user: ['Detenido (usuario)', 's-pause'],
    paused_hidden: ['Pausado (pestaña oculta)', 's-pause'],
    paused_user: ['Pausado (detenido por el usuario)', 's-pause'],
    paused_reload: ['Pausado (pestaña recargada)', 's-pause'],
    paused_replaced: ['Pausado (otra versión cargada)', 's-pause'],
    scan_check: ['Pausado (esperando tu decisión)', 's-pause']
  };

  function fmtTime(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  function fmtHMS(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var hh = Math.floor(s / 3600);
    var mm = Math.floor((s % 3600) / 60);
    return hh + ':' + pad2(mm) + ':' + pad2(s % 60);
  }

  function mean(list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; }

  // D-37: tiempo total aproximado de la cola pendiente. Usa el promedio medido de las ultimas
  // 10 esperas de writeDelay y de los cooldowns de este proceso. Si falta alguna medicion, usa
  // el promedio de config.js para esa parte y lo marca "(teórico)".
  function totalEstimate() {
    var q = getQueue();
    if (!(q && q.items && q.items.length)) return '-';
    var n = q.items.length;
    var theory = false;
    var avgWrite;
    if (run.writeWaits.length) avgWrite = mean(run.writeWaits.slice(-10));
    else { avgWrite = (T.writeDelay.min + T.writeDelay.max) / 2; theory = true; }
    var avgCooldown;
    if (run.cooldowns.length) avgCooldown = mean(run.cooldowns);
    else { avgCooldown = (T.cooldownDuration.min + T.cooldownDuration.max) / 2; theory = true; }
    var every = (T.cooldownEvery.min + T.cooldownEvery.max) / 2;
    return fmtHMS(n * avgWrite + (n / every) * avgCooldown) + (theory ? ' (teórico)' : '');
  }

  function buildUI() {
    var host = h('div', { id: C.ui.rootId });
    host.style.cssText = 'position:fixed;top:0;right:0;z-index:' + C.ui.zIndex + ';';
    var root = host.attachShadow({ mode: 'open' });
    root.appendChild(h('style', { text: CSS }));

    ui.status = h('b');
    ui.session = h('b');
    ui.daily = h('b');
    ui.nextPause = h('b');
    ui.wait = h('span', { 'class': 'waitv' });
    ui.total = h('span', { 'class': 'totalv' });
    ui.waitLine = h('div', { 'class': 'waitln', style: 'padding:6px 12px;border-top:1px solid #16263F;display:flex;flex-wrap:wrap;gap:4px 16px' }, [ui.wait, ui.total]);
    ui.reason = h('div', { 'class': 'muted full' });
    ui.hiddenNote = h('div', { 'class': 'muted full' });
    ui.pf = h('div', { 'class': 'full' });

    ui.scanInfo = h('div', { 'class': 'muted' });
    ui.verify = h('div');
    ui.btnScan = h('button', { 'class': 'b', text: 'Escanear following', on: { click: function (ev) { startScan('Escanear following', ev); } } });
    ui.btnResumeScan = h('button', { 'class': 'b', text: 'Reanudar escaneo', on: { click: function (ev) { startScan('Reanudar escaneo', ev); } } });
    ui.scanAsk = h('div', { 'class': 's-pause' });

    ui.counter = h('span', { 'class': 'muted' });
    ui.listNote = h('div', { 'class': 'muted', style: 'padding:4px 12px' });
    ui.list = h('div', { 'class': 'list' });

    ui.btnAll = h('button', { 'class': 'b w', text: START_TEXT.all, on: { click: function () { startQueue('all'); } } });
    ui.btnSel = h('button', { 'class': 'b w', text: START_TEXT.selected, on: { click: function () { startQueue('selected'); } } });
    ui.btnExc = h('button', { 'class': 'b w', text: START_TEXT.except, on: { click: function () { startQueue('except'); } } });
    ui.replaceMsg = h('div', { 'class': 'muted', style: 'width:100%' });

    ui.btnStop = h('button', { 'class': 'b stop', text: 'Detener', on: { click: function (ev) { stopProcess(ev); } } });
    ui.btnResume = h('button', { 'class': 'b', text: 'Reanudar cola', on: { click: function (ev) { resumeQueue(ev); } } });
    ui.btnDiscard = h('button', { 'class': 'b', text: 'Descartar cola', on: { click: discardQueue } });
    ui.queueInfo = h('span', { 'class': 'muted' });
    ui.unfollowCount = h('div', { 'class': 'muted cnt-unfollow', style: 'width:100%' });
    ui.scanCount = h('div', { 'class': 'muted cnt-scan', style: 'width:100%' });
    ui.discardMsg = h('div', { 'class': 'muted', style: 'width:100%' });

    ui.capsInfo = h('div', { 'class': 'muted', style: 'margin-top:8px' });

    ui.log = h('pre');
    ui.copyMsg = h('span', { 'class': 'muted' });
    ui.btnCopy = h('button', { 'class': 'b', text: 'Copiar log', on: { click: copyLog } });

    var panel = h('div', { 'class': 'p' }, [
      h('div', { 'class': 'hd' }, [
        h('div', null, [h('b', { text: 'XManagmentStudio' }), h('span', { text: 'v' + C.version })]),
        h('button', { 'class': 'x', title: 'Ocultar', text: 'x', on: { click: hide } })
      ]),
      h('div', { 'class': 'st' }, [
        h('div', { 'class': 'full' }, [h('em', { text: 'Estado' }), ui.status]),
        ui.hiddenNote,
        ui.pf,
        h('div', null, [h('em', { text: 'Sesión' }), ui.session]),
        h('div', null, [h('em', { text: 'Hoy' }), ui.daily]),
        h('div', null, [h('em', { text: 'Cooldown en' }), ui.nextPause]),
        ui.reason
      ]),
      h('div', { 'class': 'sec' }, [
        h('div', { 'class': 'row' }, [ui.btnScan, ui.btnResumeScan]),
        h('div', { style: 'margin-top:6px' }, [ui.scanInfo]),
        h('div', { style: 'margin-top:4px' }, [ui.verify]),
        h('div', { style: 'margin-top:4px' }, [ui.scanAsk])
      ]),
      h('div', { 'class': 'sec row', style: 'justify-content:space-between' }, [
        h('div', { 'class': 'row' }, [
          h('button', { 'class': 'b', text: 'Seleccionar todo', on: { click: function () { setAll(true); } } }),
          h('button', { 'class': 'b', text: 'Deseleccionar todo', on: { click: function () { setAll(false); } } })
        ]),
        ui.counter
      ]),
      ui.listNote,
      ui.list,
      h('div', { 'class': 'sec' }, [ui.btnAll, ui.btnSel, ui.btnExc, ui.replaceMsg]),
      h('div', { 'class': 'sec row' }, [ui.btnStop, ui.btnResume, ui.btnDiscard, ui.queueInfo, ui.unfollowCount, ui.scanCount, ui.discardMsg]),
      h('div', { 'class': 'sec' }, [
        h('details', null, [
          h('summary', { text: 'Topes' }),
          ui.capsInfo
        ])
      ]),
      ui.waitLine,
      h('div', { 'class': 'loghd' }, [ui.btnCopy, ui.copyMsg]),
      ui.log
    ]);
    root.appendChild(panel);
    ui.host = host;
    document.body.appendChild(host);
    // Muestra las lineas guardadas, con las mas recientes abajo.
    renderLog();
  }

  var rowIndex = {};

  function renderList() {
    var scan = getScan();
    rowIndex = {};
    while (ui.list.firstChild) ui.list.removeChild(ui.list.firstChild);
    if (!scan) {
      ui.list.appendChild(h('div', { 'class': 'empty', text: 'Sin escaneo todavía.' }));
      return;
    }
    if (scan.nonMutuals.length === 0) {
      ui.list.appendChild(h('div', { 'class': 'empty', text: scan.partial ? 'Todavía no hay non-mutuals entre las cuentas leídas.' : 'No hay non-mutuals.' }));
      return;
    }
    var done = doneSet();
    var frag = document.createDocumentFragment();
    scan.nonMutuals.forEach(function (u) {
      var key = u.handle.toLowerCase();
      var cb = h('input', { type: 'checkbox' });
      cb.checked = !!selected[key];
      cb.addEventListener('change', function () {
        if (cb.checked) selected[key] = true; else delete selected[key];
        renderCounter();
      });
      var row = h('label', null, [cb, h('span', { text: '@' + u.handle }), h('span', { 'class': 'n', text: u.name })]);
      if (done[key]) { row.classList.add('done'); cb.disabled = true; }
      rowIndex[key] = { row: row, cb: cb };
      frag.appendChild(row);
    });
    ui.list.appendChild(frag);
  }

  function markRow(handle) {
    var r = rowIndex[handle.toLowerCase()];
    if (!r) return;
    r.row.classList.add('done');
    r.cb.disabled = true;
  }

  function setAll(value) {
    var scan = getScan();
    if (!scan) return;
    var done = doneSet();
    selected = {};
    scan.nonMutuals.forEach(function (u) {
      var key = u.handle.toLowerCase();
      if (value && !done[key]) selected[key] = true;
      var r = rowIndex[key];
      if (r) r.cb.checked = !!selected[key];
    });
    renderCounter();
  }

  function renderCounter() {
    var scan = getScan();
    var total = scan ? scan.nonMutuals.length : 0;
    ui.counter.textContent = 'Seleccionadas: ' + Object.keys(selected).length + ' de ' + total;
  }

  var lastScanAt = null;

  function render() {
    if (!ui.host) return;
    // Durante un proceso no se repite el chequeo: la navegacion cambia de pagina.
    if (!run.active) refreshPreflight();
    if (pf) {
      ui.pf.textContent = pf.message;
      ui.pf.className = 'full ' + (pf.ok ? 'muted' : 's-warn');
    }

    var ps = getPState();
    var st = STATUS_TEXT[ps.status] || STATUS_TEXT.idle;
    ui.status.textContent = st[0];
    ui.status.className = st[1];
    ui.reason.textContent = ps.reason || '';
    ui.hiddenNote.textContent = run.active && pauseOnHidden() ? HIDDEN_MSG.notice : '';
    ui.hiddenNote.style.display = ui.hiddenNote.textContent ? '' : 'none';

    // Topes informativos: cuentan, no frenan la cola.
    ui.session.textContent = String(getSessionCount());
    ui.daily.textContent = String(getDaily().count);
    ui.capsInfo.textContent = 'Sesión: ' + getSessionCount() + '. Hoy: ' + getDaily().count + '. Sin tope: la cola no se frena por cantidad. ' +
      'Referencia anterior: ' + C.limits.perSession + ' por sesión y ' + C.limits.perDay + ' por día.';
    ui.nextPause.textContent = ps.cooldownAt ? Math.max(0, ps.cooldownAt - (ps.sinceCooldown || 0)) + ' acciones' : '-';
    ui.wait.textContent = run.waitUntil ? run.waitLabel + ' ' + fmtTime(run.waitUntil - Date.now()) : '-';
    ui.total.textContent = 'Tiempo total aprox.: ' + totalEstimate();

    var scan = getScan();
    var scanning = run.active && run.kind === 'scan';
    var partial = !!(scan && scan.partial);
    if (scanning) {
      var counting = run.scanLabel === 'contador';
      ui.scanInfo.textContent = partial && (!counting || scan.followingCount > 0)
        ? (counting ? 'Leyendo el contador de Siguiendo. ' : '') + liveText(scan) + ' ' + PROVISIONAL
        : 'Leyendo el contador de Siguiendo.';
    } else if (partial) {
      ui.scanInfo.textContent = '@' + scan.me + '. Escaneo parcial. ' + liveText(scan) + ' ' + PROVISIONAL;
    } else if (scan) {
      ui.scanInfo.textContent = '@' + scan.me + '. Following ' + scan.followingCount +
        (typeof scan.mutualsCount === 'number' ? ', te siguen ' + scan.mutualsCount : '') +
        ', non-mutuals ' + scan.nonMutuals.length + '. Escaneo: ' + new Date(scan.at).toLocaleString() + '.';
    } else {
      ui.scanInfo.textContent = 'Todavía no escaneaste tu cuenta.';
    }
    var vr = scan ? verifyReason(scan) : '';
    if (!scan || scanning) {
      ui.verify.textContent = '';
    } else if (vr) {
      ui.verify.textContent = 'Sin verificar. ' + vr;
      ui.verify.className = 's-warn';
    } else {
      ui.verify.textContent = 'Verificado: ' + scan.followingCount + ' cuentas leídas, igual que el contador de tu perfil.' +
        (scan.baseChanged ? ' Continuado tras un cambio de contador de ' + fmtTotal(scan.baseChanged.from) + ' a ' +
          fmtTotal(scan.baseChanged.to) + '.' : '');
      ui.verify.className = 'muted';
    }
    var asking = partial && !scanning && scan.pendingCount !== undefined;
    ui.scanAsk.textContent = asking ? 'El contador cambió de ' + fmtTotal(scan.profileFollowingCount) + ' a ' + fmtTotal(scan.pendingCount) +
      ' desde la pausa. Elegí: Escanear following arranca de cero, Reanudar escaneo sigue con las ' + scan.followingCount +
      ' cuentas ya leídas.' : '';
    ui.scanAsk.style.display = asking ? '' : 'none';
    ui.btnResumeScan.textContent = asking ? 'Reanudar escaneo (continuar igual)' : 'Reanudar escaneo';
    ui.listNote.textContent = partial ? 'Lista provisional: el escaneo no terminó. Puede cambiar si aparece una marca "' +
      followsYouLabels[0] + '" tardía.' : '';
    ui.listNote.style.display = partial ? '' : 'none';
    // La lista se repinta cuando cambia el escaneo guardado: al final de cada ronda mientras es parcial.
    var scanAt = scan ? (scan.updatedAt || scan.at) : null;
    if (scanAt !== lastScanAt) {
      lastScanAt = scanAt;
      renderList();
    }
    renderCounter();

    var q = getQueue();
    ui.queueInfo.textContent = !(q && q.items.length) ? '' : q.source && q.source.partial
      ? partialQueueLabel(q) + ' (' + q.items.length + ' pendientes)'
      : 'Cola: ' + q.items.length + ' pendientes';
    // D-37: contadores, siempre visibles aunque sean 0.
    ui.unfollowCount.textContent = 'Durante unfollow: ' + (ps.queueOk || 0) + ' cuentas dejadas de seguir. Omitidas porque te siguen: ' +
      (ps.queueFollowsYou || 0) + '.';
    var scanned = scanning && run.scanCount ? run.scanCount : (scan ? scan.followingCount || 0 : 0);
    ui.scanCount.textContent = 'Durante escaneo: ' + scanned + ' cuentas escaneadas.';

    var busy = run.active || run.starting;
    var blocked = !(pf && pf.ok);
    // D-27: con un escaneo parcial guardado (y sin escanear) se puede crear una cola parcial.
    // Si no hay non-mutuals leidas, el click lo explica en el log.
    var unverified = !scan || (!!vr && !(partial && !scanning));
    ui.btnScan.disabled = busy || blocked;
    ui.btnResumeScan.disabled = busy || blocked || !partial;
    ui.btnAll.disabled = busy || blocked || unverified;
    ui.btnSel.disabled = busy || blocked || unverified;
    ui.btnExc.disabled = busy || blocked || unverified;
    ui.btnStop.disabled = !busy;
    // Reanudar se habilita con una cola guardada y sin proceso activo. Si falta el
    // preflight o la verificacion, el click lo explica en el log.
    ui.btnResume.disabled = busy || !(q && q.items.length);
    ui.btnDiscard.disabled = busy || !(q && q.items.length);
  }

  var PROVISIONAL = 'Provisional: el escaneo no terminó.';

  // Contador en vivo del escaneo, desde el estado parcial guardado.
  function liveText(scan) {
    return 'No seguidores hasta ahora: ' + scan.nonMutuals.length + ' (leídas ' + scan.followingCount + ' de ' +
      fmtTotal(scan.profileFollowingCount) + ').';
  }

  function show() { if (ui.host) ui.host.style.display = ''; render(); }
  function hide() { if (ui.host) ui.host.style.display = 'none'; }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  // A1 de 1.1.6: al cargar se reconcilia lo guardado (xms.lock, xms.state, xms.queue) con lo que
  // corre de verdad. Si el bloqueo es de un proceso vivo en otra pestana, no se toca nada.
  // Si no, un bloqueo vencido se borra y un proceso que quedo "en curso" se pasa a pausa:
  // la cola, a paused_error con RELOAD_QUEUE_MSG; el escaneo, a paused_reload como antes.
  // La cola no se toca: ni se borra ni se reconcilia con el historial (eso pasa al reanudar).
  // No usa paused_user: ese estado es solo del boton Detener.
  var RELOAD_QUEUE_MSG = 'Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.';

  async function reconcileOnLoad() {
    // Otra version en esta misma pestana: se pausa sola (paused_replaced) y libera su bloqueo.
    if (replacedVersion) return;
    var st = 'free';
    try { st = await lockState(); } catch (e) { st = 'free'; }
    if (st === 'busy') {
      logMsg('Hay un proceso activo en otra pestaña. El estado guardado no se toca.');
      render();
      return;
    }
    if (st === 'stale') clearStaleLock();
    var initial = getPState();
    if (run.active || !(initial.status === 'running' || initial.status === 'long_pause' || initial.status === 'cooldown')) { render(); return; }
    var initScan = getScan();
    var q = getQueue();
    var hasQueue = !!(q && q.items && q.items.length);
    var wasQueue = initial.kind ? initial.kind === 'queue' : hasQueue && !(initScan && initScan.partial);
    if (wasQueue && hasQueue) {
      setPState({ status: 'paused_error', reason: RELOAD_QUEUE_MSG });
      logMsg(RELOAD_QUEUE_MSG);
    } else {
      setPState({ status: 'paused_reload', reason: 'El proceso anterior se cortó al cerrar o recargar la pestaña. ' +
        (initScan && initScan.partial ? 'El escaneo quedó guardado como parcial: apretá Reanudar escaneo.' : 'La cola quedó guardada.') });
    }
    render();
  }

  buildUI();
  if (replacedVersion) {
    logMsg('Se reemplazó la instancia de la versión ' + replacedVersion.version + '.');
    if (!replacedVersion.clean) logMsg('Esa versión no se puede detener desde acá. Si estaba corriendo un proceso, recargá la pestaña.');
  }
  render();
  reconcileOnLoad();
  timers.render = setInterval(function () { if (ui.host && ui.host.style.display !== 'none') render(); }, 1000);

  window.__XMS__ = { show: show, hide: hide, stop: stopReplaced, version: C.version, timers: timers };
})();
