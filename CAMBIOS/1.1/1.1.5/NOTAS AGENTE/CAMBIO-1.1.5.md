Informe original de Claude Code en `CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md`. Una copia tal como estaba al revisar quedó guardada como `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/CAMBIO-1.1.5-codigo.md`.

# XManagmentStudio 1.1.5: informe de revisión

Revisión de `prompt-assistant`, vuelta 1. Base `251fc7b` (v1.1.4) contra el árbol de trabajo, sin commit.

Entradas usadas:
- Prompt de la versión: no existe `CAMBIOS/PROMPT-1.1.5.md`. La sesión que me invocó pasó el texto del prompt tal como lo dio el usuario. La lente A usa ese texto. Pendiente para el usuario: guardarlo como archivo para que la próxima revisión no dependa de la invocación.
- `CAMBIOS/DECISIONES.md`.
- Informe de Claude Code: `CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md`.
- Salida de pruebas: `CAMBIOS/1.1/1.1.5/CAMBIOS/PRUEBAS-1.1.5.txt`, y mi propia corrida.
- Log real del usuario: sin log real (no existe `LOG-1.1.4.md` en ninguna carpeta de `CAMBIOS/`).
- Fixtures: no existe `CAMBIOS/fixtures/`. Sin fixture real para todos los casos.

## 1. Estado general

- Versión 1.1.5. Vuelta 1 de 3.
- Falla mecánica abierta: una (H-01). El informe de Claude Code deja la sección "Resultado" sin completar y no da la cifra de pruebas. Hay prompt de corrección: `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/CORRECCION-1.1.5-1.md`.
- `node --check` de `config.js` y `xmanagmentstudio.js`: sin errores. Suite `test115.js`: "139 de 139 pasan.", igual que la salida guardada.
- Todos los requisitos R1 a R5 y la Parte A están hechos en el código. Ningún camino registra `ok` sin la verificación de D-36.

Pendientes para el usuario:

Decisiones (sección 4, ninguna está aprobada):
- Las cinco que el prompt ya anunciaba: límite de un reintento, duración de la espera de verificación dentro de writeDelay, D-35 también en el escaneo, formato del detalle "evidencia:", interpretación de la Parte A (A.1 a A.4).
- Mensaje de la pausa cuando no aparece ningún botón: el estado y `xms.errors` dicen el texto de R2.d y el de R2.f solo va al log (H-02). El prompt pide los dos textos para el mismo caso.
- "Abriendo su perfil" se leyó como leer la página actual, sin navegar de nuevo (H-04).
- Reanudar después de una pausa de verificación puede volver a hacer click en la misma cuenta (H-06).
- Se quitó el `ok` que llegaba con una advertencia después de confirmar (H-07).
- El click de reintento no suma al cooldown ni a los topes (H-05).
- Detalles del tiempo total y de los contadores (H-13, H-14).

Verificación-x.com (secciones 7 y 9):
- `followLabels` ("Seguir", "Follow") sin verificar, y la evidencia no está atada al handle: cualquier botón "Seguir" dentro de `main` cuenta (H-03).
- Tiempos en segundo plano, verificación con la pestaña oculta y lista de following con la pestaña oculta (H-12).
- Sin fixtures reales para ningún caso (H-08).

Fuera de alcance:
- `DECISIONES.md`: D-24 a D-30 están en la tabla 4.2 y no en la sección 1, y D-27 y D-28 están repetidas con contenidos distintos (H-10). D-25 recibió su nuevo estado en la tabla 4.2. Por la regla del archivo, hoy no cuentan como vigentes en la sección 1.
- `.git/info/exclude` sigue con rutas viejas: `CAMBIOS/1.0/` y `CAMBIOS/1.1/1.1.0/CAMBIO-1.1.0-reimpl.md` aparecen como no rastreados, y `CAMBIO-1.1.0.md` y `CAMBIO-1.1.1.md` siguen ignorados en su ruta nueva (H-11).
- `.claude/agents/prompt-assistant.md` nombra rutas de la estructura vieja (H-11).
- Pruebas para caminos que el prompt no pidió (H-09).

## 2. Resumen por criterio

Criterios tomados del texto del prompt pasado en la invocación.

