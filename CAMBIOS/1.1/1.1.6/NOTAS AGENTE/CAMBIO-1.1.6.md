Informe original de Claude Code en `CAMBIOS/1.1/1.1.6/CAMBIOS/CAMBIO-1.1.6.md`. Una copia tal como estaba al revisar quedó guardada como `CAMBIOS/1.1/1.1.6/NOTAS AGENTE/CAMBIO-1.1.6-codigo.md`.

# XManagmentStudio 1.1.6: informe de revisión

Revisión de `prompt-assistant`, vuelta 1. Base `44676c4` (V1.1.5) contra el árbol de trabajo, sin commit.

Entradas usadas:
- Prompt de la versión: no existe `PROMPT-1.1.6.md` en ninguna carpeta de `CAMBIOS/`. La invocación trajo un resumen del pedido, no el prompt. Lente A no evaluable: sin prompt guardado. Pendiente para el usuario: guardar el prompt como archivo.
- `CAMBIOS/DECISIONES.md`. Está excluido por `.git/info/exclude`: no hay diff para comparar con la versión anterior.
- Informe de Claude Code: `CAMBIOS/1.1/1.1.6/CAMBIOS/CAMBIO-1.1.6.md`.
- Salida de pruebas: `CAMBIOS/1.1/1.1.6/CAMBIOS/PRUEBAS-1.1.6.txt`, y mi propia corrida.
- Log real del usuario: sin log real. No existe `LOG-1.1.5.md` en `CAMBIOS/`. El informe de Claude Code cita `NOTAS-V1.1.5.txt` y "el log de esa noche", que no están en el repositorio.
- Fixtures: no existe `CAMBIOS/1.1/1.1.6/CAMBIOS/fixtures/` ni `CAMBIOS/fixtures/`. Sin fixture real para todos los casos.

## 1. Estado general

- Versión 1.1.6. Vuelta 1 de 3.
- Lente A no evaluable: sin prompt guardado.
- Fallas mecánicas abiertas: tres, todas de severidad baja (H-01, H-02, H-03). Hay prompt de corrección: `CAMBIOS/1.1/1.1.6/NOTAS AGENTE/CORRECCIONES.MD`.
- `node --check` de `config.js` y `xmanagmentstudio.js`: sin errores. Suite `test116.js`: "196 de 196 pasan.", código de salida 0, igual que la salida guardada.
- Lente B: ningún camino nuevo registra `ok` sin la verificación de D-36. Todo click que escribe pasa ahora por `waitWriteGap`.

Pendientes para el usuario:

Decisiones (sección 4, ninguna está aprobada):
- Las 15 que Claude Code listó en su informe (4.1 a 4.15).
- La pérdida del bloqueo solo se detecta en el latido. No hay chequeo del bloqueo antes del click (H-04).
- Un cooldown cortado por Detener o por recarga no se retoma: la cuenta siguiente sale sin el resto del cooldown (H-05).
- La pausa de B1 no rige al final de la lista ni sin contador (H-06).
- Al reemplazar una versión en la misma pestaña, los enganches de la página pasan a la instancia nueva antes de que la vieja termine de cortar (H-07).
- La cola no se reconcilia con el historial al cargar, aunque D-38 dice "Al cargar se reconcilian la cola" (4.5).

Verificación-x.com (secciones 7 y 9):
- Sin fixtures reales: D1, D2 y D3 siguen pendientes (H-08).
- Costo del `MutationObserver` del diagnóstico sobre todo `body` en la página real de X (H-10).
- Comportamiento de `BroadcastChannel` y de los temporizadores con la pestaña oculta o congelada por el navegador (H-04).

Fuera de alcance:
- Pruebas que faltan para caminos que el agente agregó (H-09).
- `DECISIONES.md`: D-24 a D-30 siguen en la tabla 4.2 y no en la sección 1, con D-27 y D-28 repetidas. Ya estaba así antes de la 1.1.6 (H-11).

## 2. Resumen por criterio

Lente A no evaluable: sin prompt guardado.

