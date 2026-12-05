/*
 * XManagmentStudio - configuracion.
 * Todos los selectores, rutas, patrones de texto, pausas, topes y claves
 * de almacenamiento viven aca. La logica en xmanagmentstudio.js no tiene
 * ningun selector propio.
 *
 * Tiempos en milisegundos salvo que el nombre diga otra cosa.
 */
window.XMS_CONFIG = {
  version: '1.1.6',

  // Ritmo y pausas
  timing: {
    writeDelay: { min: 10000, max: 50000 },      // entre dejar de seguir
    readDelay: { min: 1000, max: 5000 },         // entre lecturas del escaneo
    cooldownEvery: { min: 5, max: 15 },          // cada cuantas acciones ok (5 a 15)
    cooldownDuration: { min: 60000, max: 300000 }, // 1 a 5 minutos
    retryBase: 15000,                            // espera del primer reintento
    retryFactor: 2,                              // multiplicador por reintento
    maxRetries: 2,
    navTimeout: 20000,                           // espera de carga de una ruta
    elementTimeout: 10000,                       // espera de un boton o dialogo
    confirmTimeout: 8000,                        // espera del cambio de estado tras dejar de seguir
    clickSettle: { min: 600, max: 1500 }         // pausa corta entre click y confirmacion
  },

  // Comportamiento del proceso
  behavior: {
    pauseOnHidden: false     // true: pausa el escaneo o la cola si la pestana de X queda oculta (D-07).
                             // false desde 1.1.5 (D-35): el proceso sigue en segundo plano
  },

  // Diagnostico del segundo plano (1.1.6). Solo registra, no cambia el comportamiento.
  // Registros en localStorage 'xms.diag'. Se copian con copy(localStorage.getItem('xms.diag')).
  diagnostics: {
    enabled: true,
    maxEntries: 400,         // se descartan las entradas mas viejas
    probeEveryMs: 2000,      // cada cuanto se mide requestAnimationFrame
    rafTimeoutMs: 5000       // sin respuesta en este tiempo, rafDelayMs null
  },

  // Referencia informativa. No frena la cola: desde 1.1.0 no hay tope por sesion ni por dia.
  limits: {
    perSession: 20,
    perDay: 100
  },

  // Escaneo
  scan: {
    maxStallRounds: 5,       // rondas sin cuentas nuevas al final de la lista
    stallRounds: 8,          // 1.1.6: rondas seguidas sin cuentas nuevas, sin llegar al total, antes de pausar
    maxRounds: 3000,         // corte de seguridad
    scrollFactor: 0.85,      // fraccion de la altura de la ventana por desplazamiento
    endRetries: 4,           // intentos extra al llegar al final si faltan cuentas
    endWaitRange: { min: 5000, max: 10000 }, // espera entre intentos extra
    networkRetries: 3,       // reintentos ante un error de red durante la lectura
    networkWaitRange: { min: 3000, max: 8000 } // espera entre reintentos de red
  },

  // Rutas de x.com. {user} se reemplaza por el nombre de usuario.
  routes: {
    following: '/{user}/following',
    followers: '/{user}/followers',
    profile: '/{user}'
  },

  // Selectores DOM
  selectors: {
    nav: 'nav',
    header: 'header',
    navLink: 'a[href]',
    main: 'main',
    avatarImg: 'img[src*="profile_images"]',
    followingCountLink: 'a[href$="/following"]',
    linkByHref: 'a[href="{path}"]',
    button: 'button',
    dialog: '[role="dialog"]',                  // dialogo de confirmacion de dejar de seguir
    followButton: 'button[data-testid$="-follow"]', // sin uso desde 1.1.0. Seguir queda para la 1.3
    toast: '[data-testid="toast"]',
    alert: '[role="alert"]',
    sheetDialog: '[data-testid="sheetDialog"]',
    errorDetail: '[data-testid="error-detail"]'
  },

  // Formato valido de nombre de usuario en un href de celda
  handlePattern: '^/([A-Za-z0-9_]{1,15})$',

  // aria-label del enlace al perfil propio en la navegacion. Depende del idioma de la interfaz.
  // Se comparan sin distinguir mayusculas.
  profileLabels: ['Perfil', 'Profile'],

  // Texto exacto de la marca de una cuenta que te sigue. Depende del idioma de la interfaz.
  // Se compara sin espacios en los bordes.
  followsYouLabels: ['Te sigue', 'Follows you'],

  // Texto exacto del boton o enlace "Siguiendo" en cada fila de la lista de following.
  // Un avatar sin ese boton cerca no cuenta como cuenta de la lista. Depende del idioma.
  followingLabels: ['Siguiendo', 'Following'],

  // Disparador de dejar de seguir en el perfil: boton dentro de main con texto de followingLabels
  // y aria-label que empieza con uno de estos prefijos, seguido del handle. Solo el prefijo en
  // espanol esta verificado. Se compara sin distinguir mayusculas.
  unfollowAriaPrefixes: ['Dejar de seguir a @'],

  // Texto exacto del boton "Seguir" del perfil, dentro de main, sin aria-label (D-36). Solo se lee
  // como evidencia de que la cuenta se dejo de seguir. Nunca se hace click en el. Sin verificar en x.com.
  followLabels: ['Seguir', 'Follow'],

  // Texto exacto del boton de confirmacion dentro del dialogo.
  confirmUnfollowLabels: ['Dejar de seguir', 'Unfollow'],

  // Texto exacto del boton para cancelar el dialogo. Si no esta al reanudar, la cola queda en pausa por error.
  cancelLabels: ['Cancelar', 'Cancel'],

  // Rutas de una sola palabra que nunca son un usuario. Se comparan sin distinguir mayusculas.
  reservedPaths: [
    'home', 'explore', 'notifications', 'messages', 'search', 'settings', 'compose',
    'i', 'login', 'logout', 'signup', 'tos', 'privacy', 'jobs', 'communities',
    'premium', 'lists', 'bookmarks', 'account', 'hashtag'
  ],

  // Rutas que indican verificacion o cierre de sesion
  blockedPaths: [
    '^/login',
    '^/i/flow/login',
    '^/i/flow/signup',
    '^/logout',
    '^/account/access',
    '^/account/locked',
    '^/i/flow/consent',
    '^/i/flow/verify',
    '^/i/flow/single_sign_on'
  ],

  // Textos de la interfaz de X que indican limite o error. Se comparan en minusculas.
  warningTexts: [
    'rate limit',
    'limit exceeded',
    'you are unable to follow more people',
    'unable to perform this action',
    'something went wrong',
    'try again later',
    'try reloading',
    'temporarily restricted',
    'limite',
    'límite',
    'algo salió mal',
    'algo salio mal',
    'inténtalo de nuevo más tarde',
    'intentalo de nuevo mas tarde',
    'vuelve a intentarlo',
    'restringida temporalmente',
    'no puedes seguir a más'
  ],

  // Llamadas de red observadas mientras corre un proceso.
  // Se marca advertencia ante 429 o error de red en URLs que coincidan.
  network: {
    watchPatterns: ['/i/api/', 'api.x.com', 'api.twitter.com']
  },

  // Claves de almacenamiento
  storage: {
    history: 'xms.history',
    queue: 'xms.queue',
    daily: 'xms.daily',
    settings: 'xms.settings',
    scan: 'xms.scan',
    state: 'xms.state',
    errors: 'xms.errors',
    lock: 'xms.lock',
    session: 'xms.session',  // sessionStorage
    log: 'xms.log'
  },

  lockStaleMs: 120000,       // sin uso desde 1.1.6: el bloqueo es un latido de 5 s que vence a los 15 s (xmanagmentstudio.js)
  historyMax: 5000,
  logMax: 200,               // lineas del log que se guardan
  errorsMax: 200,

  ui: {
    rootId: 'xms-root',
    width: 380,
    zIndex: 2147483000
  }
};