| Punto del prompt | Estado | Archivo y función |
|---|---|---|
| A. Reorganización de `CAMBIOS/`, conteo antes y después | Hecho. 20 archivos antes (6 rastreados, 13 ignorados, `DECISIONES.md`) y 20 después, más los 2 nuevos de la 1.1.5. Las 6 rutas rastreadas son renombres al 100 % (`git diff --stat`: 0 líneas). El contenido de los archivos no rastreados no se puede comparar con git | `CAMBIOS/`, `CAMBIO-1.1.5.md` sección "Reorganización" |
| A. `DECISIONES.md` no se mueve; `archivo-1.0/` a `CAMBIOS/1.0/archivo-1.0/` | Hecho | `CAMBIOS/` |
| A. `git mv` para rastreados, `mv` para el resto | Hecho. `git status` muestra `R` en los 6 rastreados | `CAMBIOS/` |
| A. Referencias rotas listadas sin modificar | Hecho | `CAMBIO-1.1.5.md`, "Reorganización" |
| A. "Leer cada archivo completo antes de clasificarlo" | No verificable desde el código | |
| R1.a `pauseOnHidden` false, versión 1.1.5 | Hecho | `config.js` |
| R1.b Escaneo y cola siguen con la pestaña oculta; Detener y Reanudar igual | Hecho | `xmanagmentstudio.js`: `isHidden`, `startProcess`, `onVisibilityChange` |
| R1.c Línea por espera con etiqueta y "Retraso de temporizador" | Hecho | `sleep`, `logWait`, `finishWriteWindow` |
| R1.d "Pestaña oculta" y "Pestaña visible" con hora, con proceso activo | Hecho | `onVisibilityChange`, `logMsg` |
| R1.e D-07 reemplazada por D-35 | Hecho | `DECISIONES.md` |
| R2.a Verificación dentro de writeDelay, nunca antes | Hecho. Ver H-04 sobre "abriendo su perfil" | `clickAndConfirm`, `verifyAfterUnfollow`, `finishWriteWindow`, `processQueue` |
| R2.b `ok` solo con botón de `followLabels` en `main` y sin disparador del handle | Hecho, en los términos del prompt. Ver H-03 | `verifyAfterUnfollow`, `followButtons`, `unfollowOne` |
| R2.c Un reintento solo con evidencia del mismo handle; el segundo pausa | Hecho | `unfollowOne` |
| R2.d Ambiguo: sin click, pausa, cuenta primera, mensaje en log y `xms.errors` | Hecho | `unfollowOne`, `processQueue` (rama `VerifyError`) |
| R2.e Nunca click en `followLabels` | Hecho. No hay `.click()` sobre `followButtons` | `followButtons` |
| R2.f Sin `followLabels`: la primera cuenta pausa con el mensaje pedido, sin `ok` | Parcial. Pausa y no da `ok`. El mensaje de R2.f va al log; el estado y `xms.errors` llevan el de R2.d. Es decisión (H-02) | `unfollowOne` |
| R2.g Detalle de `ok` | Hecho: `evidencia: followLabels en main, sin disparador de @handle, reintentos: N` | `unfollowOne` |
| R2.h `unverified` sin cambios (D-20) | Hecho | `processQueue` |
| R2.i D-25 reemplazada solo en "sigue seguida al verificar" | Hecho en el código (`clickAndConfirm` sigue con `UnconfirmedError` si el diálogo no aparece o no se cierra) y en `DECISIONES.md` | `clickAndConfirm`, `DECISIONES.md` |
| R3 Tiempo total aprox. | Hecho | `totalEstimate`, `fmtHMS`, `mean`, `noteWriteWait`, `render` |
| R4 Contadores "Durante unfollow" y "Durante escaneo" | Hecho | `buildUI`, `render`, `startQueue`, `processQueue` |
| R5 "Dejaste de seguir" antes de `saveQueue` | Hecho | `processQueue` |
| Restricción: tiempos, topes y selectores de disparador y diálogo sin cambios | Hecho. `git diff config.js` solo cambia `version`, `pauseOnHidden` con su comentario y agrega `followLabels` | `config.js` |
| Restricción: no tocar el escaneo fuera de D-35 | Hecho. El diff no toca `doScan` ni `scanPass`. El escaneo cambia solo por `sleep` | `sleep` |
| Restricción: sin Esc, sin topes, nunca click en "Seguir" | Hecho | |
| Restricción: cada click que escribe pasa por writeDelay antes del siguiente | Hecho dentro de la cola. Ver H-06 para Reanudar | `finishWriteWindow`, `unfollowOne` |
| Restricción: D-14 y P-xx sin cambios | Hecho | `DECISIONES.md` |
| Restricción: estilo de redacción | Hecho. Sin signos de exclamación, sin guiones largos ni emojis en las líneas agregadas | |
| `DECISIONES.md`: D-35 a D-37, D-07 y D-25 | Hecho | `DECISIONES.md` |
| Pruebas: suite derivada de `test114.js`, salida en `PRUEBAS-1.1.5.txt`, casos 1 a 12 | Hecho | `test115.js` (fuera del repo) |
| Cierre: `node --check` OK | Hecho | |
| Cierre: prueba 8 | Hecho (V8) | |
| Cierre: `CAMBIO-1.1.5.md` con secciones de `CAMBIO-1.1.1.md`, decisiones sin aprobar, reorganización y selectores | Parcial. Tiene las secciones, pero "Resultado" dice "Se completa al terminar las pruebas y la Parte C." y la sección 4 remite ahí para la cifra (H-01) | `CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md` |
| Cierre: informe del subagente en NOTAS AGENTE | Hecho con este archivo | |

