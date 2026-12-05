# XManagmentStudio 1.1.5: informe de cambios

Este informe describe lo que hace el código de la versión 1.1.5, un parche sobre la 1.1.4, y la reorganización de `CAMBIOS/` por versión.

**Base.** `main` en `251fc7b` ("v1.1.4"), con el árbol limpio al empezar. No hay commit ni ramas nuevas.

La 1.1.5 cambia cuatro puntos y corrige uno:
- el escaneo y la cola siguen con la pestaña oculta, con registro de precisión de cada espera (D-35);
- después de cada "dejar de seguir" se verifica el perfil dentro de la espera, y `ok` se escribe solo con evidencia positiva (D-36);
- un contador de tiempo total aproximado al lado de "Próxima acción" (D-37);
- dos contadores junto a la cola: "Durante unfollow" y "Durante escaneo" (D-37);
- R5: "Dejaste de seguir a @cuenta." va antes de "Cola borrada: cola terminada.".

## 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| A. Reorganización de `CAMBIOS/` | Hecho. 20 archivos antes y 20 después | ver sección "Reorganización" |
| R1. Segundo plano y registro de precisión (D-35) | Hecho | `config.js`: `behavior.pauseOnHidden`, `version`. `xmanagmentstudio.js`: `sleep`, `logWait`, `tabHidden`, `clockText`, `vis`, `onVisibilityChange` |
| R2. Verificación posterior (D-36) | Hecho | `config.js`: `followLabels`. `xmanagmentstudio.js`: `unfollowOne`, `clickAndConfirm`, `verifyAfterUnfollow` (nueva), `finishWriteWindow` (nueva), `followButtons` (nueva), `VerifyError` (nuevo), `withRetry`, `processQueue` |
| R3. Tiempo total aproximado (D-37) | Hecho | `totalEstimate`, `fmtHMS`, `mean`, `noteWriteWait` (nuevas), `buildUI`, `render`, `run.writeWaits`, `run.cooldowns`, `startProcess` |
| R4. Contadores "Durante unfollow" y "Durante escaneo" (D-37) | Hecho | `buildUI`, `render`, `startQueue` y `processQueue` (`queueOk` en `xms.state`) |
| R5. Orden del log al vaciar la cola | Hecho | `processQueue` |
| Versión 1.1.5 | Hecho | `config.js`, `index.html`, `README.md`, encabezado de `xmanagmentstudio.js` |
| Decisiones D-35, D-36, D-37 y estados de D-07 y D-25 | Hecho | `CAMBIOS/DECISIONES.md` |
| C. Invocación de `prompt-assistant` | Ver sección 7 | `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/` |

## 2. Archivos tocados

**config.js**
- `version: '1.1.5'`.
- `behavior.pauseOnHidden: false`, con el comentario de D-07 y D-35.
- Clave nueva `followLabels: ['Seguir', 'Follow']`, con un comentario: solo se lee como evidencia y nunca se toca.
- Ningún otro valor cambió: `writeDelay`, `readDelay`, `cooldownEvery`, `cooldownDuration`, `retryBase`, `retryFactor`, `maxRetries`, `limits`, los selectores del disparador y del diálogo quedan igual (`git diff config.js`: solo esas tres partes).

**xmanagmentstudio.js**
- Encabezado con la versión 1.1.5.
- **R1, segundo plano.** El código de D-07 queda como estaba (`onVisibilityChange`, `isHidden`, el guard con `HiddenError`, `HIDDEN_MSG`). Con `pauseOnHidden` en `false`, `isHidden()` siempre da falso: no se marca la pausa, no se rechaza el arranque con la pestaña oculta (`startProcess` ya usaba `isHidden()`, que incluye la clave) y el aviso "Si salís de la pestaña de X, el proceso se pausa." no se muestra. "Detener" no cambió.
- **R1.c, registro de esperas.** `sleep(ms, label, quiet)`:
  - cada espera con etiqueta escribe al terminar una línea `Espera "<etiqueta>": inicio hh:mm:ss, planeada N ms, real M ms, pestaña oculta en algún momento: sí|no.`. Si la corta una parada, la línea termina con "Cortada: <motivo>.";
  - en cada vuelta mide el tiempo desde la vuelta anterior. Si pasa de 1500 ms con la pestaña visible, o de 65000 ms con la pestaña oculta, escribe `Retraso de temporizador: N ms en una vuelta de la espera "<etiqueta>" (pestaña visible|oculta).`;
  - "oculta en algún momento" sale de `vis.changes`, un contador de cambios de visibilidad, más el estado al empezar y al terminar.
  - Las esperas sin etiqueta (la pausa corta entre click y confirmación, la primera lectura del escaneo) no se registran, como pide R1.c.