No marco hecho, parcial ni no hecho. La tabla solo ubica en el código los puntos que nombró la invocación, para que el usuario los compare con su prompt. No es una evaluación.

| Punto nombrado en la invocación | Estado | Archivo y función |
|---|---|---|
| A1. Recarga con cola en curso | no evaluable | `xmanagmentstudio.js`: `reconcileOnLoad`, `RELOAD_QUEUE_MSG`, `startProcess` |
| A2. Bloqueo con latido | no evaluable | `lockState`, `pingOwner`, `onLockMsg`, `acquireLock`, `releaseLock`, `startHeartbeat`, `installPageHooks`, `onPageHide`, `onPageShow`, `stopProcess` |
| A3. Solo diagnóstico | no evaluable | sin cambios de comportamiento; diagnóstico de C |
| A4, A5. Pendientes de fixture | no evaluable | sin cambios de código |
| B1. Escaneo que no avanza | no evaluable | `scanPass`, `ScanStallError`, `stallRounds`, `withRetry`, `startProcess`; `config.js`: `scan.stallRounds` |
| B2. Resultado al log antes de guardar la cola | no evaluable | `processQueue` |
| B3. `omitida_te_sigue` y resumen | no evaluable | `processQueue`, `queueSummary`, `FINAL_STATUSES`, `render`, `startQueue` |
| B4. Espera hasta `lastWriteAt` + writeDelay | no evaluable | `waitWriteGap`, `clickAndConfirm`, `unfollowOne` |
| B5. Sin cambios | no evaluable | sin cambios de código |
| C. Diagnóstico en `xms.diag` | no evaluable | sección "Diagnostico del segundo plano": `diagStart`, `diagStop`, `diagWrite`, `onDiagMutations`, `onDiagAnim`, `probeRaf`, `diagClick`; `config.js`: `diagnostics` |
| D1 a D3. Fixtures | no evaluable | no existen |
| `DECISIONES.md` con D-38 a D-40 | no evaluable | D-38, D-39 y D-40 están al final de la sección 1 |

## 3. Cómo se implementó

Leído del código, no del informe de Claude Code.

**config.js**
- `version: '1.1.6'`.
- Bloque nuevo `diagnostics: { enabled: true, maxEntries: 400, probeEveryMs: 2000, rafTimeoutMs: 5000 }`.
- `scan.stallRounds: 8`, nuevo.
- `lockStaleMs: 120000` sigue, con el comentario "sin uso desde 1.1.6". `grep` confirma que el código ya no lo lee.
- `git diff config.js` no muestra otro cambio: writeDelay, readDelay, cooldownEvery, cooldownDuration, retryBase, retryFactor, maxRetries, limits, `behavior.pauseOnHidden` (`false`), `followLabels` y los selectores quedan igual.

**index.html**: "Versión 1.1.6.".

**README.md**: versión, sección "Cambios en 1.1.6", `omitida_te_sigue` en tres párrafos y una frase nueva en "Barra de estado" que deja suelto el último elemento de la lista (H-02).

**xmanagmentstudio.js**

Recarga (A1):
- `startProcess` guarda `kind` (`queue` o `scan`) en `xms.state`.
- `reconcileOnLoad` corre al final del arranque, después de `buildUI` y `render`. Si la instancia reemplazó a otra versión, no hace nada. Si no, pide `lockState()`:
  - `busy`: escribe "Hay un proceso activo en otra pestaña. El estado guardado no se toca." y termina;
  - `stale`: borra `xms.lock` y escribe "Lock vencido borrado: el proceso anterior no respondía.".
- Después, si `xms.state.status` es `running`, `long_pause` o `cooldown` y no hay proceso activo: con `kind` `queue` (o sin `kind`, con cola y sin escaneo parcial) y cola con cuentas, pasa a `paused_error` con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola." y escribe la misma línea en el log. En otro caso, `paused_reload` como antes.
- Se quitó la llamada a `reconcileQueue()` del arranque. La cola no se lee ni se escribe al cargar.