## 3. Cómo se implementó

Leído del código, no del informe de Claude Code.

**config.js**
- `version: '1.1.5'`.
- `behavior.pauseOnHidden: false`, con un comentario que nombra D-07 y D-35.
- `followLabels: ['Seguir', 'Follow']`, con un comentario: solo se lee como evidencia, sin verificar en x.com.

**xmanagmentstudio.js**

Segundo plano (R1):
- `isHidden()` ya dependía de `pauseOnHidden()`. Con la clave en `false` da siempre falso: `startProcess` no rechaza el arranque, `onVisibilityChange` no marca la pausa y `render` no muestra el aviso de `HIDDEN_MSG`. El código de D-07 sigue entero.
- `onVisibilityChange` suma 1 a `vis.changes` en cada cambio. Si `run.active`, escribe "Pestaña oculta." o "Pestaña visible.". `logMsg` antepone fecha y hora a cada línea.
- `sleep(ms, label, quiet)`: con etiqueta y sin `quiet`, al terminar o al cortarse escribe `Espera "<etiqueta>": inicio hh:mm:ss, planeada N ms, real M ms, pestaña oculta en algún momento: sí|no.`. Si la corta una parada, agrega "Cortada: <motivo>.". En cada vuelta con etiqueta mide el tiempo desde la vuelta anterior y escribe "Retraso de temporizador" si pasa de 1500 ms visible o de 65000 ms oculta. La espera termina por `Date.now()`, así que el freno del navegador solo puede alargarla.
- `waitFor` no cambió: las lecturas con `waitFor` no tienen línea de espera ni control de retraso.

Verificación posterior (R2):
- `clickAndConfirm`: click en el disparador, pausa corta, espera del diálogo, click en "Dejar de seguir". En ese momento abre la ventana `{ start, planned = rand(writeDelay) }` y pone "Próxima acción" en el contador del panel. Después espera que el diálogo se cierre. Si el diálogo no aparece o no se cierra en el plazo, `UnconfirmedError` (casos de D-25 que siguen vigentes). Ya no mira el disparador.
- `verifyAfterUnfollow(handle)`: llama a `navigate` con la ruta del perfil (no hace nada si ya está ahí) y con `waitFor` espera hasta `confirmTimeout` que se cumplan las tres condiciones: ruta del perfil y "@handle" exacto en `main`, al menos un botón de `followLabels` en `main`, y ningún disparador del handle. Si se cumplen, `unfollowed`. Si vence el plazo, mira una vez más: perfil sin cargar es ambiguo; disparador sin botón de seguir es `following`; los dos botones es ambiguo; ninguno es ambiguo con `noFollow`.
- `followButtons()`: botones de `main` con texto exacto de `followLabels`, fuera del panel. No mira `aria-label` ni el handle.
- `unfollowOne`: tras `clickAndConfirm`, un bucle con salida acotada:
  - `unfollowed`: línea de log con la evidencia y devuelve `{ result: 'ok', detail, win }`;
  - ambiguo: si `noFollow`, línea con el texto de R2.f; después línea con el motivo y `VerifyError` con el texto de R2.d;
  - `following` con `retries` en 1: `VerifyError` "después del reintento la cuenta sigue...";
  - `following` con `retries` en 0: línea de log con la evidencia, `finishWriteWindow(win)` (espera lo que falte de la ventana), vuelve a buscar el disparador con `findTrigger(handle)`. Si no está, `VerifyError` ambiguo sin click. Si está deshabilitado, `WarnError`. Si está, `retries = 1` y otro `clickAndConfirm`, con su ventana nueva.
