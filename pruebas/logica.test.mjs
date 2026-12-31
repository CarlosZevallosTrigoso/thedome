// Pruebas de la lógica pura. Uso: node --test pruebas/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const J = require('../src/logica.js');
const MAPAS = require('../src/datos.js'), DATOS = MAPAS.sur;

const correr = (E, seg, dt = 1 / 30) => { for (let i = 0; i < seg / dt && !E.fin; i++) { J.paso(E, dt); E.eventos.length = 0; } };
const sano = (E) => {
  for (const id in E.bandos) assert.ok(Number.isFinite(E.bandos[id].dinero) && E.bandos[id].dinero >= -1e-6, 'dinero de ' + id);
  for (const x of E.inst) assert.ok(Number.isFinite(x.vida) && Number.isFinite(x.lon) && Number.isFinite(x.lat), 'instalación ' + x.nombre);
  for (const m of E.misiles) assert.ok(Number.isFinite(m.lon) && Number.isFinite(m.lat));
};

test('geodesia: distancias y destino coherentes', () => {
  const d = J.distKm(-77.03, -12.05, -68.15, -16.5);           // Lima a La Paz
  assert.ok(d > 1050 && d < 1110, 'Lima-La Paz ' + d);
  const p = J.destino(-77.03, -12.05, 1.1, 500);
  assert.ok(Math.abs(J.distKm(-77.03, -12.05, p[0], p[1]) - 500) < 0.5);
  const m = J.intermedio(-77.03, -12.05, -68.15, -16.5, 0.5);
  assert.ok(Math.abs(J.distKm(-77.03, -12.05, m[0], m[1]) - d / 2) < 0.5);
});

test('todo país alcanza a algún vecino con el misil zonal', () => {
  const E = J.crear(DATOS, { semilla: 1 });
  for (const T of E.terr) {
    const ok = E.inst.some((x) => x.tipo === 'ciudad' && x.terr !== T && T.ciudades.some((c) => J.distKm(c.lon, c.lat, x.lon, x.lat) < J.CFG.niveles[1].alcance - 60));
    assert.ok(ok, T.nombre);
  }
});

test('órdenes: construir, comprar y lanzar respetan dinero, dueño y alcance', () => {
  const E = J.crear(DATOS, { semilla: 3, jugador: 'PER' });
  const B = E.bandos.PER, lima = E.terr.find((t) => t.id === 'PER').ciudades[0];
  assert.equal(J.construir(E, 'PER', lima, 'lanzador'), 'ya tiene uno');
  const otra = E.terr.find((t) => t.id === 'PER').ciudades[2];
  assert.equal(J.construir(E, 'CHL', otra, 'lanzador'), 'no es tu ciudad');
  const antes = B.dinero;
  assert.equal(J.construir(E, 'PER', otra, 'lanzador'), '');
  assert.equal(B.dinero, antes - J.CFG.lanzador.costo);
  assert.equal(J.comprar(E, 'PER', otra.lan), 'aún en obra');
  B.dinero = 0;
  assert.equal(J.comprar(E, 'PER', lima.lan), 'falta dinero');
  const lejos = E.terr.find((t) => t.id === 'URY').ciudades[0];
  assert.equal(J.lanzar(E, 'PER', lima.lan, lejos), 'fuera de alcance');
  assert.equal(J.lanzar(E, 'PER', lima.lan, lima), 'es territorio propio');
});

test('las ciudades caen una por una y el país desaparece con la última', () => {
  const E = J.crear(DATOS, { semilla: 5, jugador: 'ARG' });
  for (const id in E.bandos) E.bandos[id].despierta = 1e9;       // el resto en paz
  const A = E.terr.find((t) => t.id === 'ARG'), U = E.terr.find((t) => t.id === 'URY');
  const lan = A.ciudades[0].lan;
  let lanzados = 0;
  const caidas = [];
  const suyas = () => U.ciudades.filter((c) => c.dueno === 'URY');
  for (let i = 0; i < 4000 && suyas().length; i++) {
    E.bandos.ARG.dinero = 1000;
    if (lan.stock < 1) J.comprar(E, 'ARG', lan);
    const obj = suyas().sort((a, b) => J.distKm(lan.lon, lan.lat, a.lon, a.lat) - J.distKm(lan.lon, lan.lat, b.lon, b.lat))[0];
    if (J.distKm(lan.lon, lan.lat, obj.lon, obj.lat) > J.alcanceDe(E, 'ARG')) J.mejorar(E, 'ARG');
    if (J.lanzar(E, 'ARG', lan, obj) === '') lanzados++;
    correr(E, 1);
    const n = U.ciudades.length - suyas().length; if (n > caidas.length) caidas.push(E.t.toFixed(0));
  }
  assert.ok(U.ciudades.every((c) => c.dueno === 'ARG'), 'todo Uruguay debió caer');
  assert.ok(new Set(caidas).size > 1, 'las ciudades no caen todas a la vez');
  assert.equal(E.bandos.URY.vivo, false);
  assert.ok(E.bandos.ARG.puntos > 0 && E.bandos.ARG.stats.impactos > 0);
  console.log(`   Uruguay cayó ciudad por ciudad (s ${caidas.join(', ')}) tras ${lanzados} misiles, puntos ${E.bandos.ARG.puntos}`);
  sano(E);
});