Bloqueo (A2):
- `xms.lock` guarda `{ owner, ts }`. `lockOwner` acepta también el `id` de las versiones viejas.
- `lockState`: sin bloqueo, `free`. Del mismo `INSTANCE_ID`: `mine` si tiene el bloqueo y un proceso activo, si no `stale`. De otro dueño: `pingOwner` manda `{ type: 'ping' }` por `BroadcastChannel('xms.lock')` y espera 700 ms. Relee el bloqueo: si cambió de dueño, `busy`; si desapareció, `free`; si el dueño contestó y `ts` tiene menos de 15 s, `busy`; si no, `stale`. Sin canal, decide solo por `ts`.
- `onLockMsg`: el dueño contesta el ping solo con `lockHeld` y `run.active`, y antes de contestar renueva `ts`.
- `pingOwner` guarda la espera en una sola variable, `pongWait`. Una segunda consulta pisa la primera, y la primera no termina nunca (H-01).
- `acquireLock`: `busy` rechaza; `stale` borra con el mensaje; después escribe el bloqueo, `lockHeld = true` y arranca el latido.
- `startHeartbeat`: cada 5 s. Si el bloqueo es de otro dueño, deja de latir, escribe "Otro proceso tomó el bloqueo. Se pausa este proceso." y pone `run.pause = 'lock'`. `guard` lo convierte en `StopError('lock')` y `startProcess` pausa con `paused_error` "Pausado: otro proceso tomó el bloqueo.".
- `releaseLock` corre en `stopProcess` (Detener, en el acto), en el `finally` de `startProcess` y en `onPageHide`. Solo borra el bloqueo si es de esta instancia.
- `onPageShow` con `persisted` y proceso activo vuelve a tomar el bloqueo.
- `startProcess` marca `run.starting` mientras espera `acquireLock`. `render` lo trata como ocupado.
- `installPageHooks` crea una sola vez por página, en `window.__xmsActive`, los listeners de `visibilitychange`, `pagehide` y `pageshow`, el canal y el parche de `fetch` y `XMLHttpRequest`. Cada llamada va a `window.__xmsActive.inst`, que apunta a la última instancia cargada (H-07). Se quitó el `document.addEventListener('visibilitychange', ...)` por instancia y el parche de red por instancia.

Escaneo (B1):
- `scanPass` cuenta en `stallScroll` las rondas de la racha sin avance en las que `scrollY` quedó igual que en la ronda anterior. Cada ronda sin avance agrega "scroll Y px, altura H px" a su línea y escribe `scan_stall` en `xms.diag`.
- Con contador, sin llegar a él y con `stall >= stallRounds()`, lanza `ScanStallError` con "El escaneo no avanza: N cuentas leídas de T. Scroll sin cambios en R rondas.". N sale de `Object.keys(all).length`.
- El chequeo va después del bloque del final de la página. Al final, con `stall >= maxStallRounds` (5), rigen los intentos extra y el `continue` saltea el chequeo de B1 (H-06). Sin contador, sigue el corte de 15 rondas.
- `withRetry` no reintenta `ScanStallError`. `startProcess` guarda el parcial con `keepPartial` y pasa a `paused_error` con el mensaje y el texto del parcial.

Orden del log (B2):
- En `processQueue`, la línea de `ok`, de `unverified` y de "te sigue" va antes de `saveQueue(q, 'cola terminada')`. La línea de la acción interrumpida va antes de `saveQueue(q)`.

Cuenta que te sigue (B3):
- `unfollowOne` sigue devolviendo `{ result: 'mutual' }`. `processQueue` lo escribe en el historial como `omitida_te_sigue`, con `user`, `action: 'unfollow'` y `status`. `FINAL_STATUSES` incluye `omitida_te_sigue` y conserva `mutual`.
- `queueFollowsYou` y `queueUnverified` en `xms.state`, en 0 al crear la cola. `queueSummary` arma "Resumen: X dejadas de seguir, Y omitidas porque te siguen, Z sin verificar." y va en "Cola terminada.". El panel agrega "Omitidas porque te siguen: N.".