- `withRetry` no reintenta `VerifyError`.
- `processQueue`, rama `VerifyError`: `logError` (va a `xms.errors`), historial `error`, estado `paused_error` con el mensaje (que `setStatus` también escribe en el log) y `return`. La cuenta queda primera en la cola y no se marca interrumpida.
- Se quitó el camino de `e.completed`: una advertencia que llegaba con el diálogo cerrado y sin disparador registraba `ok`. Ahora la cuenta queda interrumpida.
- El único `addHistory` con `ok` sale de `result`, y `result` es `ok` solo si `unfollowOne` devolvió `unfollowed`.

Espera después del `ok` (R2.a):
- Con cuentas pendientes, `finishWriteWindow(win)` espera lo que falte hasta `start + planned`, registra la ventana completa como una espera "Próxima acción" y la guarda en `run.writeWaits`. Si la verificación tardó más que `planned`, no espera más.
- Si toca cooldown: después de la ventana corre el cooldown y una espera base nueva (D-14). La espera base también va a `run.writeWaits`.
- Con la última cuenta de la cola hace `break` antes de la ventana.

Tiempo total (R3):
- `totalEstimate()`: sin cola, "-". Si no, `n × promedio(run.writeWaits últimas 10) + n / promedio(cooldownEvery) × promedio(run.cooldowns)`. Cada parte sin mediciones usa el promedio de `config.js` y agrega "(teórico)". `startProcess` pone las mediciones en cero. `render` corre cada segundo con el panel visible.

Contadores (R4):
- "Durante unfollow": `queueOk` de `xms.state`. `startQueue` lo pone en 0 y cada `ok` suma 1.
- "Durante escaneo": `run.scanCount` si hay un escaneo en curso y ya leyó alguna cuenta; si no, `followingCount` de `xms.scan`.
- Los dos van en la fila de "Cola: N pendientes", siempre visibles.

R5:
- "Dejaste de seguir a @handle." se escribe después de `addHistory` y antes de `saveQueue`. Se quitó la línea vieja de la rama `ok`.

**index.html**: "Versión 1.1.5.".

**README.md**: versión, sección "Cambios en 1.1.5", textos sin pausa por pestaña oculta, verificación posterior, tiempo total, contadores y dos limitaciones nuevas. Dice que, si `followLabels` no coincide, "la primera cuenta pausa la cola con 'No se encontró el botón de seguir en el perfil...'". En el código ese texto va al log y el estado de la pausa dice el de R2.d (H-02).

**CAMBIOS/DECISIONES.md**: D-35, D-36 y D-37 al final de la sección 1. D-07 con "Reemplazada por D-35.". D-25 con el estado pedido, en la tabla 4.2 donde ya estaba. El archivo está excluido por `.git/info/exclude`, así que no hay diff para comparar con la versión anterior.

## 4. Decisiones del agente, sin aprobar

Ninguna de estas es respuesta del usuario.

