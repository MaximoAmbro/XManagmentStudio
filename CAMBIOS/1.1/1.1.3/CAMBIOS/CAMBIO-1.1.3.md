# XManagmentStudio 1.1.3: informe de cambios

Parche sobre la 1.1.2. Base: `main` en `ff58ffb` ("V1.1.2"). El pedido decía "V1.1.2 sin commitear sobre 73d1059", pero la 1.1.2 ya estaba en el commit `ff58ffb` y el árbol de trabajo estaba limpio (salvo el `CAMBIOS/CAMBIOS-1.0.1.md` movido a `CAMBIOS/archivo-1.0/` en la sesión anterior). Los cambios de este informe están encima de `ff58ffb`, sin commit.

Corrige dos puntos:
- (1) crear una cola con las cuentas ya leídas de un escaneo parcial, rotulada "Cola parcial: N de M" (D-27 del pedido);
- (2) las lecturas que fallan por red se reintentan y, si siguen fallando, la cola pausa en un estado reanudable, sin detenerse como advertencia (D-28 del pedido).

**Logs.** El archivo de logs del 01/12 y el 03/12 (`/mnt/user-data/uploads/632904f4-attachment.txt`) no estaba en esta sesión. Se usaron los tres casos como los describe el pedido: dos paradas por `UserOriginalsTimeline` (líneas 119 y 186) y un `followingQuery` reintentado con éxito (línea 155).

**DECISIONES.md.** No se tocó. D-27 y D-28 vienen del pedido y no figuran en el archivo, que termina en D-26. P-01 a P-07 siguen pendientes. No hay commit ni ramas nuevas.

**Consultas al usuario durante la sesión.** El pedido manda parar si una operación no se puede clasificar. Se paró y se preguntaron tres puntos. Las respuestas están en la sección 3 como respuestas del usuario en esta sesión, no como entradas de `DECISIONES.md`.

## 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| (1) D-27: cola desde un escaneo parcial, "Cola parcial: N de M", `source.partial` y `source.total` | Hecho | `xmanagmentstudio.js`: `startQueue`, `partialQueueLabel` (nueva), `render` (habilitación de botones y `ui.queueInfo`) |
| (2) D-28: lecturas con error de red se reintentan con `withRetry` y la cola pausa con `paused_error` | Hecho | `xmanagmentstudio.js`: `patchNetwork`, `flagNet`, `isReadCall`, `netRank`, `takeQueueReadError` (nuevas), `detectWarning`, `guard`, `waitFor`, `withRetry`, `unfollowOne` / `clickAndConfirm` (nueva), `processQueue`, `pauseOnReadError` (nueva), `startProcess`, `ReadNetError` (nuevo) |
| Escrituras sin cambios | Hecho, verificado | Sin cambios de comportamiento: 429, error de red en escrituras, botones deshabilitados y redirecciones siguen en `stopped_warning` |
| Versión 1.1.3 | Hecho | `config.js`, `index.html`, `README.md`, encabezado de `xmanagmentstudio.js` |

### Tabla de los dos puntos

| | (1) Cola parcial (D-27) | (2) Lecturas con error de red (D-28) |
|---|---|---|
| Antes (1.1.2) | Con un escaneo parcial, los botones de acción estaban deshabilitados y `startQueue` rechazaba con "No se puede iniciar: Escaneo parcial: …" | Cualquier "Error de red en <operación>" durante la cola paraba en `stopped_warning` ("Detenido por advertencia") y marcaba la cuenta como interrumpida |
| Ahora (1.1.3) | Con un escaneo parcial guardado, los botones se habilitan. Con al menos una non-mutual leída se crea la cola. Sin ninguna: "No hay non-mutuals leídas en el escaneo parcial." | Un `GET` que falla antes del click se reintenta 2 veces (15 y 30 s). Si sigue fallando: `paused_error` con "Pausado por error de lectura: <operación>. La cola queda guardada. Revisá la pestaña y apretá Reanudar cola." |
| Qué se guarda | `xms.queue.source`: `me`, `at`, `nonMutuals`, `partial: true`, `total` (contador de Siguiendo del perfil, o `null`) | Línea de log con la hora y entrada en `xms.errors` con contexto "Lectura <operación>". La cola no se toca |
| Qué muestra el panel | "Cola parcial: N de M (P pendientes)" | Estado "Pausado (error)" y el mensaje de D-28 |
| Qué no cambia | Confirmación de reemplazo de 1.1.2, "Escanear following", "Reanudar escaneo", validación de "Reanudar cola" contra `source.me` | 429, errores de red en escrituras, botones deshabilitados, redirecciones, esperas, cooldown, `pauseOnHidden`, verificación por perfil, reintentos de red del escaneo |
| Casos de las pruebas | P1, P1b, P2, S1 | P3, P3b, P3c, P4, S1 |