- **R1.d.** `onVisibilityChange` suma 1 a `vis.changes` y, con un proceso activo, escribe "Pestaña oculta." o "Pestaña visible.". Después sigue la lógica de D-07, inactiva.
- **R2, verificación posterior.**
  - `clickAndConfirm` hace el click en el disparador, espera el diálogo, toca "Dejar de seguir" y espera que el diálogo se cierre. Al confirmar abre la ventana de writeDelay (`{ start, planned }`, con `planned = rand(writeDelay)`) y el contador del panel muestra "Próxima acción" desde ese momento. Si el diálogo no aparece o no se cierra, sigue `UnconfirmedError` sin reintento (D-25, casos vigentes).
  - `verifyAfterUnfollow(handle)` lee el perfil sin clicks, dentro de esa ventana. Devuelve "dejada de seguir" apenas hay un botón de `followLabels` en `main`, el texto "@cuenta" y ningún disparador de la cuenta. Si eso no pasa en `confirmTimeout`, clasifica lo último que vio: solo el disparador de la cuenta es "sigue seguida"; los dos botones, ninguno o el perfil sin cargar son "ambiguo".
  - `unfollowOne`:
    - "dejada de seguir": devuelve `ok` con el detalle `evidencia: followLabels en main, sin disparador de @cuenta, reintentos: N` y una línea de log con la evidencia;
    - "sigue seguida" la primera vez: línea de log con la evidencia, espera lo que falte de la ventana (`finishWriteWindow`), vuelve a buscar el disparador de la misma cuenta y hace un solo reintento (click, confirmación y verificación nueva). Si el disparador ya no está, no hace click y pausa como ambiguo;
    - "sigue seguida" la segunda vez: `VerifyError` "después del reintento la cuenta sigue con el botón ... No se hacen más clicks.";
    - "ambiguo": `VerifyError` con "No se pudo verificar después de dejar de seguir. Revisar a mano.". Si no apareció ningún botón, antes escribe "No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir." (R2.f).
  - `VerifyError` (nuevo): `withRetry` no lo reintenta. En `processQueue` registra el error en `xms.errors`, una entrada `error` en el historial y deja la cola en `paused_error` con la cuenta primera, sin más clicks.
  - `followButtons()` solo lee. No hay ningún `.click()` sobre esos botones.
  - `run.writing` sigue encendido desde el click hasta el final de la verificación (D-28: en ese tramo todo es escritura).
  - Se quitó el camino de la 1.1.0 que registraba `ok` cuando llegaba una advertencia con el diálogo cerrado y sin disparador (`e.completed`): no es evidencia positiva. Ahora esa parada deja la cuenta interrumpida, y al reanudar se revisa el perfil como cualquier interrumpida (decisión 3.2.7).
- **R2.a, espera.** En `processQueue`, después de un `ok` con cuentas pendientes, `finishWriteWindow(win)` espera lo que falte de la ventana. La ventana nunca termina antes de writeDelay, y si la verificación tardó más termina con ella. La ventana completa queda en el log como una sola espera "Próxima acción". Si toca cooldown, después corre el cooldown y una espera base nueva (D-14), como en la 1.1.4 (decisión 3.2.2). `mutual` y `unverified` siguen con la espera de lectura.
- **R3, tiempo total.** `totalEstimate()`:
  - pendientes × promedio de las últimas 10 esperas de writeDelay reales del proceso (`run.writeWaits`, ventanas y esperas base) + pendientes / promedio de `cooldownEvery` × promedio de los cooldowns reales del proceso (`run.cooldowns`);
  - si falta la medición de una de las dos partes, esa parte usa el promedio de `config.js` y el texto termina en "(teórico)";
  - sin cola, "-". Se recalcula en cada `render`. Las mediciones se ponen en cero al arrancar un proceso (`startProcess`).