| N.º | Decisión | ID al que se acerca |
|---|---|---|
| 4.1 | Límite de un reintento por cuenta. Anunciada en el prompt | D-36 |
| 4.2 | La ventana de writeDelay arranca con el click de confirmación y contiene la verificación (hasta `confirmTimeout`, 8 s). En una vuelta con cooldown, la secuencia es ventana, cooldown y otra espera base completa. Anunciada en el prompt | D-14, D-36 |
| 4.3 | D-35 rige también en el escaneo. Anunciada en el prompt | D-35 |
| 4.4 | Formato del detalle: `evidencia: followLabels en main, sin disparador de @handle, reintentos: N`. Anunciada en el prompt | D-36 |
| 4.5 | Parte A: `archivo-1.0/` no se repartió en 1.0.1 a 1.0.8 (quedaron vacías); `CAMBIO-1.1.1-correccion.md` se tomó como informe de Claude Code; los `PRUEBAS-*.txt` van con su versión; se crearon las carpetas de la 1.1.5. Anunciada en el prompt | sin registro |
| 4.6 | Cuando no aparece ningún botón, el estado y `xms.errors` llevan "No se pudo verificar después de dejar de seguir. Revisar a mano." (R2.d) y "No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir." (R2.f) va solo al log. El prompt pide los dos textos para ese caso. El README describe la pausa con el texto de R2.f (H-02) | D-36 |
| 4.7 | "Abriendo su perfil" (R2.a): no navega de nuevo, lee la página actual. El reintento se decide con el DOM de la misma página (H-04) | D-36 |
| 4.8 | Se quitó el `ok` por advertencia con el diálogo cerrado (`e.completed`). Esa cuenta queda interrumpida y se revisa al reanudar (H-07) | D-19, D-36 |
| 4.9 | "Sigue seguida" solo si el disparador sigue al vencer `confirmTimeout`; "dejada de seguir" se acepta apenas aparece | D-36 |
| 4.10 | Si el disparador desapareció antes del reintento, pausa como ambiguo sin click | D-36 |
| 4.11 | Una pausa por `VerifyError` no marca la cuenta como interrumpida. Al reanudar, la cuenta va directo a `unfollowOne`: si el perfil muestra el disparador, hay otro click (H-06) | D-36, D-25 (en la tabla 4.2) |
| 4.12 | El click de reintento no suma a cooldown, sesión ni día. Cada cuenta suma una vez (H-05) | P-05 |
| 4.13 | "(teórico)" por partes: si falta la medición de una de las dos partes, esa usa `config.js` y el texto lleva "(teórico)" | D-37 |
| 4.14 | Las mediciones del tiempo total incluyen las ventanas y las esperas base después de un cooldown, se ponen en cero al arrancar cada proceso (también con "Reanudar cola") y no incluyen esperas cortadas | D-37 |
| 4.15 | "Durante unfollow" se guarda en `xms.state` y sigue visible después de terminar la cola. "Durante escaneo" muestra el escaneo guardado hasta que el escaneo en curso lea la primera cuenta (H-14) | D-37 |
| 4.16 | Una línea por cada espera "Lectura" del escaneo, con `logMax` en 200: un escaneo largo puede desplazar las líneas anteriores del log | D-35 |
| 4.17 | Textos nuevos del log: "Pestaña oculta." con punto, "Clicks de reintento: N" | D-35, D-36 |
| 4.18 | Seis pruebas viejas corren con `pauseOnHidden` en `true` dentro de la prueba para seguir probando el código de D-07 | D-07, D-35 |

## 5. Hallazgos por lente

