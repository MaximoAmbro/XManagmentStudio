# XManagmentStudio 1.1.6: informe de cambios

Este informe describe lo que hace el código de la versión 1.1.6, un parche sobre la 1.1.5, armado a partir de la prueba real del 04/12 (`NOTAS-V1.1.5.txt` y el log de esa noche).

**Base.** `main` en `44676c4` ("V1.1.5"), con el árbol limpio al empezar. No hay commit ni ramas nuevas.

**Fixtures.** No existe `CAMBIOS/1.1/1.1.6/CAMBIOS/fixtures/`. D1, D2 y D3 quedan pendientes de fixture, sin cambios de código.

## 1. Estado por punto

| Punto | Estado | Dónde |
|---|---|---|
| A1. Recargar con una cola en curso | Hecho | `reconcileOnLoad`, `RELOAD_QUEUE_MSG`, `startProcess` (guarda `kind` en `xms.state`) |
| A2. Bloqueo con latido, sin duplicar listeners | Hecho | `acquireLock`, `releaseLock`, `lockState`, `pingOwner`, `onLockMsg`, `startHeartbeat`, `installPageHooks`, `onPageHide`, `onPageShow`, `stopProcess` |
| A3. Unfollow que se corta al salir de la pestaña | Pendiente: se diagnostica con C. No se corrige porque la causa no está confirmada | sección 4 |
| A4. Cuentas verificadas figuran como que te siguen | Pendiente de fixture (D1) | |
| A5. Arrobas de las descripciones entran como cuentas seguidas | Pendiente de fixture (D2) | |
| B1. Escaneo que no avanza | Hecho | `scanPass`, `ScanStallError`, `stallRounds`, `withRetry`, `startProcess`; `config.js`: `scan.stallRounds` |
| B2. Orden del log con cuentas sin verificar | Hecho | `processQueue` |
| B3. Cuenta de la cola que ya te seguía | Hecho | `processQueue`, `queueSummary`, `FINAL_STATUSES`, `render`, `startQueue` |
| B4. Reanudar sin esperar writeDelay (H-06) | Hecho | `waitWriteGap`, `clickAndConfirm`, `unfollowOne` |
| B5. Texto de la pausa sin botones (H-02) | Pendiente de decisión del usuario. Sin cambios | |
| C1 a C10. Diagnóstico del segundo plano | Hecho | sección "Diagnostico del segundo plano" de `xmanagmentstudio.js`; `config.js`: `diagnostics` |
| D1. Fixture de fila verificada | Pendiente de fixture | |
| D2. Fixture de arroba en la descripción | Pendiente de fixture | |
| D3. Fixture del botón "Seguir" lateral (H-03) | Pendiente de fixture | |
| D-38 a D-40 en `DECISIONES.md` | Hecho | sección 1 |

## 2. Archivos tocados

- `xmanagmentstudio.js`: todo lo de A1, A2, B1 a B4 y C. Encabezado 1.1.6.
- `config.js`: `version: '1.1.6'`, bloque `diagnostics` nuevo y `scan.stallRounds: 8` nuevo (lo pide B1). Cambió el comentario de `lockStaleMs`, que queda sin uso. Ningún valor existente cambió: la suite compara todo `config.js` contra el de `44676c4`.
- `index.html`: "Versión 1.1.6.".
- `README.md`: versión, sección "Cambios en 1.1.6", y las menciones de `mutual` y del estado tras una recarga.
- `CAMBIOS/DECISIONES.md`: D-38, D-39 y D-40 al final de la sección 1. Nada más.
- `CAMBIOS/1.1/1.1.6/CAMBIOS/CAMBIO-1.1.6.md` (este archivo) y `PRUEBAS-1.1.6.txt`.

`node --check` sin errores en `xmanagmentstudio.js` y `config.js`.

## 3. Qué hace cada cambio

### A1. Recarga

