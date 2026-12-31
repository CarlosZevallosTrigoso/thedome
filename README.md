# irondome

Juego de estrategia en tiempo real para navegador. Eliges un país, construyes lanzadores y baterías interceptoras, y tomas a los demás región por región a misilazos. Un solo `index.html`, sin dependencias ni conexión.

Versión 0.4: acto 1, Sudamérica, con misil zonal (1200 km), mejora a continental (3200 km, tecla `U`) un interceptor y tres dificultades.

## Jugar

Abre `index.html`. Con `?semilla=123` la partida es reproducible.

- Arrastrar mueve el mapa; rueda o pellizco acerca.
- Clic en una ciudad tuya: construir lanzador (`L`) o batería (`B`).
- Clic en un blanco enemigo: `F` lanza un misil, `G` una salva de todos los lanzadores listos. El clic derecho sobre el blanco también lanza.
- Con un lanzador tuyo elegido, cada clic en un blanco enemigo dispara desde ese lanzador.
- `M` e `I` reponen un misil o un interceptor en cada instalación. Espacio pausa; `1`, `2`, `3` cambian la velocidad.

## Desarrollo

`index.html` se genera desde `src/`:

    node herramientas/armar.mjs      # arma index.html
    node --test pruebas/*.test.mjs   # pruebas de la lógica
    node herramientas/medir.mjs normal 20   # dificultad medida con un jugador simulado

- `src/logica.js`: simulación sin DOM (economía, misiles, intercepción, capitulación, IA).
- `src/interfaz.js`: canvas, entrada, panel y sonido.
- `src/datos.js`: fronteras y ciudades. Lo genera `herramientas/mapa.py` a partir de Natural Earth 1:50m, que es de dominio público.