Espera tras Reanudar (B4):
- `clickAndConfirm`, después del click en "Dejar de seguir", guarda `lastWriteAt` y `lastWriteDelay` (el writeDelay sorteado) en `xms.state`.
- `waitWriteGap` espera `min(lastWriteAt + lastWriteDelay - ahora, writeDelay.max)` con `sleep(..., 'Próxima acción')` y lo anota en el log. Corre en `unfollowOne` antes de buscar el disparador y antes del reintento. Después de la espera, el disparador se vuelve a buscar con `findTrigger(handle)`.

Diagnóstico (C):
- `diagStart` en `startProcess` después de `setStatus('running')`. Con `diagnostics.enabled` en falso no hace nada. Si otra instancia tiene `window.__xmsDiagActive`, la apaga.
- `MutationObserver` sobre `document.body` con `subtree`: `dialog_add` y `dialog_remove` con `dialogCount` y 60 caracteres del texto. Con algún diálogo presente, listeners de animación en captura en `document`, con tope de 50 entradas `anim` por diálogo.
- `probeRaf`: cada `probeEveryMs` con `setTimeout` encadenado. `rafDelayMs` null si no corre en `rafTimeoutMs`.
- `diagClick` antes del click en el disparador, en "Dejar de seguir" y en "Cancelar" al reanudar. `click_after` a los 500 y 8000 ms, solo lecturas del DOM.
- `onVisibilityChange` escribe `visibility`.
- `diagStop` en el `finally` de `startProcess` y en `onPageHide`: desconecta el observer, quita los listeners, cancela la sonda y los `click_after`, y escribe "Diagnóstico apagado.".
- `diagWrite` lee, agrega y recorta `xms.diag` en cada evento, dentro de `try/catch`.
- Ninguna función del diagnóstico llama a `click`, `focus` ni `scrollIntoView`.

**CAMBIOS/DECISIONES.md**: D-38, D-39 y D-40 al final de la sección 1. No puedo confirmar con git que no haya otro cambio, porque el archivo no está rastreado.

## 4. Decisiones del agente, sin aprobar

Ninguna de estas es respuesta del usuario. Las 4.1 a 4.15 son las del informe de Claude Code, verificadas en el código. Las 4.16 a 4.19 son mías.

| N.º | Decisión | ID al que se acerca |
|---|---|---|
| 4.1 | Historial de B3 con `user` y `status`, no `handle` y `result` | D-39 |
| 4.2 | Constantes 5 s, 15 s y 700 ms en el código. `lockStaleMs` queda en `config.js` sin uso | D-38 |
| 4.3 | "El dueño responde" es un ping por `BroadcastChannel`. Al contestar, el dueño renueva `ts`. Sin canal, vale solo `ts` | D-38 |
| 4.4 | Si otro proceso toma el bloqueo, este pausa con `paused_error` "Pausado: otro proceso tomó el bloqueo." | D-38 |
| 4.5 | La cola no se reconcilia con el historial al cargar. D-38 dice "Al cargar se reconcilian la cola, `xms.state` y `xms.lock` con lo que corre". Una cola con todas sus cuentas cerradas se ve hasta tocar Reanudar | D-38 |
| 4.6 | Un escaneo cortado por recarga sigue en `paused_reload` | D-38 |
| 4.7 | Instancia nueva con un proceso vivo en otra pestaña: no toca el estado y lo dice en el log | D-38 |
| 4.8 | R de B1 cuenta rondas con el scroll quieto. B1 no rige al final de la página ni sin contador (H-06) | D-39 |
| 4.9 | B1 pausa en `paused_error`. La altura de `main` va solo a `xms.diag` | D-39 |
| 4.10 | Resumen de B3 en "Cola terminada." y en el panel, con contadores nuevos en `xms.state` | D-39 |
| 4.11 | B4 usa el writeDelay sorteado de ese click, con tope `writeDelay.max`, y espera antes del click en el disparador | D-39, D-29 (en la tabla 4.2) |
| 4.12 | Detener libera el bloqueo en el acto, aunque el proceso tarde hasta 250 ms en cortar | D-38 |
| 4.13 | `pageshow` con la página restaurada vuelve a tomar el bloqueo | D-38 |
| 4.14 | Diagnóstico: clave fija en el código, corre también en el escaneo, eventos `scan_stall`, `diag_on`, `diag_off`, campos extra en `click_after`, `click` también en "Cancelar", cada medición de `raf` registrada | D-40 |
| 4.15 | README con la sección "Cambios en 1.1.6" | sin registro |
| 4.16 | La pérdida del bloqueo se detecta solo en el latido. Ningún click que escribe mira antes si el bloqueo sigue siendo suyo (H-04) | D-38 |
| 4.17 | Un cooldown cortado (Detener, recarga, pausa) no se retoma al reanudar. La primera cuenta sale con solo `waitWriteGap` y el cooldown completo llega después de esa cuenta (H-05) | D-13, D-31, D-11 |
| 4.18 | Al reemplazar una versión en la misma pestaña, `window.__xmsActive.inst` pasa a la instancia nueva antes de que la vieja corte (H-07) | D-38 |
| 4.19 | `waitWriteGap` corre dentro de la acción (`inAction`). Un Detener durante esa espera registra la cuenta como `interrupted` aunque no hubo click, y al reanudar se revisa el perfil | D-19 |

