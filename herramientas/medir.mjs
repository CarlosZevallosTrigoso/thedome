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
  const ajenas = E.inst.filter((x) => J.dueno(x) !== yo);
  const R = J.alcanceDe(E, yo);
  const cerca = (c) => Math.min(...ajenas.map((e) => J.distKm(c.lon, c.lat, e.lon, e.lat)));
  const nBat = mias.filter((c) => c.bat).length, nLan = mias.filter((c) => c.lan).length;
  if (sinBat && nBat <= nLan && B.dinero >= C.bateria.costo) J.construir(E, yo, sinBat, 'bateria');
  else if (B.dinero >= C.lanzador.costo) { const c = mias.filter((x) => !x.lan && cerca(x) < R - 60).sort((a, b) => cerca(a) - cerca(b))[0]; if (c) J.construir(E, yo, c, 'lanzador'); }
  const lans = E.inst.filter((x) => x.tipo === 'lanzador' && J.dueno(x) === yo && x.obra <= 0);
  const alTiro = (e) => lans.some((l) => J.distKm(l.lon, l.lat, e.lon, e.lat) <= R);
  if (!ajenas.some(alTiro) && B.dinero >= 500 && B.nivel === 1 && lans.length >= 2) J.mejorar(E, yo);
  if (lans.reduce((s, l) => s + l.stock, 0) < 3) return;
  // se concentra en una ciudad hasta que cae: primero su batería, luego su lanzador, luego ella
  const op = ajenas.filter(alTiro).filter((e) => e.vida > 0);
  if (!op.length) return;
  if (!E.foco || E.foco.dueno === yo || !op.includes(E.foco)) {
    const hostil = (c) => (E.bandos[c.dueno].enemigo === yo ? 0 : 1), d = (c) => Math.min(...lans.map((l) => J.distKm(l.lon, l.lat, c.lon, c.lat)));
    E.foco = op.filter((e) => e.tipo === 'ciudad').sort((a, b) => hostil(a) - hostil(b) || d(a) - d(b))[0];
    if (!E.foco) return;
  }
  const c = E.foco;
  for (const e of [c.bat, c.lan, c].filter((e) => e && e.vida > 0 && alTiro(e)).slice(0, 2)) J.fuego(E, yo, e, 3);
}

for (const pais of ['PER', 'ARG', 'ECU', 'BRA']) {
  const res = [];
  for (let s = 1; s <= 12; s++) {
    const E = J.crear(DATOS, { semilla: s * 7919, jugador: pais, dificultad: dif });
    let n = 0, max = 1;
    while (!E.fin && E.t < MIN * 60) { J.paso(E, 1 / 30); E.eventos.length = 0; if (++n % 30 === 0) { jugar(E, pais); max = Math.max(max, J.ciudadesDe(E, pais).length); } }
    res.push({ fin: E.fin, t: E.t, max, tengo: J.ciudadesDe(E, pais).length });
  }
  const der = res.filter((r) => r.fin === 'derrota');
  console.log(`${dif} ${pais}: derrotas ${der.length}/12${der.length ? ' (a los ' + der.map((r) => (r.t / 60).toFixed(0)).join(', ') + ' min)' : ''}, victorias ${res.filter((r) => r.fin === 'victoria').length}, ciudades al final ${res.map((r) => r.tengo).join(' ')}`);
}
