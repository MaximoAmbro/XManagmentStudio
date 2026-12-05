# XManagmentStudio: historial de la serie 1.0

Informes originales unificados sin cambios de texto. Los archivos sueltos están en `CAMBIOS/archivo-1.0/`.

## Índice

- [1.0.1](#xmanagmentstudio-101-informe-de-cambios)
- [1.0.2](#xmanagmentstudio-102-informe-de-cambios)
- [1.0.3](#xmanagmentstudio-103-informe-de-cambios)
- [1.0.4](#xmanagmentstudio-104-informe-de-cambios)
- [1.0.5](#xmanagmentstudio-105-informe-de-cambios)
- [1.0.6](#xmanagmentstudio-106-informe-de-cambios)
- [1.0.7](#xmanagmentstudio-107-informe-de-cambios)
- [1.0.8](#xmanagmentstudio-108-informe-de-cambios)

## XManagmentStudio 1.0.1: informe de cambios

Este informe repasa lo que se hizo para cada punto del pedido de la versión 1.0.1. También marca las decisiones que el pedido no definía y lo que falta verificar.

Archivos tocados: `config.js`, `xmanagmentstudio.js`, `index.html`, `README.md`. No hay commit todavía.

### Resumen por punto

| Punto | Estado | Dónde |
|---|---|---|
| 1. Perfil propio por aria-label | Hecho | `findMe()` en `xmanagmentstudio.js` |
| 2. Validación del usuario | Hecho, con alcance acotado (ver decisiones) | `handleFromHref()` |
| 3. Preflight | Hecho | `preflight()` y `refreshPreflight()` |
| 4. Arranque sin "Listo" | Hecho | sección Arranque y `render()` |
| 5. Diagnóstico de selectores | Hecho, sin prueba simulada | `cellDiag()` y `scanList()` |
| 6. Topes y pausas | Sin cambios, como se pidió | `config.js` |
| 7. Versión 1.0.1 | Hecho | `config.js`, panel, `index.html`, README |
| 8. README | Hecho | `README.md` |

### config.js

- `version: '1.0.1'`.
- Nuevo `profileLabels: ['Perfil', 'Profile']`.
- Nuevo `reservedPaths` con las 20 rutas pedidas: home, explore, notifications, messages, search, settings, compose, i, login, logout, signup, tos, privacy, jobs, communities, premium, lists, bookmarks, account, hashtag.
- En `selectors`:
  - se quitó `ownProfileLink` (`a[data-testid="AppTabBar_Profile_Link"]`), que ya no existe en x.com;
  - se agregaron `nav: 'nav'`, `header: 'header'` y `navLink: 'a[href]'`, para que el script no tenga selectores escritos a mano.
- Sin cambios en `limits` (20 por sesión, 100 por día), `timing`, `scan`, `routes` ni `warningTexts`.

### xmanagmentstudio.js

#### 1. Detección del perfil propio

`getMe()` se reemplazó por `findMe()`, que trabaja en dos pasos:

1. Junta los enlaces dentro de `nav` o `header` cuyo `aria-label` coincide con alguno de `profileLabels`. La comparación ignora mayúsculas y espacios en los bordes.
2. Si no encuentra ninguno, junta los enlaces dentro de `nav` cuyo href es un handle válido.

En los dos pasos, los handles se deduplican sin distinguir mayúsculas. Así, los dos enlaces a `/ambrosape` (con y sin aria-label) cuentan como un solo candidato.

- Un candidato: se toma.
- Cero candidatos, o más de uno distinto: devuelve `handle: null` junto con la lista de candidatos.

#### 2. Validación del handle

`handleFromHref()` acepta un href solo si cumple `handlePattern` y la ruta no está en `reservedPaths`. Las dos comparaciones ignoran mayúsculas: `/HOME` también se descarta.

#### 3. Preflight

`preflight()` hace los chequeos en el orden pedido y se detiene en el primero que falla:

| Paso | Condición | Mensaje |
|---|---|---|
| a | host x.com o twitter.com | "Abrí x.com con tu sesión iniciada." |
| b | ruta fuera de `blockedPaths` | "X pidió iniciar sesión o verificar la cuenta. Resolvelo y volvé a ejecutar." |
| c | existe `nav` | "No se encontró la navegación. Recargá x.com con tu sesión iniciada." |
| d | se lee el usuario propio | "No se encontró el enlace a tu perfil. Revisá que estés logueado y que la ventana no sea muy angosta." |
| ok | | "Sesión detectada: @usuario." |

Dónde corre:

- En `startProcess()`, antes de tomar el bloqueo. Cubre escaneo, cola nueva y "Reanudar cola". El handle que detecta se guarda en `run.me` y lo usa `doScan()`.
- En `startQueue()`, antes de armar la cola, para no guardar una cola si la sesión no está lista.
- En `render()`, cada segundo, solo cuando no hay un proceso en marcha. Durante un proceso no corre, porque la navegación va cambiando de página.

Efecto en el panel:

- Hay una línea nueva debajo de "Estado" con el mensaje del preflight: gris si está bien, rojo si falla.
- Si falla, quedan deshabilitados el botón de escaneo, las tres acciones y "Reanudar cola". "Descartar cola" sigue disponible porque no actúa sobre X.
- Si alguien fuerza el click, `startProcess()` lo frena igual y anota en el log "No se puede iniciar: <mensaje>".
- El resultado va al log solo cuando cambia, para no repetirlo cada segundo.
- Como el chequeo se repite, el panel se destraba solo cuando el usuario agranda la ventana o inicia sesión.

#### 4. Arranque

Se quitó la línea incondicional `Listo. Usuario: @...`. Al cargar, el primer `render()` corre el preflight y su resultado es lo primero que aparece en el log.

#### 5. Diagnóstico de selectores

Nueva función `cellDiag(label)`. Va bajando por la cadena de selectores e informa el primero que no encontró nada:

1. `primaryColumn`.
2. `userCell`. Si tampoco aparece `emptyState`, lo aclara. Si aparece, informa que la lista figura vacía.
3. `userCellLink` dentro de las celdas.
4. Si hay enlaces pero ninguno cumple `handlePattern`, también lo dice.

Se llama en dos lugares de `scanList()`:

- cuando se agota el tiempo esperando la lista (no se llama si el corte vino de una advertencia o de un Detener);
- al terminar la lectura, si no se juntó ninguna cuenta.

Solo escribe en el log. El flujo, los reintentos y los errores siguen igual.

#### Otros cambios menores

- El `alert` inicial fuera de x.com ahora usa el mismo texto del paso 3a.
- `handleRe` pasó de la sección de escaneo a la sección nueva de usuario y sesión, porque la usan las dos. `readCells()` no cambió.
- El comentario de cabecera dice 1.0.1.

### index.html

- El texto de versión dice "Versión 1.0.1".
- Nuevo aviso: si ya tenían el marcador de una versión anterior, hay que borrarlo y arrastrar el nuevo.
- La generación del bookmarklet no cambió. La página ya lee `config.js` y `xmanagmentstudio.js` con `fetch` cada vez que carga, así que al publicarse en GitHub Pages arma el marcador con el código nuevo.

### README.md

- Versión 1.0.1.
- https://maximoambro.github.io/XManagmentStudio/ como acceso principal, en "Acceso" y en el paso 1 de "Instalación".
- Nota: cualquier cambio en `config.js` o en el script, incluida una versión nueva, obliga a arrastrar el marcador otra vez.
- Nueva subsección "Cambios en 1.0.1".
- En "Uso", el paso 2 explica la línea del chequeo de sesión.
- En "Configuración", se agregaron `profileLabels` y `reservedPaths`.
- En "Limitaciones conocidas", dos puntos nuevos: la ventana angosta esconde el enlace al perfil, y los `aria-label` dependen del idioma de la interfaz.
- El roadmap no cambió.

### Decisiones que el pedido no definía

1. **Alcance de la validación (punto 2).** Se aplica solo a la detección del usuario propio y no a las celdas del escaneo. Algunas rutas reservadas también son cuentas reales, por ejemplo `@premium`. Si se filtraran en el escaneo, esas cuentas desaparecerían de los non-mutuals, y eso cambiaría la lógica de escaneo, que la restricción pedía no tocar.
2. **Varios candidatos (punto 1).** El panel muestra el mensaje 3d. Además, el log lista los candidatos ("Hay más de un perfil posible: @a, @b. No se eligió ninguno.") para que se vea por qué falló.
3. **Host incorrecto (punto 3a).** Fuera de x.com el panel no se arma: el script corta con un `alert` que lleva el mensaje 3a. Armar el panel y parchear `fetch` en cualquier sitio no tenía sentido. El chequeo 3a también está dentro de `preflight()`, para respetar el orden pedido.
4. **Selectores nuevos en config.** `nav`, `header` y `navLink` se agregaron en `selectors` para cumplir con "nada hardcodeado", aunque el pedido no los listaba entre los cambios de config.
5. **Preflight continuo.** Además de correr antes de cada proceso, se repite en cada render mientras no haya un proceso en marcha. Así el estado de los botones refleja la página actual.

### Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`. `index.html` solo cambió en texto.

**DOM simulado (jsdom):** 16 de 16 pruebas pasan.

| Caso | Resultado |
|---|---|
| Enlace "Perfil" presente (con un segundo enlace sin aria-label) | detecta @ambrosape, escaneo habilitado |
| Log al arrancar | muestra el preflight, no aparece "Listo" |
| aria-label "profile" en minúscula | detecta el usuario |
| Sin enlace de perfil | mensaje 3d, botón de escaneo deshabilitado |
| Sin enlace de perfil, click forzado | no navega ni escanea, log "No se puede iniciar" |
| Solo "home" en la navegación | no se toma como usuario, mensaje 3d |
| "HOME" y "Explore" con mayúsculas | también se descartan |
| Enlace al usuario sin aria-label dentro de nav | detecta por el segundo paso |
| Dos enlaces "Perfil" con handles distintos | no elige, log con los candidatos |
| Dos handles en nav sin aria-label | no elige |
| Sin nav | mensaje 3c |
| Ruta /i/flow/login | mensaje 3b |
| Host example.com | alert 3a, sin panel |
| Encabezado del panel | v1.0.1 |

**Estilo:** se revisó el texto agregado. No tiene guiones largos, signos de exclamación ni palabras de la lista prohibida.

**Sin prueba:** el diagnóstico de selectores del punto 5 no tiene prueba simulada, porque requiere correr el escaneo completo con esperas reales.

**Pendiente:** la prueba en x.com real con tope de 1 acción. La hace y la reporta el usuario.

### Selectores sospechosos sin verificar

No se tocaron. Como `AppTabBar_Profile_Link` ya no existía, los que dependen de `data-testid` quedan en duda.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `profileActions` | `[data-testid="placementTracking"]` | el unfollow espera hasta agotar el tiempo |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | no se detecta que seguís a la cuenta |
| `followButton` | `button[data-testid$="-follow"]` | no se confirma el cambio de estado |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | se agota el tiempo en la confirmación |
| `userCellLink` | `a[role="link"][href]` | el escaneo no lee handles (el punto 5 lo va a mostrar) |
| `userCell` | `[data-testid="UserCell"]` | el escaneo no lee celdas (el punto 5 lo va a mostrar) |
| `followIndicator` | `[data-testid="userFollowIndicator"]` | no se detecta "Te sigue": riesgo de dejar de seguir a un mutual que no apareció en followers |
| `profileUserName` | `[data-testid="UserName"]` | no carga el perfil y no se detecta mutual |
| `emptyState` | `[data-testid="emptyState"]` | una lista vacía termina en timeout |
| `toast`, `sheetDialog`, `errorDetail` | varios `data-testid` | no se detectan advertencias por mensaje, sin error visible. Siguen activas la detección de 429 y la de redirecciones |

`followIndicator` es el más delicado: si falla, el script puede tomar como non-mutual a alguien que sí te sigue.

### Para la próxima versión

- Confirmar en x.com real los selectores de la tabla, empezando por `profileActions`, `unfollowButton` y `followIndicator`.
- Si se suman idiomas (roadmap 2.0), agregar el `aria-label` del perfil de cada idioma en `profileLabels`.

## XManagmentStudio 1.0.2: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.2 frente al pedido.

El archivo está en la carpeta del proyecto pero fuera del repositorio: figura en `.git/info/exclude`, que es local y no se sube. Por eso no entra en ningún commit ni en lo que publica GitHub Pages.

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Lectura de following | Hecho | `xmanagmentstudio.js`: `readCells`, `avatarHandle`, `countHandles`, `cellContainer`, `cellName`, `findExactText`, `scanList`, `doScan` |
| 1a. Handle desde alt, con el href como respaldo | Hecho | `avatarHandle` |
| 1b. Contenedor de un solo handle | Hecho (ver decisión 1) | `cellContainer`, `countHandles` |
| 1c. Nombre desde el enlace | Hecho | `cellName` |
| 1d. Marca "Te sigue" exacta | Hecho (ver decisión 2) | `findExactText`, `isFollowsYouText` |
| 2. Verificación de cordura | Hecho | `doScan`, `readFollowingCount`, `parseCount`, `verifyReason` |
| 2a. Al menos una marca | Hecho | `doScan` (`VERIFY_MSG.noMarks`) |
| 2b. Leídas contra el contador | Hecho | `doScan`, `readFollowingCount`, `parseCount` |
| Acciones bloqueadas sin verificación | Hecho | `render`, `startQueue`, `resumeQueue` |
| 3. Non-mutuals sin marca, con `verified` | Hecho (ver decisión 4) | `doScan` |
| 4. Chequeo en el perfil antes de dejar de seguir | Hecho | `unfollowOne` |
| 5. `primaryColumn` reemplazado por `main` | Hecho | `profileButtons`, `readCells`, `scanList`, `unfollowOne` |
| 6. `cellDiag` reescrito | Hecho | `cellDiag` |
| 7. Reemplazo de una instancia vieja | Hecho | arranque del script, `timers`, `acquireLock`, `releaseLock` |
| 8. Preflight sin cambios | Hecho | `preflight`, `findMe` (sin tocar) |
| 9. Versión 1.0.2 | Hecho | `config.js`, cabecera del panel (`C.version`), `index.html`, `README.md` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.2'`.
- En `selectors`:
  - se agregaron `main`, `avatarImg` y `followingCountLink` con los valores pedidos;
  - se quitaron `primaryColumn`, `userCell`, `userCellLink`, `followIndicator`, `emptyState` y `profileUserName`.
- Nueva lista `followsYouLabels: ['Te sigue', 'Follows you']`.
- Sin cambios en `limits`, `timing`, `handlePattern`, `reservedPaths`, `blockedPaths`, `warningTexts`, `storage`, `scan` ni `routes`.

**xmanagmentstudio.js**
- Lectura de following por avatares, con los helpers de la tabla anterior.
- Lectura del contador del perfil y verificación de cordura.
- Campo `verified` y su motivo en el escaneo guardado.
- Acciones y "Reanudar cola" bloqueadas si el escaneo no está verificado.
- Chequeo de "@handle" y de "Te sigue" en `unfollowOne`.
- `cellDiag` nuevo.
- Reemplazo de una instancia de otra versión, con los intervalos expuestos en `window.__XMS__.timers`.
- El botón de escaneo ahora dice "Escanear following".
- Hay una línea nueva en el panel con el estado de la verificación.

**index.html**
- Versión 1.0.2.
- La descripción y el paso de uso ya no mencionan followers y dicen que las acciones necesitan un escaneo verificado.
- El bookmarklet se arma igual que en 1.0.1: la página lee `config.js` y `xmanagmentstudio.js` al cargar.

**README.md**
- Versión 1.0.2.
- Nueva sección "Cambios en 1.0.2". La de 1.0.1 se mantiene debajo.
- Nota de volver a arrastrar el marcador y de recargar la pestaña si quedó abierto un panel de la 1.0.1.
- Aclaración de que el escaneo ya no lee followers.
- "Uso", "Configuración" y "Limitaciones conocidas" actualizados. El roadmap no cambió.

**CAMBIO-1.0.2.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **Qué cuenta como "handle" al buscar el contenedor (1b).** Se cuentan solo los handles de los avatares, no los de cualquier enlace.
   Motivo: si una bio menciona a otra cuenta, X la muestra como un enlace a `/otra`. Si esos enlaces contaran, el contenedor se cortaría antes de llegar a la marca "Te sigue", y un mutual quedaría como non-mutual.
2. **Cómo se busca el texto exacto (1d y 4).** Se recorren los nodos de texto. Cuando uno, sin espacios en los bordes, es una etiqueta, se confirma que el texto entero de su elemento también lo sea.
   Motivo: calcular `textContent` de cada elemento de `main` en un perfil con timeline es lento. Límite: si X partiera "Te sigue" en dos nodos de texto, no se detectaría.
3. **La cuenta propia se excluye de lo leído.**
   Motivo: si el avatar propio aparece dentro de `main`, sumaría una cuenta que no figura en el contador "Siguiendo".
4. **Formato del escaneo guardado (3).** Al formato actual se le agregaron cuatro campos:
   - `verified`;
   - `verifyReason`, para mostrar el motivo en el panel;
   - `mutualsCount`;
   - `profileFollowingCount`.

   Además, `followersCount` queda en `null` porque ya no se lee. Motivo: el panel necesita el motivo y los conteos sin volver a escanear.
5. **Escaneos guardados por versiones anteriores.** Como no tienen `verified`, cuentan como no verificados, con el motivo "El escaneo guardado es de una versión anterior y no está verificado. Escaneá de nuevo." Una cola pendiente de la 1.0.1 no se puede reanudar hasta escanear de nuevo.
   Motivo: ese escaneo usaba selectores que ya no existen.
6. **Contador ilegible.** Si no se encuentra el enlace a `/usuario/following` en el perfil, o si no tiene dígitos, el escaneo queda no verificado con el motivo "No se pudo leer el contador de Siguiendo de tu perfil. Revisá antes de actuar." Ese error no se reintenta ni corta el escaneo.
   Motivo: el pedido no definía el caso, y sin contador no se cumple la condición 2b.
7. **Varios motivos a la vez.** Si fallan 2a y 2b, se muestran los dos juntos, en ese orden.
8. **De qué enlace sale el contador.** `followingCountLink` (`a[href$="/following"]`) se busca dentro de `main` y se toma solo el que apunta a `route('following', me)`.
   Motivo: el selector también puede coincidir con enlaces a `/otra/following`.
9. **Reemplazo de instancia (7).** Antes de quitar el panel viejo, se llama a su `stop()` si existe. Así, un proceso en curso se corta y libera el bloqueo.
   - `window.__XMS__` ahora expone `stop` y `timers` (`render` y `heartbeat`).
   - Si la instancia vieja no tiene `timers` (1.0.1), el log avisa que hay que recargar la pestaña si estaba corriendo un proceso.
10. **`routes.followers` se mantiene** aunque no se usa.
    Motivo: el pedido no lo listaba entre los cambios de config.
11. **Al releer una cuenta durante el desplazamiento**, se conserva la marca "Te sigue" si apareció alguna vez. También se completa el nombre si la primera lectura no lo tenía.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.2: 21 de 21 pasan.**

Se usó la celda de referencia del diagnóstico con tres cuentas: `BauzismoRC` con marca, `cuentaDos` y `cuenta_tres` sin marca. Para que la prueba no tarde, las esperas se acortaron en memoria. `config.js` no se modificó.

| Caso | Resultado |
|---|---|
| Tres cuentas, contador "3 Siguiendo" | 3 leídas, 1 mutual, 2 non-mutuals, verificado, acciones habilitadas |
| Nombre | sale del enlace ("Cuenta Dos", "Cuenta Tres") |
| Sin ninguna marca | no verificado con el motivo 2a, las tres acciones deshabilitadas, motivo visible en el panel |
| Contador "5 Siguiendo" con 3 leídas | no verificado con el motivo 2b exacto, visible en el panel |
| "1.234 Siguiendo" | se interpreta como 1234 |
| Perfil con "@cuentaDos" y "Te sigue" | historial `mutual`, cero clicks en el botón de dejar de seguir, contador diario sin cambios |
| Escaneo guardado sin `verified` | acciones deshabilitadas |
| `window.__XMS__` con otra versión | se quita el host viejo, se detiene su intervalo, se llama a su `stop`, queda un solo panel con la 1.0.2 |
| Mismo script ejecutado dos veces | no se duplica el panel |
| Búsqueda de `primaryColumn` y `UserCell` en el código | sin referencias |

**Pruebas de preflight de 1.0.1, vueltas a correr:** 15 de 16 pasan. La que falla esperaba `v1.0.1` en el encabezado, y ahora el encabezado dice `v1.0.2`.

**Sin prueba:**
- El desplazamiento real con listas virtualizadas, porque jsdom no hace layout.
- La navegación real entre `/usuario/following` y `/usuario` dentro de la SPA de X.
- Los botones de dejar de seguir y la confirmación sobre el DOM actual de X (`profileActions`, `unfollowButton`, `confirmUnfollow`).
- El diagnóstico de `cellDiag` cuando falta `main` o no hay avatares.
- El reemplazo de una instancia que esté a mitad de un proceso.

**Pendiente, a cargo del usuario y en este orden:**
1. Escaneo solo. Comparar el contador del panel con el perfil y revisar a mano tres mutuals y tres non-mutuals.
2. Recién después, tope de 1 acción.

### 5. Selectores sin verificar

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `main` | `main` | Verificado por el diagnóstico en la página de following. En el perfil no se verificó. Si falta, no se lee la lista, ni el contador, ni el perfil antes de actuar |
| `avatarImg` | `img[src*="profile_images"]` | Verificado en la lista. Si `main` incluye una columna lateral con sugerencias, esos avatares se suman a lo leído y el contador no coincide: el escaneo queda no verificado |
| `followingCountLink` | `a[href$="/following"]` | Sin verificar dentro de `main` en el perfil. Si no aparece, el escaneo queda no verificado por contador ilegible |
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. El unfollow falla por timeout y queda registrado |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. El perfil no termina de cargar y el unfollow falla por timeout |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. No se confirma el cambio de estado y la acción falla por timeout |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Timeout en la confirmación |
| `toast`, `sheetDialog`, `errorDetail` | varios `data-testid` | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible. Siguen la detección de 429 y la de redirecciones |
| `alert` | `[role="alert"]` | Sin verificar. Mismo efecto que la fila anterior |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 con el enlace "Perfil". Sin cambios |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado en la lista. En el perfil no se verificó. Si en el perfil la marca falta o cambia, un mutual que pasó como non-mutual no se frena en el chequeo previo |

### 6. Pendientes para la próxima versión

- Resultado de la prueba real en dos pasos: escaneo solo, después tope de 1 acción.
- Confirmar en x.com real los selectores de botones y de confirmación (`profileActions`, `unfollowButton`, `followButton`, `confirmUnfollow`). La 1.0.2 no los cambia.
- Confirmar si `main` en `/usuario/following` incluye la columna lateral. Si la incluye, el contador nunca va a coincidir y el escaneo nunca va a quedar verificado.
- Confirmar que el perfil muestra "@handle" como un texto aislado y "Te sigue" dentro de `main`.

## XManagmentStudio 1.0.3: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.3 frente al pedido.

El archivo está en `CAMBIOS/`, junto a los informes anteriores, y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Fin del escaneo con intentos extra | Hecho | `xmanagmentstudio.js`: `scanPass` |
| 2. Segunda pasada y fusión por handle | Hecho | `scanList`, `scanPass`, `mergeAccounts` |
| 3. Verificación después de las pasadas | Hecho | `doScan` (motivos 2a y 2b sin cambios) |
| 4. Progreso "Leídas X de Y" | Hecho | `doScan` (contador primero), `scanPass` (`progress`), `render` |
| 5. Log persistente | Hecho | `loadLog`, `logMsg`, `renderLog`, `buildUI`, CSS de `pre` y `.p` |
| 6. Botón "Copiar log" | Hecho | `copyLog`, `buildUI` |
| 7. Registro de rondas e intentos | Hecho | `scanPass`, `scanList` |
| 8. Versión 1.0.3 | Hecho | `config.js`, cabecera del panel (`C.version`), `index.html`, `README.md` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.3'`.
- En `scan` se agregaron `endRetries: 4`, `endWaitRange: { min: 5000, max: 10000 }` y `secondPass: true`.
- En `storage` se agregó `log: 'xms.log'`.
- Nuevo `logMax: 200`.
- Sin cambios en `limits`, `timing`, `handlePattern`, `reservedPaths`, `blockedPaths`, `warningTexts`, `selectors`, `followsYouLabels` ni `routes`.

**xmanagmentstudio.js**
- `doScan` lee el contador "Siguiendo" antes de escanear y pasa el total a `scanList`.
- `scanList` hace la primera pasada y, si `secondPass` está activo, la segunda. Registra cuántas cuentas y marcas sumó la segunda.
- Nueva `scanPass`: recorre la lista desde el inicio, lleva su propio conteo de rondas sin cuentas nuevas, hace los intentos extra al final y registra rondas, intentos y motivo de fin.
- Nueva `mergeAccounts`: fusiona por handle. La marca queda si apareció en cualquier lectura y el nombre se completa si alguna lectura lo tiene.
- `logMsg` guarda cada línea en `xms.log`, con un máximo de `logMax`. El panel muestra el log guardado al cargar, con más alto y scroll interno.
- Nuevo botón "Copiar log" con su mensaje de resultado.
- `run` tiene dos campos nuevos, `scanTotal` y `scanPass`, que se limpian al terminar cada proceso.

**index.html**
- Versión 1.0.3. El bookmarklet se arma igual que antes: la página lee `config.js` y `xmanagmentstudio.js` al cargar.

**README.md**
- Versión 1.0.3.
- Nueva sección "Cambios en 1.0.3", con la nota de arrastrar el marcador otra vez. Las secciones de 1.0.2 y 1.0.1 se mantienen.
- El paso 3 de "Uso" describe el contador previo, las dos pasadas y el progreso.
- `xms.log` se agregó a la tabla de persistencia.
- En limitaciones, se sumó la duración extra del escaneo y el uso de "Copiar log" ante una falla.

**CAMBIOS/CAMBIO-1.0.3.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **Cada pasada cuenta sus propias rondas sin cuentas nuevas.** Una ronda de la segunda pasada es "sin cuentas nuevas" si no aparecen cuentas que esa misma pasada no había visto.
   Motivo: si se contara contra todo lo ya leído, la segunda pasada tendría todas sus rondas sin cuentas nuevas y cortaría antes de llegar al final.
2. **Intentos extra en las dos pasadas.** Cada pasada tiene hasta `endRetries` intentos al llegar al final. La comparación con el contador usa el total fusionado, no lo que leyó esa pasada.
   Motivo: si la primera pasada ya completó el contador, la segunda no espera de más.
3. **Un intento extra con cuentas nuevas reanuda el recorrido normal.** El contador de rondas sin cuentas nuevas vuelve a cero, pero los intentos usados no se recuperan.
   Motivo: si al final cargaron más cuentas, puede haber más lista abajo.
4. **El fin por rondas sin llegar al final no lleva intentos extra.** El corte de 1.0.2 se mantiene: rondas sin cuentas nuevas sin llegar al final, igual a `maxStallRounds * 3`. Ahora queda registrado como motivo.
   Motivo: el pedido limita los intentos extra al caso "la página está al final".
5. **Sin contador no hay intentos extra.** Si el contador no se pudo leer, la pasada termina al llegar al final y el progreso muestra "Leídas X de ?". El escaneo queda no verificado con el motivo de contador ilegible de 1.0.2.
6. **La cuenta propia se excluye durante la lectura**, no solo al final.
   Motivo: si su avatar aparece en `main`, sumaría al progreso y a la comparación con el contador.
7. **Formato de las líneas del log.** Cada línea lleva "DD/MM HH:MM:SS".
   Motivo: el log ahora persiste entre días y sesiones, y sin la fecha no se puede saber a qué escaneo pertenece cada línea.
8. **El panel muestra todas las líneas guardadas**, hasta `logMax`, en un bloque de entre 120 píxeles y el 35 % del alto de la ventana, con scroll interno. El panel completo pasó a tener scroll vertical en vez de recortar contenido.
   Motivo: con un log más alto, en pantallas bajas el panel podía cortar los botones.
9. **El log se relee de `localStorage` antes de cada escritura.**
   Motivo: si hay otra pestaña con el panel abierto, no se pisan sus líneas.
10. **`logMsg` escribe en `localStorage` sin pasar por `save`.**
    Motivo: `save` llama a `logMsg` cuando falla, y eso entraría en bucle.
11. **Mensajes de "Copiar log".** Aparecen al lado del botón y no se escriben en el log, así no cambian lo que se acaba de copiar.
12. **"Copiar log" sin `navigator.clipboard`.** Si la API no existe, se toma como falla: selecciona el texto del log y muestra el mensaje del pedido.
13. **Durante la lectura del contador**, la línea de escaneo dice "Leyendo el contador de Siguiendo."

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.3: 25 de 25 pasan.**

Se usó la celda de referencia del diagnóstico. Para que la prueba no tarde, las esperas se acortaron en memoria. `config.js` no se modificó.

| Caso | Resultado |
|---|---|
| Tres cuentas, una con marca, contador 3 | 3 leídas, 1 mutual, 2 non-mutuals, verificado, nombre del enlace |
| Dos cuentas que aparecen recién al volver al final, contador 5 | el log muestra rondas "sin cuentas nuevas: leídas 3 de 5". El intento extra 1 lee 2 cuentas nuevas. Termina con 5, verificado, motivo "la cantidad coincide con el contador" |
| Marca "Te sigue" que aparece solo en la segunda pasada | la cuenta queda como mutual. El log dice "Segunda pasada: 0 cuentas y 1 marcas" |
| `secondPass: false` | una sola pasada, la marca tardía no se lee |
| Tres cuentas con contador 5 | no verificado con "Se leyeron 3 cuentas y tu perfil dice 5 siguiendo. Revisá antes de actuar.", 4 de 4 intentos en cada pasada, motivo de fin registrado, motivo visible en el panel |
| Progreso durante el escaneo | la línea muestra "Leídas X de 5" |
| "1.234 Siguiendo" | 1234 |
| `xms.log` con 250 líneas previas | queda en 200 y se conservan las últimas. El panel muestra las 200 al cargar, con la más reciente abajo |
| "Copiar log" | `writeText` recibe exactamente el contenido de `xms.log` y aparece "Log copiado." |
| "Copiar log" con `writeText` rechazado | aparece "No se pudo copiar. Seleccioná el texto del log y apretá Ctrl+C." |
| Perfil con "Te sigue" antes de actuar | historial `mutual`, cero clicks |
| `window.__XMS__` de la 1.0.2 | se reemplaza por la 1.0.3 con un solo panel |
| Búsqueda de `primaryColumn` y `UserCell` | sin referencias |

**Pruebas de preflight de 1.0.1, vueltas a correr:** 15 de 16 pasan. La que falla esperaba `v1.0.1` en el encabezado.

**Sin prueba:**
- El desplazamiento real y la carga diferida de X. jsdom no hace layout: la prueba simula "al final" con una altura fija y agrega cuentas cuando el script vuelve al final.
- La duración real de las esperas de `endWaitRange` y si alcanzan para que X cargue el final de una lista de 831 cuentas.
- La selección del texto del log cuando falla la copia, dentro del Shadow DOM de un navegador real. jsdom solo confirma el mensaje.
- Cómo se ve el panel con el log más alto en pantallas bajas.

**Pendiente, a cargo del usuario y en este orden:**
1. Escaneo solo. Comparar el contador del panel con el perfil, copiar el log con el botón y revisar a mano tres mutuals y tres non-mutuals.
2. Recién después, tope de 1 acción.

### 5. Selectores sin verificar

En la 1.0.3 no cambió ningún selector. Este es el estado según los diagnósticos reales.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `main` | `main` | Verificado en la lista de following. Si falta, no se lee la lista, ni el contador, ni el perfil antes de actuar |
| `avatarImg` | `img[src*="profile_images"]` | Verificado en la lista: coincide con `img[alt^="@"]`. Si `main` incluye una columna lateral con sugerencias, esos avatares se suman y el contador no coincide |
| `followingCountLink` | `a[href$="/following"]` | El diagnóstico confirma el enlace "831 Siguiendo". Que esté dentro de `main` se infiere del escaneo de 1.0.2, que llegó a comparar 621 contra 831. Si no aparece, el escaneo queda no verificado por contador ilegible y no hay intentos extra |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado en la lista y en el perfil. "Follows you" sin verificar |
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. El unfollow falla por timeout y queda registrado |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. El perfil no termina de cargar y el unfollow falla por timeout |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. No se confirma el cambio de estado y la acción falla por timeout |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Timeout en la confirmación |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible. Siguen la detección de 429 y la de redirecciones |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 con el enlace "Perfil" |

### 6. Pendientes para la próxima versión

- Resultado de la prueba real en dos pasos, con el log copiado del primer paso.
- Con ese log, confirmar si los intentos extra alcanzan para llegar a 831 o si el corte viene de otra causa (por ejemplo, el corte por rondas sin llegar al final).
- Confirmar en x.com real los selectores de botones y de confirmación. La 1.0.3 no los cambia.

## XManagmentStudio 1.0.4: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.4 frente al pedido.

El archivo está en `CAMBIOS/` y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Fin de la pasada | Hecho | `xmanagmentstudio.js`: `scanPass` |
| 2. Verificación con igualdad exacta | Hecho | `doScan` |
| 3. Errores de red durante la lectura | Hecho | `flagNet`, `clearNetFlag`, `takeScanNetError`, `detectWarning`, `scanPass`, `doScan` |
| 4. Filtro de filas por botón "Siguiendo" | Hecho (ver decisiones 4 y 5) | `hasFollowingButton`, `readCells`, `scanPass` |
| 5. Diagnóstico de estabilidad | Hecho | `scanPass`, `scanList`, `onlyIn` |
| 6. Contador antes y después | Hecho | `doScan`, `tryFollowingCount` |
| 7. Marcas "Te sigue" sin cambios | Hecho | `mergeAccounts` (sin tocar) |
| 8. Versión 1.0.4 | Hecho | `config.js`, cabecera del panel (`C.version`), `index.html`, `README.md` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.4'`.
- En `scan` se agregaron `networkRetries: 3` y `networkWaitRange: { min: 3000, max: 8000 }`.
- Nueva lista `followingLabels: ['Siguiendo', 'Following']` (ver decisión 4).
- Sin cambios en `limits`, `timing`, `selectors`, `followsYouLabels`, `routes`, `warningTexts`, `blockedPaths`, `reservedPaths` ni `storage`.

**xmanagmentstudio.js**
- **Red:** `net` guarda el tipo de cada error (`network` o `429`). Durante un escaneo, `detectWarning` ya no toma un error de red como advertencia, y `scanPass` lo consume y reintenta. En las acciones no cambió nada.
- **Filas:** nueva `hasFollowingButton`. `readCells` descarta los avatares que no la cumplen y los junta en un mapa de ignorados.
- **Pasadas:** `scanPass` tiene un fin nuevo, reintentos de red y log de cuentas por pasada, de ignorados y de exceso. Devuelve las cuentas de la pasada y si quedó incompleta.
- **Fusión:** `scanList` registra las cuentas que aparecieron solo en una de las dos pasadas, y no hace la segunda si la primera quedó incompleta.
- **Escaneo completo:** `doScan` relee el contador al terminar y compara con el del inicio. Suma los motivos de error de red y de contador cambiado, y guarda `profileFollowingCountEnd` en el escaneo.

**index.html**
- Versión 1.0.4. El bookmarklet se arma igual que antes.

**README.md**
- Versión 1.0.4.
- Nueva sección "Cambios en 1.0.4", con la nota del marcador y el aviso sobre escaneos hechos con la 1.0.2. Las secciones anteriores se mantienen.
- El paso 3 de "Uso" agrega la relectura del contador.
- `followingLabels` se agregó en "Configuración".
- Dos limitaciones nuevas: el idioma del botón y pasar el mouse sobre los botones de la lista.

**CAMBIOS/CAMBIO-1.0.4.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **Qué cuentas se comparan con el contador para terminar una pasada.** Se usan las cuentas leídas en esa pasada, no el total fusionado. Lo mismo vale para decidir si hacen falta intentos extra.
   Motivo: en la segunda pasada, el total fusionado ya llega al contador desde el principio, y la pasada terminaría en la primera ronda sin releer la lista.
2. **Los intentos extra ya no dependen de que falten cuentas.** Si se llega al final con menos cuentas que el contador, se hacen hasta `endRetries`. Si se llega con igual o más, la pasada termina antes por la condición a, apenas una ronda no agrega cuentas.
   Se mantienen dos cortes de 1.0.3:
   - por rondas sin cuentas nuevas sin llegar al final;
   - por `maxRounds`.
3. **Cuándo se agotan los reintentos de red.** Se cuentan errores seguidos. Después de una lectura sin error, el conteo vuelve a cero. La pasada queda incompleta cuando, con los `networkRetries` reintentos ya usados, aparece otro error.
   Motivo: un escaneo largo puede tener errores sueltos y separados. Contarlos todos juntos cortaría escaneos que se recuperaron solos.
4. **Las etiquetas del botón están en `config.js`, en una lista nueva `followingLabels`.** El pedido no la incluía en las salidas.
   Motivo: el texto depende del idioma, y desde 1.0.1 los textos que dependen del idioma están en config, no en el script. La clave no figura entre las que el pedido prohíbe cambiar.
5. **Hasta dónde se busca el botón.** Se sube desde el avatar hasta ocho ancestros, pero sin pasar el contenedor de la cuenta, que es el mismo de 1.0.2 (el ancestro más alto con un solo handle).
   Motivo: el octavo ancestro puede ser el contenedor de toda la lista. En ese caso, cualquier avatar encontraría el botón de otra fila.
6. **Qué cuenta como "botón o enlace".** Elementos `button`, `a` o con `role="button"`.
   Motivo: el diagnóstico habla de un botón, pero no dice si es un `button` o un elemento con `role="button"`.
7. **Ignorados por pasada.** Se cuentan los handles distintos que fueron descartados y que esa pasada nunca leyó como válidos.
   Motivo: si el botón tarda en renderizarse, un avatar puede descartarse en una ronda y aceptarse en la siguiente.
8. **Un 429 reemplaza a un error de red pendiente**, para que siempre frene. Los 429 durante el escaneo siguen frenándolo como advertencia.
   Motivo: el pedido habla de errores de red, no de límites.
9. **Error de red durante una espera al final.** Si llega mientras se espera un intento extra, la ronda siguiente lo toma como reintento de red y no lee en ese momento.
10. **Pasada 1 incompleta.** Si se agotan los reintentos en la primera pasada, la segunda no se hace. El escaneo igual relee el contador y se guarda como no verificado.
11. **Contador final ilegible.** Si el contador final no se puede leer, el escaneo queda no verificado con el motivo de contador ilegible que ya existía. No se agregó un texto nuevo.
12. **Varios motivos a la vez.** Se muestran todos, en este orden: sin marcas, error de red, contador ilegible o 2b, contador cambiado. El motivo 2b compara con el contador del inicio, que es el mismo que usa el progreso.
13. **Línea de exceso.** Se registra por pasada, con las cuentas de esa pasada, igual que la condición de fin.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.4: 21 de 21 pasan.**

Se usó la celda de referencia del diagnóstico con un botón "Siguiendo" en cada fila. Para que la prueba no tarde, las esperas se acortaron en memoria. El error de red se simula con un `fetch` que falla contra `/i/api/1.1/account/viewer.json`.

| Caso | Resultado |
|---|---|
| Tres cuentas, contador 3 | verificado. Las dos pasadas terminan por "la cantidad llegó al contador", sin intentos extra. La fusión registra 0 diferencias |
| Cuatro cuentas, contador 3 | termina después de una sola ronda sin cuentas nuevas, sin intentos extra. El log dice "Pasada 1: leídas 4, contador 3, exceso 1.". Queda no verificado con "Se leyeron 4 cuentas y tu perfil dice 3 siguiendo. Revisá antes de actuar." |
| Un error de red al empezar | se registra "Reintento de red 1 de 3", el escaneo sigue, hace la segunda pasada y queda verificado |
| Errores de red continuos | se registran los reintentos 1 a 3 y "La pasada queda incompleta.". Queda no verificado con "Error de red repetido al leer la lista." y el estado no pasa a advertencia |
| Una cuarta fila con botón "Seguir" | no se cuenta. Quedan 3 cuentas, verificado, y el log registra 1 avatar ignorado en cada pasada |
| Contador que pasa de 3 a 4 durante el escaneo | no verificado con "El contador de Siguiendo cambió durante el escaneo. Volvé a escanear.". El log registra el inicio y el final |
| Marca "Te sigue" que aparece solo en la segunda pasada | la cuenta queda como mutual |
| Una cuenta que desaparece y otra que aparece en la segunda pasada | el log registra "1 cuentas solo en la primera pasada (@cuenta_tres)" y "1 cuentas solo en la segunda pasada (@nuevaDos)" |
| Error de red durante una acción de dejar de seguir | sigue frenando el proceso como advertencia |
| Búsqueda de `primaryColumn` y `UserCell` | sin referencias |

**Regresión.**
- Pruebas de 1.0.3, con el botón agregado a las celdas: 22 de 25 pasan, entre ellas cuentas tardías, segunda pasada, `secondPass: false`, log persistente, "Copiar log" y verificación en el perfil.
  - Dos fallas esperan textos del log de 1.0.3 que cambiaron: la línea de fin de pasada y la línea de la segunda pasada.
  - La tercera espera la versión 1.0.3.
- Pruebas de preflight de 1.0.1: 15 de 16 pasan. La que falla espera `v1.0.1` en el encabezado.

**Sin prueba:**
- El desplazamiento real y la carga diferida de X. jsdom no hace layout.
- El texto real del botón de cada fila en x.com, y si es un `button` o un elemento con `role="button"`.
- Qué pasa con el texto del botón cuando el mouse está encima durante el escaneo.
- Si los errores de `viewer.json` que vio el usuario son fallas de `fetch`, de `XMLHttpRequest` o abortos. Los abortos de `fetch` (`AbortError`) no se marcan desde 1.0.

**Pendiente, a cargo del usuario y en este orden:**
1. Escaneo solo. Copiar el log con el botón y comparar el contador del panel con el perfil.
2. Recién después, tope de 1 acción.

### 5. Selectores sin verificar

No cambió ningún selector. Lo nuevo de 1.0.4 es la búsqueda del botón de la fila.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| (filtro de filas) | `button, a, [role="button"]` con texto de `followingLabels` | El diagnóstico confirma un botón "Siguiendo" en las 15 filas visibles, pero no el tipo de elemento. Si no coincide, todos los avatares se ignoran: el escaneo lee 0 cuentas y el log muestra cuántos se ignoraron |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado en la lista. "Following" sin verificar |
| `main` | `main` | Verificado en la lista de following |
| `avatarImg` | `img[src*="profile_images"]` | Verificado: coincide con `img[alt^="@"]` y no hay avatares sugeridos en el DOM actual |
| `followingCountLink` | `a[href$="/following"]` | Verificado con el texto "831 Siguiendo" y "832 Siguiendo". Si falta al final, el escaneo queda no verificado por contador ilegible |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado en la lista y en el perfil. "Follows you" sin verificar |
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. El unfollow falla por timeout y queda registrado |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. El perfil no termina de cargar y el unfollow falla por timeout |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. No se confirma el cambio de estado |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Timeout en la confirmación |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 |

### 6. Pendientes para la próxima versión

- Resultado de la prueba real en dos pasos, con el log copiado del primer paso.
- Con ese log, revisar las líneas de exceso, los avatares ignorados y las cuentas que aparecieron solo en una pasada.
- Confirmar en x.com real los selectores de botones y de confirmación. La 1.0.4 no los cambia.

## XManagmentStudio 1.0.5: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.5 frente al pedido.

El archivo está en `CAMBIOS/` y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Contador final | Hecho (ver decisión 1) | `xmanagmentstudio.js`: `readFollowingCount`, `tryFollowingCount`, `doScan` |
| 2. Sin segunda pasada | Hecho | `scanList`. Se quitaron `onlyIn`, `countMarks`, `run.scanPass` y `scan.secondPass` |
| 3. Marcas "Te sigue" en la única pasada | Hecho | `readCells`, `mergeAccounts` (sin cambios de lógica) |
| 4. Sin pausas largas en el escaneo | Hecho, sin cambios necesarios | `scanPass` usa `readDelay`. Las pausas largas siguen solo en `processQueue` |
| 5. Verificación | Hecho | `doScan` |
| 6. Versión 1.0.5 | Hecho | `config.js`, cabecera del panel (`C.version`), `index.html`, `README.md` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.5'`.
- Se quitó `scan.secondPass`.
- Sin cambios en `limits`, `timing`, `selectors`, `followingLabels`, `followsYouLabels`, `routes`, `warningTexts`, `blockedPaths`, `reservedPaths`, `storage` ni en el resto de `scan`.

**xmanagmentstudio.js**
- **`readFollowingCount`:** sigue navegando al perfil propio. Ahora espera un enlace a `/usuario/following` cuyo texto tenga un número. Antes tomaba el primero con ese href, aunque no tuviera número.
- **`scanList`:** hace una sola pasada. Se quitaron la segunda pasada, la fusión entre pasadas y sus líneas de log ("Segunda pasada", "Fusión", "solo en la primera" y "solo en la segunda").
- **`scanPass`:** no cambia su lógica de fin, reintentos de red, intentos extra, exceso ni avatares ignorados. Solo dejó de informar el número de pasada al panel.
- **Panel:** la línea de progreso muestra "Leídas X de Y.", sin "(pasada N)".
- Comentarios actualizados para una sola pasada.

**index.html**
- Versión 1.0.5. El bookmarklet se arma igual que antes.

**README.md**
- Versión 1.0.5.
- Nueva sección "Cambios en 1.0.5", con la nota de arrastrar el marcador otra vez. Las secciones anteriores se mantienen sin cambios.
- En "Uso", el paso 3 ya no dice que la lista se recorre dos veces.
- En "Limitaciones", se quitaron las menciones a "por pasada" y "cada pasada". Se agregó qué pasa si una marca "Te sigue" tarda en aparecer.

**CAMBIOS/CAMBIO-1.0.5.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **Por qué fallaba el contador final y cómo se corrigió.** La función de 1.0.4 ya navegaba al perfil. El problema era que daba por bueno el primer enlace a `/usuario/following` dentro de `main` apenas la URL pasaba a ser la del perfil.
   Al venir de la lista de following, X todavía muestra esa página un momento, con la pestaña "Siguiendo". La pestaña tiene el mismo href y no tiene número, así que la lectura devolvía "?".
   Al inicio no pasaba porque el escaneo arranca desde otra página. Ahora la función espera hasta que el enlace tenga un número o se agote `navTimeout`. La misma función se usa al inicio y al final.
   Esta explicación sale del código y de la simulación, no de una prueba en x.com. La simulación reproduce el "Contador al final: ?" del diagnóstico con el código de 1.0.4.
2. **Marcas en la única pasada (3).** Mientras una fila está a la vista, se lee en cada ronda. Si la marca aparece en una ronda posterior mientras la fila sigue visible, la cuenta queda como mutual. Si la fila sale de la pantalla antes de que aparezca la marca, queda como non-mutual.
   Así funcionaba ya dentro de cada pasada desde 1.0.2. Se agregó como limitación en el README.
3. **El log mantiene el prefijo "Pasada 1"** en las líneas de rondas, intentos extra, fin, exceso e ignorados.
   Motivo: así se pueden comparar con los logs de 1.0.3 y 1.0.4, y la línea de exceso conserva el formato del pedido de 1.0.4.
4. **Comparación del contador final con la lectura de las cuentas (1).** Las cuentas se comparan con el contador del inicio (motivo 2b), y el contador final con el del inicio (motivo de contador cambiado).
   Si el contador final no coincide con las cuentas pero el inicial sí, el motivo es el de contador cambiado. No se agregó un texto nuevo.
5. **Escaneos guardados por 1.0.4.** Siguen como estaban. Si se guardaron sin verificar por el contador final, hay que volver a escanear.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.5: 12 de 12 pasan.**

La simulación imita la navegación de X como SPA: al cambiar de ruta, la página anterior queda a la vista 40 ms antes de que se dibuje la nueva. La lista de following tiene la pestaña "Siguiendo" sin número, y el perfil tiene el enlace con el número.

| Caso | Resultado |
|---|---|
| Contador 3 al inicio y al final, 3 cuentas | el log dice "Contador al inicio: 3. Contador al final: 3." y el escaneo queda verificado |
| Contador final que no aparece en el perfil | no verificado con "No se pudo leer el contador de Siguiendo de tu perfil. Revisá antes de actuar." |
| Contador que pasa de 3 a 4 | no verificado con "El contador de Siguiendo cambió durante el escaneo. Volvé a escanear." |
| Segunda pasada | no aparecen líneas de "Segunda pasada", "Fusión", "Pasada 2" ni "solo en la primera/segunda", y la lista vuelve al inicio una sola vez |
| Logs que se mantienen | sigue la línea de avatares ignorados |
| Pausas durante el escaneo | el estado nunca pasa a pausa larga y no hay líneas "Pausa larga" |
| Pausas en las acciones | con dos cuentas en la cola y pausa larga cada 1 acción, las dos quedan "ok" y hubo pausa larga entre ellas |
| Búsqueda de `primaryColumn`, `UserCell` y `secondPass` | sin referencias |

**Reproducción del fallo.** Las dos primeras pruebas, corridas con el `config.js` y el `xmanagmentstudio.js` de 1.0.4 (el commit actual), fallan. El log da "Contador al final: ?." y el escaneo queda no verificado por contador ilegible, igual que en el diagnóstico real.

**Regresión.**
- Pruebas de 1.0.4: 14 de 21 pasan. Las 7 que fallan dependen de la segunda pasada o de la fusión, que se quitaron a propósito.
  - "Red una vez" queda verificado e inactivo, pero también exigía una línea de "Pasada 2".
  - Exceso, reintentos de red, avatares ignorados en la pasada 1 y contador cambiado pasan.
- Pruebas de preflight de 1.0.1: 15 de 16 pasan. La que falla espera `v1.0.1` en el encabezado.

**Sin prueba:**
- El tiempo real que tarda X en dibujar el perfil al volver desde la lista. Si supera `navTimeout` (20 segundos), el contador final queda ilegible.
- La duración real del escaneo con una sola pasada.
- Cuántas marcas "Te sigue" se pierden en x.com por filas que salen de la pantalla antes de mostrar la marca. El diagnóstico de 1.0.4 indica que la segunda pasada no sumó ninguna.

**Pendiente, a cargo del usuario y en este orden:**
1. Escaneo solo. Copiar el log con el botón y comparar el contador del panel con el perfil.
2. Recién después, tope de 1 acción.

### 5. Selectores sin verificar

No cambió ningún selector.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `followingCountLink` | `a[href$="/following"]` | Verificado en el perfil con "831 Siguiendo" y "832 Siguiendo". Que la pestaña "Siguiendo" de la lista comparta el href sale del diagnóstico ("donde no aparece el número"), sin ver su HTML. Si el perfil no muestra el número dentro de `main`, el contador queda ilegible |
| (filtro de filas) | `button, a, [role="button"]` con texto de `followingLabels` | Funcionó en 1.0.4: leyó 832 de 832 e ignoró 2 avatares por pasada. Sin verificar qué son esos 2 avatares |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado. "Following" sin verificar |
| `main` | `main` | Verificado en la lista y en el perfil |
| `avatarImg` | `img[src*="profile_images"]` | Verificado en la lista |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado en la lista y en el perfil. "Follows you" sin verificar |
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. El unfollow falla por timeout y queda registrado |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. El perfil no termina de cargar y el unfollow falla por timeout |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. No se confirma el cambio de estado |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Timeout en la confirmación |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 |

### 6. Pendientes para la próxima versión

- Resultado de la prueba real en dos pasos, con el log copiado del primer paso.
- Con ese log, confirmar que aparece "Contador al final:" con un número y que coincide con el del inicio.
- Confirmar en x.com real los selectores de botones y de confirmación. La 1.0.5 no los cambia.

## XManagmentStudio 1.0.6: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.6 frente al pedido. Con esta versión queda cerrada la 1.0.

El archivo está en `CAMBIOS/` y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Detección de pestaña oculta | Hecho | `xmanagmentstudio.js`: `onVisibilityChange`, `isHidden`, `pauseOnHidden`, `guard`, `HiddenError` |
| 2. Pausa durante el escaneo | Hecho | `startProcess` (estado `paused_hidden`, `HIDDEN_MSG.scan`). `doScan` no guarda nada si se corta |
| 3. Pausa durante una cola | Hecho | `processQueue` (acción interrumpida), `startProcess` (`HIDDEN_MSG.queue`) |
| 4. Reanudación manual | Hecho | `resumeQueue` (sin cambios). `onVisibilityChange` no reanuda |
| 5. Verificación al reanudar | Hecho | `readFollowState`, `processQueue` |
| 6. Log de cada pausa | Hecho | `onVisibilityChange`, `setStatus` |
| 7. Aviso visible | Hecho | `buildUI` (`ui.hiddenNote`), `render` |
| 8. README | Hecho | `README.md`: estado, cambios en 1.0.6, "Uso", "Barra de estado", "Botones de control", "Limitaciones conocidas" y roadmap |
| 9. Versión 1.0.6 | Hecho | `config.js`, cabecera del panel (`C.version`), `index.html`, `README.md` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.6'`.
- Nueva clave `behavior: { pauseOnHidden: true }`.
- Sin cambios en `limits`, `timing`, `scan`, `selectors`, `followingLabels`, `followsYouLabels`, `routes`, `warningTexts`, `blockedPaths`, `reservedPaths` ni `storage`.

**xmanagmentstudio.js**
- **Errores de control:** nuevo `HiddenError`, que es una pausa y no un error ni una advertencia. Nueva función `isControlError`, que agrupa `WarnError`, `StopError` y `HiddenError`. La usan:
  - los reintentos (`withRetry`), para no reintentar una pausa;
  - el diagnóstico de la lista;
  - la lectura del contador (`tryFollowingCount`), para no tragarse la pausa.
- **`guard`:** lanza `HiddenError` si `run.hiddenPause` está marcado. Como `guard` corre en cada tick de `sleep` y `waitFor`, la pausa llega antes de la siguiente lectura o acción.
- **Visibilidad:** escucha `visibilitychange`. Si `document.visibilityState` es `hidden` con un proceso activo, marca `run.hiddenPause` y escribe la línea de log. Volver a la pestaña no hace nada.
- **`startProcess`:**
  - no arranca con la pestaña oculta;
  - limpia `run.hiddenPause` al empezar y al terminar;
  - ante `HiddenError`, deja el estado `paused_hidden` con el mensaje que corresponde al escaneo o a la cola.
- **`processQueue`:**
  - llama a `guard()` antes de cada acción;
  - si la pausa llega en medio de una acción, registra `interrupted` en el historial, guarda la cuenta en `q.interrupted` y la deja primera en la cola;
  - al reanudar esa cuenta, primero llama a `readFollowState`;
  - al cerrar una cuenta, borra `q.interrupted`.
- **Nueva `readFollowState`:** solo lee. Abre el perfil con la misma espera que `unfollowOne` y devuelve si todavía la seguís.
- **Panel:**
  - estado nuevo "Pausado (pestaña oculta)";
  - línea fija "Si salís de la pestaña de X, el proceso se pausa." debajo del estado, visible solo con un proceso activo.

**index.html**
- Versión 1.0.6. El bookmarklet se arma igual que antes.

**README.md**
- Versión 1.0.6 y línea de estado: la 1.0 queda cerrada con esta versión.
- Nueva sección "Cambios en 1.0.6", con la nota del marcador y el aviso de la pausa. Las secciones anteriores se mantienen.
- La pausa figura en "Uso" (paso 3 y párrafo de la cola), en "Barra de estado", en "Botones de control" y en "Limitaciones conocidas".
- Roadmap reordenado: 1.1, 1.2, 1.3, 2.0, 2.1, 3.0. La 1.0 figura como cerrada en una línea arriba de la tabla.

**CAMBIOS/CAMBIO-1.0.6.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **La pausa queda marcada aunque la pestaña vuelva a estar visible antes de que corra el siguiente tick.** `visibilitychange` marca `run.hiddenPause`, y la pausa se aplica igual.
   Motivo: el pedido dice que el proceso se pausa al salir de la pestaña. Con los temporizadores frenados, revisar la visibilidad solo en cada tick podría no ver una salida corta.
2. **Qué es "en medio de una acción".** Desde que la cuenta empieza a procesarse (después del `guard()` previo) hasta que se registra el resultado. Eso incluye abrir el perfil, el click, la confirmación y la espera del cambio de estado.
   Una pausa durante la espera entre acciones o durante una pausa larga no marca nada como interrumpido.
3. **Cómo se guarda la acción interrumpida.**
   - En el historial, con estado `interrupted` y detalle "Pestaña oculta".
   - En la cola, con el campo `interrupted` y el handle.
   - `interrupted` no está en los estados finales, así que la cuenta no se da por cerrada y queda primera en la cola.
4. **"Registrar como ok" al reanudar (5).** Si la revisión previa da que ya no la seguís, se registra `ok` y cuenta en los topes de sesión y diario y en la pausa larga, igual que un `ok` normal.
   Motivo: el click se hizo antes de la pausa, y el tope tiene que contarlo.
5. **Si la revisión previa da que todavía la seguís**, se llama a `unfollowOne` sin cambios. Esa función vuelve a revisar el perfil, la marca "Te sigue" y los botones. No se tocó su lógica.
6. **La revisión previa usa `withRetry`,** igual que la acción. Si falla por un error común, sigue la ruta de error que ya existía.
7. **El aviso del panel se oculta sin proceso activo.** El pedido dice "visible mientras hay un proceso activo".
8. **El arranque con la pestaña oculta se rechaza.** Puede pasar si se llama desde la consola: el log dice "No se puede iniciar con la pestaña de X oculta."
9. **Dos líneas de log por pausa:**
   - una cuando la pestaña se oculta ("La pestaña de X quedó oculta durante ...");
   - otra cuando el proceso efectivamente se pausa, con el mensaje del panel.

   Motivo: con los temporizadores frenados, puede pasar un rato entre las dos.
10. **El roadmap no tiene una fila para la 1.0.** La 1.0 figura como cerrada en una línea arriba de la tabla, para que la tabla tenga exactamente el orden pedido.
11. **`pauseOnHidden: false` apaga todo:** la detección, el aviso del panel y el rechazo del arranque con la pestaña oculta.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.6: 24 de 24 pasan.**

Se simuló `document.visibilityState` con el evento `visibilitychange`, y la SPA de X con un estado de seguimiento por cuenta, el botón "Siguiendo", la confirmación y el botón "Seguir".

| Caso | Resultado |
|---|---|
| Pestaña oculta al empezar la lectura del escaneo | estado "Pausado (pestaña oculta)", cero desplazamientos y lecturas después, sin línea de fin de pasada, `xms.scan` vacío, el panel muestra "Pausado: la pestaña de X quedó oculta. Volvé a la pestaña y escaneá de nuevo." |
| Log de la pausa | dos líneas con el formato "DD/MM HH:MM:SS", la de la pestaña oculta y la del motivo |
| Aviso | visible durante el escaneo y oculto en reposo |
| Volver a escanear con la pestaña visible | el escaneo termina verificado |
| Pestaña oculta en la espera entre dos acciones | la primera cuenta queda "ok", la segunda no recibe clicks, la cola queda con la segunda sin marca de interrumpida y el panel muestra el mensaje de la cola |
| Pestaña oculta después del click en "Siguiendo" y antes de confirmar | historial `interrupted`, estado `paused_hidden`, sin `error` en el historial y sin entradas en `xms.errors`. La cuenta queda primera en la cola con `interrupted` |
| Volver a la pestaña | después de 300 ms el estado sigue pausado, sin acciones nuevas y sin proceso activo |
| "Reanudar cola" con la acción no completada | la revisión previa ve que todavía la seguís, se reintenta y queda "ok" |
| Pestaña oculta después de confirmar | queda `interrupted`. Al reanudar, la revisión ve que ya no la seguís y registra "ok" sin otro click (1 click en "Siguiendo" y 1 confirmación en total). Suma 1 al contador diario y la cola queda vacía |
| Roadmap del README | filas en orden 1.1, 1.2, 1.3, 2.0, 2.1, 3.0 |
| Búsqueda de `primaryColumn` y `UserCell` | sin referencias |

**Regresión.**
- Pruebas de 1.0.5: 12 de 12 pasan (contador final, una sola pasada, sin pausas largas en el escaneo, pausas largas en las acciones).
- Pruebas de 1.0.4: 14 de 21, igual que con la 1.0.5. Las 7 que fallan dependen de la segunda pasada, que ya no existe.
- Pruebas de preflight de 1.0.1:
  - Corridas sin cambios, fallan 11, porque la prueba lee el mensaje del preflight por posición (`.st .full:nth-child(2)`) y ese lugar ahora lo ocupa el aviso de pestaña oculta.
  - Corrigiendo solo ese selector de la prueba, pasan 15 de 16. La que falla espera `v1.0.1` en el encabezado.

**Sin prueba:**
- El comportamiento real de los temporizadores en una pestaña oculta de Chrome o Edge, y cuánto tarda la pausa en aplicarse.
- Qué muestra X al volver a la pestaña si la pausa llegó con el diálogo de confirmación abierto. En la simulación, al reanudar se vuelve a tocar "Siguiendo" y se confirma con el diálogo que ya estaba abierto.
- Si minimizar la ventana, cambiar de ventana o bloquear la pantalla dispara `visibilitychange` en el navegador del usuario. Cambiar de pestaña sí lo dispara según la especificación.

**Pendiente, a cargo del usuario y en este orden:**
1. Escaneo solo. Ocultar la pestaña en la mitad del escaneo y verificar la pausa. Volver a escanear con la pestaña visible y comparar el contador del panel con el perfil.
2. Tope de 1 acción. Ocultar la pestaña antes de la acción y verificar la pausa. Reanudar a mano y verificar el resultado.

### 5. Selectores sin verificar

No cambió ningún selector. `readFollowState` usa los mismos que `unfollowOne`.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. Ahora también lo usa `readFollowState`. Si falta, la revisión al reanudar falla por timeout y la cola queda en pausa por error |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. Con `readFollowState`, si no aparece y sí aparece el de seguir, la cuenta se toma como ya no seguida |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. No se confirma el cambio de estado |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Timeout en la confirmación |
| `followingCountLink` | `a[href$="/following"]` | Verificado en 1.0.5: el contador final se lee bien |
| (filtro de filas) | `button, a, [role="button"]` con texto de `followingLabels` | Funcionó en 1.0.4 y 1.0.5 con 832 cuentas |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado. "Following" sin verificar |
| `main` | `main` | Verificado en la lista y en el perfil |
| `avatarImg` | `img[src*="profile_images"]` | Verificado en la lista |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado en la lista y en el perfil. "Follows you" sin verificar |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 |

### 6. Pendientes para la próxima versión

- Resultado de la prueba real en dos pasos.
- Confirmar en x.com real los selectores de botones y de confirmación, que ahora también usa `readFollowState`. Quedan para la 1.1, junto con la lógica de dejar de seguir.

## XManagmentStudio 1.0.7: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.7, un parche sobre la 1.0.6.

El archivo está en `CAMBIOS/` y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

Además de lo pedido, se encontró y se corrigió un bug de la 1.0.6 que afecta a cualquier cola de más de una cuenta (ver decisión 1).

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Detener pausa la cola | Hecho | `xmanagmentstudio.js`: `startProcess` (estado `paused_user`), `STATUS_TEXT`, `processQueue` (acción interrumpida) |
| 2. Reanudación desde cualquier pausa | Hecho | `resumeQueue`, `render` (`btnResume`) |
| 3. Solo Descartar borra la cola | Hecho (ver decisión 4) | `discardQueue`, `cancelDiscard`, `saveQueue` |
| 4. readFollowState con evidencia positiva | Hecho | `readFollowState`, `profileEvidence`, `evidenceText` |
| 5. Cuenta interrumpida al reanudar | Hecho | `processQueue` (sin cambios en `unfollowOne`) |
| 6. Hoja de confirmación abierta | Hecho (ver decisión 7) | `processQueue` |
| 7. Pruebas rotas | Hecho | `test101v2.js` (preflight) y `test104v2.js` (1.0.4), fuera del repositorio |
| 8. Log de cada parada | Hecho | `setStatus`, `saveQueue`, `resumeQueue`, `readFollowState` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.7'`. Sin otros cambios.

**xmanagmentstudio.js**
- **`processQueue`:**
  - `result` se reinicia en cada vuelta (decisión 1).
  - Antes de cada acción revisa si la hoja de confirmación sigue abierta.
  - Una parada en medio de una acción ("Detener", pestaña oculta o advertencia sin acción completada) deja la acción como `interrupted`.
- **`readFollowState`:** decide solo con evidencia positiva, registra la evidencia en el log y deja un error con detalle en `xms.errors` cuando la evidencia no alcanza. Usa las funciones nuevas `profileEvidence` y `evidenceText`, con los mismos selectores de siempre.
- **`startProcess`:** ante `StopError` deja el estado `paused_user`, con un mensaje distinto para la cola y para el escaneo.
- **`resumeQueue`:**
  - limpia `run.hiddenPause`, `run.stopRequested`, el marcador de red y un descarte a medio confirmar;
  - deja en el log la cantidad de cuentas pendientes y la cuenta interrumpida;
  - si hay un proceso activo, lo dice en el log en vez de volver sin aviso.
- **`discardQueue`:** pide confirmación en el panel: el primer toque arma el descarte y el segundo lo ejecuta. Al borrar, se repinta la lista desde el escaneo y se limpia la selección.
- **`saveQueue`:** deja en el log cada borrado de `xms.queue`, con su motivo.
- **Panel:**
  - estado nuevo "Pausado (detenido por el usuario)";
  - línea de confirmación del descarte;
  - "Reanudar cola" se habilita con cola guardada y sin proceso activo.
- **Arranque:** un proceso cortado al cerrar o recargar la pestaña queda como `paused_user`, no como `stopped_user`.

**index.html**
- Versión 1.0.7.

**README.md**
- Versión 1.0.7.
- Sección "Cambios en 1.0.7", con el aviso del bug de 1.0.6 y la nota del marcador. Las secciones anteriores se mantienen.
- La regla de cada botón figura en "Uso", "Barra de estado" y "Botones de control".

**CAMBIOS/CAMBIO-1.0.7.md**: este informe, fuera del repositorio.

### 3. Decisiones que el pedido no definía

1. **Bug de la 1.0.6 en colas de más de una cuenta (corregido).** En `processQueue`, `var result;` estaba declarado dentro del `for`. Con `var`, la variable vale para toda la función, y declararla sin valor no la reinicia.
   La 1.0.6 agregó `if (!result) result = await ... unfollowOne(...)`. Desde la segunda cuenta, `result` todavía valía `'ok'` de la anterior, así que se salteaba `unfollowOne`: la cuenta quedaba como `ok` sin abrir el perfil ni hacer click, y sumaba a los topes.
   - Con el código de 1.0.6, una cola de tres cuentas hace 1 click y registra 3 `ok`. Con 1.0.7 hace 3 clicks.
   - Ahora `result` arranca en `null` en cada vuelta.
   - El README lo avisa: si se corrió una cola de más de una cuenta con la 1.0.6, el historial puede tener `ok` falsos.
   - En la prueba real de 1.0.6 con tope de 1 acción no se llega a la segunda cuenta, así que ese caso no lo muestra.
2. **El borrado de la cola al Detener no se reprodujo.** El usuario eligió seguir con los cambios.
   En el código de 1.0.6 no hay ninguna ruta donde "Detener" borre `xms.queue` con la cuenta todavía como `interrupted`. La cola se borraba solo con "Descartar" o al quedarse sin cuentas (`saveQueue` con la lista vacía).
   Para que la próxima prueba real muestre la causa si vuelve a pasar:
   - cada borrado de `xms.queue` escribe en el log "Cola borrada: <motivo>";
   - `readFollowState` escribe cuándo empieza, el resultado, la evidencia y los segundos que tardó.
3. **Una pista para "Reanudar cola no respondió".** "Detener" estaba habilitado, lo que indica que había un proceso activo. Una explicación posible es que la reanudación sí arrancó y quedó esperando en `readFollowState`, porque los selectores de botones no aparecían en el perfil real. Son `navTimeout` de 20 segundos por intento más los reintentos de 15 y 30 segundos, unos 2 minutos sin cambios visibles.
   Además, `resumeQueue` volvía sin avisar si había un proceso activo. Ahora lo dice en el log.
4. **La cola vacía se sigue borrando al terminar.** Confirmado por el usuario: "Solo Descartar borra la cola" aplica a colas con cuentas pendientes.
5. **"Reanudar cola" habilitado sin chequear el preflight ni la verificación del escaneo.** El pedido dice "siempre que haya una cola guardada y ningún proceso activo". Si al tocarlo falta la sesión o el escaneo verificado, no arranca y el log explica por qué.
6. **"Detener" en medio de una acción la deja `interrupted`**, igual que la pestaña oculta. Lo mismo pasa con una advertencia sin acción completada. Al reanudar, se revisa el perfil antes de repetirla.
   Motivo: el click pudo haber ocurrido, y repetirlo sin revisar no sería seguro. Si la advertencia llegó con la acción completada, sigue registrándose como `ok`, como antes.
7. **Hoja de confirmación abierta (6).** Con los selectores actuales solo se puede detectar el botón `confirmUnfollow`. No hay forma verificable de saber de qué cuenta es la hoja ni de cerrarla. Por eso:
   - si `confirmUnfollow` está en el DOM antes de una acción, no se hace ningún click;
   - se registra el error con detalle en `xms.errors` y la cola queda pausada por error;
   - el mensaje pide cerrarla a mano y reanudar.

   El chequeo corre antes de cada acción, no solo al reanudar. En el flujo normal la hoja se cierra después de confirmar, así que no debería aparecer.
8. **`following` usa `unfollowButton` dentro de `profileActions`,** como `profileButtons` desde 1.0.2. El pedido dice "solo si aparece unfollowButton". No se cambió dónde se busca, porque esos selectores no se tocan en esta versión.
9. **Error de evidencia en `readFollowState`.** Pasa por `withRetry`, como cualquier error común: 2 reintentos y después la cola queda en pausa por error. Cada intento deja su detalle en `xms.errors`.
10. **Descarte a medio confirmar.** Se cancela solo a los 8 segundos o al tocar "Reanudar cola". No usa `window.confirm`.
11. **El estado `stopped_user` sigue en la tabla de textos,** para mostrar bien un estado guardado por una versión anterior.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.7: 27 de 27 pasan.**

Se usó una SPA simulada con el perfil de cada cuenta, el estado de seguimiento, los botones "Siguiendo" y "Seguir", la hoja de confirmación y la visibilidad de la pestaña.

| Caso | Resultado |
|---|---|
| Cola de tres cuentas sin paradas | 3 `ok`, 3 clicks y 3 confirmaciones. Con el código de 1.0.6 da 1 click |
| Detener en la espera después de la primera cuenta | `xms.queue` conserva las dos pendientes, el estado es `paused_user` con "Pausado (detenido por el usuario)", "Reanudar cola" queda habilitado, la lista sigue con 3 filas y 1 tachada, y hay línea de log con hora y motivo |
| Reanudar después de Detener | sigue con B y C sin repetir A (3 clicks en total). La cola termina y el log dice "Cola borrada: cola terminada." |
| Pestaña oculta y después Reanudar | pausada con la cola guardada. Reanudar funciona y las dos quedan `ok` |
| Interrumpida, y después el usuario la deja a mano | al reanudar queda `ok` sin ningún click. El log nombra `profileActions` y `followButton` como evidencia |
| Interrumpida al abrir el perfil, todavía seguida | `readFollowState` da `following` (evidencia `unfollowButton`), se llama a `unfollowOne` y queda `ok` con 1 click |
| Perfil sin ninguno de los botones | no hay `ok` ni clicks. `xms.errors` tiene `readFollowState` con "profileActions no, unfollowButton no, followButton no", y la cola queda en pausa por error y guardada |
| Descartar | "Reanudar cola" sigue habilitado tras el error. El primer toque pide confirmación y no borra. "Confirmar descarte" borra con "Cola borrada: descartada por el usuario." y el panel vuelve a la lista completa sin cola |
| Hoja abierta al reanudar | ni otro click en "Siguiendo" ni una confirmación. Error "Hoja de confirmación" en `xms.errors` y cola pausada |
| Búsqueda de `primaryColumn` y `UserCell` | sin referencias |

**Pruebas actualizadas (punto 7).**
- **Preflight de 1.0.1 (`test101v2.js`): 16 de 16.** El mensaje del preflight se busca por su contenido entre las líneas del estado, no por posición. La versión esperada se lee de `config.js`.
- **1.0.4 (`test104v2.js`): 19 de 19.** Cambios:
  - "log con las cuentas de cada pasada" y "log de fusión sin diferencias" se reescribieron: ahora verifican que no haya pasada 2 ni líneas de fusión.
  - "Red una vez" ya no exige la línea de pasada 2.
  - "Sin botón" revisa solo la pasada 1.
  - "Marca en segunda pasada" se reescribió: la marca aparece en una ronda posterior de la misma pasada, con la fila todavía visible, y la cuenta queda mutual.
  - Se quitaron "Diferencias: solo en la primera" y "Diferencias: solo en la segunda", porque la fusión entre pasadas ya no existe desde 1.0.5.

**Otras regresiones.**
- 1.0.5: 12 de 12 pasan.
- 1.0.6: 22 de 24 pasan. Las 2 que fallan son el caso "reanudar con la hoja de confirmación abierta": en 1.0.6 se reintentaba, y ahora por el punto 6 se pausa con error y sin clicks. Ese caso lo cubre la prueba de 1.0.7.

**Ubicación de las pruebas.** Están en la carpeta temporal de la sesión (`scratchpad`), no en el repositorio.

**Sin prueba:**
- Si en x.com la hoja de confirmación sigue en el DOM después de ocultar y volver a la pestaña.
- Qué muestra el perfil real después de un unfollow hecho a mano: si aparece `followButton` dentro de `profileActions`.
- La causa real del `xms.queue` en null después de "Detener" en la prueba de 1.0.6 (ver decisión 2).

**Pendiente, a cargo del usuario y en este orden:**
1. Armar una cola de dos cuentas, apretar "Detener" a mitad y verificar que la lista no se reinicia y que "Reanudar cola" funciona. Esta prueba también confirma la corrección del bug de 1.0.6: la segunda cuenta tiene que tener su propio click.
2. Ocultar la pestaña durante una acción y reanudar a mano.
3. Dejar de seguir a una cuenta a mano, reanudar y verificar que queda como `ok` sin click del script.

En los tres casos conviene copiar el log, porque ahí figuran los borrados de la cola y la evidencia de `readFollowState`.

### 5. Selectores sin verificar

No cambió ningún selector. Ahora `readFollowState` exige evidencia de los tres de perfil.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. Si falta, `readFollowState` no encuentra evidencia y la cola queda en pausa por error, sin `ok` falsos. `unfollowOne` falla por timeout |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. Si falta en un perfil seguido, `readFollowState` no da `following`. Si además aparece `followButton`, daría `not_following`: depende de que `followButton` no aparezca en un perfil seguido |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. Es la evidencia de `not_following`. Si no aparece después de un unfollow hecho a mano, la cuenta queda en error en vez de `ok` |
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Ahora también detecta la hoja abierta antes de cada acción. Si el elemento queda en el DOM después de cerrarse, la cola se pausaría por error en cada acción |
| (cerrar la hoja de confirmación) | ninguno | Sin selector verificado para cerrarla ni para saber de qué cuenta es. Por eso el script no la toca |
| `followingCountLink` | `a[href$="/following"]` | Verificado en 1.0.5 |
| (filtro de filas) | `button, a, [role="button"]` con texto de `followingLabels` | Funcionó en 1.0.4 y 1.0.5 con 832 cuentas |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado. "Following" sin verificar |
| `main` | `main` | Verificado en la lista y en el perfil |
| `avatarImg` | `img[src*="profile_images"]` | Verificado en la lista |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado. "Follows you" sin verificar |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar. Las advertencias por mensaje no se detectan, sin error visible |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 |

### 6. Pendientes para la próxima versión

- Resultado de las tres pruebas reales, con el log copiado de cada una.
- Si en esas pruebas `xms.queue` vuelve a quedar en null, ubicar en el log la línea "Cola borrada" y su motivo.
- Revisar el historial de cualquier cola de más de una cuenta corrida con la 1.0.6 (decisión 1).
- Confirmar en x.com real `profileActions`, `unfollowButton`, `followButton` y `confirmUnfollow`, y si hay una forma verificable de cerrar la hoja de confirmación. Queda para la 1.1, junto con la lógica de dejar de seguir.

## XManagmentStudio 1.0.8: informe de cambios

Este informe describe lo que hace el código de la versión 1.0.8, un parche sobre la 1.0.7.

El archivo está en `CAMBIOS/` y figura en `.git/info/exclude`, así que no entra en ningún commit ni en lo que publica GitHub Pages.

La causa de lo que pasó en 19:38:42 y 19:38:43 no se pudo determinar con el log disponible. El código de 1.0.7 descarta que haya sido una pausa por pestaña oculta (ver decisión 1).

### 1. Resumen por punto

| Punto | Estado | Archivo y función |
|---|---|---|
| 1. Escaneo reanudable | Hecho (ver decisiones 3 a 8) | `xmanagmentstudio.js`: `savePartial`, `keepPartial`, `jobFromScan`, `doScan`, `scanList`, `scanPass`, `startScan` |
| 2. Contador y lista en vivo | Hecho | `scanPass` (`progress` al final de cada ronda), `render`, `liveText`, `renderList` |
| 3. Motivo de pausa correcto | Hecho | `StopError`, `guard`, `stopProcess`, `stopReplaced`, `onVisibilityChange`, `startProcess`, `processQueue`, `STATUS_TEXT`, arranque |
| 4. Invariante de la cola | Hecho. Causa de 19:38:43 sin determinar (decisión 1) | `startScan`, `startProcess` (token de escaneo), `resumeQueue` |
| 5. Hoja de confirmación solo al reanudar | Hecho | `processQueue({ resumed })`, `startQueue`, `resumeQueue` |
| 6. Log de cada pausa, parada y reanudación | Hecho | `onVisibilityChange`, `stopProcess`, `stopReplaced`, `keepPartial`, `startScan`, `resumeQueue`, `setStatus` |

### 2. Archivos tocados

**config.js**
- `version: '1.0.8'`. Sin otros cambios.

**xmanagmentstudio.js**
- **Escaneo parcial:**
  - `job` guarda el escaneo en curso: cuentas leídas, contador inicial, pasada, ronda y fase (`list` mientras se lee la lista, `end` cuando la pasada terminó).
  - `savePartial` lo escribe en `xms.scan` con `partial: true`, `verified: false` y la lista provisional de non-mutuals. Se llama al empezar, al final de cada ronda y al terminar la pasada.
  - `keepPartial` lo deja guardado con el motivo y la hora cuando el escaneo se pausa, se detiene o se corta, y escribe la línea "Escaneo parcial guardado" en el log.
- **`doScan(resumeFrom)`:**
  - sin `resumeFrom`, arranca de cero y avisa en el log si descarta un parcial anterior;
  - con `resumeFrom`, vuelve a leer el contador. Si coincide con el inicial, sigue. Si no coincide, guarda el contador nuevo como `pendingCount`, deja el estado `scan_check` con la pregunta y no lee la lista.
  - El cálculo final, el contador final y la verificación son los de 1.0.7. El resultado agrega `baseChanged` cuando el usuario eligió continuar con un contador distinto.
- **`scanList` y `scanPass`:** reciben el estado parcial. `scanPass` arranca con las cuentas ya leídas y sigue la numeración de rondas. Mientras recorre cuentas ya leídas sin llegar al final, esas rondas no suman como rondas sin cuentas nuevas (decisión 6).
- **`startScan(origen, evento)`:** es el único camino para iniciar un escaneo. Acepta solo "Escanear following" y "Reanudar escaneo", y deja un token que `startProcess` exige para `kind === 'scan'`. Escribe en el log qué botón fue y si el click vino del mouse, del teclado o de un click sintético.
- **Motivos de pausa:**
  - `run.pause` guarda la primera causa: `hidden`, `user` o `replaced`. Reemplaza a `run.stopRequested` y `run.hiddenPause`.
  - `guard` lanza `HiddenError` para `hidden` y `StopError` con su tipo para las otras dos.
  - `stopProcess` (botón Detener) es el único que pone `user`, el único tipo que dice "Detenido por el usuario".
  - `window.__XMS__.stop` ahora es `stopReplaced`, con el motivo "Reemplazado por otra versión".
  - `processQueue` usa el texto del error como motivo de la acción interrumpida.
- **`processQueue(opts)`:** revisa `confirmUnfollow` solo si `opts.resumed`, y solo antes de la primera acción.
- **`startProcess`:** mensajes nuevos por motivo. Detener en la cola: "Detenido por el usuario (Detener). La cola queda guardada...". Pestaña oculta: "Pausado por pestaña oculta...". Otra versión: estado `paused_replaced`.
- **Panel:**
  - botón "Reanudar escaneo", junto a "Escanear following";
  - línea con la pregunta cuando el contador cambió;
  - "No seguidores hasta ahora: N (leídas X de Y). Provisional: el escaneo no terminó.";
  - nota "Lista provisional" sobre la lista;
  - la lista se repinta cuando cambia `updatedAt` del parcial, una vez por ronda;
  - estados nuevos: "Pausado (pestaña recargada)", "Pausado (otra versión cargada)" y "Pausado (esperando tu decisión)".
- **Arranque:** un proceso cortado por recarga queda como `paused_reload`, no como `paused_user`.

**index.html**
- Versión 1.0.8. El marcador se arma al cargar la página con `config.js` y `xmanagmentstudio.js`, así que queda regenerado con el código nuevo sin otro cambio.

**README.md**
- Versión 1.0.8 y sección "Cambios en 1.0.8". Las secciones anteriores se mantienen.
- En "Uso", la pausa del escaneo y cómo reanudarlo. En "Botones de control", "Detener" y "Reanudar escaneo". También se actualizaron "Barra de estado", `xms.scan` en "Persistencia" y "Limitaciones conocidas".

**CAMBIOS/CAMBIO-1.0.8.md**: este informe, agregado a `.git/info/exclude`.

### 3. Decisiones que el pedido no definía

1. **Qué produjo 19:38:42 y 19:38:43 (punto 4): no se pudo determinar.** Lo que el código de 1.0.7 permite y lo que descarta:
   - "acción interrumpida (detenido por el usuario)" y "Pausado por el usuario (Detener)" salen solo de un `StopError`. `guard` lo lanzaba solo con `run.stopRequested`, y eso lo activaba solo `stopProcess`. Hay dos caminos: el botón Detener, o `window.__XMS__.stop()`, que llama otra versión del script cargada en la misma pestaña.
   - Una pestaña oculta no podía producir ese texto: lanzaba `HiddenError`, que escribe "pestaña oculta". Además, la pausa por pestaña oculta deja antes la línea "La pestaña de X quedó oculta durante la cola de acciones". Si esa línea no está en el log completo de 19:38:42, el navegador no marcó la pestaña como oculta. Por ejemplo, cambiar de ventana con Alt+Tab no oculta la pestaña si la ventana de X sigue visible. Esto no está verificado.
   - "Leyendo el contador de Siguiendo... Escaneando following" sale solo de `doScan`, y `doScan` solo lo llamaba el click en "Escanear following". `resumeQueue`, `startProcess`, `processQueue`, `readFollowState` y la navegación al perfil no lo llaman. Se revisaron todas las versiones desde la 1.0 en el historial de git, y ninguna inicia un escaneo sola.
   - Con el código, lo que se ve en el log solo se explica con un click en Detener seguido de un click en "Escanear following", ya sea con el mouse o con el teclado (Enter o espacio sobre un botón con foco). Que otra versión haya reemplazado la instancia explicaría la línea de 19:38:42, pero no el escaneo, y habría dejado en el log la línea "Se reemplazó la instancia de la versión". No hay datos para elegir entre esas opciones.
   - Para que la próxima prueba lo muestre: cada click en Detener, Reanudar cola, Escanear following y Reanudar escaneo deja una línea con la vía (mouse, teclado o click sintético). El reemplazo de versión tiene su propio motivo, y un escaneo no puede arrancar sin pasar por `startScan`.
   - No se encontró ningún defecto en `resumeQueue`, `startProcess` ni en la navegación a `/profile`, así que no se corrigió nada ahí. La invariante queda forzada por el token y cubierta por las pruebas.
2. **El número de versión queda en 1.0.8.** El escaneo reanudable agrega un botón, pero corrige el error 1 reportado (el escaneo se perdía al salir de la pestaña) y reemplaza un comportamiento acordado en 1.0.6. Por eso se trató como parche.
3. **Cómo pregunta el panel cuando el contador cambió.** No se agregó ningún botón además de "Reanudar escaneo". El primer toque lee el contador y, si cambió, no lee la lista: deja el estado "Pausado (esperando tu decisión)", la pregunta en el panel y en el log, y el botón pasa a "Reanudar escaneo (continuar igual)". "Escanear following" arranca de cero. Un segundo toque continúa solo si el contador sigue siendo el que se mostró en la pregunta. Si volvió a cambiar, pregunta de nuevo.
4. **Qué contador usa la verificación al continuar con un contador distinto.** Se toma el contador nuevo como referencia y la verificación no cambia: las cuentas leídas tienen que coincidir con ese contador, y el contador final también.
   - Si el cambio fue en la parte de la lista ya leída, el escaneo termina sin verificar con los dos números. Ejemplo: dejaste de seguir a mano una cuenta ya leída, como @10_lauty_10. En la prueba, 60 leídas contra un contador de 59.
   - Si el cambio fue en la parte todavía sin leer, puede quedar verificado.
   - El resultado guarda `baseChanged` y el panel lo menciona en la línea de verificado.
5. **El parcial se guarda en cada ronda, no solo al pausar.** Así sobrevive a una recarga de la pestaña y a un error o una advertencia, y en todos esos casos se puede reanudar.
   - Consecuencia: al tocar "Escanear following", el escaneo anterior se reemplaza por un parcial vacío desde el primer momento. Mientras haya un parcial, las acciones y "Reanudar cola" quedan bloqueadas y el log da el motivo.
   - En 1.0.7 el escaneo anterior seguía vigente hasta que el nuevo terminaba.
6. **Al reanudar se recorre la lista desde arriba.** X dibuja la lista de a partes, así que no se salta a la posición anterior. Las rondas que solo leen cuentas ya conocidas, sin llegar al final, no suman como rondas sin cuentas nuevas. Si sumaran, una reanudación con 400 cuentas leídas cortaría por "rondas sin cuentas nuevas" antes de llegar a las nuevas. Ese conteo vuelve a funcionar en cuanto aparece una cuenta nueva o se llega al final. El criterio de fin y el corte de seguridad (`maxRounds`, contado desde la ronda guardada) no cambian.
7. **Un reintento por error durante el escaneo sigue desde las cuentas ya leídas.** En 1.0.7 un reintento empezaba la pasada de cero.
8. **Casos de borde del parcial:**
   - pausa antes de leer ninguna cuenta: al reanudar se toma el contador de ese momento sin preguntar, porque no hay nada que mezclar;
   - pausa después de terminar la pasada (fase `end`): al reanudar no se recorre la lista otra vez, se pasa directo al contador final;
   - parcial de otra cuenta: "Reanudar escaneo" no arranca y el log lo explica.
9. **Pausa con dos causas a la vez.** Gana la primera. Con la pestaña oculta no se puede tocar Detener, así que en la práctica no se superponen.
10. **Recarga con proceso en curso.** En 1.0.7 quedaba como `paused_user`, y el panel mostraba "Pausado (detenido por el usuario)" sin que nadie hubiera tocado Detener. Ahora es `paused_reload`, "Pausado (pestaña recargada)". `paused_user` queda solo para Detener.
11. **Textos que cambiaron.** "Pausado por el usuario (Detener)" pasó a "Detenido por el usuario (Detener)", como pide el punto 3. "Pausado: la pestaña de X quedó oculta..." pasó a "Pausado por pestaña oculta...". La acción interrumpida dice "(pestaña oculta)", "(detenido por el usuario)" o "(reemplazado por otra versión)".
12. **Hoja de confirmación (punto 5).** Se revisa solo cuando la cola arranca desde "Reanudar cola", y solo antes de la primera acción. Si la hoja está abierta, pasa lo mismo que en 1.0.7: no hay click, se registra el error y la cola queda en pausa por error.

### 4. Verificación

**Sintaxis:** `node --check` sin errores en `config.js` y `xmanagmentstudio.js`.

**DOM simulado (jsdom), pruebas de 1.0.8 (`test108.js`): 38 de 38 pasan.**

Para el escaneo se usó una lista virtualizada: muestra ocho filas por vez y se redibuja con cada desplazamiento. Tiene una marca "Te sigue" cada cinco cuentas, una marca que aparece tarde, un contador configurable y la visibilidad de la pestaña. Para la cola se usó la SPA de perfiles de 1.0.7. Se espía `history.pushState` para detectar cualquier navegación a la lista de following.

| Caso | Resultado |
|---|---|
| Pestaña oculta en la ronda 4 de un escaneo de 60 | estado `paused_hidden`, `xms.scan` parcial con las cuentas leídas, contador 60, pasada 1 y ronda. El log tiene la pausa con hora y motivo, y la línea "Escaneo parcial guardado". Ni el log ni el estado dicen "Detenido por el usuario" |
| "Reanudar escaneo" después de la pausa | "Contador al reanudar: 60, igual al inicial", sigue desde la ronda guardada con las cuentas ya leídas y termina "la cantidad llegó al contador". Queda verificado: 60 leídas, contador final 60, 48 non-mutuals, sin etiqueta provisional |
| Contador y lista en vivo | por ronda, el panel muestra "No seguidores hasta ahora: N (leídas X de 41). Provisional: el escaneo no terminó."; las leídas suben; las filas de la lista coinciden con el parcial de cada ronda; está la nota "Lista provisional". La marca tardía baja N y el panel muestra el número menor. Al terminar desaparece la etiqueta |
| Detener durante el escaneo | `paused_user`, "Escaneo detenido por el usuario (Detener). Se guardó el escaneo parcial...", línea "Botón Detener (...)". Reanudar termina verificado |
| Contador de 60 a 59 entre la pausa y la reanudación | primer toque: no hay ningún desplazamiento, el parcial no cambia, estado `scan_check`, pregunta en el panel y en el log, `pendingCount` 59. Segundo toque: continúa, `baseChanged` de 60 a 59, y termina sin verificar ("Se leyeron 60 cuentas y tu perfil dice 59"). Con "Escanear following" en vez del segundo toque: "Se descarta el escaneo parcial anterior" y arranca de cero |
| Cola de dos cuentas, pestaña oculta durante la acción | interrumpida con detalle "Pestaña oculta", log "(pestaña oculta)", sin "Detenido por el usuario" en el log, el estado ni el panel |
| Reanudar cola dos veces, con otra pausa por pestaña oculta mientras revisa el perfil (como en 19:38:42) | ninguna navegación a `/following`, ninguna línea de escaneo, las dos cuentas `ok`. Cada reanudación deja su línea con hora |
| `window.__XMS__.stop()` (otra versión cargada) | estado `paused_replaced`, sin "Detenido por el usuario", cola guardada |
| Hoja de confirmación en el DOM al crear una cola nueva | no se revisa y la cola sigue |
| Hoja de confirmación abierta al reanudar | error "Hoja de confirmación", pausa sin clicks. Cerrada la hoja, Reanudar sigue |
| Recarga con estado `running` | `paused_reload`, "Pausado (pestaña recargada)" |
| `CAMBIO-1.0.8.md` | existe con las mismas seis secciones que `CAMBIO-1.0.7.md` |

**Regresiones con las pruebas anteriores:**
- 1.0.1 (`test101v2.js`): 16 de 16.
- 1.0.4 (`test104v2.js`): 19 de 19 en cuatro corridas seguidas. Una corrida anterior, la primera, imprimió 17 aprobadas sin ninguna falla. No se pudo reproducir. Puede ser un problema de tiempos de la prueba.
- 1.0.5: 12 de 12.
- 1.0.6: 18 de 24. Fallan 6, todas esperadas:
  - las dos del caso "reanudar con la hoja de confirmación abierta", que ya fallaban en 1.0.7;
  - "Escaneo: no se guarda resultado parcial", porque ahora se guarda a propósito;
  - tres que comparan el texto exacto de los mensajes de pestaña oculta, que cambiaron por el punto 3.
- 1.0.7: 26 de 27. Falla "Detener: línea de log con hora y motivo", que busca "Pausado por el usuario (Detener)". El texto ahora es "Detenido por el usuario (Detener)", por el punto 3.

**Ubicación de las pruebas.** Están en la carpeta temporal de la sesión (`scratchpad`), no en el repositorio.

**Sin prueba:**
- Cómo dibuja X la lista real al volver a recorrerla después de una pausa: si con 400 o más cuentas ya leídas el recorrido llega a las nuevas sin cortar. En la simulación sí.
- Si Alt+Tab o minimizar la ventana marcan la pestaña como oculta en el navegador del usuario.
- La causa de 19:38:42 y 19:38:43 (decisión 1).

**Pendiente, a cargo del usuario y en este orden:**
1. Escanear, ocultar la pestaña a mitad, volver, apretar "Reanudar escaneo" y verificar que termina verificado con el contador del perfil.
2. Armar una cola de dos cuentas, ocultar la pestaña durante una acción, reanudar y verificar en el log que no aparece ningún escaneo.
3. Copiar el log de las dos pruebas. Ahí figuran las líneas de cada botón con su vía (mouse, teclado o click sintético) y cada pausa con su motivo.

### 5. Selectores sin verificar

No cambió ningún selector ni se agregó ninguno. `confirmUnfollow` ahora se usa para revisar la hoja solo al reanudar.

| Clave | Selector | Qué falla si cambió |
|---|---|---|
| `confirmUnfollow` | `[data-testid="confirmationSheetConfirm"]` | Sin verificar. Ahora la hoja abierta se revisa solo al reanudar. Si el elemento quedara en el DOM después de cerrarse, solo frenaría la primera acción después de "Reanudar cola", no todas como en 1.0.7 |
| `profileActions` | `[data-testid="placementTracking"]` | Sin verificar. Sin cambios respecto de 1.0.7 |
| `unfollowButton` | `button[data-testid$="-unfollow"]` | Sin verificar. Sin cambios |
| `followButton` | `button[data-testid$="-follow"]` | Sin verificar. Sin cambios |
| (cerrar la hoja de confirmación) | ninguno | Sin selector verificado. El script no la toca |
| `followingCountLink` | `a[href$="/following"]` | Verificado en 1.0.5. Ahora también se lee al reanudar el escaneo |
| (filtro de filas) | `button, a, [role="button"]` con texto de `followingLabels` | Funcionó en 1.0.4 y 1.0.5 con 832 cuentas |
| `followingLabels` | "Siguiendo", "Following" | "Siguiendo" verificado. "Following" sin verificar |
| `main`, `avatarImg` | `main`, `img[src*="profile_images"]` | Verificados en la lista |
| `followsYouLabels` | "Te sigue", "Follows you" | "Te sigue" verificado. "Follows you" sin verificar |
| `toast`, `sheetDialog`, `errorDetail`, `alert` | varios | Sin verificar |
| `linkByHref` | `a[href="{path}"]` | Sin verificar. Si no existe, la navegación usa `pushState` |
| `nav`, `header`, `navLink` | `nav`, `header`, `a[href]` | Verificados en 1.0.1 |

### 6. Pendientes para la próxima versión

- Resultado de las dos pruebas reales, con el log copiado.
- El log completo del 25/11 desde 19:38:30, para ver si están las líneas "La pestaña de X quedó oculta" y "Se reemplazó la instancia", y cerrar la decisión 1. Desde 1.0.8, la vía de cada click también queda en el log.
- Confirmar en x.com real que el recorrido de reanudación llega a las cuentas nuevas con una lista larga (decisión 6).
- Confirmar en x.com real `profileActions`, `unfollowButton`, `followButton` y `confirmUnfollow`. Queda para la 1.1, junto con la lógica de dejar de seguir.