- **Panel.** La fila de encima de "Copiar log" (`.waitln`) tiene dos partes: la espera en curso (`ui.wait`, "Próxima acción m:ss" o "-") y "Tiempo total aprox.: h:mm:ss" (`ui.total`). En la fila de la cola, después de "Cola: N pendientes", hay dos líneas nuevas: "Durante unfollow: X cuentas dejadas de seguir." y "Durante escaneo: Y cuentas escaneadas.".
  - X es `queueOk` de `xms.state`: vuelve a 0 al crear una cola y suma cada `ok`.
  - Y es `run.scanCount` mientras hay un escaneo en curso, y si no, `followingCount` de `xms.scan`.
- **R5.** En `processQueue`, "Dejaste de seguir a @cuenta." se escribe después del historial y antes de `saveQueue`.

**index.html**
- "Versión 1.1.5.". La descripción no cambia.

**README.md**
- Versión 1.1.5 en la cabecera, en el estado, en el acceso y en el roadmap.
- Sección nueva "Cambios en 1.1.5".
- "Uso", "Barra de estado", "Botones de control", "Persistencia", "Configuración" y "Limitaciones conocidas": sin pausa por pestaña oculta, verificación posterior, tiempo total, contadores y la nueva limitación de segundo plano y de `followLabels`.
- Las secciones "Cambios en 1.0.6" a "Cambios en 1.1.4" no se tocaron.

**CAMBIOS/DECISIONES.md**
- D-35, D-36 y D-37 al final de la tabla de la sección 1, con el texto del pedido.
- D-07: "Reemplazada por D-35.".
- D-25: "Reemplazada en el caso sigue seguida al verificar por D-36. Los demás casos siguen vigentes.". D-25 está en la tabla de la sección 4.2 y quedó ahí.
- Sección 3, pendientes P-xx, D-14 y las D-27 y D-28 repetidas: sin cambios.