## 5. Hallazgos por lente

Lente A no evaluable: sin prompt guardado. No hay hallazgos de la lente A.

| N.º | Lente | Severidad | Tipo | Archivo y función | Descripción con evidencia | Estado |
|---|---|---|---|---|---|---|
| H-01 | B | baja | mecánica | `xmanagmentstudio.js`, `pingOwner` (líneas 261 a 270), `reconcileOnLoad` (2830), `startProcess` (1961 a 1965) | `pingOwner` guarda la espera en una sola variable: `pongWait = { nonce: nonce, owner: owner, resolve: resolve };`. El vencimiento solo resuelve si `pongWait.nonce === nonce`. Si `reconcileOnLoad` está esperando la respuesta y el usuario aprieta un botón que arranca un proceso antes de 700 ms, `acquireLock` pisa `pongWait` y la promesa de `reconcileOnLoad` no termina nunca. Esa carga no reconcilia `xms.state` ni escribe "Interrumpida por recarga...". Solo pasa con un `xms.lock` de otro dueño presente. Sin riesgo de click: la leí en el código, no la reproduje con una prueba | abierto, va a CORRECCIONES.MD |
| H-02 | B | baja | mecánica | `README.md`, "Barra de estado", línea 240 | La frase nueva se insertó dentro de la lista y dejó suelto el último elemento: "...esperando tu decisión). Desde la 1.1.6 una cola cortada por una recarga queda en "Pausado (error)" con "...Reanudar cola.", detenido (advertencia)." | abierto, va a CORRECCIONES.MD |
| H-03 | C | baja | mecánica | `test116.js` (fuera del repo), C7; `CAMBIO-1.1.6.md` de Claude Code, sección 6 | El informe dice que las 57 pruebas nuevas cubren "C1 a C10". Las líneas de C7 en la salida son "click antes de cada click que escribe" y "click_after a los 500 ms con ...". No hay prueba de la entrada `click_after` a los 8000 ms | abierto, va a CORRECCIONES.MD |
| H-04 | B | media | decisión | `xmanagmentstudio.js`, `startHeartbeat`, `unfollowOne`, `stopProcess` | El proceso que perdió el bloqueo solo se entera en el siguiente latido: `if (cur && lockOwner(cur) !== INSTANCE_ID) { ... run.pause = 'lock'; }`. No hay chequeo del bloqueo antes del click. Si el navegador congela la pestaña dueña, otra pestaña no recibe respuesta al ping, la da por vencida y arranca. Al descongelarse, la primera puede hacer un click antes de su latido. `waitWriteGap` lee `lastWriteAt` compartido, lo que limita el riesgo de clicks seguidos. Cómo congela y frena el navegador es una suposición: no hay log real | pendiente de usuario |
| H-05 | B | media | decisión | `xmanagmentstudio.js`, `processQueue` (1861 a 1873) | El cooldown solo corre después de un `ok` dentro del bucle: `if (result === 'ok' && ps.sinceCooldown >= ps.cooldownAt)`. No hay registro del fin del cooldown. Si Detener o una recarga lo cortan, "Reanudar cola" procesa la primera cuenta con solo `waitWriteGap` y el cooldown completo llega después. Ya pasaba antes con Detener. La 1.1.6 lo extiende a la recarga, porque `reconcileOnLoad` también pausa una cola en `cooldown` | pendiente de usuario |
| H-06 | B | media | decisión | `xmanagmentstudio.js`, `scanPass` (987 a 1011) | El bloque `if (stall >= C.scan.maxStallRounds && atBottom)` hace `continue` o `break` antes de llegar a `if (total !== null && nowSeen < total && stall >= stallRounds())`. Al final de la página el escaneo termina con "llegó al final y se agotaron los intentos extra" y no pausa con el mensaje de B1. Sin contador, sigue el corte de 15 rondas. La prueba "B1: al final de la lista rigen los intentos extra, no la pausa nueva" fija este comportamiento | pendiente de usuario |
| H-07 | B | baja | decisión | `xmanagmentstudio.js`, `installPageHooks`, `PAGE.inst` (464 a 471) | Al cargar otra versión en la misma pestaña, `old.stop()` pone la pausa de la vieja y enseguida `PAGE.inst` pasa a la nueva. Mientras la vieja corta (hasta un tick de 250 ms), sus 429 y errores de red van a `netTap` de la instancia nueva, y los pings del bloqueo los contesta la nueva, que no tiene proceso | pendiente de usuario |
| H-08 | C | media | verificación-x.com | `test116.js`, `makeSpa` | No existen fixtures. La SPA simulada la escribió el agente: sale de 0 ejemplos reales guardados. D1, D2 y D3 se informan como "PENDIENTE ... pendiente de fixture" y no cuentan en el total | pendiente de usuario |
| H-09 | C | baja | fuera de alcance | `test116.js` | Sin prueba: pausa por "otro proceso tomó el bloqueo" con un proceso en curso (4.4), `pageshow` con `persisted` (4.13), dos consultas al dueño a la vez (H-01), B4 después de una recarga (la prueba de B4 reanuda tras una pausa de verificación, en la misma página), B1 con el scroll que se mueve (R menor que las rondas), cooldown cortado (H-05) | pendiente de usuario |
| H-10 | B | baja | verificación-x.com | `xmanagmentstudio.js`, `diagStart`, `onDiagMutations`, `diagWrite` | El observer mira todo `document.body` con `subtree`. En cada lote de mutaciones corre `dialogNodes()` (un `querySelectorAll`) y un `querySelectorAll` por nodo agregado. Cada evento lee, parsea y vuelve a escribir hasta 400 entradas de `xms.diag`. C10 solo se comprobó en jsdom. En la página real de X el costo puede alterar tiempos, sin cambiar clicks ni estados. Es una suposición | pendiente de usuario |
| H-11 | A | baja | fuera de alcance | `CAMBIOS/DECISIONES.md` | D-24 a D-30 siguen en la tabla 4.2 y no en la sección 1, con D-27 y D-28 repetidas. El código y los informes citan D-28 y D-29. Ya estaba así antes de la 1.1.6 | pendiente de usuario |