## 2. Archivos tocados

**xmanagmentstudio.js**

- **(2) Dónde nace "Error de red en <operación>".** No lo produce una llamada del script: el script no usa la API. Lo produce `patchNetwork`, que envuelve `fetch` y `XMLHttpRequest` de la página y marca un error cuando falla una llamada de X a una URL de `network.watchPatterns`. `<operación>` es el último tramo de la URL (`shortUrl`): el nombre de la operación GraphQL (`UserOriginalsTimeline`, `followingQuery`) o el archivo REST (`destroy.json`). Hasta la 1.1.2, `guard()` convertía cualquier marca de red en `WarnError` durante la cola, y eso terminaba en `stopped_warning`.
- **(2) Clasificación.**
  - `patchNetwork` ahora guarda el método de cada llamada: `init.method` o `Request.method` en `fetch`, y el método de `open` en `XMLHttpRequest`. Si no hay método, se toma `GET`.
  - `isReadCall(method)`: es lectura si el método es `GET` y no estamos en la fase de escritura (`run.writing`). Se evalúa al enviar la llamada y otra vez al fallar. Un `GET` enviado antes del click que falla después del click cuenta como escritura.
  - `flagNet(reason, kind, read, op)` guarda `net.read` y `net.op`. Prioridad de lo pendiente: 429, después error de red en escritura, después error de red en lectura (`netRank`). En la 1.1.2 ganaba el primero, salvo un 429, que reemplazaba a un error de red.
- **(2) `ReadNetError` (nuevo).** Lleva el mensaje ("Error de red en <operación>") y la operación. Se suma a `isControlError`, así que los `catch` que ya dejaban pasar los errores de control (en `openProfile`, `readFollowState` y `cancelDialog`) no lo tragan ni lo convierten en `unverified`.
- **(2) `detectWarning` y `guard`.**
  - `detectWarning` ya no devuelve un error de red en lectura durante la cola. En el escaneo no cambia: los errores de red los sigue tomando `scanPass`.
  - `guard(reading)`: con `reading` verdadero, y solo durante la cola, un error de lectura pendiente se consume y se lanza como `ReadNetError`. Antes revisa la pausa, Detener y las advertencias, como siempre.
  - `waitFor` llama a `guard(true)`. `sleep` sigue llamando a `guard()`: en una espera fija, el error de lectura queda pendiente y lo toma la lectura siguiente.
- **(2) `unfollowOne`.**
  - Antes del click llama a `guard(true)`: una lectura fallida pendiente se reintenta antes del click, nunca después.
  - El tramo que va del click a la verificación pasa a `clickAndConfirm` (nueva). Corre con `run.writing = true` y lo apaga en un `finally`. El código del tramo no cambió.