- Al arrancar un proceso, `xms.state` guarda `kind` (`queue` o `scan`).
- Al cargar el script, `reconcileOnLoad` mira primero el bloqueo:
  - si es de un proceso vivo en otra pestaña, no toca nada y escribe "Hay un proceso activo en otra pestaña. El estado guardado no se toca.";
  - si está vencido, lo borra con "Lock vencido borrado: el proceso anterior no respondía.".
- Después, si `xms.state` quedó en `running`, `cooldown` o `long_pause`:
  - con una cola guardada y `kind` `queue`, pasa a `paused_error` con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola." (también al log);
  - si era un escaneo, sigue como antes: `paused_reload` con el aviso del escaneo parcial.
- La cola no se toca al cargar: ya no se llama a `reconcileQueue()` en el arranque. Se muestra tal cual y se reconcilia con el historial al reanudar.
- Si el script reemplaza a otra versión en la misma pestaña, no reconcilia: esa instancia se pausa sola con `paused_replaced`.

### A2. Bloqueo

- `xms.lock` guarda `{ owner, ts }`. El dueño lo renueva cada 5 s.
- Para saber si el dueño responde, se le manda un aviso por `BroadcastChannel('xms.lock')` y se esperan 700 ms. El dueño contesta solo si tiene el bloqueo y un proceso activo, y al contestar renueva `ts`. Así una pestaña oculta con los temporizadores frenados por el navegador sigue siendo dueña si está viva.
- Un bloqueo vale solo si `ts` tiene menos de 15 s y el dueño contesta. Sin `BroadcastChannel` se usa solo `ts`.
- Se libera en Detener (en el acto, sin esperar que el proceso termine de cortar), al terminar cualquier proceso (pausa por error, fin de cola, cualquier corte) y en `pagehide`. Si la página vuelve desde la caché del navegador con el proceso vivo (`pageshow`), lo vuelve a tomar.
- Si otro proceso toma el bloqueo mientras este corre, este se pausa con "Pausado: otro proceso tomó el bloqueo." sin pisarlo.
- `visibilitychange`, `pagehide`, `pageshow`, el canal y el parche de `fetch` y `XMLHttpRequest` se crean una sola vez por página en `window.__xmsActive`. Cada instancia solo se anota en `window.__xmsActive.inst`. Antes, cada versión nueva cargada en la pestaña sumaba otro listener y otro parche de red.
- Antes de esta versión el bloqueo vencía a los 120 s y el latido era cada 30 s. Una recarga con un proceso en curso dejaba el bloqueo de la página muerta hasta 2 minutos, y todo botón respondía "Hay otro proceso activo en otra pestaña.". Es la explicación más probable de A1 y de parte de A2. Los 10 minutos seguidos del log (22:50:46 a 23:01) no se explican solo con eso. No se pudo reproducir otra causa en las pruebas.

### B1. Escaneo que no avanza

- Si pasan `scan.stallRounds` (8) rondas seguidas sin cuentas nuevas, con contador leído y sin llegar a él, el escaneo pasa a `paused_error` con "El escaneo no avanza: N cuentas leídas de T. Scroll sin cambios en R rondas." y guarda el parcial. No se reintenta: `withRetry` deja pasar `ScanStallError`. "Reanudar escaneo" sigue desde el parcial.
- R es la cantidad de rondas de la racha en las que la posición del scroll quedó igual que en la ronda anterior.
- Cada ronda sin avance agrega a su línea del log "scroll Y px, altura H px" y deja una entrada `scan_stall` en `xms.diag` con `scrollY`, `pageHeight` y `listHeight` (altura de `main`).
- Al final de la página siguen los intentos extra de antes (cortan antes de la ronda 8). Sin contador sigue el corte de 15 rondas de antes.

### B2. Orden del log

- `ok`, sin verificar y "te sigue" escriben su línea antes de `saveQueue`, que es la que escribe "Cola borrada".
- La acción interrumpida escribe su línea antes de guardar la cola.

### B3. Cuenta que ya te seguía

