# irondome

Juego de estrategia en tiempo real para navegador. Eliges un país, construyes lanzadores y baterías interceptoras, y tomas a los demás región por región a misilazos. Un solo `index.html`, sin dependencias ni conexión.

Versión 0.7: tres mapas, Sudamérica (12 países, 67 ciudades), América (26 países, 129 ciudades) y Mundo (167 países, 598 ciudades; se gana con la mitad), con tres dificultades.

- **Región ocupada y país completo.** Una región ajena rinde la mitad y se subleva si se queda sin ejército mientras su país siga en pie. Al tener todas las regiones de un país rinde entero y da una ventaja propia (`CFG.bonos`).
- **Ejércitos.** Se reclutan en regiones leales, marchan hasta 900 km, resisten en la guarnición y asaltan ciudades debilitadas.
- **Misiles.** Estándar, señuelos, preciso y pesado, elegidos al disparar. Alcance zonal (1200 km) o continental (3200 km); en América y el Mundo también intercontinental (9000 km).
- **Mejoras.** Velocidad, poder, precisión y escudo, con tres niveles cada una.
- **Traslados.** Lanzadores y baterías se mudan entre ciudades propias con su carga.
- **Coalición.** Quien pasa de un cuarto del continente se vuelve el blanco preferido de los demás.

## Jugar

Abre `index.html`. Con `?semilla=123` la partida es reproducible.

- Arrastrar mueve el mapa; rueda o pellizco acerca.
- Clic en una ciudad tuya: construir lanzador (`L`) o batería (`B`).
- Clic en un blanco enemigo: `F` lanza un misil, `G` una salva de todos los lanzadores listos. El clic derecho sobre el blanco también lanza.
- Con un lanzador tuyo elegido, cada clic en un blanco enemigo dispara desde ese lanzador.
- `Q` cambia el tipo de misil. `R` recluta, `V` mueve ejércitos o traslada la instalación elegida, `A` asalta el blanco elegido y `U` sube el alcance.
- `M` e `I` reponen un misil o un interceptor en cada instalación. Espacio pausa; `1`, `2`, `3` cambian la velocidad.

## Desarrollo

`index.html` se genera desde `src/`:

    node herramientas/armar.mjs      # arma index.html
    node --test pruebas/*.test.mjs   # pruebas de la lógica
    node herramientas/medir.mjs normal 20 "" america   # dificultad medida con un jugador simulado

- `src/logica.js`: simulación sin DOM (economía, misiles, intercepción, capitulación, IA).
- `src/interfaz.js`: canvas, entrada, panel y sonido.
- `src/datos.js`: fronteras y ciudades de cada mapa. Para añadir otro, se suma una entrada a `MAPAS` en `herramientas/mapa.py` y las ventajas de sus países a `CFG.bonos`. Lo genera `herramientas/mapa.py` a partir de Natural Earth 1:50m, que es de dominio público. Las fronteras del mapa mundial son las de esa fuente, que dibuja el control de hecho.
