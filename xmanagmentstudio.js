/*
 * XManagmentStudio 1.0.8 - Modulo 1, Mi cuenta.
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
  var STOP_TEXT = { user: 'Detenido por el usuario', replaced: 'Reemplazado por otra versión' };

  function StopError(kind) {
    this.name = 'StopError';
    this.kind = kind === 'replaced' ? 'replaced' : 'user';
    this.message = STOP_TEXT[this.kind];
  }
  StopError.prototype = Object.create(Error.prototype);

  // La pestana de X quedo oculta durante un proceso. Pausa, no es error ni advertencia.
  function HiddenError() { this.name = 'HiddenError'; this.message = 'Pestaña oculta'; }
  HiddenError.prototype = Object.create(Error.prototype);

  // Errores que cortan el proceso sin reintentos.
  function isControlError(e) {
    return e instanceof WarnError || e instanceof StopError || e instanceof HiddenError;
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

  function getSettings() {
    var s = load(K.settings, {});
    return {
      perSession: toPosInt(s.perSession, C.limits.perSession),
      perDay: toPosInt(s.perDay, C.limits.perDay)
    };
  }

  function toPosInt(v, fallback) {
    var n = parseInt(v, 10);
    return isFinite(n) && n > 0 ? n : fallback;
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
  var FINAL_STATUSES = { ok: true, already: true, mutual: true };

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
    return load(K.state, { status: 'idle', reason: '', sinceLong: 0, longAt: 0 });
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

  function acquireLock() {
    var l = load(K.lock, null);
    if (l && l.id !== INSTANCE_ID && Date.now() - l.ts < C.lockStaleMs) return false;
    save(K.lock, { id: INSTANCE_ID, ts: Date.now() });
    timers.heartbeat = setInterval(function () {
      save(K.lock, { id: INSTANCE_ID, ts: Date.now() });
    }, Math.floor(C.lockStaleMs / 4));
    return true;
  }

  function releaseLock() {
    if (timers.heartbeat) clearInterval(timers.heartbeat);
    timers.heartbeat = null;
    var l = load(K.lock, null);
    if (l && l.id === INSTANCE_ID) {
      try { localStorage.removeItem(K.lock); } catch (e) { /* sin acceso */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Observacion de red                                                  */
  /* ------------------------------------------------------------------ */

  // kind: 'network' (error de red) o '429'. Durante un escaneo, los errores de red
  // no frenan el proceso: los toma scanPass y reintenta.
  var net = { watching: false, flag: null, kind: null };

  function watchedUrl(url) {
    url = String(url || '');
    return C.network.watchPatterns.some(function (p) { return url.indexOf(p) !== -1; });
  }

  function flagNet(reason, kind) {
    if (!net.watching) return;
    // Un 429 reemplaza a un error de red pendiente: siempre tiene que frenar.
    if (!net.flag || (net.kind === 'network' && kind === '429')) {
      net.flag = reason;
      net.kind = kind;
    }
  }

  function clearNetFlag() { net.flag = null; net.kind = null; }

  // Error de red pendiente durante un escaneo. Lo consume y lo devuelve, o null.
  function takeScanNetError() {
    if (run.kind !== 'scan' || !net.flag || net.kind !== 'network') return null;
    var r = net.flag;
    clearNetFlag();
    return r;
  }

  (function patchNetwork() {
    var origFetch = window.fetch;
    if (origFetch) {
      window.fetch = function (input) {
        var url = typeof input === 'string' ? input : (input && input.url);
        return origFetch.apply(this, arguments).then(function (res) {
          if (res && res.status === 429 && watchedUrl(url)) flagNet('HTTP 429 en ' + shortUrl(url), '429');
          return res;
        }, function (err) {
          if (err && err.name !== 'AbortError' && watchedUrl(url)) flagNet('Error de red en ' + shortUrl(url), 'network');
          throw err;
        });
      };
    }
    var XO = XMLHttpRequest.prototype.open;
    var XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__xmsUrl = url;
      return XO.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var xhr = this;
      if (watchedUrl(xhr.__xmsUrl)) {
        xhr.addEventListener('load', function () {
          if (xhr.status === 429) flagNet('HTTP 429 en ' + shortUrl(xhr.__xmsUrl), '429');
        });
        xhr.addEventListener('error', function () {
          flagNet('Error de red en ' + shortUrl(xhr.__xmsUrl), 'network');
        });
      }
      return XS.apply(this, arguments);
    };
  })();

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
    // En las acciones de dejar de seguir sigue frenando como antes.
    if (net.flag && !(run.kind === 'scan' && net.kind === 'network')) return net.flag;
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
  function guard() {
    if (run.pause === 'hidden') throw new HiddenError();
    if (run.pause) throw new StopError(run.pause);
    var w = detectWarning();
    if (w) throw new WarnError(w);
  }

  /* ------------------------------------------------------------------ */
  /* Esperas                                                             */
  /* ------------------------------------------------------------------ */

  function rand(range) {
    return Math.floor(range.min + Math.random() * (range.max - range.min + 1));
  }

  function sleep(ms, label) {
    var end = Date.now() + ms;
    if (label) { run.waitUntil = end; run.waitLabel = label; }
    return new Promise(function (resolve, reject) {
      (function tick() {
        try { guard(); } catch (e) { clearWait(label); reject(e); return; }
        var left = end - Date.now();
        if (left <= 0) { clearWait(label); resolve(); return; }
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
        try { guard(); } catch (e) { reject(e); return; }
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
      if (added === 0) { if (counts) stall++; } else stall = 0;
      if (added === 0 && counts) {
        logMsg(tag + ', ronda ' + round + ' sin cuentas nuevas: leídas ' + nowSeen + ' de ' + fmtTotal(total) +
          ', al final: ' + (atBottom ? 'sí' : 'no') + '.');
      }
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
        if (isControlError(e)) throw e;
        if (attempt >= T.maxRetries) {
          logError(context, e.message);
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

  function profileButtons() {
    var main = document.querySelector(SEL.main);
    if (!main) return null;
    var box = main.querySelector(SEL.profileActions);
    if (!box) return null;
    return {
      unfollow: box.querySelector(SEL.unfollowButton),
      follow: box.querySelector(SEL.followButton)
    };
  }

  // Devuelve 'ok' (accion de escritura hecha), 'already' o 'mutual' (sin escritura).
  async function unfollowOne(handle) {
    var path = route('profile', handle);
    var at = '@' + handle.toLowerCase();
    var isHandleText = function (t) { return t.toLowerCase() === at; };
    navigate(path);
    // El perfil cargado tiene que mostrar exactamente "@handle" dentro de main.
    await waitFor(function () {
      if (!samePath(location.pathname, path)) return false;
      var main = document.querySelector(SEL.main);
      if (!main || !findExactText(main, isHandleText)) return false;
      var b = profileButtons();
      return b && (b.unfollow || b.follow);
    }, T.navTimeout, 'el perfil de @' + handle);

    if (findExactText(document.querySelector(SEL.main), isFollowsYouText)) return 'mutual';

    var b = profileButtons();
    if (!b.unfollow && b.follow) return 'already';
    if (isDisabled(b.unfollow)) throw new WarnError('Botón de dejar de seguir deshabilitado en @' + handle);

    b.unfollow.click();
    await sleep(rand(T.clickSettle));
    var confirm = await waitFor(function () { return document.querySelector(SEL.confirmUnfollow); },
      T.elementTimeout, 'la confirmación de X');
    if (isDisabled(confirm)) throw new WarnError('Confirmación deshabilitada en @' + handle);
    confirm.click();

    try {
      await waitFor(function () {
        var bb = profileButtons();
        return bb && bb.follow && !bb.unfollow;
      }, T.confirmTimeout, 'el cambio de estado en @' + handle);
    } catch (e) {
      // Si la advertencia llega despues de que la accion se completo, se registra igual.
      var after = profileButtons();
      if (e instanceof WarnError && after && after.follow && !after.unfollow) e.completed = true;
      throw e;
    }
    return 'ok';
  }

  // Que selectores aparecen hoy en el perfil abierto, para decidir y para el log.
  function profileEvidence() {
    var main = document.querySelector(SEL.main);
    var box = main ? main.querySelector(SEL.profileActions) : null;
    return {
      main: !!main,
      box: !!box,
      unfollow: !!(box && box.querySelector(SEL.unfollowButton)),
      follow: !!(box && box.querySelector(SEL.followButton))
    };
  }

  function evidenceText(ev) {
    return 'profileActions ' + (ev.box ? 'sí' : 'no') + ', unfollowButton ' + (ev.unfollow ? 'sí' : 'no') +
      ', followButton ' + (ev.follow ? 'sí' : 'no');
  }

  // Solo lectura: abre el perfil y decide con evidencia positiva.
  // 'following' solo si aparece unfollowButton. 'not_following' solo si aparecen
  // profileActions y followButton, sin unfollowButton. Cualquier otra cosa es error.
  async function readFollowState(handle) {
    var path = route('profile', handle);
    var at = '@' + handle.toLowerCase();
    var isHandleText = function (t) { return t.toLowerCase() === at; };
    var t0 = Date.now();
    logMsg('Revisando el perfil de @' + handle + ' antes de retomar la acción.');
    navigate(path);
    try {
      await waitFor(function () {
        if (!samePath(location.pathname, path)) return false;
        var main = document.querySelector(SEL.main);
        if (!main || !findExactText(main, isHandleText)) return false;
        var ev = profileEvidence();
        return ev.unfollow || (ev.box && ev.follow);
      }, T.navTimeout, 'el perfil de @' + handle);
    } catch (e) {
      if (isControlError(e)) throw e;
      var miss = profileEvidence();
      var detail = 'Estado de @' + handle + ' sin evidencia suficiente tras ' + Math.round((Date.now() - t0) / 1000) +
        ' s: ' + evidenceText(miss) + '. Selectores: ' + SEL.profileActions + ', ' + SEL.unfollowButton + ', ' + SEL.followButton + '.';
      logError('readFollowState', detail);
      throw new Error(detail);
    }
    var ev = profileEvidence();
    var secs = Math.round((Date.now() - t0) / 1000);
    if (ev.unfollow) {
      logMsg('@' + handle + ': todavía la seguís. Evidencia: unfollowButton (' + SEL.unfollowButton + '). ' + secs + ' s.');
      return 'following';
    }
    if (ev.box && ev.follow) {
      logMsg('@' + handle + ': ya no la seguís. Evidencia: profileActions (' + SEL.profileActions + ') y followButton (' +
        SEL.followButton + '), sin unfollowButton. ' + secs + ' s.');
      return 'not_following';
    }
    var det = 'Estado de @' + handle + ' cambió durante la lectura: ' + evidenceText(ev) + '.';
    logError('readFollowState', det);
    throw new Error(det);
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

  function capReason() {
    var s = getSettings();
    if (getSessionCount() >= s.perSession) return 'Tope de sesión alcanzado (' + s.perSession + '). Abrí una pestaña nueva o subí el tope.';
    if (getDaily().count >= s.perDay) return 'Tope diario alcanzado (' + s.perDay + '). La cola queda guardada para mañana.';
    return null;
  }

  // opts.resumed: la cola arranco desde Reanudar cola. Solo en ese caso, y solo antes de
  // la primera accion, se revisa si la hoja de confirmacion quedo abierta.
  async function processQueue(opts) {
    var checkSheet = !!(opts && opts.resumed);
    var ps = getPState();
    if (!ps.longAt) ps = setPState({ sinceLong: 0, longAt: rand(T.longPauseEvery) });

    for (;;) {
      var q = reconcileQueue();
      if (!q) break;

      var cap = capReason();
      if (cap) {
        setStatus('stopped_cap', cap);
        return;
      }

      var handle = q.items[0];
      setStatus('running', 'Procesando @' + handle + '. Quedan ' + q.items.length + '.');

      // Se reinicia en cada vuelta: con var y sin valor, conservaria el de la cuenta anterior
      // y se saltaria unfollowOne (bug de 1.0.6).
      var result = null;
      var inAction = false;
      try {
        // Si la pestana ya esta oculta o hubo Detener, se pausa antes de empezar la accion.
        guard();
        // Al reanudar, hoja de confirmacion abierta de una accion anterior: no se toca nada.
        // Con los selectores actuales no hay forma verificable de saber de que cuenta es.
        var sheetOpen = checkSheet && !!document.querySelector(SEL.confirmUnfollow);
        checkSheet = false;
        if (sheetOpen) {
          var sheetMsg = 'La hoja de confirmación de X sigue abierta (' + SEL.confirmUnfollow + ') antes de procesar @' + handle +
            '. No se hace ningún click. Cerrala a mano y apretá Reanudar cola.';
          logError('Hoja de confirmación', sheetMsg);
          setStatus('paused_error', sheetMsg);
          return;
        }
        inAction = true;
        var wasInterrupted = q.interrupted && q.interrupted.toLowerCase() === handle.toLowerCase();
        if (wasInterrupted) {
          // Accion interrumpida por una parada: se revisa el perfil antes de repetirla.
          var state = await withRetry('Revisar @' + handle, function () { return readFollowState(handle); });
          if (state === 'not_following') {
            result = 'ok';
            logMsg('@' + handle + ': la acción interrumpida ya se había completado. Se registra sin repetir el click.');
          } else {
            logMsg('@' + handle + ': la acción interrumpida no se completó. Se reintenta.');
          }
        }
        if (!result) result = await withRetry('Dejar de seguir @' + handle, function () { return unfollowOne(handle); });
      } catch (e) {
        // Parada en medio de una accion (pestana oculta, Detener o advertencia sin
        // accion completada): queda interrumpida y se revisa al reanudar.
        if (isControlError(e) && inAction && !(e instanceof WarnError && e.completed)) {
          var why = e instanceof HiddenError || e instanceof StopError ? e.message : 'Advertencia';
          addHistory(handle, 'unfollow', 'interrupted', why);
          q.interrupted = handle;
          saveQueue(q);
          logMsg('@' + handle + ': acción interrumpida (' + why.toLowerCase() + '). Queda primera en la cola.');
          throw e;
        }
        if (e instanceof HiddenError) throw e;
        if (e instanceof WarnError && e.completed) {
          addHistory(handle, 'unfollow', 'ok');
          q.items.shift();
          delete q.interrupted;
          saveQueue(q, 'cola terminada');
          markRow(handle);
          incSession();
          incDaily();
          setPState({ sinceLong: (getPState().sinceLong || 0) + 1 });
        }
        if (e instanceof WarnError || e instanceof StopError) throw e;
        addHistory(handle, 'unfollow', 'error', e.message);
        setStatus('paused_error', 'Falló @' + handle + ' tras ' + T.maxRetries + ' reintentos: ' + e.message);
        return;
      }

      // Primero el historial, despues la cola. Si algo corta entre ambos,
      // reconcileQueue limpia la cola en la siguiente vuelta.
      addHistory(handle, 'unfollow', result);
      q.items.shift();
      delete q.interrupted;
      saveQueue(q, 'cola terminada');
      markRow(handle, result);

      if (result === 'ok') {
        incSession();
        incDaily();
        ps = setPState({ sinceLong: (getPState().sinceLong || 0) + 1 });
        logMsg('Dejaste de seguir a @' + handle + '.');
      } else if (result === 'already') {
        logMsg('@' + handle + ' ya no estaba en tu following.');
      } else {
        logMsg('@' + handle + ' te sigue. Se omite.');
      }
      render();

      if (!reconcileQueue()) break;
      if (capReason()) continue;

      if (result === 'ok' && ps.sinceLong >= ps.longAt) {
        setStatus('long_pause', 'Pausa larga.');
        await sleep(rand(T.longPauseDuration), 'Pausa larga');
        ps = setPState({ sinceLong: 0, longAt: rand(T.longPauseEvery) });
        setStatus('running', '');
      } else if (result === 'ok') {
        await sleep(rand(T.writeDelay), 'Próxima acción');
      } else {
        await sleep(rand(T.readDelay), 'Lectura');
      }
    }
    setStatus('idle', 'Cola terminada.');
  }

  /* ------------------------------------------------------------------ */
  /* Ejecucion de procesos                                               */
  /* ------------------------------------------------------------------ */

  var run = {
    active: false,
    kind: '',
    pause: null,          // primera causa de pausa: 'hidden', 'user' (Detener) o 'replaced'
    waitUntil: 0,
    waitLabel: '',
    scanCount: 0,
    scanLabel: '',
    scanTotal: null,
    me: null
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
    if (run.active) { logMsg('Ya hay un proceso activo.'); return; }
    var check = refreshPreflight();
    if (!check.ok) { logMsg('No se puede iniciar: ' + check.message); render(); return; }
    run.me = check.handle;
    if (isHidden()) { logMsg('No se puede iniciar con la pestaña de X oculta.'); return; }
    if (!acquireLock()) { logMsg('Hay otro proceso activo en otra pestaña.'); return; }
    run.active = true;
    run.kind = kind;
    run.pause = null;
    clearNetFlag();
    net.watching = true;
    setStatus('running', '');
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
      } else if (e instanceof StopError && e.kind === 'replaced') {
        setStatus('paused_replaced', 'Pausado: se cargó otra versión en esta pestaña.' +
          (kind === 'scan' ? partialTxt : ' La cola queda guardada.'));
      } else if (e instanceof StopError) {
        // Detener pausa: la cola o el escaneo parcial quedan guardados y se reanudan con su boton.
        setStatus('paused_user', kind === 'scan'
          ? 'Escaneo detenido por el usuario (Detener).' + partialTxt
          : 'Detenido por el usuario (Detener). La cola queda guardada. Apretá Reanudar cola para seguir.');
      } else if (e instanceof HiddenError) {
        setStatus('paused_hidden', kind === 'scan' ? HIDDEN_MSG.scan + partialTxt : HIDDEN_MSG.queue);
      } else {
        setStatus('paused_error', 'Error: ' + e.message + partialTxt);
        logError(kind, e.message);
      }
    } finally {
      job = null;
      net.watching = false;
      run.active = false;
      run.kind = '';
      run.pause = null;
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

  // Al ocultarse la pestana se marca la pausa. La toma guard() antes de la siguiente
  // lectura o accion. Volver a la pestana no reanuda nada: se reanuda con el boton.
  function onVisibilityChange() {
    if (!isHidden() || !run.active || run.pause) return;
    run.pause = 'hidden';
    logMsg('La pestaña de X quedó oculta durante ' + (run.kind === 'scan' ? 'el escaneo' : 'la cola de acciones') +
      '. Se pausa el proceso. Motivo: pestaña oculta.');
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  function startQueue(mode) {
    if (run.active) { logMsg('Ya hay un proceso activo.'); return; }
    var check = refreshPreflight();
    if (!check.ok) { logMsg('No se puede iniciar: ' + check.message); render(); return; }
    var vr = verifyReason(getScan());
    if (vr) { logMsg('No se puede iniciar: ' + vr); render(); return; }
    var targets = buildTargets(mode);
    if (!targets) { logMsg('Primero escaneá tu cuenta.'); return; }
    if (targets.length === 0) { logMsg('No hay cuentas para procesar con esa opción.'); return; }
    var cap = capReason();
    if (cap) { setStatus('stopped_cap', cap); return; }
    saveQueue({ mode: mode, items: targets, total: targets.length, createdAt: new Date().toISOString() });
    logMsg('Cola creada: ' + targets.length + ' cuentas.');
    startProcess('queue', function () { return processQueue({ resumed: false }); });
  }

  // Reanuda desde cualquier pausa. Limpia los estados residuales antes de arrancar.
  // Nunca inicia un escaneo: solo arranca processQueue.
  function resumeQueue(ev) {
    if (run.active) { logMsg('No se puede reanudar: hay un proceso activo.'); return; }
    run.pause = null;
    clearNetFlag();
    cancelDiscard();
    logMsg('Botón Reanudar cola (' + clickVia(ev) + ').');
    var vr = verifyReason(getScan());
    if (vr) { logMsg('No se puede reanudar: ' + vr); render(); return; }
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
    paused_error: ['Pausado (error)', 's-pause'],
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

  function buildUI() {
    var host = h('div', { id: C.ui.rootId });
    host.style.cssText = 'position:fixed;top:0;right:0;z-index:' + C.ui.zIndex + ';';
    var root = host.attachShadow({ mode: 'open' });
    root.appendChild(h('style', { text: CSS }));

    ui.status = h('b');
    ui.session = h('b');
    ui.daily = h('b');
    ui.nextPause = h('b');
    ui.wait = h('b');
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

    ui.btnAll = h('button', { 'class': 'b w', text: 'Dejar de seguir a todos los non-mutuals', on: { click: function () { startQueue('all'); } } });
    ui.btnSel = h('button', { 'class': 'b w', text: 'Dejar de seguir a los seleccionados', on: { click: function () { startQueue('selected'); } } });
    ui.btnExc = h('button', { 'class': 'b w', text: 'Dejar de seguir a todos menos los seleccionados', on: { click: function () { startQueue('except'); } } });

    ui.btnStop = h('button', { 'class': 'b stop', text: 'Detener', on: { click: function (ev) { stopProcess(ev); } } });
    ui.btnResume = h('button', { 'class': 'b', text: 'Reanudar cola', on: { click: function (ev) { resumeQueue(ev); } } });
    ui.btnDiscard = h('button', { 'class': 'b', text: 'Descartar cola', on: { click: discardQueue } });
    ui.queueInfo = h('span', { 'class': 'muted' });
    ui.discardMsg = h('div', { 'class': 'muted', style: 'width:100%' });

    var s = getSettings();
    ui.inSession = h('input', { 'class': 'num', type: 'number', min: '1', value: String(s.perSession) });
    ui.inDay = h('input', { 'class': 'num', type: 'number', min: '1', value: String(s.perDay) });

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
        h('div', null, [h('em', { text: 'Pausa larga en' }), ui.nextPause]),
        h('div', null, [h('em', { text: 'Espera' }), ui.wait]),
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
      h('div', { 'class': 'sec' }, [ui.btnAll, ui.btnSel, ui.btnExc]),
      h('div', { 'class': 'sec row' }, [ui.btnStop, ui.btnResume, ui.btnDiscard, ui.queueInfo, ui.discardMsg]),
      h('div', { 'class': 'sec' }, [
        h('details', null, [
          h('summary', { text: 'Topes' }),
          h('div', { 'class': 'row', style: 'margin-top:8px' }, [
            h('span', { 'class': 'muted', text: 'Por sesión' }), ui.inSession,
            h('span', { 'class': 'muted', text: 'Por día' }), ui.inDay,
            h('button', { 'class': 'b', text: 'Guardar', on: { click: saveSettings } })
          ])
        ])
      ]),
      h('div', { 'class': 'loghd' }, [ui.btnCopy, ui.copyMsg]),
      ui.log
    ]);
    root.appendChild(panel);
    ui.host = host;
    document.body.appendChild(host);
    // Muestra las lineas guardadas, con las mas recientes abajo.
    renderLog();
  }

  function saveSettings() {
    var ps = toPosInt(ui.inSession.value, C.limits.perSession);
    var pd = toPosInt(ui.inDay.value, C.limits.perDay);
    save(K.settings, { perSession: ps, perDay: pd });
    ui.inSession.value = String(ps);
    ui.inDay.value = String(pd);
    logMsg('Topes guardados: ' + ps + ' por sesión, ' + pd + ' por día.');
    render();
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

    var s = getSettings();
    ui.session.textContent = getSessionCount() + ' / ' + s.perSession;
    ui.daily.textContent = getDaily().count + ' / ' + s.perDay;
    ui.nextPause.textContent = ps.longAt ? Math.max(0, ps.longAt - (ps.sinceLong || 0)) + ' acciones' : '-';
    ui.wait.textContent = run.waitUntil ? run.waitLabel + ' ' + fmtTime(run.waitUntil - Date.now()) : '-';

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
    ui.queueInfo.textContent = q && q.items.length ? 'Cola: ' + q.items.length + ' pendientes' : '';

    var busy = run.active;
    var blocked = !(pf && pf.ok);
    var unverified = !scan || !!vr;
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

  // Si la pestana se cerro con un proceso en curso, queda pausado con su propio motivo.
  // No usa paused_user: ese estado es solo del boton Detener.
  var initial = getPState();
  if (initial.status === 'running' || initial.status === 'long_pause') {
    var initScan = getScan();
    setPState({ status: 'paused_reload', reason: 'El proceso anterior se cortó al cerrar o recargar la pestaña. ' +
      (initScan && initScan.partial ? 'El escaneo quedó guardado como parcial: apretá Reanudar escaneo.' : 'La cola quedó guardada.') });
  }
  reconcileQueue();

  buildUI();
  if (replacedVersion) {
    logMsg('Se reemplazó la instancia de la versión ' + replacedVersion.version + '.');
    if (!replacedVersion.clean) logMsg('Esa versión no se puede detener desde acá. Si estaba corriendo un proceso, recargá la pestaña.');
  }
  render();
  timers.render = setInterval(function () { if (ui.host && ui.host.style.display !== 'none') render(); }, 1000);

  window.__XMS__ = { show: show, hide: hide, stop: stopReplaced, version: C.version, timers: timers };
})();
