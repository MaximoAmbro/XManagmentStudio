# XManagmentStudio

Herramienta para revisar y dejar de seguir, en X, las cuentas que no te siguen de vuelta. Corre desde tu propia sesión en x.com mediante un bookmarklet. No usa la API de X, tokens ni credenciales.

Versión actual: 1.1.6. Cubre el Módulo 1, Mi cuenta.

Estado: la 1.1.0 fue la primera versión con la lógica de dejar de seguir funcionando de punta a punta, y la 1.1.1, la 1.1.2, la 1.1.3, la 1.1.4, la 1.1.5 y la 1.1.6 son parches sobre ella. La prueba real de la 1.1.0 se hace con la 1.1.6 instalada. La versión 1.0 quedó cerrada con la 1.0.6, y la 1.0.7 y la 1.0.8 fueron parches.

## Acceso

Página principal: https://maximoambro.github.io/XManagmentStudio/

La versión 1.1.6 tiene acceso abierto. Cualquiera puede instalar el bookmarklet desde esa página.

### Cambios en 1.1.6

Parche sobre la 1.1.5. Si tenías el marcador de la 1.1.5, borralo y arrastrá el nuevo.

- **Recargar la página ya no rompe la cola.** Al cargar, el script compara lo guardado con lo que corre de verdad. Si la cola había quedado "en curso" por la página anterior, pasa a "Pausado (error)" con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.". La cola no se borra ni se modifica: se muestra tal cual y "Reanudar cola" sigue desde la primera cuenta pendiente.
- **El bloqueo entre pestañas es un latido.** `xms.lock` guarda el dueño y la hora del último latido. El dueño lo renueva cada 5 segundos. Vale solo si el latido tiene menos de 15 segundos y el dueño contesta un aviso entre pestañas. "Detener", una pausa por error, el fin de la cola y cerrar o recargar la pestaña lo liberan. Un bloqueo vencido se borra al arrancar y el log dice "Lock vencido borrado: el proceso anterior no respondía.". Los listeners de la página se crean una sola vez, aunque detengas y reinicies muchas veces o vuelvas a tocar el marcador.
- **El escaneo que no avanza se pausa.** Si pasan 8 rondas seguidas sin cuentas nuevas (`scan.stallRounds`) sin llegar al contador del perfil y sin estar al final de la lista, el escaneo pasa a "Pausado (error)" con "El escaneo no avanza: N cuentas leídas de T. Scroll sin cambios en R rondas." y guarda el parcial, sin reintentar. Cada ronda sin avance deja en el log la posición del scroll y la altura de la página.
- **Orden del log.** El resultado de cada cuenta (dejada de seguir, sin verificar, omitida o interrumpida) se escribe antes de "Cola borrada".
- **Cuentas que te siguen.** Una cuenta de la cola que resulta seguirte queda en el historial como `omitida_te_sigue` (antes `mutual`) y se cuenta en el resumen: "Cola terminada. Resumen: X dejadas de seguir, Y omitidas porque te siguen, Z sin verificar." y "Omitidas porque te siguen: N." en el panel.
- **Reanudar no acorta la espera.** La hora del último click que dejó de seguir queda en `xms.state`. Antes de cualquier click de dejar de seguir, también después de "Reanudar cola" o de recargar, el script espera lo que falte de esa espera entre acciones.
- **Diagnóstico del segundo plano.** Mientras corre un proceso, el script registra en `localStorage` `xms.diag` los cambios de visibilidad, cuánto tarda el navegador en dibujar un cuadro, cuándo aparece y desaparece el diálogo de confirmación, sus animaciones y el estado del diálogo antes y después de cada click. Solo registra: no cambia clicks, esperas ni estados. Se copia desde la consola con `copy(localStorage.getItem('xms.diag'))`. Se apaga con `diagnostics.enabled: false` en `config.js`.
- **Pendientes.** Las cuentas verificadas que figuran como que te siguen, los arrobas de las descripciones que entran como cuentas seguidas y el botón "Seguir" de la columna lateral necesitan el HTML real de X para corregirse. El corte del unfollow con la pestaña oculta se diagnostica en esta versión y se corrige cuando se confirme la causa.

### Cambios en 1.1.5

Parche sobre la 1.1.4. Si tenías el marcador de la 1.1.4, borralo y arrastrá el nuevo.

- **El escaneo y la cola siguen con la pestaña oculta.** `behavior.pauseOnHidden` pasa a `false`: salir de la pestaña de X ya no pausa el proceso ni impide arrancarlo. "Detener" funciona igual. Con un proceso activo, cada cambio de visibilidad queda en el log con la hora ("Pestaña oculta." o "Pestaña visible."). Cada espera con nombre ("Próxima acción", "Cooldown", "Lectura", "Reintento" y las del escaneo) deja una línea con la hora de inicio, la duración planeada, la duración real y si la pestaña estuvo oculta. Si una vuelta del temporizador tarda más de 1,5 segundos con la pestaña visible, o más de 65 segundos con la pestaña oculta, el log dice "Retraso de temporizador" con el valor medido. Sirve para medir cuánto frena el navegador los tiempos en segundo plano.
- **Verificación después de cada "dejar de seguir".** Después de confirmar en el diálogo, el script lee el perfil dentro de la espera entre acciones, sin tocar nada. La cuenta queda `ok` solo si aparece el botón "Seguir" (o "Follow") y ya no está el botón "Siguiendo" de esa cuenta. El historial guarda la evidencia. Si la cuenta sigue con su botón "Siguiendo", el script reintenta el click una sola vez, después de la espera. Si sigue seguida otra vez, o si el perfil no muestra ni un botón ni el otro, la cola queda en "Pausado (error)" sin más clicks y con la cuenta primera en la cola. El script nunca toca el botón "Seguir". El texto de ese botón no está verificado en x.com: si no coincide, la primera cuenta pausa la cola con "No se encontró el botón de seguir en el perfil. Sin evidencia de dejar de seguir.".
- **Tiempo total aproximado.** Al lado del contador de la próxima espera, "Tiempo total aprox.: h:mm:ss" estima lo que falta para la cola pendiente con el promedio medido de las últimas 10 esperas entre acciones y de los cooldowns del proceso en curso. Sin mediciones usa los valores de `config.js` y dice "(teórico)". Sin cola muestra "-".
- **Contadores junto a la cola.** "Durante unfollow: X cuentas dejadas de seguir." cuenta los `ok` de la cola actual. "Durante escaneo: Y cuentas escaneadas." muestra las cuentas leídas del escaneo guardado o del que está en curso.
- **Orden del log al terminar la cola.** "Dejaste de seguir a @cuenta." aparece antes de "Cola borrada: cola terminada.".