H-11 lleva lente A porque es del archivo de decisiones, no de criterios del prompt. No sale de ningún criterio.

Lente B, sin hallazgos en estos puntos:
- Falsos `ok`: el único `addHistory` con `ok` sigue saliendo de `result`, que vale `ok` solo si `verifyAfterUnfollow` devolvió `unfollowed` después de que `clickAndConfirm` vio cerrarse el diálogo. `omitida_te_sigue` sale de la marca "Te sigue" en el perfil, sin click.
- Espera base: antes de cada click en el disparador corre `waitWriteGap`, también tras Reanudar y tras recarga, porque `lastWriteAt` está en `xms.state`. Entre el primer click y el de reintento corren `finishWriteWindow` y `waitWriteGap`. Excepción: H-05.
- Bucles: `scanPass` sigue acotado por `maxRounds`. `unfollowOne` sale en la segunda vuelta como máximo. `processQueue` saca una cuenta por vuelta o termina. El latido y la sonda se cancelan al terminar.
- Cuenta distinta: después de `waitWriteGap` el disparador se vuelve a buscar con `findTrigger(handle)`, que compara el handle del `aria-label`.
- Reanudar no inicia escaneo. Tras una recarga, la cuenta no queda marcada como interrumpida: `unfollowOne` abre el perfil y solo hace click si ve el disparador del handle. Si no lo ve, `unverified`.

