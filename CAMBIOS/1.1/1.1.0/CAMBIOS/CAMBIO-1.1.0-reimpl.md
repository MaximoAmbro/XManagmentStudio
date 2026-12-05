# XManagmentStudio 1.1.0 (reimplementación): informe de cambios

Este informe describe la reimplementación de la versión 1.1.0 sobre la base 1.0.8 (commit 6d8ba33), hecha el 30/11 a partir de un prompt nuevo de la 1.1.0.

Dónde está el código. El pedido decía que la carpeta del repositorio estaba en V1.0.8. No era así: `main` tenía el commit V1.1.0 (6ac9f68) y encima la 1.1.1 sin commitear. A pedido del usuario, el código está en un git worktree aparte, en `../XManagmentStudio-1.1.0`, con HEAD suelto en 6d8ba33 y los cambios sin commitear. La carpeta principal, la 1.1.1 sin commit y `CAMBIOS/CAMBIO-1.1.0.md` no se tocaron.

Este informe está en `CAMBIOS/` de la carpeta principal, con nombre aparte para no pisar `CAMBIO-1.1.0.md`, y figura en `.git/info/exclude`.

Resultado: el código es el de la 1.1.1 con la versión 1.1.0, más una corrección para cumplir D-14 (decisión 2.4). Eso pasa porque el usuario eligió aplicar D-20 y D-21 y las reglas del prompt de la 1.1.1 (decisión 1).

## 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Cooldown de 1 a 5 min cada 5 a 10 `ok`, espera base sin cambios | Hecho. Después del cooldown también corre la espera base (decisión 2.4) | `config.js`: `cooldownEvery`, `cooldownDuration`. `xmanagmentstudio.js`: `processQueue`, `countForCooldown` |
| 2. Sin topes como freno, contadores informativos | Hecho | `render`, `buildUI` (`capsInfo`), `startQueue`, `processQueue` |
| 3a. "Te sigue": `mutual` sin click | Hecho | `openProfile`, `unfollowOne` |
| 3b. Solo disparador de otra cuenta: sin click, error | Hecho. El error va por reintentos y después la cola queda en pausa por error (decisión 3.6) | `findTrigger`, `mismatchError`, `unfollowOne` |
| 3c. Sin disparador ni "Te sigue": `unverified` | Hecho, con el corte de D-20 tras 3 seguidas | `unfollowOne` (`UnverifiedError`), `processQueue` |
| 3d. Click, confirmación y verificación antes de `ok` | Hecho | `unfollowOne`, `confirmDialog` |
| 4. `readFollowState` devuelve solo `following` o `unknown` | Hecho | `readFollowState`, `processQueue` |
| 5. Diálogo abierto al reanudar: cancelar o detener sin click | Hecho, sin Esc (D-21) | `cancelDialog`, `processQueue` |
| 6. Log con el modo de la cola | Hecho | `startQueue` (`MODE_TEXT`) |
| 7. Versión 1.1.0 | Hecho | `config.js`, `index.html`, `README.md`, encabezado de `xmanagmentstudio.js` |

## 2. Archivos tocados

Todos en el worktree `../XManagmentStudio-1.1.0`, contra 6d8ba33. `git diff --stat`: `README.md` 65, `config.js` 26, `index.html` 2, `xmanagmentstudio.js` 406 líneas cambiadas.

**config.js**
- `version: '1.1.0'`.
- Se quitaron `timing.longPauseEvery` y `timing.longPauseDuration`. Se agregaron `timing.cooldownEvery` (5 a 10) y `timing.cooldownDuration` (60000 a 300000 ms).
- `limits` queda como referencia informativa, con un comentario que lo dice.
- Se quitaron `profileActions`, `unfollowButton` y `confirmUnfollow`, los tres con `data-testid`. Se agregaron `selectors.button` (`button`) y `selectors.dialog` (`[role="dialog"]`).
- `followButton` queda sin uso (decisión 3.8).
- Claves nuevas: `unfollowAriaPrefixes` (`'Dejar de seguir a @'`), `confirmUnfollowLabels` (`'Dejar de seguir'`, `'Unfollow'`) y `cancelLabels` (`'Cancelar'`, `'Cancel'`).

**xmanagmentstudio.js**
- **`unfollowTriggers`:** botones dentro de `main` con texto exacto de `followingLabels` y `aria-label` que empieza con un prefijo de `unfollowAriaPrefixes`. Devuelve botón y handle.
- **`findTrigger(handle)`:** separa el disparador de la cuenta objetivo de los que nombran a otras.
- **`confirmDialog`:** `[role="dialog"]` con un botón de `confirmUnfollowLabels`. Devuelve también el de `cancelLabels`, si está.
- **`cancelDialog(handle)`:**
  - si no hay "Cancelar" ni "Cancel", no hace click, escribe la línea en el log y devuelve `false`;
  - si lo hay, escribe la línea con el motivo, lo toca y espera que el diálogo se cierre.
  - No hay Esc.