### Cambios en 1.1.4

Parche sobre la 1.1.3. Si tenías el marcador de la 1.1.3, borralo y arrastrá el nuevo.

- **Cooldown cada 5 a 15 acciones.** El cooldown de 1 a 5 minutos ahora llega después de un número al azar entre 5 y 15 acciones `ok` (antes 5 a 10). El número se vuelve a sortear después de cada cooldown. La duración y la espera entre acciones no cambian.
- **Contador de la próxima espera encima de "Copiar log".** El tiempo restante de la espera en curso (por ejemplo "Próxima acción 0:42") se muestra en su propia fila, encima del botón "Copiar log". La fila "Espera" del bloque de estado se quitó para no repetir el dato. Sin espera, el contador muestra "-".

### Cambios en 1.1.3

Parche sobre la 1.1.2. Si tenías el marcador de la 1.1.2, borralo y arrastrá el nuevo.

- **Cola desde un escaneo parcial.** Con un escaneo parcial guardado, los botones de acción se habilitan. La cola incluye solo las non-mutuals leídas hasta ese momento y el panel la muestra como "Cola parcial: N de M": N son las cuentas de la cola y M el contador de Siguiendo de tu perfil. Si el escaneo parcial no tiene ninguna non-mutual leída, la cola no se crea y el log dice "No hay non-mutuals leídas en el escaneo parcial.". Terminar el escaneo después no amplía la cola: para el resto hay que crear otra, con la misma confirmación de reemplazo de la 1.1.2. Un escaneo completo sin verificar sigue sin habilitar las acciones.
- **Una lectura que falla por red ya no detiene la cola como advertencia.** Si X marca "Error de red en <operación>" en una llamada que solo lee datos mientras se abre o se revisa un perfil (por ejemplo `UserOriginalsTimeline`), el script lo reintenta 2 veces con la espera de reintentos (15 y 30 segundos). Si sigue fallando, la cola pasa a "Pausado (error)" con el mensaje "Pausado por error de lectura: <operación>. La cola queda guardada. Revisá la pestaña y apretá Reanudar cola.". La cuenta queda primera en la cola, sin `ok`, sin sumar a los contadores, y el error queda en `xms.errors`. "Reanudar cola" sigue con esa cuenta.
- Cuenta como lectura una llamada `GET` enviada antes del click de dejar de seguir. Cualquier otro método (`POST` y demás) y cualquier llamada entre el click y la verificación cuentan como escritura y siguen deteniendo como advertencia, igual que un 429, un botón deshabilitado o una redirección a verificación.

### Cambios en 1.1.2

Parche sobre la 1.1.1. Si tenías el marcador de la 1.1.1, borralo y arrastrá el nuevo.

- **Crear una cola con otra pendiente pide confirmación.** Si hay una cola guardada con cuentas pendientes, el botón de la acción no la reemplaza al primer toque. El panel muestra "Hay una cola pendiente de N cuentas (modo X). Crear una nueva la borra. Tocá Confirmar para continuar." y el botón pasa a "Confirmar". Un segundo toque del mismo botón dentro de 8 segundos borra la cola anterior, con la línea "Cola borrada: reemplazada por una nueva (N cuentas pendientes)." en el log, y crea la nueva. Sin ese toque, la confirmación vence y la cola anterior queda igual. Es el mismo esquema que "Descartar cola".
- **"Reanudar cola" ya no se bloquea por un escaneo parcial guardado.** Cada cola nueva guarda la referencia del escaneo del que salió (cuenta, fecha y cantidad de non-mutuals). Al reanudar, el script valida que la sesión sea de esa misma cuenta, sin mirar el escaneo guardado después. Una cola creada con una versión anterior no tiene referencia y sigue con el criterio de la 1.1.1 (pide un escaneo verificado). "Escanear following" y "Reanudar escaneo" no cambian.
- **Espera entre acciones de 10 a 50 segundos.** Antes era de 35 a 85. El cooldown de 1 a 5 minutos cada 5 a 10 acciones no cambia, y la espera base sigue corriendo también después de cada cooldown.

### Cambios en 1.1.1

Parche sobre la 1.1.0. Si tenías el marcador de la 1.1.0, borralo y arrastrá el nuevo.