| N.º | Lente | Severidad | Tipo | Archivo y función | Descripción con evidencia | Estado |
|---|---|---|---|---|---|---|
| H-01 | A | media | mecánica | `CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md`, secciones 4, 7 y "Resultado" | La sección 4 dice "Ver la cifra en la sección 'Resultado' al final de este informe." y "Resultado" dice "Se completa al terminar las pruebas y la Parte C.". El informe no tiene la cifra de pruebas. La salida real dice "139 de 139 pasan." | abierto, va a CORRECCION-1.1.5-1 |
| H-02 | A | media | decisión | `xmanagmentstudio.js`, `unfollowOne`; `README.md` | R2.d manda el texto "No se pudo verificar..." cuando no hay ningún botón, y R2.f manda pausar con "No se encontró el botón de seguir..." sin `followLabels`. Es el mismo caso. El código escribe las dos líneas en el log y pausa con la de R2.d: `if (v.noFollow) logMsg('@' + handle + ': ' + VERIFY_NOFOLLOW);` seguido de `throw new VerifyError('@' + handle + ': ' + VERIFY_AMBIGUOUS);`. El README dice que la pausa es con el texto de R2.f | pendiente de usuario |
| H-03 | B | alta | verificación-x.com | `xmanagmentstudio.js`, `followButtons`, `verifyAfterUnfollow` | La evidencia positiva no está atada al handle: `followButtons` acepta cualquier botón de `main` con texto "Seguir" o "Follow" (`followLabels.indexOf(btnText(b)) !== -1`), sin mirar `aria-label`. Si X dibuja dentro de `main` botones "Seguir" de otras cuentas (por ejemplo sugerencias), un instante sin el disparador del handle alcanza para un `ok` falso, y con el disparador presente da ambiguo en vez de "sigue seguida". No hay fixture que muestre qué botones "Seguir" hay en `main` de un perfil. Es una suposición sobre X que solo puede confirmar el usuario. El código cumple el texto de R2.b | pendiente de usuario |
| H-04 | B | media | decisión | `xmanagmentstudio.js`, `verifyAfterUnfollow` | R2.a dice "verificar abriendo su perfil". `navigate(path)` no hace nada si la ruta ya es la del perfil (`if (samePath(location.pathname, path)) return;`). La verificación y la decisión de reintentar salen del DOM de la misma página donde se hizo el click | pendiente de usuario |
| H-05 | B | baja | decisión | `xmanagmentstudio.js`, `processQueue` | El click de reintento es una escritura más, pero `countForCooldown`, `incSession` e `incDaily` corren una vez por cuenta `ok`. Se acerca a P-05, que está pendiente | pendiente de usuario |
| H-06 | B | media | decisión | `xmanagmentstudio.js`, `processQueue`, rama `VerifyError` | La rama hace `return` sin `q.interrupted`. Al apretar "Reanudar cola", la cuenta no pasa por `readFollowState` sino por `unfollowOne`, que abre el perfil y, si ve el disparador, hace click otra vez. No hay espera de writeDelay entre el último click y ese, salvo el tiempo que tarde el usuario. Puede haber un tercer y cuarto click sobre la misma cuenta en dos colas. El perfil se revisa antes del click, así que no es un click a ciegas. Es el mismo comportamiento que `UnconfirmedError` en la 1.1.4 | pendiente de usuario |
| H-07 | B | baja | decisión | `xmanagmentstudio.js`, `processQueue` | Se quitó el bloque `if (e instanceof WarnError && e.completed) { addHistory(handle, 'unfollow', 'ok'); ...}`. Ese camino registraba `ok` sin evidencia positiva. Ahora la cuenta queda interrumpida y al reanudar sale `unverified` si no hay disparador. Reduce el riesgo de `ok` falso. Lo dejo como decisión porque el prompt no lo pidió | pendiente de usuario |
| H-08 | C | media | verificación-x.com | `test115.js`, `makeSpa` | No existe `CAMBIOS/fixtures/`. La SPA simulada la escribió el agente: 0 ejemplos reales en fixtures. El perfil simulado tiene un solo botón por estado, sin sugerencias ni otras cuentas, y el botón "Seguir" sin `aria-label`. El comentario de la prueba dice "estructura real verificada" para el disparador y el diálogo, sin fixture que lo respalde en `CAMBIOS/` | pendiente de usuario |
| H-09 | C | baja | fuera de alcance | `test115.js` | Sin prueba: disparador ausente al momento del reintento (4.10), "Reanudar cola" después de una pausa de `VerifyError` (4.11), botón "Seguir" de otra cuenta en `main` (H-03), verificación con la pestaña oculta. No son casos del prompt | pendiente de usuario |
| H-10 | A | baja | fuera de alcance | `CAMBIOS/DECISIONES.md` | D-24 a D-30 están en la tabla de la sección 4.2, no en la sección 1. D-27 y D-28 aparecen dos veces con decisiones distintas. Por la regla del archivo, hoy D-24 a D-30 no cuentan como vigentes, y el código y los informes citan varias (D-25, D-28, D-29). Ya estaba así antes de la 1.1.5 | pendiente de usuario |
| H-11 | A | baja | fuera de alcance | `.git/info/exclude`, `.claude/agents/prompt-assistant.md` | `git check-ignore` confirma que `CAMBIO-1.1.0.md` y `CAMBIO-1.1.1.md` siguen ignorados en su ruta nueva, y `git status` muestra como no rastreados `CAMBIOS/1.0/archivo-1.0/*` y `CAMBIOS/1.1/1.1.0/CAMBIOS/CAMBIO-1.1.0-reimpl.md` y `PRUEBAS-1.1.0-reimpl.txt`. La definición del subagente nombra rutas viejas. El prompt prohíbe tocar `.git/` y `.claude/` | pendiente de usuario |
| H-12 | B | media | verificación-x.com | `xmanagmentstudio.js`, `waitFor`, `verifyAfterUnfollow`, `clickAndConfirm` | Con la pestaña oculta, si el navegador frena los temporizadores, `waitFor` mira la página pocas veces antes de vencer `confirmTimeout` (8 s), `elementTimeout` o `navTimeout`. Eso puede dar más pausas por ambiguo o por diálogo que no aparece. Las esperas no se acortan: terminan por `Date.now()`. No hay log real que muestre cómo responde X ni el navegador en segundo plano | pendiente de usuario |
| H-13 | A | baja | decisión | `xmanagmentstudio.js`, `totalEstimate` | Caso mixto "(teórico)" y qué entra en las mediciones (4.13, 4.14). El prompt no lo define | pendiente de usuario |
| H-14 | A | baja | decisión | `xmanagmentstudio.js`, `render` | `scanning && run.scanCount ? run.scanCount : scan.followingCount`: al empezar un escaneo nuevo, hasta leer la primera cuenta, "Durante escaneo" muestra el número del escaneo guardado | pendiente de usuario |