- **(2) `withRetry`.** Reintenta `ReadNetError` con los mismos reintentos y la misma espera de `config.js` (`maxRetries` 2, `retryBase` 15000, `retryFactor` 2). El log dice "<contexto>: Error de red en <operación>. Reintento n de 2.". Tras el último reintento lo relanza sin registrarlo: el registro lo hace `pauseOnReadError`. Los demás errores de control, `UnverifiedError` y `UnconfirmedError` siguen sin reintento.
- **(2) `processQueue`.**
  - La revisión de una cuenta interrumpida (`readFollowState`) ahora pasa por `withRetry('Revisar @cuenta', …)`.
  - En el `catch`, un `ReadNetError` va primero: `pauseOnReadError(e)` y `return`. La cola queda como estaba, con la cuenta primera. No se escribe historial ni se toca ningún contador (sesión, día, cooldown, `unverifiedRun`). Tampoco se agrega una marca `interrupted` nueva. Si la cuenta ya estaba marcada como interrumpida, la marca se conserva.
- **(2) `pauseOnReadError` (nueva).** `logError('Lectura <operación>', mensaje)` y `setStatus('paused_error', 'Pausado por error de lectura: <operación>. La cola queda guardada. Revisá la pestaña y apretá Reanudar cola.')`. `setStatus` escribe la línea de log con la hora.
- **(2) `startProcess`.** Un `ReadNetError` que llegue hasta acá recibe la misma pausa. En la práctica no pasa, porque `processQueue` lo toma antes.
- **(2) `run.writing`.** Campo nuevo de `run`. Se apaga también en el `finally` de `startProcess`.
- **(1) `startQueue`.**
  - Con `scan.partial`: si `nonMutuals` está vacío, escribe "No hay non-mutuals leídas en el escaneo parcial." y no crea nada. Si hay non-mutuals, no pide un escaneo verificado.
  - Sin `scan.partial`: el criterio de antes, `verifyReason(scan)`.
  - Después siguen igual `buildTargets`, "No hay cuentas para procesar con esa opción.", la confirmación de reemplazo de la 1.1.2 y `source`.
  - Una cola parcial suma `source.partial = true` y `source.total = scan.profileFollowingCount` (o `null`). La línea de log queda: "Cola creada: N cuentas, modo X. Cola parcial: N de M. Sale de un escaneo parcial: terminar el escaneo no la amplía."
- **(1) `partialQueueLabel` (nueva).** "Cola parcial: " + `q.total` + " de " + `fmtTotal(q.source.total)`.
- **(1) `render`.**
  - `ui.queueInfo` muestra "Cola parcial: N de M (P pendientes)" para una cola parcial y "Cola: P pendientes" para las demás.
  - Los tres botones de acción se habilitan con un escaneo parcial guardado y sin escaneo en curso. Un escaneo completo sin verificar los sigue deshabilitando.
- **Encabezado:** "XManagmentStudio 1.1.3".
- **Sin cambios:** el escaneo (`doScan`, `scanPass`, `scanList`, `takeScanNetError`), "Escanear following", "Reanudar escaneo", `resumeQueue`, `discardQueue`, las esperas, el cooldown, `pauseOnHidden` y la verificación por perfil (`openProfile`, `findTrigger`, `confirmDialog`).

**config.js**
- `version: '1.1.3'`. Nada más: tiempos, reintentos, `pauseOnHidden` y `watchPatterns` quedan como estaban.

**index.html**
- "Versión 1.1.3.". La descripción no cambia.

**README.md**
- "Versión actual: 1.1.3.", la línea de estado, la de acceso y la del roadmap.
- Sección nueva "Cambios en 1.1.3" con los dos puntos y la regla de lectura y escritura.
- "Uso": el paso 4 menciona la excepción del escaneo parcial, y hay un párrafo nuevo sobre la cola parcial.
- "Detección de advertencias": el error de red se acota a las llamadas que no son lectura, y hay un párrafo sobre la pausa de D-28.
- Tabla de persistencia: `source.partial` y `source.total`.
- "Limitaciones conocidas": tres puntos nuevos (clasificación por método HTTP, error de lectura durante una espera, cola parcial desde una lista provisional).

## 3. Decisiones que el pedido no definía

**Respuestas del usuario en esta sesión.** No están en `DECISIONES.md`, que no se modificó.