- **Corte de seguridad tras 3 cuentas seguidas sin botón de dejar de seguir.** Reemplaza el salto sin límite de la 1.1.0. Cada cuenta de acción normal que termina `unverified` porque su perfil no muestra el botón suma 1. Una cuenta que termina `ok` o `mutual` vuelve el contador a 0. Las cuentas interrumpidas no suman ni vuelven el contador a 0. Al llegar a 3, la tercera queda `unverified` y la cola se pausa antes de la siguiente, con el estado "Pausado (sin botón de dejar de seguir)" y el mensaje "Pausado: 3 cuentas seguidas sin botón de dejar de seguir. Revisá la pestaña y reanudá." La pausa no cuenta para el cooldown. "Reanudar cola" sigue con la siguiente cuenta y el contador arranca de 0. Si la tercera era la última de la cola, el corte rige igual: la cola queda en "Pausado (error)" con el mismo mensaje y la misma línea de log. No es un tope: frena la cola para que revises si cambió la interfaz, el idioma o la sesión.
- **Click sin confirmación verificable: pausa por error, sin reintento.** Si después del click en "Siguiendo" no aparece el diálogo de confirmación, o si después de confirmar la cuenta sigue con el botón "Siguiendo", el script no reintenta ni vuelve a hacer click. La cola queda en "Pausado (error)" con un mensaje que nombra la cuenta y el paso que falló. La cuenta queda primera en la cola y con el error en `xms.errors`.
- **Espera base también después del cooldown.** Al terminar un cooldown corre la espera de 35 a 85 segundos antes de la siguiente acción, como después de cualquier `ok`.
- **Diálogo abierto al reanudar.** Si aparece "Cancelar", el script lo toca. Si no aparece, no hace ningún click y la cola queda en pausa por error, con el detalle en `xms.errors`, igual que en la 1.0.8.
- **Ok solo después de verificar.** Cancelar el diálogo deja la cuenta seguida, así que esa revisión nunca la registra como `ok`. Después de cancelar, el script revisa el perfil y repite la acción completa: click en "Siguiendo", confirmación en el diálogo y verificación de que el diálogo se cerró y el botón ya no está. Recién ahí registra el resultado. Si después de cancelar el botón ya no aparece, la cuenta queda `unverified` con el detalle "No se pudo verificar al reanudar. Revisar a mano."
- Cada corte por 3 cuentas, cada cancelación al reanudar y cada pausa por error del diálogo escriben una línea en el log con la hora y el motivo.

### Cambios en 1.1.0

Si tenías el marcador de la 1.0.8, borralo y arrastrá el nuevo.

**Qué pasó en la 1.0.x.** En la prueba real se vio que los botones del perfil en x.com no tienen `data-testid`. Los selectores de la 1.0.x (`profileActions`, `unfollowButton`, `followButton` y `confirmUnfollow`) no coincidían con nada, así que ninguna prueba real llegó a hacer un click de dejar de seguir. El historial real no tiene ni un `ok`. Las pruebas automáticas pasaban porque simulaban botones con `data-testid`.

**Cómo se verificó el cambio.** Los selectores nuevos salen de lo que muestra x.com en el perfil de una cuenta seguida, con la marca "Te sigue": un botón con `aria-label` "Dejar de seguir a @cuenta" y texto "Siguiendo", y al tocarlo un diálogo `[role="dialog"]` con los botones "Cancelar" y "Dejar de seguir". Por ahora hay un solo ejemplo verificado. La primera ejecución real tiene que confirmarlo con otras cuentas. Las pruebas automáticas ahora simulan esa misma estructura, sin `data-testid`.

- Dejar de seguir funciona con los selectores nuevos. El script toca el botón "Siguiendo" solo si su `aria-label` nombra a la cuenta de la cola. Si nombra a otra, no hace click y registra el error.
- Después de confirmar, espera que el diálogo se cierre y que el botón "Siguiendo" de esa cuenta ya no esté. No usa el botón "Seguir" para verificar: ese botón queda para la 1.3.
- La marca "Te sigue" se sigue revisando en el perfil antes de cada acción. Si aparece, la cuenta queda como `mutual`, sin click.
- **No hay tope diario ni por sesión.** El bloque "Topes" del panel solo informa cuántas acciones van en la sesión y en el día. La cola no se frena por cantidad. **El riesgo para tu cuenta lo asumís vos.**
- Se quitó la pausa larga de 5 a 15 minutos. En su lugar hay un cooldown de 1 a 5 minutos cada 5 a 10 acciones `ok`, las dos cosas al azar. El número se vuelve a sortear después de cada cooldown. La espera de 35 a 85 segundos entre acciones sigue igual.
- **Cómo se trata una cuenta sin verificar.** Si al reanudar no se puede confirmar que seguís a la cuenta interrumpida, o si el perfil de una cuenta no muestra el botón de dejar de seguir, la cuenta se salta. Queda en el historial como `unverified` con el motivo, no suma a ningún contador (sesión, día ni cooldown) y la cola sigue con la siguiente. Revisala a mano. Una cola nueva la vuelve a incluir. Desde la 1.1.1, después de 3 cuentas seguidas de acción normal sin botón de dejar de seguir, la cola se pausa (ver "Cambios en 1.1.1").
- Si al tocar "Reanudar cola" el diálogo de confirmación quedó abierto, el script toca "Cancelar" y sigue. Si no aparece ese botón o el diálogo no se cierra, la cola queda en pausa por error. La 1.1.1 aclara qué pasa con la cuenta después de cancelar.
- Los tres modos arman la cola a partir del último escaneo verificado, sin las cuentas que ya están cerradas en el historial. No piden doble confirmación.
- La selección vive en el panel: se conserva entre pausas y reanudaciones en la misma pestaña, y se borra al recargar.

### Cambios en 1.0.8

Si tenías el marcador de la 1.0.7, borralo y arrastrá el nuevo. Si la pestaña tenía abierto el panel de la 1.0.7, el marcador nuevo lo reemplaza solo.