- El historial registra `{ user, action: 'unfollow', status: 'omitida_te_sigue' }` (antes `mutual`). Es estado final: una cola nueva no la incluye. Las entradas viejas `mutual` siguen valiendo.
- La línea "@cuenta te sigue. Se omite." queda igual.
- `xms.state` cuenta `queueFollowsYou` y `queueUnverified` de la cola actual (se ponen en 0 al crearla). Al terminar: "Cola terminada. Resumen: X dejadas de seguir, Y omitidas porque te siguen, Z sin verificar.". El panel agrega "Omitidas porque te siguen: N." al lado de "Durante unfollow".

### B4. writeDelay después de Reanudar

- Al tocar "Dejar de seguir" en el diálogo, `xms.state` guarda `lastWriteAt` y `lastWriteDelay` (el writeDelay sorteado de esa ventana).
- Antes del click en el disparador, también tras Reanudar o tras recargar, `waitWriteGap` espera hasta `lastWriteAt + lastWriteDelay` (nunca más que `writeDelay.max`) y lo anota en el log. En el flujo normal la espera ya pasó y no agrega nada.

### C. Diagnóstico

- `config.diagnostics`: `{ enabled: true, maxEntries: 400, probeEveryMs: 2000, rafTimeoutMs: 5000 }`. `behavior.pauseOnHidden` sigue en `false`.
- `localStorage` `xms.diag`: array de `{ t: 'hh:mm:ss.mmm', ev, hidden, ...datos }`, con las más viejas descartadas por encima de `maxEntries`. Cada escritura va en `try/catch`.
- Eventos:
  - `visibility` con `visibilityState`;
  - `raf` con `rafDelayMs` (null si no corre en `rafTimeoutMs`), cada `probeEveryMs`, con `setTimeout` encadenado;
  - `dialog_add` y `dialog_remove` con `dialogCount` y los primeros 60 caracteres del texto;
  - `anim` (`transitionstart`, `transitionend`, `transitioncancel`, `animationstart`, `animationend`, `animationcancel`, en captura, solo con algún diálogo presente) con `type` y `className` (60 caracteres), tope de 50 por diálogo;
  - `click` con `label` (`trigger`, `confirm`, `cancel`) y `dialogPresent`, antes de cada click que escribe;
  - `click_after` a los 500 y 8000 ms con `afterMs`, `dialogPresent`, `triggerPresent`, `confirmBtnPresent`, `btnConnected`, `btnDisabled` (disabled o aria-disabled del botón tocado) y `confirmBtnDisabled`;
  - `scan_stall` (B1), `diag_on` y `diag_off`.
- Se crea al arrancar un proceso y se apaga en el `finally` de `startProcess` (Detener, pausa por error, fin de cola, cualquier corte) y en `pagehide`: desconecta el observer, quita los listeners de animación y cancela la sonda y los `click_after` pendientes. `window.__xmsDiagActive` evita dos diagnósticos a la vez.
- Log: "Diagnóstico activo: registros en localStorage xms.diag." y "Diagnóstico apagado.".
- No llama a `click()`, `focus()` ni `scrollIntoView()`, no modifica el DOM de X y no cambia esperas ni estados. La suite lo comprueba en el código y corriendo la misma cola con y sin diagnóstico.

## 4. A3: qué se diagnostica

El unfollow con la pestaña oculta se corta. Tres hipótesis, una por grupo de registros:
- **H1, animaciones.** X podría cerrar el diálogo al terminar una animación o transición, y el navegador no las corre con la pestaña oculta. Señal: `dialog_add` sin `dialog_remove` después de `click` `confirm`, con `anim` de inicio sin su fin.
- **H2, requestAnimationFrame.** X podría actualizar la página dentro de `requestAnimationFrame`, que el navegador congela con la pestaña oculta. Señal: `raf` con `rafDelayMs` null o muy alto mientras `hidden` es `true`.
- **H3, clicks del script.** El click podría caer en un botón todavía deshabilitado o sin diálogo. Señal: `click_after` con `confirmBtnPresent` `true` o `btnDisabled` `true` a los 8000 ms.

`behavior.pauseOnHidden` queda en `false`. No hay cambio de comportamiento hasta que el usuario lea los registros y decida.