test('misma semilla, misma partida', () => {
  const firma = (s) => { const E = J.crear(DATOS, { semilla: s }); correr(E, 300); return E.inst.filter((x) => x.tipo === 'ciudad').map((c) => c.dueno).join() + Object.values(E.bandos).map((b) => b.dinero.toFixed(3)).join(); };
  assert.equal(firma(11), firma(11));
});

test('partidas completas entre IAs sin valores rotos', () => {
  for (const s of [1, 2, 3]) {
    const E = J.crear(DATOS, { semilla: s });
    let max = 0;
    for (let k = 0; k < 20 && !E.fin; k++) { correr(E, 60); max = Math.max(max, E.misiles.length); sano(E); }
    const vivos = Object.values(E.bandos).filter((b) => b.vivo);
    console.log(`   semilla ${s}: t=${E.t.toFixed(0)} s, quedan ${vivos.length} (${vivos.map((b) => b.id + ':' + J.ciudadesDe(E, b.id).length).join(' ')}), misiles simultáneos máx ${max}`);
  }
});

test('la mejora a continental amplía el alcance y encarece el misil', () => {
  const E = J.crear(DATOS, { semilla: 3, jugador: 'PER' });
  const lima = E.terr.find((t) => t.id === 'PER').ciudades[0], monte = E.terr.find((t) => t.id === 'PRY').ciudades[0];
  E.bandos.PER.dinero = 100;
  assert.equal(J.mejorar(E, 'PER'), 'falta dinero');
  E.bandos.PER.dinero = 1000;
  assert.equal(J.lanzar(E, 'PER', lima.lan, monte), 'fuera de alcance');
  assert.equal(J.mejorar(E, 'PER'), '');
  assert.equal(E.bandos.PER.dinero, 500);
  assert.equal(J.alcanceDe(E, 'PER'), 3200);
  assert.equal(J.lanzar(E, 'PER', lima.lan, monte), '');
  assert.equal(J.mejorar(E, 'PER'), 'no hay más mejoras');
  lima.lan.stock = 0; J.comprar(E, 'PER', lima.lan);
  assert.equal(E.bandos.PER.dinero, 500 - 45);
});

test('sin su capital, las demás ciudades de un país se rinden antes', () => {
  const E = J.crear(DATOS, { semilla: 9 });
  const P = E.terr.find((t) => t.id === 'PER'), otra = P.ciudades[2];
  assert.equal(J.umbral(otra), J.CFG.cae);
  P.ciudades[0].dueno = 'CHL';
  assert.equal(J.umbral(otra), J.CFG.caeSinCapital);
  assert.equal(J.dueno(otra.terr.ciudades[0].lan), 'CHL');
});

const paz = (E) => { for (const id in E.bandos) E.bandos[id].despierta = 1e9; };
const pais = (E, id) => E.terr.find((t) => t.id === id);

test('región ocupada: rinde la mitad, se subleva sin ejército y no con él', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'ARG' }); paz(E);
  const [cap, a, b] = pais(E, 'URY').ciudades;
  E.dif = { ...E.dif, ia: 0 };
  for (const c of [a, b]) c.danoPor = { ARG: 100 }, c.vida = 5;
  correr(E, 0.6);
  assert.equal(a.dueno, 'ARG'); assert.ok(J.ocupada(a));
  a.vida = 100;
  assert.equal(J.ingresoCiudad(E, a), J.CFG.ciudad.ingreso[a.nivel] / 2);
  assert.match(J.reclutar(E, 'ARG', a), /apoyan/);
  b.tropas = 1;
  correr(E, E.resiste * 2 + 2);
  assert.equal(a.dueno, 'URY', 'sin ejército se subleva'); assert.equal(b.dueno, 'ARG', 'con ejército resiste');
  assert.equal(cap.dueno, 'URY');
});

test('país completo: rinde entero, da su ventaja y se pierde al perder una región', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'ARG' }); paz(E);
  assert.equal(J.costo(E, 'ARG', 'tropa'), Math.round(J.CFG.tropa.costo * 0.75));
  const antes = J.costo(E, 'ARG', 'traslado');
  for (const c of pais(E, 'URY').ciudades) { c.vida = 5; c.danoPor = { ARG: 100 }; }
  correr(E, 0.6);
  assert.equal(pais(E, 'URY').completo, 'ARG');
  assert.ok(J.costo(E, 'ARG', 'traslado') < antes);
  const c = pais(E, 'ARG').ciudades[3]; c.vida = 1; c.danoPor = { CHL: 100 };
  correr(E, 0.6);
  assert.equal(pais(E, 'ARG').completo, null);
  assert.equal(J.costo(E, 'ARG', 'tropa'), J.CFG.tropa.costo);
});