- El escaneo se puede reanudar. Si se pausa (pestaña oculta o "Detener"), las cuentas leídas, el contador inicial, la pasada y la ronda quedan guardados en `xms.scan` como escaneo parcial. Esto reemplaza lo acordado en 1.0.6, cuando el escaneo pausado se descartaba.
- Botón nuevo "Reanudar escaneo". Vuelve a leer el contador de Siguiendo. Si coincide con el inicial, sigue desde las cuentas ya leídas. Si cambió, no sigue solo: el panel te pregunta. "Escanear following" arranca de cero, y tocar "Reanudar escaneo" otra vez continúa con las cuentas ya leídas.
- Durante el escaneo, el panel muestra "No seguidores hasta ahora: N (leídas X de Y)" y la lista se actualiza al final de cada ronda. Todo figura como provisional hasta que el escaneo termina. Si una marca "Te sigue" aparece tarde, el número baja y se muestra tal cual.
- La pausa por pestaña oculta tiene su propio motivo en el log y en el estado: "Pausado (pestaña oculta)". Solo el botón "Detener" escribe "Detenido por el usuario". Una recarga con un proceso en curso queda como "Pausado (pestaña recargada)", y otra versión cargada en la misma pestaña, como "Pausado (otra versión cargada)".
- "Reanudar cola" nunca inicia un escaneo. Un escaneo solo arranca con "Escanear following" o "Reanudar escaneo". El log registra qué botón fue y si el click vino del mouse, del teclado o de un click sintético.
- La revisión de la hoja de confirmación abierta se hace solo al tocar "Reanudar cola", antes de la primera acción. En 1.0.7 se hacía antes de cada acción.
- Un escaneo parcial deja bloqueadas las acciones y "Reanudar cola", igual que un escaneo sin verificar.

### Cambios en 1.0.7

Si tenías el marcador de la 1.0.6, borralo y arrastrá el nuevo. Cualquier cambio en `config.js` o en el script obliga a arrastrar el marcador otra vez. Si la pestaña tenía abierto el panel de la 1.0.6, el marcador nuevo lo reemplaza solo.

Importante si usaste la 1.0.6 con una cola de más de una cuenta: desde la segunda cuenta, esa versión registraba cada cuenta como hecha sin abrir su perfil ni hacer click, y la sumaba a los topes. La 1.0.7 lo corrige. Si corriste una cola así, revisá en X a quién seguís todavía antes de confiar en el historial.

- "Detener" pausa la cola y la conserva. El estado queda como "Pausado (detenido por el usuario)" y la lista no se reinicia.
- "Reanudar cola" se habilita siempre que haya una cola guardada y ningún proceso activo: después de "Detener", de una pausa por pestaña oculta, de un error o de una advertencia. Si falta el chequeo de sesión o la verificación del escaneo, el click lo explica en el log.
- Solo "Descartar cola" borra una cola con cuentas pendientes, y pide confirmación en el panel: el primer toque cambia el botón a "Confirmar descarte". Una cola que termina sin cuentas se borra sola, como antes. Cada borrado queda en el log con su motivo.
- Antes de retomar una acción interrumpida, el script revisa el perfil y decide solo con evidencia: "todavía la seguís" si aparece el botón de dejar de seguir, y "ya no la seguís" si aparecen el contenedor de acciones y el botón de seguir, sin el de dejar de seguir. Cualquier otra cosa es un error registrado, no un "ok". El log dice qué selector sirvió de evidencia.
- Si la cuenta interrumpida ya no se sigue, aunque la hayas dejado a mano, se registra como hecha y suma a los topes.
- Si al reanudar la hoja de confirmación de X sigue abierta, el script no toca nada: registra el error y deja la cola pausada. Cerrala a mano y apretá "Reanudar cola".
- Una parada en medio de una acción ("Detener", pestaña oculta o advertencia) deja esa acción como interrumpida, y se revisa al reanudar.

### Cambios en 1.0.6

Si tenías el marcador de la 1.0.5, borralo y arrastrá el nuevo. Cualquier cambio en `config.js` o en el script obliga a arrastrar el marcador otra vez. Si la pestaña tenía abierto el panel de la 1.0.5, el marcador nuevo lo reemplaza solo.

Si salís de la pestaña de X mientras corre un proceso, el proceso se pausa y hay que reanudarlo a mano.

- Pausa por pestaña oculta (`behavior.pauseOnHidden`). Si la pestaña de X queda oculta durante un escaneo o una cola de acciones, el proceso se pausa antes de la siguiente lectura o acción. El estado queda como "Pausado (pestaña oculta)" y el log registra la pausa.
- Escaneo pausado: se descarta, sin guardar resultado parcial. Volvé a la pestaña y escaneá de nuevo con el botón de siempre.
- Cola pausada: queda guardada. Si la pausa llegó en medio de una acción, esa acción se registra como interrumpida, no como error ni como advertencia, y la cuenta queda primera en la cola.
- Volver a la pestaña no reanuda nada. La cola se reanuda solo con "Reanudar cola".
- Al reanudar una acción interrumpida, el script revisa primero el perfil de esa cuenta. Si ya no la seguís, la registra como hecha sin volver a hacer click. Si todavía la seguís, la acción se reintenta.
- Mientras hay un proceso activo, el panel muestra debajo del estado: "Si salís de la pestaña de X, el proceso se pausa."
- Roadmap reordenado.

### Cambios en 1.0.5

Si tenías el marcador de la 1.0.4, borralo y arrastrá el nuevo. Cualquier cambio en `config.js` o en el script obliga a arrastrar el marcador otra vez. Si la pestaña tenía abierto el panel de la 1.0.4, el marcador nuevo lo reemplaza solo.

- Contador final: al terminar, el script vuelve a tu perfil y espera a que el contador "Siguiendo" muestre un número antes de leerlo. En la 1.0.4 leía la pestaña "Siguiendo" de la lista, que no tiene número, y el escaneo quedaba sin verificar aunque las cuentas coincidieran.
- Una sola pasada: se quitó la segunda pasada, que alargaba el escaneo sin sumar marcas "Te sigue". Se quitó `scan.secondPass` de `config.js`. Una cuenta es mutual si su fila tiene la marca cuando se lee.
- El escaneo queda verificado solo si las cuentas leídas son iguales al contador del inicio, el contador final se pudo leer y coincide con el del inicio, y no se agotaron los reintentos de red.
- El escaneo no tiene pausas largas. Las lecturas usan la espera de siempre (`timing.readDelay`). Las pausas largas siguen solo en las acciones de dejar de seguir.