Lente B, sin hallazgos en estos puntos:
- Falsos `ok`: el único `addHistory(..., 'ok')` sale de `result`, que solo vale `ok` si `verifyAfterUnfollow` devolvió `unfollowed`, después de que `clickAndConfirm` vio cerrarse el diálogo.
- Espera base: entre el click de una cuenta `ok` y el siguiente click siempre corre `finishWriteWindow`. Entre el primer click y el de reintento también. Fuera de "Reanudar" (H-06) no encontré otro camino.
- Bucles: el `for (;;)` de `unfollowOne` sale con `return` o `throw` en la segunda vuelta como máximo. `processQueue` saca una cuenta por vuelta o termina.
- Cuenta distinta: el primer click y el de reintento usan `findTrigger(handle)`, que compara el handle del `aria-label`.
- Reanudar no inicia escaneo: `processQueue` no llama a `startScan`.

## 6. Pruebas

Comandos que corrí:

```
node --check config.js && node --check xmanagmentstudio.js
NODE_PATH=C:/Users/maxim/AppData/Local/Temp/claude/32741b65d2c71120/bf153ca2-c54a-48f8-ab6a-6d6d422df16d/scratchpad/node_modules node test115.js c:/Users/maxim/Documents/A1.Repositorios/XManagmentStudio
```

`node --check`: sin salida de error en los dos archivos.

Suite, desde `C:\Users\maxim\AppData\Local\Temp\claude\s\258094641292\scratchpad\test115.js`. Salida completa copiada en `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/PRUEBAS-1.1.5-revisor-1.txt`. Últimas líneas:

```
PASS V8: el código no hace click sobre followButtons
PASS V12: config.js con pauseOnHidden false, followLabels ["Seguir","Follow"] y versión 1.1.5
PASS CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md existe

139 de 139 pasan.
```

Código de salida: 0. Líneas "PASS": 139. Ninguna línea "FAIL". Coincide con `PRUEBAS-1.1.5.txt`: "139 de 139 pasan." y "exit: 0". El informe de Claude Code no da ninguna cifra (H-01). No usé ningún directorio temporal propio: la suite lee el repositorio actual.

Cobertura de los casos del prompt:

| Caso | Prueba | Fixture |
|---|---|---|
| 1 Oculta en cola | V1, V1b | sin fixture real |
| 2 Oculta en escaneo | V2 | sin fixture real |
| 3 Verificación positiva | V3, V3b | sin fixture real |
| 4 Sigue seguida una vez | V4 | sin fixture real |
| 5 Sigue seguida dos veces | V5 | sin fixture real |
| 6 Ambiguo | V6 (ninguno y los dos) | sin fixture real |
| 7 Sin `followLabels` | V7 (texto "Seguir también"). Verifica la línea de log de R2.f, no el estado | sin fixture real |
| 8 Nunca click en "Seguir" | V8, contador global y búsqueda en el código | sin fixture real |
| 9 Tiempo total | V9 | sin fixture real |
| 10 Contadores | V10 | sin fixture real |
| 11 Orden del log | V11 | sin fixture real |
| 12 Regresión | suite de la 1.1.4 adaptada | sin fixture real |