1. **Lectura = `GET`.** Con el código de la 1.1.2 no se podía clasificar ninguna operación: no guardaba el método ni una lista de operaciones. Se consultó. El usuario eligió clasificar por método HTTP: `GET` es lectura y cualquier otro método es escritura y sigue como advertencia.
2. **Del click a la verificación, todo es escritura.** Reintentar `unfollowOne` después del click podía repetir el click. Se consultó. El usuario eligió tratar como escritura cualquier error de red en ese tramo: advertencia y parada, con la cuenta marcada como interrumpida, igual que en la 1.1.2.
3. **M es el contador de Siguiendo del perfil** (`scan.profileFollowingCount`), no las cuentas leídas. El texto del pedido era ambiguo ("M: cuentas leídas de M del contador"). Si el contador no se leyó, `source.total` es `null` y el rótulo dice "?".

**Del agente, sin aprobar.**

4. **N es `q.total`, la cantidad de cuentas al crear la cola.** El rótulo no baja a medida que se procesa. Las pendientes van entre paréntesis.
5. **Los botones de acción se habilitan con cualquier escaneo parcial guardado**, aunque no tenga non-mutuals. Si no, el mensaje "No hay non-mutuals leídas en el escaneo parcial." no podría aparecer. Mientras el escaneo corre siguen deshabilitados, como antes.
6. **Un error de lectura durante una espera fija no corta la espera.** Pasa con la espera entre acciones, el cooldown, la espera de lectura y la de un reintento. El error queda pendiente y lo toma la siguiente lectura (`waitFor`) de la cuenta siguiente, que es la que se reintenta. Así nunca se pausa por una lectura que no era de ninguna cuenta.
7. **La revisión de una cuenta interrumpida también se reintenta.** `readFollowState` solo lee, así que se envolvió en `withRetry`. Sin eso, un error de lectura en la revisión pausaba sin reintentos.
8. **Un error de lectura mientras se cancela el diálogo abierto al reanudar no se reintenta.** `cancelDialog` hace un click en "Cancelar", así que no se envolvió en `withRetry`. Si falla una lectura en esa espera, la cola pausa directamente con el mensaje de D-28.
9. **La pausa de D-28 no escribe historial.** Las otras pausas por error escriben una entrada `error`. El pedido pide la línea de log y `xms.errors`, y "sin entrada ok". Se eligió no escribir ninguna entrada, porque la cuenta no llegó a ninguna acción.
10. **No se agrega la marca `interrupted`.** No hubo click, así que al reanudar la cuenta sigue el flujo normal (perfil, "Te sigue", botón). Si ya estaba marcada de antes, la marca se conserva.
11. **Contexto en `xms.errors`: "Lectura <operación>".**
12. **Prioridad de lo pendiente: 429, después escritura, después lectura.** Con una sola marca pendiente, una lectura no puede tapar una escritura posterior. En el escaneo esto solo cambia cuál de dos errores de red simultáneos aparece en el log. El flujo no cambia: el escaneo trata igual los dos tipos (S1).
13. **La cola parcial no compara `scan.me` con la sesión al crearse.** Las colas desde un escaneo verificado tampoco lo hacen. "Reanudar cola" sí lo valida, por `source.me`, desde la 1.1.2.

**Lectura del criterio de cierre.** El criterio menciona "D-27 de 1.1.2 (confirmación de reemplazo y source)". `DECISIONES.md` no tiene D-27, y en el pedido D-27 es la cola parcial. Se leyó como las pruebas de la 1.1.2 sobre la confirmación de reemplazo y `source` (N1 y N2 de la suite de la 1.1.2), y se corrieron.

## 4. Verificación

**Sintaxis:** `node --check` sin errores en `xmanagmentstudio.js` y `config.js`.