### Cambios en 1.0.4

Si tenías el marcador de la 1.0.3, borralo y arrastrá el nuevo. Cualquier cambio en `config.js` o en el script obliga a arrastrar el marcador otra vez. Si la pestaña tenía abierto el panel de la 1.0.3, el marcador nuevo lo reemplaza solo.

- Fin de la pasada: termina cuando las cuentas leídas llegan al contador o lo pasan y la última ronda no agregó cuentas, o cuando se agotan los intentos extra al final de la página. Ya no depende de que la cantidad sea exactamente igual. Si se leen más cuentas que el contador, el log registra el exceso.
- Verificación: el escaneo queda verificado solo si las cuentas fusionadas son exactamente iguales al contador.
- Un error de red mientras se lee la lista ya no frena el escaneo. Se reintenta hasta 3 veces, con una espera de 3 a 8 segundos (`scan.networkRetries` y `scan.networkWaitRange`). Si se agotan, la pasada queda incompleta y el escaneo, sin verificar. En las acciones de dejar de seguir, un error de red sigue frenando el proceso como antes.
- Solo cuentan los avatares que tienen cerca, en su fila, un botón o enlace "Siguiendo" (o "Following"). Las etiquetas están en `followingLabels` de `config.js`. El log registra cuántos avatares se ignoraron en cada pasada.
- El log registra cuántas cuentas leyó cada pasada y cuáles aparecieron solo en una de las dos, con hasta 20 handles por grupo.
- Al terminar, el contador "Siguiendo" se vuelve a leer. Si cambió durante el escaneo, queda sin verificar.
- Un escaneo hecho con la 1.0.2 no tenía segunda pasada. Si el panel todavía muestra uno de esa versión, volvé a escanear antes de revisar los non-mutuals.

### Cambios en 1.0.3

Si tenías el marcador de la 1.0.2, borralo y arrastrá el nuevo. Cualquier cambio en `config.js` o en el script obliga a arrastrar el marcador otra vez. Si la pestaña tenía abierto el panel de la 1.0.2, el marcador nuevo lo reemplaza solo.

- El contador "Siguiendo" de tu perfil se lee antes de escanear. Mientras escanea, el panel muestra "Leídas X de Y".
- Al llegar al final de la lista, si faltan cuentas frente al contador, el escaneo hace hasta 4 intentos extra: vuelve al final, espera entre 5 y 10 segundos y relee (`scan.endRetries` y `scan.endWaitRange`).
- Segunda pasada: terminada la primera lectura, vuelve al inicio y recorre la lista otra vez. Si una cuenta tuvo la marca "Te sigue" en cualquiera de las dos pasadas, queda como mutual. Se desactiva con `scan.secondPass: false`.
- La verificación de cordura se evalúa después de las dos pasadas y de los intentos extra.
- El log queda guardado en `xms.log` (últimas 200 líneas, `logMax`) y el panel lo muestra al cargar, con más alto y scroll propio. Cada línea lleva día, mes y hora.
- Botón "Copiar log": copia el log guardado completo al portapapeles.
- El log registra cada ronda sin cuentas nuevas, cada intento extra y el motivo por el que terminó cada pasada.

### Cambios en 1.0.2

Si tenías el marcador de la 1.0.1, borralo y arrastrá el nuevo. Si la pestaña de x.com tenía abierto el panel de la 1.0.1, recargala antes de usar el marcador nuevo. Desde la 1.0.2, una versión nueva reemplaza sola a la anterior en la misma pestaña.

- El escaneo ya no lee la lista de followers. Lee solo tu following y toma como mutual a cada cuenta que tiene la marca "Te sigue" (o "Follows you"). Las etiquetas están en `followsYouLabels` de `config.js`.
- Las cuentas se leen por la imagen de avatar (`img[src*="profile_images"]`) dentro de `main`, porque X quitó los `data-testid` de la lista.
- Verificación de cordura: el escaneo queda verificado solo si encontró al menos una marca "Te sigue" y si la cantidad de cuentas leídas coincide con el contador "Siguiendo" de tu perfil. Si no, las tres acciones y "Reanudar cola" quedan deshabilitadas y el panel muestra el motivo.
- Un escaneo guardado por una versión anterior no está verificado. Hay que escanear de nuevo antes de actuar.
- Antes de dejar de seguir, el script confirma que el perfil abierto muestra "@cuenta" y que no tiene la marca "Te sigue".

### Cambios en 1.0.1

- El usuario propio se detecta por el `aria-label` del enlace al perfil ("Perfil" o "Profile"), no por `data-testid`. Las etiquetas están en `profileLabels` de `config.js`.
- Las rutas que nunca son un usuario (home, explore, notifications y otras) están en `reservedPaths` y se descartan.
- Antes de escanear o de dejar de seguir, el panel chequea la sesión y muestra el primer problema que encuentra. Si el chequeo falla, los botones quedan bloqueados.
- Si una lista se lee vacía, el log indica qué selector no encontró nada.

## Advertencia de riesgo

Usar automatizaciones puede contravenir las reglas de X y provocar restricciones o el cierre de la cuenta. Desde la 1.1.0 no hay tope diario ni por sesión: el script deja de seguir a toda la cola, con una espera de 10 a 50 segundos entre acciones y un cooldown de 1 a 5 minutos cada 5 a 15 acciones. Esos valores reducen el riesgo, pero no lo eliminan, y el riesgo para tu cuenta lo asumís vos. Si X muestra una advertencia, el proceso se detiene. Antes de reanudar, revisá tu cuenta y esperá.

Usalo bajo tu responsabilidad.

## Instalación

1. Abrí https://maximoambro.github.io/XManagmentStudio/
2. Mostrá la barra de marcadores del navegador (Ctrl+Shift+B en Chrome y Edge).
3. Arrastrá el botón "XManagmentStudio" a la barra.