- **`openProfile`:** espera la ruta, el texto exacto "@cuenta" en `main` y un disparador, propio o ajeno. Devuelve si está el propio, los ajenos y si está "Te sigue".
- **`unfollowOne`:**
  - "Te sigue": `mutual`;
  - solo ajenos: error "Disparador" sin click;
  - sin disparador: `UnverifiedError`;
  - con el propio: click, diálogo, confirmación, y espera de "diálogo cerrado y sin disparador propio". Recién ahí devuelve `ok`.
- **`readFollowState`:** solo lectura, un intento. `following` con el disparador propio. Cualquier otro caso, incluido un perfil que no carga, es `unknown`.
- **`processQueue`:**
  - al reanudar, antes de la primera acción, revisa si hay un diálogo abierto. Si no se puede cancelar, `paused_error` con el detalle en `xms.errors`, sin clicks;
  - un diálogo cancelado cuenta como acción interrumpida (decisión 3.3);
  - cuenta interrumpida: `readFollowState`. Con `following` repite la acción completa con `unfollowOne`. Con `unknown`, `unverified` con "No se pudo verificar al reanudar. Revisar a mano.";
  - `unverified`: sale de la cola, no suma a sesión, día ni cooldown, no se tacha en la lista y queda en el historial con el motivo;
  - contador `unverifiedRun` en `xms.state`. Al llegar a 3, `paused_nobutton` con "Pausado: 3 cuentas seguidas sin botón de dejar de seguir. Revisá la pestaña y reanudá." y la línea "Corte de seguridad" en el log;
  - cooldown al llegar al número sorteado, y después la espera base de 35 a 85 s (decisión 2.4).
- **`withRetry`:** no reintenta `UnverifiedError`.
- **`startQueue`:** sin chequeo de topes. Log "Cola creada: N cuentas, modo ...". Pone `unverifiedRun` en 0.
- **Panel:** "Sesión" y "Hoy" muestran solo la cantidad; "Cooldown en" en lugar de "Pausa larga en"; bloque "Topes" informativo sin campos ni "Guardar"; estados nuevos "Pausado (cooldown)" y "Pausado (sin botón de dejar de seguir)".
- **Arranque:** `cooldown` cortado por recarga queda como `paused_reload`.
- Se quitaron `capReason`, `getSettings` y `saveSettings`.

**index.html**
- Versión 1.1.0. El marcador se arma al cargar la página con los dos scripts, así que queda regenerado sin otro cambio.

**README.md**
- Versión 1.1.0 y sección "Cambios en 1.1.0", con el corte de 3 cuentas, el diálogo sin Esc y el `ok` solo después de verificar.
- "Advertencia de riesgo", "Uso", "Barra de estado", "Ritmo", "Persistencia", "Configuración", "Limitaciones conocidas" y "Roadmap" actualizados.
- Sin menciones a Esc ni a la 1.1.1.

## 3. Decisiones que el pedido no definía

### 3.1 Respuestas del usuario en esta sesión

No están en `DECISIONES.md`. Ese archivo no se modificó, como pide el pedido. Para que valgan en otras versiones, el usuario tiene que agregarlas.

1. **Base del código.** El pedido decía V1.0.8, pero el repositorio tenía la 1.1.0 commiteada y la 1.1.1 sin commit. Respuesta: "Worktree en 6d8ba33".
2. **Esc.** El pedido decía "Si no existe, Esc", y eso choca con D-21. Respuesta: "Sin Esc, según D-21".
3. **Salto sin límite del requisito 3c.** Choca con D-20. Respuesta: "Aplicar D-20".
4. **Informe.** `CAMBIO-1.1.0.md` ya existía. Respuesta: "Nombre aparte".
5. **Reglas de D-20.** D-20 no dice qué vuelve el contador a 0 ni cómo se ve la pausa. Respuesta: usar las del prompt de la 1.1.1 ("Sí, las del prompt 1.1.1"):
   - `ok` o `mutual` vuelven el contador a 0;
   - una interrumpida no suma ni lo vuelve a 0;
   - estado "Pausado (sin botón de dejar de seguir)";
   - la pausa no cuenta para el cooldown;
   - al reanudar, el contador arranca de 0.
6. **Casos de borde de D-20.** Respuesta: "Como la 1.1.1, sin aprobar". Quedan listados en 3.2 como decisiones del agente, sin aprobar.

### 3.2 Decisiones del agente, sin aprobar