**Suite `test113.js`: 101 de 101 pasan.** Es `test112.js` (la suite de la 1.1.2) más los casos nuevos, con las versiones de los chequeos finales en 1.1.3. Siguen pasando los casos de D-11 (Detener conserva la cola), D-14 (cooldown y espera base), D-20/D-24 (corte, incluida la tercera unverified como última de la cola), D-25 (diálogo ausente, "Siguiendo" después de confirmar), N1 y N2 de la 1.1.2 (confirmación de reemplazo y `source`), los modos, la selección y los topes informativos.

La salida completa está en `CAMBIOS/PRUEBAS-1.1.3.txt`.

| Caso nuevo | Resultado |
|---|---|
| P1: escaneo parcial con 4 non-mutuals leídas y contador 60, "Dejar de seguir a todos los non-mutuals" | Botones habilitados. Cola `pa,pb,pc,pd` con `source.partial = true`, `source.total = 60` y `source.me = ambrosape`. El panel muestra "Cola parcial: 4 de 60". Línea "Cola creada: 4 cuentas, modo todos los non-mutuals. Cola parcial: 4 de 60. Sale de un escaneo parcial…" con hora |
| P1: Detener, se guarda un escaneo verificado con 6 non-mutuals, "Reanudar cola" | Se procesan solo las 4 de la cola. `pe` y `pf` no reciben clicks: terminar el escaneo no amplía la cola |
| P1b: cola de 2 pendientes y escaneo parcial | "Seleccionados" sin selección: "No hay cuentas para procesar con esa opción.". El primer toque en "todos" pide "Confirmar" sin tocar la cola. "Confirmar" escribe "Cola borrada: reemplazada por una nueva (2 cuentas pendientes)." y crea "Cola parcial: 2 de 60" |
| P2: escaneo parcial sin non-mutuals | "No hay non-mutuals leídas en el escaneo parcial." con hora. Sin cola, sin proceso, sin navegación |
| P2: escaneo completo sin verificar | Botones de acción deshabilitados, igual que en la 1.1.2 |
| P3: "Error de red en UserOriginalsTimeline" (`GET`) en la cuenta 2 de 5, persistente | "Dejar de seguir @c2: Error de red en UserOriginalsTimeline. Reintento 1 de 2." y "… 2 de 2.", sin un tercero. `paused_error` con el mensaje exacto de D-28 y su línea de log. `xms.errors` tiene "Lectura UserOriginalsTimeline". La cola queda `c2,c3,c4,c5`, sin `interrupted`. El historial solo tiene `c1:ok`, sin entradas de c2. Sesión y día en 1. Ningún click en c2. Ninguna línea "Detenido por advertencia" |
| P3: se corta el error, "Reanudar cola" | Continúa con c2: `c1..c5:ok`, un click en c2, estado `idle` |
| P3b: un `followingQuery` fallido que se resuelve con el reintento | "Reintento 1 de 2" y ningún "2 de 2". `d1:ok,d2:ok`, un solo click en d1 |
| P3c: error de lectura persistente al revisar una cuenta interrumpida (`UserByScreenName`) | "Revisar @e1: … Reintento 2 de 2." y `paused_error` con el mensaje de D-28. Ningún `unverified` ni otra entrada de historial. `interrupted: e1` se conserva y no hay clicks |
| P4: 429 en `destroy.json` (`POST`) al hacer click | `stopped_warning` "Detenido por advertencia: HTTP 429 en destroy.json", sin reintento, un click y ninguno en la cuenta siguiente |
| P4: error de red en un `POST` (`CreateBookmark`) antes del click | `stopped_warning`, sin reintento |
| P4: `GET` fallido (`UserOriginalsTimeline`) después del click | `stopped_warning`, sin reintento ni segundo click. La cuenta queda interrumpida |
| P4: 429 en un `GET` | `stopped_warning`, igual que en la 1.1.2 |
| P5: `config.js` | `writeDelay` de 10000 a 50000, `readDelay`, cooldown, `retryBase` 15000, `retryFactor` 2, `maxRetries` 2 y `pauseOnHidden` sin cambios |
| S1: escaneo de 30 cuentas con un error de red en `followingQuery`, en `GET` y en `POST` | "Reintento de red 1 de 3" de `scanPass`. Escaneo verificado con 30 cuentas, como en la 1.1.2 |
| S1: 429 durante el escaneo | `stopped_warning` y escaneo parcial guardado, como en la 1.1.2 |
| S1: con ese parcial real, "todos los non-mutuals" | Cola parcial con las non-mutuals leídas y "Cola parcial: N de 30" en el panel |