La página arma el bookmarklet con el contenido de `config.js` y `xmanagmentstudio.js`. El código queda entero dentro del marcador, así que no carga nada externo desde x.com.

Cualquier cambio en `config.js` o en `xmanagmentstudio.js`, incluida una versión nueva, obliga a arrastrar el marcador otra vez. El marcador viejo sigue corriendo el código viejo. Borralo de la barra y arrastrá el nuevo desde la página.

### Alternativa: consola

Si tu navegador no ejecuta bookmarklets en x.com:

1. Copiá el código desde la misma página ("Copiar código").
2. En x.com, abrí la consola (F12, pestaña Console).
3. Pegá el código y apretá Enter. Chrome puede pedir que escribas `allow pasting` primero.

### Probar en local

`index.html` lee los scripts con `fetch`, así que no funciona abierto como archivo. Levantá un servidor estático en la carpeta del proyecto, por ejemplo:

```
python -m http.server 8000
```

y abrí `http://localhost:8000`.

## Uso

1. Entrá a x.com con tu sesión iniciada.
2. Hacé clic en el marcador. Se abre un panel a la derecha con el chequeo de sesión. Si dice "Sesión detectada: @tuusuario.", podés seguir. Si muestra otro mensaje, resolvé lo que indica; los botones quedan bloqueados hasta entonces.
3. Tocá "Escanear following". El script abre tu perfil para leer el contador "Siguiendo", recorre `/{usuario}/following` una vez con desplazamiento automático hasta el final y al terminar vuelve a tu perfil para leer el contador otra vez. No lee la lista de followers. Dejá la pestaña abierta. Desde la 1.1.5 el escaneo sigue aunque la pestaña quede oculta, pero el navegador puede frenar los tiempos y X puede no dibujar la lista en segundo plano (ver Limitaciones). El panel muestra "No seguidores hasta ahora: N (leídas X de Y)" mientras avanza, y la lista se va completando al final de cada ronda. Todo es provisional hasta que el escaneo termina: una marca "Te sigue" que aparece tarde puede bajar el número.

   Si tocás "Detener", el escaneo se pausa y queda guardado como parcial. Para seguir, tocá "Reanudar escaneo". El script vuelve a leer el contador de Siguiendo: si es igual al del inicio, sigue desde las cuentas ya leídas; si cambió, te pregunta antes de seguir. "Escanear following" siempre arranca de cero.
4. Al terminar, el panel muestra los non-mutuals: cuentas que seguís y que no tienen la marca "Te sigue". Debajo aparece si el escaneo quedó verificado o el motivo por el que no. Sin verificación, las acciones no se habilitan, salvo con un escaneo parcial (ver abajo).
5. Marcá cuentas con los checkboxes. Hay botones para seleccionar y deseleccionar todo, y un contador de seleccionadas.
6. Elegí una acción:
   - Dejar de seguir a todos los non-mutuals.
   - Dejar de seguir a los seleccionados.
   - Dejar de seguir a todos menos los seleccionados.

El botón de la acción es la única confirmación. Al tocarlo, se arma la cola y arranca. Si ya hay una cola con cuentas pendientes, el primer toque pide confirmación en el panel y el botón pasa a "Confirmar": el segundo toque, dentro de 8 segundos, borra la cola anterior y crea la nueva. Desde la 1.1.5 la cola sigue aunque la pestaña de X quede oculta. Si la pausás, queda guardada. Para seguir, apretá "Reanudar cola".

Con un escaneo parcial guardado también se puede crear una cola, desde la 1.1.3. Incluye solo las non-mutuals leídas hasta la pausa y el panel la muestra como "Cola parcial: N de M" (N cuentas en la cola, M el contador de Siguiendo del perfil). Es provisional como la lista: el chequeo en el perfil antes de cada acción vuelve a revisar la marca "Te sigue". Si el parcial no tiene ninguna non-mutual leída, la cola no se crea. Terminar el escaneo después no amplía la cola: para incluir el resto, creá otra.

Cualquier parada pausa la cola y la deja guardada: "Detener", un error o una advertencia. La cola solo se borra con "Descartar cola", al confirmar una cola nueva o cuando no le quedan cuentas.

Para cada cuenta, el script abre su perfil y confirma que muestra "@cuenta". Si aparece la marca "Te sigue", la registra como `omitida_te_sigue` (`mutual` hasta la 1.1.5) y no toca nada. Si no, busca el botón "Siguiendo" cuyo `aria-label` dice "Dejar de seguir a @cuenta", lo toca y confirma en el diálogo con "Dejar de seguir". Después, durante la espera entre acciones, revisa el perfil: registra `ok` solo si aparece el botón "Seguir" y ya no está el "Siguiendo" de esa cuenta. Si sigue el "Siguiendo", reintenta el click una vez; si sigue otra vez, o si no hay evidencia clara, pausa la cola por error. Si el botón nombra a otra cuenta, no hace click y registra el error. Si el perfil no muestra el botón, la cuenta se salta como `unverified`. Después de 3 cuentas seguidas en esa situación, la cola se pausa con el estado "Pausado (sin botón de dejar de seguir)".

Cada 5 a 15 acciones `ok` hay un cooldown de 1 a 5 minutos, con su línea en el log. No hay tope: la cola sigue hasta terminar, salvo que la pauses, que X muestre una advertencia o que salte el corte de seguridad de 3 cuentas seguidas sin botón de dejar de seguir.

### Barra de estado

- Estado: inactivo, activo, pausado (cooldown, error, sin botón de dejar de seguir, pestaña oculta, detenido por el usuario, pestaña recargada, otra versión cargada o esperando tu decisión). Desde la 1.1.6 una cola cortada por una recarga queda en "Pausado (error)" con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.", detenido (advertencia).
- Sesión: acciones `ok` hechas en esta pestaña. Solo informa.
- Hoy: acciones `ok` del día. Se reinicia con la fecha local. Solo informa.
- Cooldown en: acciones `ok` que faltan para el próximo cooldown.

