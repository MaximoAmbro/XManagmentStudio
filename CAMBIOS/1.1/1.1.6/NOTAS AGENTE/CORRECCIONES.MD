# Corrección 1.1.6, vuelta 1

Versión: 1.1.6. Vuelta de corrección: 1 de 3.

Tres hallazgos mecánicos de severidad baja. Ninguno cambia clicks, esperas, cooldown ni la verificación de D-36.

## Hallazgos a corregir

**H-01.** Archivo: `xmanagmentstudio.js`, funciones `pingOwner`, `onLockMsg`, `lockState`, y los dos llamadores, `reconcileOnLoad` y `acquireLock`.

Qué incumple: `pingOwner` promete devolver `true`, `false` o `null`. Con dos consultas a la vez, la primera no devuelve nada nunca.

Evidencia:
- `pongWait = { nonce: nonce, owner: owner, resolve: resolve };` guarda una sola espera.
- El vencimiento solo resuelve si `pongWait && pongWait.nonce === nonce`.
- `reconcileOnLoad()` consulta al dueño al cargar. Si el usuario aprieta un botón que arranca un proceso antes de 700 ms, `acquireLock` consulta de nuevo y pisa `pongWait`. La promesa de `reconcileOnLoad` queda sin resolver, y esa carga no reconcilia `xms.state` ni escribe "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.".

Qué tiene que quedar cumplido:
- Cada llamada a `pingOwner` termina siempre: con `true` si el dueño contesta a esa consulta, con `false` al vencer los 700 ms, con `null` sin canal. Dos consultas superpuestas no se pisan.
- Una respuesta del dueño a una consulta no resuelve otra consulta con otro `nonce`.
- Ningún otro comportamiento del bloqueo cambia: mismos 5 s, 15 s y 700 ms, mismos mensajes, mismos estados `free`, `mine`, `busy` y `stale`.
- Una prueba nueva en la suite: con un `xms.lock` de otro dueño que no contesta, la carga arranca `reconcileOnLoad` y, antes de 700 ms, se arranca un proceso. Las dos consultas terminan, y el estado guardado queda reconciliado o tomado por el proceso nuevo, sin promesas colgadas.

**H-02.** Archivo: `README.md`, sección "Barra de estado", línea que empieza con "- Estado:".

Qué incumple: la frase nueva de la 1.1.6 quedó dentro de la enumeración y dejó suelto el último elemento.

Evidencia: "...otra versión cargada o esperando tu decisión). Desde la 1.1.6 una cola cortada por una recarga queda en "Pausado (error)" con "Interrumpida por recarga de la página. Revisá el perfil y apretá Reanudar cola.", detenido (advertencia)."

Qué tiene que quedar cumplido:
- La enumeración de estados queda completa y termina en "detenido (advertencia).", como en la 1.1.5.
- La aclaración sobre la cola cortada por una recarga queda en una frase aparte, con el mismo texto del mensaje.
- Ninguna otra línea del README cambia.

**H-03.** Archivo: la suite `test116.js` (fuera del repo, se genera con `build116.js` a partir de `new116.js`), caso C7. Y `CAMBIOS/1.1/1.1.6/CAMBIOS/CAMBIO-1.1.6.md`, sección 6.

Qué incumple: el informe dice que las pruebas nuevas cubren "C1 a C10". La salida solo tiene `click_after` a los 500 ms: "PASS C7: click_after a los 500 ms con dialogPresent, triggerPresent, confirmBtnPresent y disabled". No hay prueba de la entrada a los 8000 ms.

Qué tiene que quedar cumplido:
- Una prueba que compruebe que, después de un click que escribe, `xms.diag` tiene una entrada `click_after` con `afterMs` 8000 y los mismos campos que la de 500 ms.
- Si la prueba se hace con un tiempo acortado, el informe lo dice.
- La sección 6 del informe de Claude Code tiene la cifra nueva copiada de la salida real, sin redondear.

## Qué no tenés que tocar

- `config.js`, `index.html`, `CAMBIOS/DECISIONES.md`, `.git/` y `.claude/`.
- En `xmanagmentstudio.js`, nada fuera de lo que pide H-01.
- En `README.md`, nada fuera de lo que pide H-02.
- Nada de lo que no esté en la lista de arriba.
- En particular, no corrijas ni cambies estos hallazgos del informe de revisión. Son decisiones, verificación en x.com o fuera de alcance, y los resuelve el usuario:
  - H-04, la pérdida del bloqueo solo se detecta en el latido;
  - H-05, el cooldown cortado no se retoma al reanudar;
  - H-06, la pausa de B1 no rige al final de la lista ni sin contador;
  - H-07, los enganches de la página pasan a la instancia nueva al reemplazar una versión;
  - H-08, fixtures que no existen (D1, D2, D3);
  - H-09, pruebas que faltan para caminos que agregó el agente, salvo la de H-01;
  - H-10, costo del observer del diagnóstico en X;
  - H-11, estructura de `DECISIONES.md`;
  - las decisiones 4.1 a 4.19 del informe de revisión.

## Pruebas

- Corré `node --check config.js` y `node --check xmanagmentstudio.js`.
- Regenerá `test116.js` con `build116.js` y corré la suite desde `C:\Users\maxim\AppData\Local\Temp\claude\s\063093300942\scratchpad`: `node test116.js "c:/Users/maxim/Documents/A1.Repositorios/XManagmentStudio" config115.js`.
- Guardá la salida completa de los dos pasos en `CAMBIOS/1.1/1.1.6/CAMBIOS/PRUEBAS-1.1.6-1.txt`.
- No copies la suite al repositorio.

## Estilo

Español rioplatense con voseo. Frases cortas. Sin signos de exclamación, sin guiones largos, sin emojis, sin frases de relleno.
