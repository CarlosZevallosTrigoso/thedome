// Mide la dificultad con un jugador simulado sencillo: defiende todas sus ciudades,
// pone lanzadores cerca del vecino más flojo y dispara salvas de 3 o más.
// Uso: node herramientas/medir.mjs [dificultad] [minutos]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const J = require('../src/logica.js'), DATOS = require('../src/datos.js'), C = J.CFG;
const dif = process.argv[2] || 'normal', MIN = +(process.argv[3] || 20);

function jugar(E, yo) {
  const B = E.bandos[yo]; B.autoI = true; B.autoM = true;
  const mias = J.ciudadesDe(E, yo).filter((c) => c.vida > 0);
  const sinBat = mias.filter((c) => !c.bat).sort((a, b) => b.nivel - a.nivel)[0];
  const ajenas = E.inst.filter((x) => x.terr.dueno !== yo);
  const R = J.alcanceDe(E, yo);
  const cerca = (c) => Math.min(...ajenas.map((e) => J.distKm(c.lon, c.lat, e.lon, e.lat)));
  const nBat = mias.filter((c) => c.bat).length, nLan = mias.filter((c) => c.lan).length;
  if (sinBat && nBat <= nLan && B.dinero >= C.bateria.costo) J.construir(E, yo, sinBat, 'bateria');
  else if (B.dinero >= C.lanzador.costo) { const c = mias.filter((x) => !x.lan && cerca(x) < R - 60).sort((a, b) => cerca(a) - cerca(b))[0]; if (c) J.construir(E, yo, c, 'lanzador'); }
  const lans = E.inst.filter((x) => x.tipo === 'lanzador' && x.terr.dueno === yo && x.obra <= 0);
  const alTiro = (e) => lans.some((l) => J.distKm(l.lon, l.lat, e.lon, e.lat) <= R);
  if (!ajenas.some(alTiro) && B.dinero >= 500 && B.nivel === 1 && lans.length >= 2) J.mejorar(E, yo);
  if (lans.reduce((s, l) => s + l.stock, 0) < 3) return;
  // blanco: el país a tiro con menor integridad; dentro de él, baterías primero
  const op = ajenas.filter(alTiro).filter((e) => e.vida > 0);
  if (!op.length) return;
  // se concentra en un país hasta que cae; prefiere al que ya lo está atacando
  if (!E.foco || E.foco.dueno === yo || !op.some((e) => e.terr === E.foco)) {
    const hostil = (t) => (E.bandos[t.dueno].enemigo === yo ? 0 : 1);
    E.foco = op.map((e) => e.terr).sort((a, b) => hostil(a) - hostil(b) || J.ingresoDe(E, a.dueno) - J.ingresoDe(E, b.dueno))[0];
  }
  const T = E.foco;
  const bl = op.filter((e) => e.terr === T).sort((a, b) => (a.tipo === 'bateria' ? 0 : a.tipo === 'lanzador' ? 1 : 2) - (b.tipo === 'bateria' ? 0 : b.tipo === 'lanzador' ? 1 : 2));
  for (const e of bl.slice(0, 2)) J.fuego(E, yo, e, 3);
}

for (const pais of ['PER', 'ARG', 'ECU', 'BRA']) {
  const res = [];
  for (let s = 1; s <= 12; s++) {
    const E = J.crear(DATOS, { semilla: s * 7919, jugador: pais, dificultad: dif });
    let n = 0, max = 1;
    while (!E.fin && E.t < MIN * 60) { J.paso(E, 1 / 30); E.eventos.length = 0; if (++n % 30 === 0) { jugar(E, pais); max = Math.max(max, E.terr.filter((t) => t.dueno === pais).length); } }
    res.push({ fin: E.fin, t: E.t, max, tengo: E.terr.filter((t) => t.dueno === pais).length });
  }
  const der = res.filter((r) => r.fin === 'derrota');
  console.log(`${dif} ${pais}: derrotas ${der.length}/12${der.length ? ' (a los ' + der.map((r) => (r.t / 60).toFixed(0)).join(', ') + ' min)' : ''}, victorias ${res.filter((r) => r.fin === 'victoria').length}, países al final ${res.map((r) => r.tengo).join(' ')}`);
}