test('ejércitos: refuerzan, asaltan lo debilitado y fracasan contra lo entero', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'ARG' }); paz(E);
  const A = pais(E, 'ARG').ciudades, mvd = pais(E, 'URY').ciudades[0];
  A[0].tropas = 5;
  assert.equal(J.marchar(E, 'ARG', A[0], pais(E, 'COL').ciudades[0], 1), 'demasiado lejos para marchar');
  assert.equal(J.marchar(E, 'ARG', A[0], mvd, 2), '');
  assert.equal(A[0].tropas, 3); correr(E, 30);
  assert.equal(mvd.dueno, 'URY', 'dos ejércitos no toman una capital intacta');
  mvd.vida = 31; mvd.tropas = 0;
  assert.equal(J.marchar(E, 'ARG', A[0], mvd, 99), ''); correr(E, 20);
  assert.equal(mvd.dueno, 'ARG'); assert.ok(mvd.tropas >= 1);
});

test('traslado: la instalación conserva su carga y no se duplica', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'PER' }); paz(E);
  const P = pais(E, 'PER').ciudades, x = P[0].lan, mias = () => E.inst.filter((y) => J.dueno(y) === 'PER').length, n = mias();
  x.stock = 5; E.bandos.PER.autoM = false;
  assert.equal(J.trasladar(E, 'PER', x, P[1]), '');
  assert.equal(mias(), n - 1); assert.equal(P[0].lan, null);
  assert.equal(J.construir(E, 'PER', P[1], 'lanzador'), 'ya hay uno en camino');
  correr(E, 60);
  assert.equal(P[1].lan, x); assert.equal(x.stock, 5); assert.equal(mias(), n); assert.equal(E.viajes.length, 0);
});

test('tipos de misil y ramas cambian lo que sale del lanzador', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'PER' }); paz(E);
  const B = E.bandos.PER, lan = pais(E, 'PER').ciudades[0].lan, obj = pais(E, 'ECU').ciudades[2];
  const tiro = (t) => { lan.stock = 1; lan.cool = 0; E.misiles = []; assert.equal(J.lanzar(E, 'PER', lan, obj, t), ''); return E.misiles; };
  B.dinero = 5000;
  assert.equal(tiro('senuelo').length, 3);
  const base = tiro('estandar')[0], pes = tiro('pesado')[0];
  assert.ok(pes.dano > base.dano && pes.T > base.T);
  assert.equal(J.mejorarRama(E, 'PER', 'poder'), ''); assert.equal(J.mejorarRama(E, 'PER', 'velocidad'), '');
  const m = tiro('estandar')[0];
  assert.ok(m.dano > base.dano && m.T < base.T);
  B.dinero = 0; lan.stock = 1; lan.cool = 0;
  assert.equal(J.lanzar(E, 'PER', lan, obj, 'pesado'), 'falta dinero'); assert.equal(lan.stock, 1);
});

test('cada mapa: países con ventaja propia, vecino a tiro y partida sana', () => {
  for (const k in MAPAS) {
    const E = J.crear(MAPAS[k], { semilla: 2 });
    for (const T of E.terr) {
      assert.ok(J.ventaja(T.id).texto, 'ventaja de ' + T.nombre);
      assert.ok(E.inst.some((x) => x.tipo === 'ciudad' && x.terr !== T && T.ciudades.some((c) => J.distKm(c.lon, c.lat, x.lon, x.lat) < J.alcanceDe(E, T.id) - 60)), T.nombre + ' sin vecino a tiro');
    }
    correr(E, k === 'mundo' ? 120 : 420); sano(E);
  }
});

test('el intercontinental solo existe en el mapa grande', () => {
  for (const [k, max] of [['sur', 2], ['america', 3], ['mundo', 3]]) {
    const E = J.crear(MAPAS[k], { semilla: 2, jugador: 'PER' });
    E.bandos.PER.dinero = 9999;
    while (J.mejorar(E, 'PER') === '');
    assert.equal(E.bandos.PER.nivel, max);
  }
});

test('meta de dominio: en el mundo se gana con la mitad de las ciudades', () => {
  const E = J.crear(MAPAS.mundo, { semilla: 2, jugador: 'PER' }), cs = E.inst.filter((x) => x.tipo === 'ciudad');
  cs.slice(0, Math.ceil(cs.length / 2)).forEach((c) => { c.dueno = 'PER'; });
  correr(E, 1);
  assert.equal(E.fin, 'victoria');
});

test('guarnición automática: la región ocupada recibe un ejército sin pedirlo', () => {
  const E = J.crear(DATOS, { semilla: 4, jugador: 'ARG' }); paz(E);
  E.bandos.ARG.autoG = true; E.bandos.ARG.dinero = 1000;
  const c = pais(E, 'URY').ciudades[1]; c.vida = 5; c.danoPor = { ARG: 100 };
  correr(E, 60);
  assert.equal(c.dueno, 'ARG'); assert.ok(c.tropas >= 1);
});

test('la IA no falla si su enemigo se quedó sin ciudades de golpe', () => {
  const E = J.crear(DATOS, { semilla: 4 }), B = E.bandos.CHL;
  for (const c of pais(E, 'BOL').ciudades) c.dueno = 'PER';
  Object.assign(B, { enemigo: 'BOL', revisa: 1e9, dinero: 5000, despierta: 0 });
  correr(E, 5);
});