## 6. Pruebas

Comandos que corrí:

```
node --check xmanagmentstudio.js
node --check config.js
cd C:/Users/maxim/AppData/Local/Temp/claude/s/063093300942/scratchpad
node test116.js "c:/Users/maxim/Documents/A1.Repositorios/XManagmentStudio" config115.js
```

`node --check`: sin salida de error en los dos archivos.

Suite: salida completa copiada en `CAMBIOS/1.1/1.1.6/NOTAS AGENTE/PRUEBAS-1.1.6-revisor-1.txt`. Últimas líneas:

```
PASS V8: el código no hace click sobre followButtons
PASS V12: config.js con pauseOnHidden false, followLabels ["Seguir","Follow"] y versión 1.1.6 [cambia por diseño: versión]
PASS CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md existe

196 de 196 pasan.
exit: 0
```

Líneas "PASS": 196. Líneas "FAIL": 0. Líneas "PENDIENTE": 3 (D1, D2, D3). Coincide con `PRUEBAS-1.1.6.txt`: "196 de 196 pasan." y "exit 0". Comparé línea por línea las dos salidas: solo cambian los valores al azar de "Cooldown 1" a "Cooldown 3", "N3", "Q1" y "V9". Las líneas "Error: Not implemented: navigation" de jsdom aparecen en las dos.

Directorio usado: la carpeta temporal de la sesión que me invocó, `C:\Users\maxim\AppData\Local\Temp\claude\s\063093300942\scratchpad`. No extraje archivos de versiones viejas: `config115.js` ya estaba ahí. La suite lee el repositorio actual.

Cobertura:

| Caso | Pruebas | Fixture |
|---|---|---|
| A1 recarga con pagehide y con página muerta | A1 (6 líneas) | sin fixture real |
| A2 bloqueo vencido, vigente, dueño que contesta, sin canal, Detener, 5 ciclos, listeners | A2 (15 líneas) | sin fixture real |
| B1 pausa, parcial, sin reintento, log y `xms.diag`, final de lista | B1 (6 líneas) | sin fixture real |
| B2 orden del log | B2 (3 líneas), V11 | sin fixture real |
| B3 historial, resumen, cola nueva | B3 (3 líneas) | sin fixture real |
| B4 tras Reanudar y flujo normal | B4 (3 líneas) | sin fixture real |
| C1 a C10 | C1 a C10, salvo `click_after` a 8000 ms (H-03) | sin fixture real |
| Config contra 1.1.5 | Config (2 líneas) | no aplica |
| D1 a D3 | PENDIENTE | sin fixture real |
| Regresión 1.1.5 | 139 de `test115.js`, 8 con cambio por diseño | sin fixture real |

Ninguna prueba usa fixtures reales. Sin prueba: H-03 y H-09. jsdom no congela ni frena temporizadores, no tiene `BroadcastChannel` entre pestañas reales ni animaciones reales: A2, C4 y C6 prueban la lógica, no el navegador.

## 7. Selectores y textos sin verificar