**CAMBIOS/** (Parte A): ver "Reorganización".

**CAMBIOS/1.1/1.1.5/CAMBIOS/CAMBIO-1.1.5.md** y **PRUEBAS-1.1.5.txt**: archivos nuevos.

## 3. Decisiones

### 3.1 Respuestas del usuario

- D-35: "opción 2 con registro de precisión".
- D-36: "reintentar el click".
- D-37: pedido del usuario y respuesta "promedio medido".

### 3.2 Decisiones del agente, sin aprobar

Las cinco que el pedido ya lista:

1. **Límite de un reintento por cuenta (R2.c).** Un segundo "sigue seguida" pausa con error. Se acerca a D-36.
2. **Duración de la espera de verificación.** La verificación corre dentro de la ventana de writeDelay que arranca al tocar "Dejar de seguir" en el diálogo. La lectura del perfil espera la evidencia hasta `confirmTimeout` (8 s, el mismo tiempo que usaba la verificación de la 1.1.0), así que con writeDelay de 10 a 50 s casi siempre termina dentro de la ventana. Después de un cooldown corre además una espera base completa (D-14): en una vuelta con cooldown la secuencia es ventana con verificación, cooldown y espera base. En la 1.1.4 era cooldown y espera base. La alternativa es saltear lo que falte de la ventana cuando toca cooldown. Se acerca a D-14 y D-36.
3. **D-35 también rige en el escaneo.** D-07 incluía el escaneo y D-35 la reemplaza entera. No se tocó la lógica del escaneo: con la clave en `false` el guard simplemente no pausa.
4. **Formato del detalle del historial:** `evidencia: followLabels en main, sin disparador de @cuenta, reintentos: N`, con N 0 o 1.
5. **Reorganización de la Parte A.** Ver la sección "Reorganización", decisiones A.1 a A.4.

Otras, tomadas durante la implementación:

6. **"Abriendo su perfil" (R2.a).** Después de confirmar, el script ya está en el perfil de la cuenta. `verifyAfterUnfollow` llama a `navigate` con la ruta del perfil, que no hace nada si ya está ahí, y lee la página actual. No recarga ni sale y vuelve. Salir y volver agregaría dos navegaciones por cuenta.
7. **Advertencia después de confirmar.** Antes, una advertencia que llegaba con el diálogo cerrado y sin disparador registraba `ok` (`e.completed`). Ya no: falta la evidencia positiva de R2.b. La cuenta queda interrumpida y al reanudar se revisa el perfil (D-19).
8. **"Sigue seguida" solo al final del plazo.** Un disparador visible justo después de confirmar puede ser un dibujo viejo. Por eso "dejada de seguir" se acepta apenas aparece, y "sigue seguida" solo si el disparador sigue ahí al vencer `confirmTimeout` sin botón de seguir.
9. **Disparador ausente al momento del reintento.** Si entre la primera verificación y el reintento el disparador desaparece, no hay evidencia de "sigue seguida" del mismo handle (R2.c), así que no se hace click y la cola pausa como ambiguo.
10. **Historial de una pausa de verificación.** `VerifyError` escribe una entrada `error` con el mensaje, igual que `UnconfirmedError`. Una cola nueva o "Reanudar cola" vuelve a procesar la cuenta: si ya no la seguís, el perfil no tiene disparador y queda `unverified` (D-19 y D-20), sin click.
11. **"(teórico)" por partes.** Si hay esperas medidas pero ningún cooldown medido, la parte del cooldown usa el promedio de `config.js` y el texto dice "(teórico)". El pedido no define el caso mixto.
12. **Mediciones del tiempo total.** Entran las ventanas de writeDelay con verificación y las esperas base después de un cooldown. Una espera cortada por una parada no entra. Las mediciones se ponen en cero al arrancar cada proceso, también con "Reanudar cola", y se conservan en la pestaña después de que el proceso termina.
13. **"Durante unfollow" después de terminar la cola.** El número se guarda en `xms.state` (`queueOk`) y sigue en el panel cuando la cola se vacía, hasta que se crea otra. Si se leyera de la cola guardada, al terminar mostraría 0. Una cuenta `ok` que viene de una cola de la 1.1.4 reanudada en la 1.1.5 suma desde 0.
14. **"Durante escaneo" con escaneo parcial.** Muestra `followingCount` del parcial guardado, que son las cuentas leídas hasta la pausa.
15. **Registro de las esperas del escaneo.** R1.c pide una línea por espera con etiqueta. El escaneo tiene una espera "Lectura" por ronda, así que un escaneo largo escribe una línea por ronda. El log guarda las últimas 200 líneas (`logMax`): en un escaneo de cientos de cuentas, esas líneas pueden desplazar las anteriores. No se cambió `logMax`.
16. **Texto de las líneas nuevas del log.** "Pestaña oculta." y "Pestaña visible." llevan punto final. La línea de verificación dice "Clicks de reintento: N" y no "Reintentos", porque las pruebas existentes buscan "Reintento" para detectar reintentos de `withRetry`.
17. **Pruebas viejas que interrumpen con la pestaña oculta.** Seis pruebas de la 1.1.0 y la 1.1.1 (casos 8, 11, 15, 15b, 16 y 17) usan la pestaña oculta para cortar una acción. Con la 1.1.5 corren con `pauseOnHidden` en `true` dentro de la prueba, para seguir probando la lógica de cuentas interrumpidas y el código de D-07, que queda inactivo.

## 4. Verificación

**Sintaxis:**

```
$ node --check config.js && node --check xmanagmentstudio.js
```

Sin errores en los dos archivos. La salida está al inicio de `CAMBIOS/1.1/1.1.5/CAMBIOS/PRUEBAS-1.1.5.txt`.

**DOM simulado (jsdom), `test115.js`.** El resultado está en la última línea de `CAMBIOS/1.1/1.1.5/CAMBIOS/PRUEBAS-1.1.5.txt`, con la salida completa. Ver la cifra en la sección "Resultado" al final de este informe.

`test115.js` es `test114.js` (la suite de la 1.1.4, copiada sin tocar el original) con estos cambios:
- SPA simulada: el botón "Seguir" después de dejar de seguir pasa a tener solo texto, sin `aria-label`, como pide `followLabels`. Casos nuevos: sigue seguida N veces (`stayTimes`), sin ningún botón o con los dos después de confirmar (`after`), perfil que tarda en mostrar el botón (`slowAfter`) y texto distinto del botón (`followText`). Espía de clicks en botones "Seguir" o "Follow" (`followClicks`) y hora de cada click en el disparador.
- La prueba C3b de la 1.1.1 ("sigue en Siguiendo tras confirmar: un click") pasa a ser V5: con D-36 hay un reintento.
- N3 y P5 esperan `pauseOnHidden` en `false`.
- Q2 lee el contador en `.waitv`, dentro de la fila `.waitln`.
- Las rutas de los informes viejos apuntan a la estructura nueva de `CAMBIOS/`.

| Caso del pedido | Prueba | Qué verifica |
|---|---|---|
| 1. Pestaña oculta durante la cola | V1, V1b | La cola de 3 termina `idle` sin pausa ni interrumpidas. Líneas "Pestaña oculta." y "Pestaña visible." con hora. Una línea de precisión por espera de writeDelay, al menos una con "pestaña oculta en algún momento: sí", y la real nunca menor que la planeada. Sin proceso activo no se registran cambios. V1b bloquea el bucle de eventos 1,7 s durante una espera y verifica la línea "Retraso de temporizador" con el valor medido |
| 2. Pestaña oculta durante el escaneo | V2 | Escaneo de 30 cuentas con la pestaña oculta entre el segundo y el cuarto desplazamiento: termina verificado, sin pausa, con las transiciones y las esperas "Lectura" registradas |
| 3. Verificación positiva | V3, V3b | `ok` con el detalle de evidencia y un solo click. V3b: con writeDelay de 100 ms y un perfil que tarda 250 ms en mostrar "Seguir", la espera termina con la verificación (más de 250 ms). Con writeDelay de 400 ms y verificación rápida, el `ok` se registra dentro de la espera y el click siguiente llega después de 400 ms |
| 4. Sigue seguida una vez | V4 | Dos clicks en el disparador, `ok` con "reintentos: 1", línea con la evidencia, y el segundo click después de writeDelay. También: un disparador de otra cuenta no genera ningún click |
| 5. Sigue seguida dos veces | V5 | Dos clicks como máximo, dos confirmaciones, `paused_error` con el mensaje, sin `ok`, cola `s1,s2` |
| 6. Ambiguo | V6 | Sin ningún botón y con los dos: un solo click, `paused_error` con "No se pudo verificar después de dejar de seguir. Revisar a mano." en el estado, el log y `xms.errors`, cola intacta |
| 7. Sin followLabels | V7 | Con un botón "Seguir también": línea "No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir.", `paused_error`, sin `ok` |
| 8. Nunca un click en "Seguir" | V8 | Cero clicks en botones "Seguir" o "Follow" en todas las pruebas de la suite. El código no tiene `.click()` sobre `followButtons` |
| 9. Tiempo total | V9 | Sin cola: "-". Sin mediciones: valor exacto con los promedios de `config.js` y "(teórico)". Con mediciones: el valor coincide (±1 s) con el calculado a partir de las líneas de espera del log, sin "(teórico)", y el promedio medido incluye la verificación |
| 10. Contadores | V10, V2 | Con 0 se muestran. "Durante unfollow" da 2 en la primera cola (con una `mutual`), 0 al crear la segunda y 1 al terminarla. Los dos están en la fila de la cola. "Durante escaneo: 30 cuentas escaneadas." después de un escaneo de 30 |
| 11. Orden del log | V11 | "Dejaste de seguir a @lo2." antes de "Cola borrada: cola terminada." |
| 12. Regresión | suite de la 1.1.4 | Cooldown entre 5 y 15 con duración de 1 a 5 min (tres corridas y el nuevo sorteo), writeDelay de 10 a 50 s (N3), Q1 (10000 sorteos), corte de tres seguidas (13, 15b, D-24), diálogo al reanudar (11, 16, 17), modos, selección, topes, D-11, D-14, D-27, D-28 y escaneo |

**Ubicación de las pruebas.** `test115.js` está en la carpeta temporal de esta sesión, no en el repositorio. Usa el `jsdom` ya instalado en otra carpeta temporal (`.../bf153ca2-.../scratchpad/node_modules`), con `NODE_PATH`. No se agregaron dependencias. La salida tiene líneas "Not implemented: navigation to another Document" que imprime jsdom. No son fallas.

**Sin prueba:**
- Nada de esto se probó en x.com real.
- Los tiempos reales en segundo plano. jsdom no frena los temporizadores de una pestaña oculta: V1 y V2 prueban que no hay pausa y que el registro existe, no cuánto se demoran las esperas en un navegador real.
- Si X dibuja la lista de following con la pestaña oculta.

## 5. Selectores sin verificar

| Clave o criterio | Selector o dato | Qué falla si no coincide |
|---|---|---|
| `followLabels` | botón dentro de `main` con texto exacto "Seguir" o "Follow" | Sin verificar en x.com. Si el botón real tiene otro texto (por ejemplo "Seguir también"), ninguna cuenta queda `ok`: la primera pausa la cola con "No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir.". Hasta verificarlo, ese es el comportamiento esperado (R2.f) |
| Tiempo hasta que aparece "Seguir" | `confirmTimeout`, 8 s | Sin medir en x.com. Si X tarda más en dibujar el botón, la cuenta queda como ambigua o, si el disparador sigue, como "sigue seguida" y se reintenta una vez |
| Disparador después de confirmar | botón con texto de `followingLabels` y `aria-label` "Dejar de seguir a @cuenta" | Verificado antes de confirmar (1.1.0). No se sabe si X lo deja un momento después de confirmar. Si lo deja más de 8 s, habría un reintento innecesario |
| Esperas en segundo plano | `setTimeout` con la pestaña oculta | Sin medir. Chrome puede llevar las vueltas a una por minuto: las esperas se alargan y el log lo registra como "Retraso de temporizador" si pasan de 65 s |
| Lista de following con la pestaña oculta | lectura del DOM en `scanPass` | Sin verificar. Si X no dibuja filas nuevas en segundo plano, el escaneo puede terminar sin verificar |

La tabla de `CAMBIO-1.1.3.md` sigue vigente para el resto de los selectores.

## 6. Pendientes para la próxima versión

- Prueba real en x.com con la 1.1.5 instalada, en este orden:
  1. Una cola corta con la pestaña visible. Verificar que la primera cuenta queda `ok` con la línea "verificado. Evidencia: botón "Seguir"". Si en cambio pausa con "No se encontró el botón de seguir en el perfil", copiar el log y el texto exacto del botón del perfil.
  2. La misma cola con la pestaña oculta un rato. Copiar el log: las líneas "Espera" y "Retraso de temporizador" muestran cuánto frena el navegador.
  3. Un escaneo con la pestaña oculta. Verificar si termina verificado.
- Confirmar o corregir las decisiones 3.2.1 a 3.2.17, en especial la 3.2.2 (orden de esperas con cooldown) y la 3.2.7 (advertencia después de confirmar).
- `.git/info/exclude` lista algunos informes por ruta (`CAMBIOS/CAMBIO-1.1.0-reimpl.md`, `CAMBIOS/PRUEBAS-1.1.0-reimpl.txt`, `CAMBIOS/archivo-1.0/`). Después de moverlos, `git status` los muestra como no rastreados (`CAMBIOS/1.0/` y `CAMBIOS/1.1/1.1.0/`). `CAMBIO-1.1.0.md` y `CAMBIO-1.1.1.md` siguen ignorados porque su línea no tiene carpeta. El pedido prohíbe tocar `.git/`, así que no se cambió: hay que actualizarlo a mano o no incluir esas carpetas en el `git add`.
- La definición de `prompt-assistant` en `.claude/agents/` nombra `CAMBIOS/CAMBIO-x.y.z.md` y `CAMBIOS/CORRECCION-x.y.z-n.md` como rutas de salida. Con la estructura nueva, el agente necesita que se le pase la ruta en cada invocación, como se hizo en la Parte C. El pedido prohíbe tocar `.claude/`.
- D-24 a D-30 siguen en la tabla 4.2 de `DECISIONES.md`, y D-25 recibió su estado nuevo ahí.

## Reorganización

Estructura creada: `CAMBIOS/1.0/<1.0.1 a 1.0.8>/` y `CAMBIOS/1.1/<1.1.0 a 1.1.5>/`, cada una con `CAMBIOS/` y `NOTAS AGENTE/`. Las carpetas de la 1.0.x y las `NOTAS AGENTE/` de la 1.1.0 a la 1.1.4 quedaron vacías: git no muestra carpetas vacías.

Conteo de archivos de `CAMBIOS/` (con `find CAMBIOS -type f`): 20 antes y 20 después. `DECISIONES.md` quedó en `CAMBIOS/`. Ningún archivo quedó en `CAMBIOS/` raíz sin versión además de `DECISIONES.md`. Este informe y `PRUEBAS-1.1.5.txt` se agregaron después del conteo.

Cada archivo se leyó entero antes de clasificarlo. Todos son informes o salidas de prueba escritos por el agente que escribe el código: ninguno es un informe ni una corrección de `prompt-assistant`, así que todos van a la subcarpeta `CAMBIOS/` de su versión. No hay clasificaciones pendientes.

| Origen | Destino | Clasificación | Comando |
|---|---|---|---|
| `CAMBIOS/CAMBIO-1.1.0.md` | `CAMBIOS/1.1/1.1.0/CAMBIOS/` | CAMBIOS: informe de la 1.1.0, con la nota de corrección agregada con la 1.1.1 | `mv` (no rastreado) |
| `CAMBIOS/CAMBIO-1.1.0-reimpl.md` | `CAMBIOS/1.1/1.1.0/CAMBIOS/` | CAMBIOS: informe de la reimplementación de la 1.1.0 | `mv` (no rastreado) |
| `CAMBIOS/PRUEBAS-1.1.0-reimpl.txt` | `CAMBIOS/1.1/1.1.0/CAMBIOS/` | CAMBIOS: salida de `testreimpl.js` | `mv` (no rastreado) |
| `CAMBIOS/CAMBIO-1.1.1.md` | `CAMBIOS/1.1/1.1.1/CAMBIOS/` | CAMBIOS: informe de la 1.1.1 | `mv` (no rastreado) |
| `CAMBIOS/CAMBIO-1.1.1-correccion.md` | `CAMBIOS/1.1/1.1.1/CAMBIOS/` | CAMBIOS: informe de la corrección de la 1.1.1, escrito por el agente que corrigió el código | `git mv` |
| `CAMBIOS/CAMBIO-1.1.2.md` | `CAMBIOS/1.1/1.1.2/CAMBIOS/` | CAMBIOS | `git mv` |
| `CAMBIOS/CAMBIO-1.1.3.md` | `CAMBIOS/1.1/1.1.3/CAMBIOS/` | CAMBIOS | `git mv` |
| `CAMBIOS/PRUEBAS-1.1.3.txt` | `CAMBIOS/1.1/1.1.3/CAMBIOS/` | CAMBIOS: salida de `test113.js` | `git mv` |
| `CAMBIOS/CAMBIO-1.1.4.md` | `CAMBIOS/1.1/1.1.4/CAMBIOS/` | CAMBIOS | `git mv` |
| `CAMBIOS/PRUEBAS-1.1.4.txt` | `CAMBIOS/1.1/1.1.4/CAMBIOS/` | CAMBIOS: salida de `test114.js` | `git mv` |
| `CAMBIOS/archivo-1.0/` (9 archivos: `CAMBIOS-1.0.1.md`, `CAMBIO-1.0.2.md` a `CAMBIO-1.0.8.md`, `HISTORIAL-1.0.md`) | `CAMBIOS/1.0/archivo-1.0/` | Carpeta entera, sin cambios (A3.b) | `mv` (no rastreada) |
| `CAMBIOS/DECISIONES.md` | no se mueve | A3.a | ninguno |

**Decisiones del agente sobre la Parte A, sin aprobar:**
- A.1. Los archivos de `archivo-1.0/` no se repartieron en `1.0.1` a `1.0.8`: A3.b manda mover la carpeta entera. Por eso las carpetas de la 1.0.x quedaron vacías.
- A.2. "Escrito por Claude Code" se tomó como cualquier informe del agente que escribe o corrige el código, incluida `CAMBIO-1.1.1-correccion.md`, que corrige código y no es un prompt de corrección del revisor.
- A.3. Los `PRUEBAS-*.txt` van con los informes de su versión, en `CAMBIOS/`.
- A.4. La versión 1.1.5 se creó junto con las demás, con sus dos subcarpetas.

**Referencias a rutas viejas (A6, no se modificaron).** `README.md`, `index.html`, `config.js` y `xmanagmentstudio.js` no mencionan rutas de `CAMBIOS/`. Estas sí:

| Archivo (ruta nueva) | Rutas viejas que menciona |
|---|---|
| `CAMBIOS/1.0/archivo-1.0/CAMBIO-1.0.3.md` a `CAMBIO-1.0.8.md` | `CAMBIOS/CAMBIO-1.0.x.md` (su propia ruta) |
| `CAMBIOS/1.0/archivo-1.0/HISTORIAL-1.0.md` | `CAMBIOS/CAMBIO-1.0.3.md` a `CAMBIOS/CAMBIO-1.0.8.md`, `CAMBIOS/archivo-1.0/` |
| `CAMBIOS/1.1/1.1.0/CAMBIOS/CAMBIO-1.1.0-reimpl.md` | `CAMBIOS/CAMBIO-1.1.0-reimpl.md`, `CAMBIOS/CAMBIO-1.1.0.md`, `CAMBIOS/PRUEBAS-1.1.0-reimpl.txt`, `CAMBIOS/PROMPT-1.1.0.md` (no existe), `CAMBIOS/fixtures/` (no existe) |
| `CAMBIOS/1.1/1.1.0/CAMBIOS/CAMBIO-1.1.0.md` | `CAMBIOS/CAMBIO-1.1.0.md` |
| `CAMBIOS/1.1/1.1.1/CAMBIOS/CAMBIO-1.1.1.md` | `CAMBIOS/CAMBIO-1.1.0.md`, `CAMBIOS/CAMBIO-1.1.1.md` |
| `CAMBIOS/1.1/1.1.1/CAMBIOS/CAMBIO-1.1.1-correccion.md` | `CAMBIOS/CAMBIO-1.1.1-correccion.md` |
| `CAMBIOS/1.1/1.1.3/CAMBIOS/CAMBIO-1.1.3.md` | `CAMBIOS/CAMBIOS-1.0.1.md`, `CAMBIOS/archivo-1.0/`, `CAMBIOS/PRUEBAS-1.1.3.txt`, `CAMBIOS/fixtures/` (no existe) |
| `CAMBIOS/1.1/1.1.3/CAMBIOS/PRUEBAS-1.1.3.txt` y `CAMBIOS/1.1/1.1.4/CAMBIOS/PRUEBAS-1.1.4.txt` | `CAMBIOS/CAMBIO-1.1.1.md`, `CAMBIOS/CAMBIO-1.1.1-correccion.md`, `CAMBIOS/CAMBIO-1.1.2.md`, `CAMBIOS/CAMBIO-1.1.3.md` y, en la 1.1.4, `CAMBIOS/CAMBIO-1.1.4.md` |
| `CAMBIOS/1.1/1.1.4/CAMBIOS/CAMBIO-1.1.4.md` | `CAMBIOS/CAMBIO-1.1.4.md`, `CAMBIOS/PRUEBAS-1.1.4.txt` (`CAMBIOS/DECISIONES.md` sigue valiendo) |
| `CAMBIOS/DECISIONES.md` | nombra `CAMBIO-1.0.6.md` a `CAMBIO-1.1.0.md` sin carpeta |
| `.claude/agents/prompt-assistant.md` | `CAMBIOS/CAMBIO-x.y.z.md`, `CAMBIOS/CORRECCION-x.y.z-n.md`, `CAMBIOS/PROMPT-x.y.z.md` |

## 7. Invocación de prompt-assistant

Se invocó al subagente `prompt-assistant` con el texto de C1, más la ruta de este informe y el texto del prompt de la 1.1.5, porque no existe `CAMBIOS/PROMPT-1.1.5.md`. Corrió y escribió solo en `CAMBIOS/1.1/1.1.5/NOTAS AGENTE/`:
- `CAMBIO-1.1.5.md`: su informe de revisión (vuelta 1 de 3);
- `CORRECCION-1.1.5-1.md`: un prompt de corrección;
- `CAMBIO-1.1.5-codigo.md`: copia de este informe tal como estaba cuando lo revisó;
- `PRUEBAS-1.1.5-revisor-1.txt`: la salida de su corrida de la suite.

Ninguna corrección se aplicó: quedan para que el usuario las confirme.
- La corrección H-01 pide completar esta sección y la de "Resultado", y correr las pruebas otra vez en un archivo `PRUEBAS-1.1.5-1.txt`. Las dos secciones ya estaban previstas para el final de la tarea y se completaron con los datos de la corrida real. El archivo `PRUEBAS-1.1.5-1.txt` no se creó.
- Sus hallazgos de decisión y de verificación en x.com quedan en su informe. El principal es H-03: la evidencia de "dejada de seguir" acepta cualquier botón "Seguir" dentro de `main`, sin atarlo a la cuenta. Si X muestra botones "Seguir" de otras cuentas dentro de `main` (por ejemplo, sugerencias), podría registrarse un `ok` falso.

## Resultado

- `node --check config.js` y `node --check xmanagmentstudio.js`: sin errores ("node --check config.js xmanagmentstudio.js: OK" en la primera línea de `PRUEBAS-1.1.5.txt`).
- `test115.js`: "139 de 139 pasan." y "exit: 0", últimas líneas de `CAMBIOS/1.1/1.1.5/CAMBIOS/PRUEBAS-1.1.5.txt`.
- Una segunda corrida, fuera del archivo, dio también "139 de 139 pasan.".
- Corrida del revisor: "139 de 139 pasan.", en `NOTAS AGENTE/PRUEBAS-1.1.5-revisor-1.txt`.