1. **El contador de D-20 vuelve a 0 al crear una cola nueva.** Sin registro en DECISIONES.md.
2. **Si la tercera `unverified` es la última de la cola, no hay pausa:** la cola termina. Sin registro.
3. **Un diálogo cancelado al reanudar cuenta como acción interrumpida,** aunque la cola no lo marque. Pasa por `readFollowState` antes de repetir la acción, y para el contador no suma ni lo vuelve a 0. Sin registro. Se acerca a P-02.
4. **Corrección por D-14: después del cooldown corre también la espera base de 35 a 85 s.** El código de la 1.1.0 original y de la 1.1.1 reemplazaba esa espera por el cooldown, que es la contradicción C-11 de DECISIONES.md. El agente lo corrigió para cumplir D-14 y el requisito 1 ("la espera base no cambia"). Si D-14 significaba otra cosa, hay que revertirlo.
5. **Detalle de una interrumpida cuyo disparador desaparece entre la revisión y la acción:** "No se pudo verificar al reanudar. Revisar a mano.". Sin registro.
6. **Disparador de otra cuenta (3b):** el error va por los 2 reintentos y después la cola queda en pausa por error, con la cuenta primera en la cola. El pedido dice "registrar error" y no dice si la cola sigue. Sin registro.
7. **Errores y contador:** un error tras reintentos no suma ni vuelve el contador a 0. Un `ok` que llega junto con una advertencia lo vuelve a 0. Sin registro.
8. **`followButton` queda en `config.js`, sin uso.** Es un `data-testid`, pero no está en el flujo de dejar de seguir. Se dejó porque seguir es la 1.3 (D-18). Sin registro.
9. **Si X no abre el diálogo después del click, o lo cierra y el botón sigue en "Siguiendo",** el error va por reintentos. En el segundo caso, el reintento vuelve a tocar el botón. Sin registro. Sin verificar en X.
10. **El estado `already` ya no se produce.** Sigue contando como final para el historial viejo. Sin registro.
11. **`xms.settings` queda sin uso.** `stopped_cap` sigue en la tabla de textos para estados guardados por versiones anteriores. Sin registro.
12. **El 3 de D-20 vive en el código** (`UNVERIFIED_RUN_MAX`), no en `config.js`. Sin registro.
13. **Comentario de `cancelLabels` en `config.js`** sin mención a Esc. Sin registro.

### 3.3 Pendientes de DECISIONES.md que la implementación toca

No se resolvió ninguno. Se listan porque el comportamiento depende de ellos:
- **P-02** (`ok` solo después de verificar; acción completa tras cancelar). El `ok` después de verificar lo pide el requisito 3d. Repetir la acción completa después de cancelar viene del comportamiento de la 1.0.8 y del prompt de la 1.1.1.
- **P-03** (`unverified` final solo para la cola en curso). Es consecuencia del requisito 3c: sin marca de cuenta cerrada, una cola nueva la vuelve a incluir.
- **P-05** (el cooldown cuenta solo los `ok`). Lo pide el requisito 1.
- **P-06** (interfaz en inglés). Consecuencia: cada cuenta queda `unverified` y la cola se pausa al tercer caso seguido.
- **P-01** (lista al iniciar sesión) y **P-07** (Descartar con dos toques). Sin cambios respecto de la 1.0.8.

## 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js` del worktree.

**DOM simulado (jsdom):** `testreimpl.js`, derivado de `test111.js`, que a su vez viene de `test110.js`. Se corrió con `node testreimpl.js ../XManagmentStudio-1.1.0 CAMBIOS/CAMBIO-1.1.0-reimpl.md`. La salida completa está en `CAMBIOS/PRUEBAS-1.1.0-reimpl.txt`. Su última línea dice: "56 de 56 pasan."

Antes de escribir este informe y de la corrección de D-14, la misma suite dio "54 de 55 pasan". La única falla era "Informe existe", porque el informe todavía no estaba escrito.