## 5. Decisiones del agente sin aprobar

1. **Campos del historial (B3).** El pedido escribe `{ handle, action, result }`. Se usó el formato que ya tiene el historial: `user` por `handle` y `status` por `result`, para que `doneSet` y las entradas viejas sigan funcionando.
2. **Constantes del bloqueo en el código.** 5 s, 15 s y 700 ms del aviso van como constantes en `xmanagmentstudio.js` para no agregar a `config.js` más que lo pedido. `lockStaleMs` queda en `config.js` sin uso, con el comentario cambiado.
3. **"El dueño responde" es un aviso por `BroadcastChannel`, y al contestar el dueño renueva `ts`.** Sin esto, una pestaña oculta con temporizadores frenados (Chrome llega a una vuelta por minuto) perdería el bloqueo a los 15 s y otra pestaña podría arrancar un segundo proceso.
4. **Pausa si otro proceso toma el bloqueo** (`StopError` de tipo `lock`, `paused_error`). No estaba en el pedido.
5. **La cola no se reconcilia al cargar.** "Mostrar la cola al cargar sin tocarla" se leyó como no llamar a `reconcileQueue()` en el arranque. Una cola con todas sus cuentas ya cerradas se ve hasta tocar Reanudar, que la borra con su línea de log.
6. **Escaneo cortado por recarga** sigue en `paused_reload`. A1 habla de la cola.
7. **Instancia nueva con un proceso vivo en otra pestaña:** no toca el estado guardado y lo dice en el log.
8. **R de B1** es la cantidad de rondas de la racha con el scroll quieto. **La pausa de B1 no rige al final de la página**, donde siguen los intentos extra, **ni sin contador**, donde sigue el corte de 15 rondas.
9. **B1 en `paused_error`.** La línea "sin cuentas nuevas" suma scroll y altura de la página. La altura de `main` va solo a `xms.diag`.
10. **Resumen de B3** en el motivo de "Cola terminada." y en el panel, con contadores nuevos en `xms.state`.
11. **B4.** El click que escribe es la confirmación del diálogo. Se guarda el writeDelay sorteado, la espera tiene tope en `writeDelay.max` y se hace antes del click en el disparador, fuera de la fase de escritura (D-28).
12. **Detener libera el bloqueo en el acto,** aunque el proceso tarde hasta 250 ms en cortar.
13. **`pageshow` con la página restaurada** vuelve a tomar el bloqueo.
14. **Diagnóstico:** la clave `xms.diag` va fija en el código. El diagnóstico corre también durante el escaneo. Hay eventos extra (`scan_stall`, `diag_on`, `diag_off`) y campos extra en `click_after` (`afterMs`, `btnConnected`, `confirmBtnDisabled`). Cada medición de `raf` se registra, no solo las que fallan. Con `probeEveryMs` de 2000 ms son unas 30 entradas por minuto, así que 400 entradas cubren unos 13 minutos.
15. **README** actualizado con la sección "Cambios en 1.1.6".

## 6. Pruebas

Suite jsdom derivada de `test115.js`, en la carpeta temporal de la sesión, fuera del repo. Salida completa en `PRUEBAS-1.1.6.txt`.

- **196 de 196 pasan.** 139 vienen de `test115.js` y 57 son nuevas.
- **8 de las 139 cambian por diseño:**
  - `mutual` pasa a `omitida_te_sigue` (B3) en "Mutual", "Contador", "D-14" y "V10";
  - la versión pasa a 1.1.6 en "index.html", "Versión en config.js", "Versión en README y encabezado" y "V12".
- **Las 57 nuevas cubren:**
  - A1: recarga con pagehide y recarga de una página muerta, con dos instancias sobre el mismo localStorage;
  - A2: bloqueo vencido, bloqueo vigente, dueño con latido viejo que contesta, Detener que libera, 5 ciclos de Detener y reiniciar sin "otra pestaña", listeners y parches sin duplicar al recargar el script;
  - B1 a B4, cada uno con su caso;
  - C1 a C10;
  - `config.js` contra la 1.1.5;
  - D1 a D3, que la suite informa como "PENDIENTE ... pendiente de fixture".