Todos los casos del prompt tienen prueba. Ninguna usa fixtures reales: no existe `CAMBIOS/fixtures/` y la SPA de `makeSpa` es del agente. La estructura simulada sale de 0 ejemplos reales guardados.

Sin prueba: ver H-09. Además, jsdom no frena temporizadores con la pestaña oculta: V1 y V2 prueban que no hay pausa y que el registro existe, no los tiempos reales.

## 7. Selectores y textos sin verificar

| Clave | Selector o texto | Estado | Qué pasa si cambió |
|---|---|---|---|
| `followLabels` | botón en `main` con texto exacto "Seguir" o "Follow" | sin verificar | Si el botón del perfil tiene otro texto, ninguna cuenta queda `ok`: la primera pausa la cola como ambigua |
| Botones "Seguir" de otras cuentas en `main` | mismo selector | sin verificar, suposición | Si existen, pueden dar un `ok` falso en un instante sin disparador, o ambiguo cuando la cuenta sigue seguida (H-03) |
| Disparador después de confirmar | texto de `followingLabels` y `aria-label` "Dejar de seguir a @handle" | el disparador antes del click se usa desde la 1.1.0; después de confirmar, sin verificar | Si X lo deja más de 8 s, reintento innecesario. Si lo saca y tarda en dibujar "Seguir", ambiguo |
| `confirmTimeout` | 8 s para la evidencia | sin medir | Más pausas por ambiguo si X tarda más |
| "@handle" en `main` | texto exacto | en uso desde la 1.1.0 | Perfil sin cargar: ambiguo |
| Temporizadores con la pestaña oculta | `setTimeout` | sin medir | Esperas más largas y menos lecturas dentro de cada plazo (H-12) |
| Lista de following con la pestaña oculta | lectura del DOM del escaneo | sin verificar | El escaneo puede terminar sin verificar |
| Diálogo de confirmación con la pestaña oculta | `[role="dialog"]` con "Dejar de seguir" | sin verificar en segundo plano | `UnconfirmedError` y pausa |

## 8. Registro de vueltas de corrección

Vuelta 1: no hubo correcciones todavía. Pruebas de esta vuelta: "139 de 139 pasan.", código de salida 0. Queda abierto H-01, con prompt en `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/CORRECCION-1.1.5-1.md`.

## 9. Qué debe probar el usuario a mano en X

Antes de empezar, copiá el log y borralo si está lleno: las líneas nuevas de espera ocupan lugar y el log guarda 200.

1. Abrí el perfil de una cuenta que seguís y que no te sigue, sin el script. Mirá si dentro de la columna principal o de la lateral hay otros botones "Seguir" (sugerencias). Copiá el HTML del botón "Siguiendo" de la cuenta y de cualquier botón "Seguir" que veas. Eso responde H-03 y sirve de fixture.
2. Con la pestaña visible, armá una cola con dos o tres cuentas. En cada una tenés que ver en el log "verificado. Evidencia: botón "Seguir"" y en el historial el detalle `evidencia: followLabels en main, sin disparador de @cuenta, reintentos: 0`. Si en cambio pausa con "No se encontró el botón de seguir en el perfil", copiá el log y el texto exacto del botón del perfil.
3. Antes del paso 2, anotá el tiempo total que muestra el panel ("(teórico)"). Después de dos cuentas, mirá que deje de decir "(teórico)" en la parte de esperas. Mirá también "Durante unfollow: N cuentas dejadas de seguir.".
4. Repetí con la pestaña oculta varios minutos. Copiá todas las líneas "Espera", "Retraso de temporizador", "Pestaña oculta." y "Pestaña visible.". Mirá si hubo pausas por ambiguo o por diálogo que no apareció.
5. Un escaneo con la pestaña oculta un rato. Mirá si termina verificado y copiá el log.
6. Si alguna cuenta pausa por "sigue seguida" o ambigua, antes de apretar "Reanudar cola" abrí el perfil a mano y anotá qué botón ves. Al reanudar, contá los clicks que hace el script sobre esa cuenta (H-06).