| Clave | Selector o texto | Estado | Qué pasa si cambió |
|---|---|---|---|
| `selectors.dialog` en el diagnóstico | `[role="dialog"]` | en uso desde antes para la confirmación; como señal de `dialog_add` y `dialog_remove`, sin verificar | Si X dibuja otros `role="dialog"` (menús, avisos), aparecen entradas que no son la confirmación. Solo afecta el diagnóstico |
| Animaciones del diálogo | eventos `transition*` y `animation*` | sin verificar | Si X no usa transiciones CSS, no hay entradas `anim` y H1 de A3 no se puede leer |
| `requestAnimationFrame` con la pestaña oculta | sonda `raf` | sin medir | Solo afecta el diagnóstico |
| `BroadcastChannel` entre pestañas de x.com | canal `xms.lock` | sin verificar en el navegador real | Si no llega, el bloqueo vigente de otra pestaña viva se da por vencido |
| Temporizadores con la pestaña oculta o congelada | latido de 5 s | sin medir | El latido puede tardar más de 15 s; lo cubre la respuesta al ping, salvo con la pestaña congelada (H-04) |
| Altura y scroll de la lista de following | `window.scrollY`, `scrollHeight` de `documentElement` y de `main` | sin verificar | R y las alturas del log pueden no reflejar el contenedor que scrollea de verdad |
| Marca "Te sigue" | sin cambios | sin fixture real (A4, D1) | Cuentas verificadas mal clasificadas |
| Arroba en la descripción | sin cambios | sin fixture real (A5, D2) | Cuentas que no seguís entran al escaneo |
| Botón "Seguir" lateral | sin cambios | sin fixture real (D3, H-03 de la 1.1.5) | `ok` falso o ambiguo |

## 8. Registro de vueltas de corrección

Vuelta 1: no hubo correcciones todavía. Pruebas de esta vuelta: "196 de 196 pasan.", código de salida 0. Quedan abiertos H-01, H-02 y H-03, con prompt en `CAMBIOS/1.1/1.1.6/NOTAS AGENTE/CORRECCIONES.MD`.

## 9. Qué debe probar el usuario a mano en X

Antes de empezar: borrá el marcador viejo, instalá el de la 1.1.6, copiá el log y corré `localStorage.removeItem('xms.diag')` en la consola de x.com.

1. Recarga con la cola en curso. Arrancá una cola de 3 cuentas o más y recargá durante "Próxima acción". Tocá el marcador. Tenés que ver "Pausado (error)" con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola." y la cola completa. Esperá 2 segundos antes de tocar cualquier botón (H-01). Apretá "Reanudar cola". Tenés que ver, si el último click fue hace menos de la espera, la línea "Falta completar writeDelay desde el último click que escribió". Copiá el log.
2. Recarga durante un cooldown. Si la cola entra en cooldown, recargá en ese momento y reanudá. Anotá cuánto tarda la primera cuenta después de reanudar y cuándo llega el cooldown siguiente (H-05). Copiá el log.
3. Detener y reiniciar 5 veces. Con la cola guardada, "Reanudar cola" y "Detener" 5 veces. No tiene que aparecer "Hay otro proceso activo en otra pestaña". Copiá el log y, si aparece, `copy(localStorage.getItem('xms.lock'))`.
4. Dos pestañas. Con una cola corriendo en la pestaña A, abrí x.com en la pestaña B y tocá el marcador. Tenés que ver en B "Hay un proceso activo en otra pestaña. El estado guardado no se toca.". Tocá "Reanudar cola" en B: tiene que responder "Hay otro proceso activo en otra pestaña.". Repetí con A oculta varios minutos. Copiá el log de las dos.
5. Cola con la pestaña oculta. Seleccioná 2 cuentas, arrancá y cambiá de pestaña. Volvé a los 3 minutos. Anotá el estado y si el diálogo de X quedó abierto. Copiá `copy(localStorage.getItem('xms.diag'))` y el log. Mirá si hay muchas entradas `dialog_add` que no son la confirmación (sección 7).
6. Escaneo. Escaneá following. Si se pausa con "El escaneo no avanza", copiá el log con las líneas "scroll Y px, altura H px" y las entradas `scan_stall` de `xms.diag`. Si termina con "llegó al final y se agotaron los intentos extra" sin llegar al contador, copiá esas líneas también (H-06).
7. Fixtures. Copiá el `outerHTML` de una fila de una cuenta verificada, de una fila con un arroba en la descripción y de un perfil con "Siguiendo" y un "Seguir" en la columna lateral. Guardalos en `CAMBIOS/1.1/1.1.6/CAMBIOS/fixtures/` con los nombres que pide el informe de Claude Code.