**Contraste con la 1.1.2.** Los casos P3 a P5 y S1 se corrieron también sobre `ff58ffb`, extraído con `git show` a una carpeta temporal:
- P3, P3b y P3c fallan con "Detenido por advertencia: Error de red en UserOriginalsTimeline", igual que las paradas de los logs.
- P4, P5 y S1 pasan igual en las dos versiones: las escrituras, los 429 y el escaneo no cambiaron.
- P1 no se puede correr sobre la 1.1.2, porque los botones están deshabilitados con un escaneo parcial.

**Ubicación de las pruebas.** Están en la carpeta temporal de la sesión (`scratchpad/test113.js` y `scratchpad/test113_old.js`), no en el repositorio. Usan el `jsdom` ya instalado en otra carpeta temporal. No se agregaron dependencias. La red se simula: `XMLHttpRequest.prototype.send` se reemplaza por una función vacía antes de cargar el script, y los errores y los 429 se disparan como eventos `error` y `load`.

**No se corrió:**
- Ninguna prueba en x.com real.
- `testreimpl.js` (suite de la 1.1.0): mismo motivo que en la 1.1.2.
- `test108.js`: espera la 1.0.8. De ahí solo se tomó la lista virtualizada para S1.

## 5. Selectores sin verificar

No cambió ningún selector ni se agregó ninguno. El cambio nuevo depende de cómo X hace sus llamadas, no del DOM.

| Clave o criterio | Selector o dato | Qué falla si cambió |
|---|---|---|
| Método HTTP de las llamadas de X (D-28) | `init.method` / `Request.method` en `fetch`, el método de `open` en `XMLHttpRequest` | Si X lee datos con `POST`, el error de red de esa lectura sigue deteniendo como advertencia. Si X escribe con `GET`, un error de red en esa escritura antes del click se reintentaría. No se verificó en x.com qué método usan `UserOriginalsTimeline` y `followingQuery`: GraphQL de X suele usar `GET` para consultas, pero no hay una captura real en `CAMBIOS/fixtures/` |
| `network.watchPatterns` | `/i/api/`, `api.x.com`, `api.twitter.com` | Sin cambios. Un error de red en una URL fuera de esos patrones no se ve, como antes |

## 6. Pendientes para la próxima versión

- Agregar D-27 y D-28 a `DECISIONES.md`, con las tres respuestas de esta sesión (sección 3, puntos 1 a 3). Este informe no lo hace porque el pedido prohíbe tocar el archivo.
- Decisiones 3.4 a 3.13: confirmarlas o corregirlas. Las más sensibles son la 3.6 (error de lectura durante una espera) y la 3.9 (sin entrada de historial en la pausa de D-28).
- Prueba real en x.com: verificar el método HTTP de `UserOriginalsTimeline` y `followingQuery`, por ejemplo en la pestaña Red de las herramientas del navegador, y repetir el caso de las líneas 119 y 186 del log.
- Prueba real de una cola parcial: Detener un escaneo, crear la cola y comprobar "Cola parcial: N de M" contra el contador del perfil.
- `CAMBIO-1.1.3.md` y `PRUEBAS-1.1.3.txt` no figuran en `.git/info/exclude`, así que `git status` los va a mostrar como no rastreados. El pedido solo permite escribir en el código y en `CAMBIOS/`. Hay que sumar las líneas a mano o dejarlos fuera del `git add`.
- Sigue pendiente en `git status` el borrado de `CAMBIOS/CAMBIOS-1.0.1.md` (movido a `CAMBIOS/archivo-1.0/` en la sesión anterior).