Encima del botón "Copiar log" hay un contador con el tiempo restante de la espera en curso, por ejemplo "Próxima acción 0:42" o "Cooldown 3:10". Sin espera muestra "-". Desde la 1.1.4 reemplaza a la fila "Espera" de la barra de estado. Desde la 1.1.5, al lado está "Tiempo total aprox.: h:mm:ss", la estimación del tiempo que falta para la cola pendiente.

Junto a "Cola: N pendientes" están, desde la 1.1.5, "Durante unfollow: X cuentas dejadas de seguir." (los `ok` de la cola actual) y "Durante escaneo: Y cuentas escaneadas." (las cuentas leídas del escaneo guardado o en curso). Se muestran siempre, aunque sean 0.

### Botones de control

- Detener: pausa el proceso en curso. Es el único botón que escribe "Detenido por el usuario". En una cola, la deja guardada y el estado pasa a "Pausado (detenido por el usuario)". En un escaneo, guarda el escaneo parcial para seguir con "Reanudar escaneo".
- Reanudar escaneo: sigue un escaneo parcial. Se habilita con un escaneo parcial guardado, la sesión detectada y ningún proceso activo. Antes de seguir vuelve a leer el contador de Siguiendo. Si cambió desde la pausa, no sigue: el panel pregunta y el botón pasa a "Reanudar escaneo (continuar igual)". Tocarlo otra vez continúa con las cuentas ya leídas; "Escanear following" arranca de cero. Al terminar, la verificación es la misma que la de un escaneo sin pausas.
- Reanudar cola: retoma la cola guardada desde la cuenta pendiente. Se habilita siempre que haya una cola guardada y ningún proceso activo, venga de "Detener", de un error o de una advertencia. Volver a la pestaña no reanuda nada por sí solo. Nunca inicia un escaneo. Desde la 1.1.2 valida que la sesión sea de la cuenta del escaneo del que salió la cola; un escaneo parcial guardado después no la bloquea.
- Descartar cola: borra la cola pendiente. El primer toque pide confirmación en el panel ("Confirmar descarte"). El historial no se toca.

## Cómo funciona

### Ritmo

| Parámetro | Valor por defecto |
|---|---|
| Espera entre acciones de escritura | 10 a 50 segundos, aleatorio |
| Espera entre lecturas del escaneo | 1 a 5 segundos, aleatorio |
| Cooldown | cada 5 a 15 acciones `ok`, de 1 a 5 minutos |
| Tope por sesión | ninguno (el panel muestra la cantidad) |
| Tope por día | ninguno (el panel muestra la cantidad) |

La sección "Topes" del panel es informativa: muestra cuántas acciones van y la referencia anterior (20 por sesión y 100 por día), sin frenar nada. Los valores se cambian en `config.js`.

Hay un solo proceso activo a la vez, también entre pestañas.

### Detección de advertencias

El proceso se detiene de inmediato y guarda la cola si detecta:

- una respuesta HTTP 429 en las llamadas a la API interna de X que hace la página mientras corre el proceso;
- un error de red en una de esas llamadas que no es lectura: cualquier método distinto de `GET`, o cualquier llamada entre el click de dejar de seguir y su verificación;
- un mensaje de límite de acciones o de error genérico en la interfaz de X;
- el botón de dejar de seguir o la confirmación deshabilitados;
- una redirección a inicio de sesión, verificación o cuenta bloqueada.

Solo se reanuda a mano.

Desde la 1.1.3, un error de red en una lectura de la cola (`GET` antes del click) no es advertencia: se reintenta 2 veces y, si sigue, la cola pasa a "Pausado (error)" con "Pausado por error de lectura: <operación>.". Durante el escaneo, los errores de red se reintentan como antes (hasta 3 veces, de 3 a 8 segundos).

### Persistencia

Todo se guarda en el `localStorage` de x.com:

| Clave | Contenido |
|---|---|
| `xms.history` | historial de acciones: cuenta, acción, resultado, fecha y hora |
| `xms.queue` | cola pendiente y, desde la 1.1.2, la referencia del escaneo del que salió; desde la 1.1.3, si salió de un escaneo parcial (`source.partial`) y el contador del perfil (`source.total`) |
| `xms.daily` | contador del día |
| `xms.settings` | topes elegidos en el panel hasta la 1.0.8, sin uso desde la 1.1.0 |
| `xms.scan` | último escaneo, o el escaneo parcial en curso o pausado |
| `xms.state` | estado del proceso, contador del cooldown y contador de cuentas seguidas sin botón de dejar de seguir |
| `xms.errors` | errores registrados |
| `xms.log` | últimas líneas del log del panel |

El contador de sesión va en `sessionStorage`. Se reinicia al abrir una pestaña nueva, no al recargar.

Una cuenta registrada como hecha en el historial (`ok`, `omitida_te_sigue` o `mutual`) no se vuelve a procesar. Una cuenta `unverified` se saca solo de la cola en curso: una cola nueva la vuelve a incluir. Cada operación fallida se reintenta hasta 2 veces con espera creciente (15 y 30 segundos). Si sigue fallando, el proceso se pausa y el error queda registrado. La cuenta queda primera en la cola. Desde la 1.1.1 hay una excepción: si el diálogo de confirmación no aparece después del click, o si sigue abierto después de confirmar, no se reintenta y la cola se pausa por error en el acto. Desde la 1.1.5, si después de confirmar la cuenta sigue con "Siguiendo", el click se reintenta una sola vez (ver "Cambios en 1.1.5").

El historial se escribe antes de sacar la cuenta de la cola. Si algo corta entre los dos pasos, la cola se limpia contra el historial en la siguiente vuelta.

## Configuración

`config.js` concentra:

