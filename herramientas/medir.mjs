// Mide la dificultad con un jugador simulado sencillo: defiende todas sus ciudades,
// pone lanzadores cerca del vecino más flojo y dispara salvas de 3 o más.
// Uso: node herramientas/medir.mjs [dificultad] [minutos] [países separados por coma] [sur|america|mundo]
// Sin países mide cuatro, cada uno en su propio proceso.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const J = require('../src/logica.js'), MAPA = process.argv[5] || process.env.MAPA || 'sur', DATOS = require('../src/datos.js')[MAPA], C = J.CFG;
const dif = process.argv[2] || 'normal', MIN = +(process.argv[3] || 20);
if (!process.argv[4]) {
  const { spawn } = await import('node:child_process');
  await Promise.all((MAPA === 'sur' ? ['PER', 'ARG', 'ECU', 'BRA'] : MAPA === 'mundo' ? ['PER', 'ESP', 'JPN', 'NGA'] : ['PER', 'MEX', 'CUB', 'USA']).map((p) => new Promise((ok) => spawn(process.execPath, [process.argv[1], dif, MIN, p, MAPA], { stdio: 'inherit' }).on('close', ok))));
  process.exit();
}

const PARTIDAS = { sur: 12, america: 8, mundo: 3 }[MAPA];      // el mapa grande tarda más por partida
function jugar(E, yo) {
  const B = E.bandos[yo]; B.autoI = true; B.autoM = true;
  const mias = J.ciudadesDe(E, yo).filter((c) => c.vida > 0);
  const sinBat = mias.filter((c) => !c.bat).sort((a, b) => b.nivel - a.nivel)[0];
  const ajenas = E.inst.filter((x) => J.dueno(x) !== yo);
  const R = J.alcanceDe(E, yo);
  const vistas = new Map(), cerca = (c) => { if (!vistas.has(c)) vistas.set(c, Math.min(...ajenas.map((e) => J.distKm(c.lon, c.lat, e.lon, e.lat)))); return vistas.get(c); };
  const nBat = mias.filter((c) => c.bat).length, nLan = mias.filter((c) => c.lan).length;
  if (sinBat && nBat <= nLan && B.dinero >= J.costo(E, yo, 'bateria')) J.construir(E, yo, sinBat, 'bateria');
  else if (B.dinero >= J.costo(E, yo, 'lanzador')) { const c = mias.filter((x) => !x.lan && cerca(x) < R - 60).sort((a, b) => cerca(a) - cerca(b))[0]; if (c) J.construir(E, yo, c, 'lanzador'); }
  // guarnece lo ocupado y asalta lo que ya está blando
  const km = (p, q) => J.distKm(p.lon, p.lat, q.lon, q.lat), van = (c) => E.viajes.some((v) => v.de === yo && v.n && v.hacia === c);
  const mal = mias.filter((c) => c.resist > 20 && !c.tropas && !van(c)).sort((a, b) => b.resist - a.resist)[0];
  if (mal) {
    const de = mias.filter((c) => c.tropas > (J.ocupada(c) ? 1 : 0) && km(c, mal) <= C.tropa.alcance).sort((a, b) => km(a, mal) - km(b, mal))[0];
    if (de) J.marchar(E, yo, de, mal, 1);
    else { const r = mias.filter((c) => !J.ocupada(c) && c.vida > 40).sort((a, b) => km(a, mal) - km(b, mal))[0]; if (r) J.reclutar(E, yo, r); }
  }
  // refuerza la ciudad propia más golpeada y asalta lo que ya está blando
  const roja = mias.filter((c) => !J.ocupada(c) && c.vida >= 30 && E.t - c.golpe < 20 && c.tropas < 3).sort((a, b) => b.nivel - a.nivel)[0];
  if (roja && B.dinero >= J.costo(E, yo, 'tropa') + 60) J.reclutar(E, yo, roja);
  for (const c of mias) {
    const n = c.tropas - (J.ocupada(c) ? 1 : 0);
    const obj = n > 0 && ajenas.find((e) => e.tipo === 'ciudad' && !van(e) && km(c, e) <= C.tropa.alcance && n * 0.85 > J.defensaDe(e));
    if (obj) { J.marchar(E, yo, c, obj, n); break; }
  }
  if (B.nivel > 1 && J.siguiente(E, yo) && !ajenas.some((e) => mias.some((c) => c.lan && J.distKm(c.lon, c.lat, e.lon, e.lat) < J.alcanceDe(E, yo))) && B.dinero >= J.costo(E, yo, 'nivel')) J.mejorar(E, yo);
  if (B.dinero > 450) for (const k of ['escudo', 'poder', 'velocidad']) if (J.costo(E, yo, k) + 150 < B.dinero) { J.mejorarRama(E, yo, k); break; }
  const lans = E.inst.filter((x) => x.tipo === 'lanzador' && J.dueno(x) === yo && x.obra <= 0);
  const alTiro = (e) => lans.some((l) => J.distKm(l.lon, l.lat, e.lon, e.lat) <= R);
  if (!ajenas.some(alTiro) && B.dinero >= J.costo(E, yo, 'nivel') && B.nivel === 1 && lans.length >= 2) J.mejorar(E, yo);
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

for (const pais of process.argv[4].split(',')) {
  const res = [];
  for (let s = 1; s <= PARTIDAS; s++) {
    const E = J.crear(DATOS, { semilla: s * 7919, jugador: pais, dificultad: dif });
    let n = 0, max = 1; const dt = MAPA === 'mundo' ? 1 / 15 : 1 / 30;
    while (!E.fin && E.t < MIN * 60) { J.paso(E, dt); E.eventos.length = 0; if (++n % 30 === 0) { jugar(E, pais); max = Math.max(max, J.ciudadesDe(E, pais).length); } }
    res.push({ fin: E.fin, t: E.t, max, tengo: J.ciudadesDe(E, pais).length });
  }
  const der = res.filter((r) => r.fin === 'derrota');
  console.log(`${dif} ${pais}: derrotas ${der.length}/${PARTIDAS}${der.length ? ' (a los ' + der.map((r) => (r.t / 60).toFixed(0)).join(', ') + ' min)' : ''}, victorias ${res.filter((r) => r.fin === 'victoria').length}, ciudades al final ${res.map((r) => r.tengo).join(' ')}`);
}