| Caso | Qué verifica |
|---|---|
| Handle distinto | sin click, error "Disparador", cola en pausa por error con la cuenta guardada |
| "Te sigue" | `mutual` sin click. La siguiente queda `ok` |
| Acción `ok` | diálogo confirmado y cerrado, sin usar "Seguir" |
| Modos | todos, solo seleccionados y todos menos seleccionados, con la cuenta ya `ok` excluida. Log con el modo |
| Escaneo sin verificar, doble confirmación | modos deshabilitados, sin doble confirmación |
| Cooldown, tres corridas | entre 5 y 10 `ok`, entre 60 y 300 s, estado "Pausado (cooldown)" |
| Cooldown corto, 20 cuentas | se vuelve a sortear y la cola termina con 20 `ok` |
| D-14 | después del cooldown hay una espera base (revisión del código, no de tiempo) |
| Topes | sesión 25 y día 150 no frenan la cola. El panel informa |
| Selección | se conserva entre pausas y se borra al recargar |
| Interrumpida sin verificar | `unverified` con el detalle, sin click y sin sumar. La cola sigue |
| Reanudar | nunca inicia un escaneo |
| Acción normal sin disparador | `unverified` sin reintentos |
| Corte D-20 | 3 seguidas pausan antes de la cuarta, sin clicks en la cuarta, sin cooldown. Reanudar sigue con contador en 0 |
| Contador | u, u, ok, u y u, u, mutual, u no pausan. Una interrumpida `unverified` no suma y una interrumpida `ok` no resetea |
| Diálogo al reanudar sin "Cancelar" | pausa por error, sin clicks ni navegación, detalle en `xms.errors` |
| Diálogo al reanudar con "Cancelar" | acción completa, dos clicks en el disparador, `ok` recién al final |
| Diálogo cancelado y disparador ausente | `unverified`, nunca `ok` |
| Esc | ningún `keydown` de Escape en todas las pruebas. Sin Esc en el código |
| Criterios de cierre | las siete funciones existen y se usan; sin `data-testid` en el flujo de dejar de seguir; sin tope que frene; versión 1.1.0 en los cuatro archivos; este informe con las secciones de `CAMBIO-1.0.8.md` |

**Fixtures.** Ninguna prueba usa fixtures reales: no existe `CAMBIOS/fixtures/`. La SPA simulada sale de un solo ejemplo real, el perfil de @JeroRuvioli, descrito en `CAMBIO-1.1.0.md`.

**Ubicación de las pruebas.** Están en la carpeta temporal de la sesión, no en el repositorio.

**Sin prueba:**
- Los selectores en x.com con otras cuentas.
- Si "Cancelar" cierra el diálogo real.
- Cuánto tarda el botón real en dejar de decir "Siguiendo".
- La duración real de la espera después del cooldown. Solo se revisó que el código la llame.

**Pendiente, a cargo del usuario y en este orden.** Antes, el marcador tiene que salir del worktree, no de GitHub Pages: abrí `index.html` del worktree desde un servidor local, como dice "Probar en local" del README.
1. Cola "todos menos seleccionados" con 3 cuentas seleccionadas. Verificar que se dejó de seguir a las demás, que las seleccionadas siguen y que aparece el cooldown en el log, seguido de una espera base.
2. Cola "solo seleccionados" con 2 cuentas. Verificar el resultado en el perfil de cada una.
3. Ocultar la pestaña durante una acción, reanudar y verificar que el resultado queda registrado solo después de revisar el perfil.
4. Copiar el log de las tres pruebas.

## 5. Selectores sin verificar

| Clave | Selector o texto | Estado y qué falla si cambió |
|---|---|---|
| Disparador | botón en `main` con texto de `followingLabels` y `aria-label` "Dejar de seguir a @cuenta" | Verificado en una cuenta (@JeroRuvioli). Si no aparece, `unverified` sin click. Al tercer caso seguido, la cola se pausa |
| `unfollowAriaPrefixes` | "Dejar de seguir a @" | Verificado en español en una cuenta. Sin prefijo en inglés (P-06) |
| `selectors.dialog` | `[role="dialog"]` | Verificado en una cuenta. Si no aparece, el error va por reintentos |
| `confirmUnfollowLabels` | "Dejar de seguir", "Unfollow" | "Dejar de seguir" verificado en una cuenta. "Unfollow" sin verificar |
| `cancelLabels` | "Cancelar", "Cancel" | "Cancelar" visto, sin probar el click. "Cancel" sin verificar. Si no coincide, pausa por error al reanudar con el diálogo abierto |
| Tercer botón del diálogo | sin texto | Sin uso. Sin verificar |
| `followButton` | `button[data-testid$="-follow"]` | Sin uso. Queda para la 1.3 |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado. "Following" sin verificar |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado. "Follows you" sin verificar |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | `data-testid` y `role` | Sin verificar. Si no coinciden, las advertencias se detectan solo por 429, errores de red y redirecciones |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |

## 6. Pendientes para la próxima versión

- Decidir qué hacer con el worktree: commitearlo, compararlo con la 1.1.1 o descartarlo. El código es el de la 1.1.1 con la versión 1.1.0, más la corrección de D-14, que la 1.1.1 no tiene.
- Agregar a `DECISIONES.md` las respuestas de 3.1, si van a valer en otras versiones.
- Revisar las decisiones de 3.2. En especial la 3.2.4 (D-14), porque cambia el ritmo.
- Guardar este prompt como `CAMBIOS/PROMPT-1.1.0.md`, para que `prompt-assistant` pueda evaluar la lente A.
- `index.html` todavía dice "con pausas largas y topes por sesión y por día" en la descripción. Contradice D-13 y D-15. No se tocó porque el requisito 7 solo pide la versión.
- Resultado de las pruebas reales, con el log copiado.