- selectores del DOM de X;
- rutas de following y perfil (la de followers queda, sin uso desde la 1.0.2);
- textos que cuentan como advertencia, en español e inglés;
- rutas que cuentan como redirección a verificación;
- etiquetas del enlace al perfil propio (`profileLabels`), de la marca "Te sigue" (`followsYouLabels`), del botón "Siguiendo" de cada fila (`followingLabels`) y rutas que nunca son un usuario (`reservedPaths`);
- rangos de pausas, reintentos y tiempos de espera;
- referencia de topes, solo para mostrar;
- etiquetas del botón de dejar de seguir (`unfollowAriaPrefixes`), de la confirmación (`confirmUnfollowLabels`), de cancelar (`cancelLabels`) y del botón "Seguir" que se lee como evidencia después de dejar de seguir (`followLabels`);
- pausa por pestaña oculta (`behavior.pauseOnHidden`), en `false` desde la 1.1.5;
- claves de almacenamiento.

Cuando X cambia su interfaz, lo normal es que solo haya que tocar los selectores.

## Archivos

| Archivo | Función |
|---|---|
| `index.html` | página de GitHub Pages: bookmarklet y código para la consola |
| `xmanagmentstudio.js` | lógica y panel flotante |
| `config.js` | selectores, pausas, topes y claves |
| `README.md` | este documento |

## Limitaciones conocidas

- Desde la 1.1.5 el proceso sigue con la pestaña de X oculta, pero el navegador puede frenar los temporizadores (en Chrome, hasta una vuelta por minuto después de un rato oculta) y X puede no dibujar las filas de la lista en segundo plano. Las esperas pueden durar más de lo planeado y el escaneo puede tardar más o quedar sin verificar. El log registra cada espera y cada "Retraso de temporizador" para medirlo. Con `behavior.pauseOnHidden` en `true` vuelve la pausa por pestaña oculta de la 1.0.6.
- El botón "Seguir" (`followLabels`) que confirma que una cuenta se dejó de seguir no está verificado en x.com. Si no coincide, ninguna cuenta queda `ok` y la primera pausa la cola.
- Si la ventana es muy angosta, X esconde el enlace al perfil y el chequeo de sesión falla. Agrandá la ventana.
- Los `aria-label` dependen del idioma de la interfaz de X. Si usás un idioma distinto de español o inglés, agregá la etiqueta del enlace al perfil en `profileLabels`.
- El prefijo del `aria-label` del botón de dejar de seguir solo está verificado en español ("Dejar de seguir a @"). Con la interfaz en otro idioma, el botón no se encuentra y las cuentas se saltan como `unverified`, sin clicks. Al tercer caso seguido la cola se pausa.
- Depende del DOM de X. Si X cambia los selectores, el escaneo o la acción fallan hasta actualizar `config.js`.
- Los textos "Te sigue" y "Siguiendo" dependen del idioma de la interfaz. Si usás otro idioma, agregá la marca en `followsYouLabels` y el texto del botón en `followingLabels`.
- Si pasás el mouse sobre el botón "Siguiendo" de una fila mientras escanea, X puede cambiar su texto y esa fila no se cuenta en esa ronda. Dejá el mouse fuera de la lista.
- Si el contador del perfil está abreviado (por ejemplo "1,2 mil"), no coincide con lo leído y el escaneo queda sin verificar.
- El escaneo de cuentas grandes tarda. Con 2000 cuentas seguidas, cuenta varios minutos, más hasta 4 esperas de 5 a 10 segundos si faltan cuentas al final.
- Si algo falla en un escaneo, tocá "Copiar log" y guardá el texto. Ahí figura por qué terminó la lectura.
- Si la marca "Te sigue" de una fila tarda en aparecer y la fila sale de la pantalla antes, esa cuenta queda como non-mutual. El chequeo en su perfil antes de dejar de seguir la vuelve a revisar.
- La detección de 429 se apoya en observar `fetch` y `XMLHttpRequest` de la página. Si X cambia cómo hace sus llamadas, queda la detección por mensajes y redirecciones.
- La diferencia entre lectura y escritura sale del método HTTP de cada llamada que hace X (`GET` es lectura). Las llamadas las hace la página, no el script. Si X lee datos con `POST`, ese error de red sigue deteniendo como advertencia.
- Un error de lectura que aparece durante una espera (entre acciones o en un cooldown) no corta la espera: lo toma la lectura siguiente, que es la que se reintenta.
- Una cola parcial sale de una lista provisional. Una marca "Te sigue" que el escaneo todavía no vio puede dejar una cuenta mutual en la cola. El chequeo en el perfil antes de dejar de seguir la vuelve a revisar y la registra como `omitida_te_sigue`.
- Si X deja de mostrar la marca "Te sigue" en una cuenta que sí te sigue, esa cuenta aparece como non-mutual. El chequeo en su perfil antes de dejar de seguir la vuelve a revisar.

## Roadmap

La versión 1.0 (Módulo 1, Mi cuenta: escaneo de following, non-mutuals y acciones masivas con selección) quedó cerrada con la 1.0.6.

| Versión | Alcance |
|---|---|
| 1.1 | Lógica de dejar de seguir. Cerrada con la 1.1.0, con los parches 1.1.1, 1.1.2, 1.1.3, 1.1.4, 1.1.5 y 1.1.6. |
| 1.2 | Scrapear otra cuenta: followers de un @usuario. |
| 1.3 | Interacciones directas (likes, retweets y citas de un tweet propio) y lógica de seguir. |
| 2.0 | Traducción a español, inglés, portugués, turco, indonesio, árabe (con soporte RTL) e hindi. |
| 2.1 | Control de acceso por administrador. |
| 3.0 | Funcionamiento continuo y rápido, sin provocar el cierre de la cuenta por scrapeo sospechoso. |

La 3.0 está sin definir. Velocidad y bajo riesgo van en direcciones opuestas, y todavía no hay un método para tener las dos.