- "Ningún click sobre un botón de followLabels" (V8) corre al final, sobre todas las pruebas, y pasa.
- Las líneas "Not implemented: navigation" de jsdom aparecen igual en la línea base de la 1.1.5: vienen del click en un enlace, que jsdom no navega.

## 7. Protocolo de prueba real (lo corre el usuario)

Antes de empezar: borrá el marcador viejo, instalá el de la 1.1.6 y abrí x.com con tu sesión. Para empezar cada paso con el diagnóstico vacío, corré `localStorage.removeItem('xms.diag')` en la consola.

1. **Cola de 2 cuentas con la pestaña visible.** Escaneá o usá el escaneo guardado, seleccioná 2 non-mutuals y tocá "Dejar de seguir a los seleccionados". No salgas de la pestaña hasta "Cola terminada.". Copiá el diagnóstico con `copy(localStorage.getItem('xms.diag'))` y pegalo en un archivo. Copiá también el log.
2. **Misma cola con la pestaña oculta desde el inicio.** Seleccioná otras 2 cuentas, tocá el botón y cambiá de pestaña enseguida. Volvé a los 3 minutos. Anotá el estado del panel y si el diálogo de X quedó abierto. Copiá `xms.diag` y el log.
3. **A mano, con la pestaña oculta.** Abrí el perfil de una cuenta que seguís y tocá "Siguiendo" para abrir el diálogo "Dejar de seguir". Ocultá la pestaña y confirmá. Volvé y anotá si el diálogo se cerró. Copiá `xms.diag`. Ojo: según C8 el diagnóstico solo corre con un proceso activo, y cualquier proceso navega fuera del perfil. Por eso en este paso `xms.diag` no va a tener registros del diálogo. Vale lo que anotes a mano.
4. **Recargar con una cola en curso.** Arrancá una cola de 3 cuentas o más y recargá la página durante la espera "Próxima acción". Volvé a tocar el marcador y anotá el estado. Lo esperado es "Pausado (error)" con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.", la cola completa y "Reanudar cola" funcionando.
5. **Detener y reiniciar 5 veces seguidas.** Con una cola guardada, tocá "Reanudar cola" y "Detener" 5 veces. Anotá si aparece "Hay otro proceso activo en otra pestaña" o "Lock vencido borrado".

Qué mirar en los registros:
- `dialog_add` sin `dialog_remove` después de `confirm` y con `hidden: true` apunta a H1 o H2.
- `raf` con `rafDelayMs: null` mientras `hidden` es `true` apunta a H2.
- `anim` con inicio y sin fin apunta a H1.
- `click_after` a los 8000 ms con `confirmBtnPresent: true` muestra que el diálogo no se cerró.

## 8. Pendientes

- **A3:** corrección del unfollow en segundo plano, después de leer los registros del protocolo.
- **A4 y D1:** pegar el `outerHTML` de una fila de una cuenta verificada en `CAMBIOS/1.1/1.1.6/CAMBIOS/fixtures/fila-verificada.html`.
- **A5 y D2:** pegar el `outerHTML` de una fila con un arroba en la descripción en `fixtures/fila-con-arroba-en-bio.html`.
- **D3 (H-03):** pegar el `outerHTML` de un perfil que muestre "Siguiendo" y un "Seguir" en la columna lateral en `fixtures/perfil-siguiendo-y-seguir.html`.
- **B5 (H-02):** decidir el texto de la pausa cuando no aparece ningún botón.
- **Causa de fondo de B3:** que una cuenta que te sigue llegue a la cola depende de A4 y A5.
- **A2, los 10 minutos del log:** si el paso 5 del protocolo vuelve a mostrar "Hay otro proceso activo en otra pestaña" sin otra pestaña abierta, copiá `xms.lock` con `copy(localStorage.getItem('xms.lock'))` en ese momento.
