// irondome · lógica de la simulación. No toca el DOM: se prueba en Node (pruebas/).
'use strict';

const CFG = {
  misil: { alcance: 1200, vel: 95, sigma: 22, radio: 45, dano: 55, costo: 30 },   // km, km/s de juego
  // Niveles de misil de cada bando: lo que cambia entre uno y otro. La mejora vale para todos sus lanzadores.
  niveles: [null,
    { nombre: 'zonal', alcance: 1200, vel: 95, costo: 30 },
    { nombre: 'continental', alcance: 3200, vel: 140, costo: 45, mejora: 500 }],
  interceptor: { alcance: 320, vel: 320, pk: 0.6, costo: 12 },
  lanzador: { costo: 140, vida: 70, radio: 12, cap: 6, recarga: 3, obra: 10 },
  bateria: { costo: 120, vida: 60, radio: 14, cap: 8, recarga: 1.6, obra: 10 },
  ciudad: { vida: 100, radio: [0, 22, 30, 40], ingreso: [0, 2, 4, 7] },
  separacion: 55,          // km entre la ciudad y sus instalaciones
  reparar: 0.4,            // vida por segundo, tras 8 s sin recibir golpes
  cae: 30,                 // vida bajo la cual una ciudad se rinde y su región cambia de dueño
  caeSinCapital: 50,       // lo mismo cuando la capital de su país está en otras manos
  dineroInicial: 260,
  // ia: factor de ingreso de los países rivales. calma: segundos en que nadie ataca al jugador sin provocación.
  // atacantes: cuántos rivales pueden tenerlo de enemigo a la vez sin que él los haya golpeado. dinero: con cuánto empieza.
  dificultad: {
    facil: { ia: 0.5, calma: 480, atacantes: 1, dinero: 500 },
    normal: { ia: 0.7, calma: 300, atacantes: 1, dinero: 380 },
    dificil: { ia: 0.9, calma: 90, atacantes: 3, dinero: 260 },
  },
  puntos: { ciudad: 1, bateria: 2, lanzador: 3, destruir: 20, diana: 10, intercepcion: 8, conquista: 150, capital: 300 },
};

const RAD = Math.PI / 180, RT = 6371;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function distKm(lo1, la1, lo2, la2) {
  const f1 = la1 * RAD, f2 = la2 * RAD;
  const s1 = Math.sin((f2 - f1) / 2), s2 = Math.sin((lo2 - lo1) * RAD / 2);
  return 2 * RT * Math.asin(Math.min(1, Math.sqrt(s1 * s1 + Math.cos(f1) * Math.cos(f2) * s2 * s2)));
}

// Punto a `km` de (lon, lat) con rumbo en radianes desde el norte.
function destino(lon, lat, rumbo, km) {
  const d = km / RT, f1 = lat * RAD, l1 = lon * RAD;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(rumbo));
  const l2 = l1 + Math.atan2(Math.sin(rumbo) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [l2 / RAD, f2 / RAD];
}

// Punto intermedio sobre el círculo máximo (f de 0 a 1).
function intermedio(lo1, la1, lo2, la2, f) {
  const d = distKm(lo1, la1, lo2, la2) / RT;
  if (d < 1e-9) return [lo2, la2];
  const sd = Math.sin(d), a = Math.sin((1 - f) * d) / sd, b = Math.sin(f * d) / sd;
  const f1 = la1 * RAD, l1 = lo1 * RAD, f2 = la2 * RAD, l2 = lo2 * RAD;
  const x = a * Math.cos(f1) * Math.cos(l1) + b * Math.cos(f2) * Math.cos(l2);
  const y = a * Math.cos(f1) * Math.sin(l1) + b * Math.cos(f2) * Math.sin(l2);
  const z = a * Math.sin(f1) + b * Math.sin(f2);
  return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];
}

function dentro(anillos, lon, lat) {
  for (const r of anillos) {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
    }
    if (c) return true;
  }
  return false;
}

function gauss(rng) {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

// ───────────────────────── creación

function crear(datos, op) {
  op = op || {};
  const rng = mulberry32(op.semilla == null ? 1 : op.semilla);
  const E = {
    t: 0, rng, cfg: CFG, semilla: op.semilla, jugador: op.jugador || null,
    terr: [], bandos: {}, inst: [], misiles: [], inter: [], eventos: [],
    fin: null, sig: 1, reloj: 0,
    dif: CFG.dificultad[op.dificultad] || CFG.dificultad.normal,
  };
  for (const p of datos.paises) {
    const T = { id: p.id, nombre: p.nombre, anillos: p.anillos, ciudades: [] };
    E.terr.push(T);
    const agres = 0.3 + 0.7 * rng();
    E.bandos[p.id] = {
      id: p.id, nombre: p.nombre, dinero: p.id === E.jugador ? E.dif.dinero : CFG.dineroInicial, puntos: 0, vivo: true, ia: p.id !== E.jugador,
      agres, defensa: 0.35 + 0.45 * rng(), ini: p.ciudades.length, despierta: 70 + (1 - agres) * 150 + rng() * 30,
      nivel: 1, rencor: {}, enemigo: null, revisa: 0, salva: false, piensa: rng() * 1.5, golpeado: -99,
      autoM: false, autoI: true,
      stats: { lanzados: 0, impactos: 0, intercepciones: 0, conquistas: 0 },
    };
    p.ciudades.forEach((c, i) => {
      const ciudad = {
        id: E.sig++, tipo: 'ciudad', terr: T, nombre: c[0], lon: c[1], lat: c[2], nivel: c[3], capital: i === 0,
        vida: CFG.ciudad.vida, vidaMax: CFG.ciudad.vida, radio: CFG.ciudad.radio[c[3]], golpe: -99,
        lan: null, bat: null, rumbo: 0, dueno: p.id, ocupado: 0, danoPor: {},
      };
      // orientar las instalaciones hacia tierra firme cuando se puede
      const r0 = rng() * Math.PI * 2;
      for (let k = 0; k < 12; k++) {
        const r = r0 + k * Math.PI / 6;
        const a = destino(ciudad.lon, ciudad.lat, r, CFG.separacion), b = destino(ciudad.lon, ciudad.lat, r + 2.6, CFG.separacion);
        ciudad.rumbo = r;
        if (dentro(p.anillos, a[0], a[1]) && dentro(p.anillos, b[0], b[1])) break;
      }
      T.ciudades.push(ciudad); E.inst.push(ciudad);
    });
    // cada país arranca con un lanzador y una batería en su capital
    const cap = T.ciudades[0];
    const l = instalar(E, cap, 'lanzador'); l.obra = 0; l.stock = 2;
    const b = instalar(E, cap, 'bateria'); b.obra = 0; b.stock = 4;
  }
  return E;
}

function instalar(E, ciudad, tipo) {
  const c = CFG[tipo];
  const p = destino(ciudad.lon, ciudad.lat, ciudad.rumbo + (tipo === 'bateria' ? 2.6 : 0), CFG.separacion);
  const x = {
    id: E.sig++, tipo, terr: ciudad.terr, ciudad, nombre: (tipo === 'lanzador' ? 'Lanzador ' : 'Batería ') + ciudad.nombre,
    lon: p[0], lat: p[1], vida: c.vida, vidaMax: c.vida, radio: c.radio, golpe: -99,
    stock: 0, cap: c.cap, cool: 0, obra: c.obra,
  };
  if (tipo === 'lanzador') ciudad.lan = x; else ciudad.bat = x;
  E.inst.push(x);
  return x;
}

// ───────────────────────── consultas

// El dueño se lleva por ciudad: cada una arrastra su región y sus instalaciones.
const dueno = (x) => (x.ciudad || x).dueno;
const umbral = (c) => (c.terr.ciudades[0].dueno === c.dueno ? CFG.cae : CFG.caeSinCapital);

function integridad(T) {
  let a = 0, b = 0;
  for (const c of T.ciudades) { const w = CFG.ciudad.ingreso[c.nivel]; a += w * c.vida; b += w * c.vidaMax; }
  return a / b;
}

function ciudadesDe(E, b) { return E.inst.filter((x) => x.tipo === 'ciudad' && x.dueno === b); }

function ingresoDe(E, b) {
  let s = 0;
  for (const x of E.inst) if (x.tipo === 'ciudad' && x.dueno === b) s += CFG.ciudad.ingreso[x.nivel] * x.vida / x.vidaMax;
  return s * (E.bandos[b].ia ? E.dif.ia : 1);
}

const nivelDe = (E, b) => CFG.niveles[E.bandos[b].nivel];
const alcanceDe = (E, b) => nivelDe(E, b).alcance;
function enAlcance(E, lan, obj) { return distKm(lan.lon, lan.lat, obj.lon, obj.lat) <= alcanceDe(E, dueno(lan)); }

// Lanzadores de `b` que alcanzan a `obj`, con cuántos están listos y cuántos misiles suman.
function disponibles(E, b, obj) {
  const r = { lanzadores: [], listos: 0, misiles: 0 };
  for (const x of E.inst) {
    if (x.tipo !== 'lanzador' || dueno(x) !== b || x.obra > 0 || !enAlcance(E, x, obj)) continue;
    r.lanzadores.push(x); r.misiles += x.stock;
    if (x.stock > 0 && x.cool <= 0) r.listos++;
  }
  return r;
}

// ───────────────────────── órdenes (devuelven '' si salió bien, o el motivo del rechazo)

function construir(E, b, ciudad, tipo) {
  const B = E.bandos[b], c = CFG[tipo];
  if (!c || (tipo !== 'lanzador' && tipo !== 'bateria')) return 'tipo desconocido';
  if (ciudad.tipo !== 'ciudad' || dueno(ciudad) !== b) return 'no es tu ciudad';
  if (ciudad.vida <= 0) return 'la ciudad está en ruinas';
  if (tipo === 'lanzador' ? ciudad.lan : ciudad.bat) return 'ya tiene uno';
  if (B.dinero < c.costo) return 'falta dinero';
  B.dinero -= c.costo;
  const x = instalar(E, ciudad, tipo);
  E.eventos.push({ tipo: 'obra', de: b, inst: x });
  return '';
}

function comprar(E, b, x) {
  const B = E.bandos[b];
  if ((x.tipo !== 'lanzador' && x.tipo !== 'bateria') || dueno(x) !== b) return 'no es tuyo';
  if (x.obra > 0) return 'aún en obra';
  if (x.stock >= x.cap) return 'está lleno';
  const costo = x.tipo === 'lanzador' ? nivelDe(E, b).costo : CFG.interceptor.costo;
  if (B.dinero < costo) return 'falta dinero';
  B.dinero -= costo; x.stock++;
  return '';
}

function lanzar(E, b, lan, obj) {
  if (lan.tipo !== 'lanzador' || dueno(lan) !== b) return 'no es tu lanzador';
  if (dueno(obj) === b) return 'es territorio propio';
  if (lan.obra > 0) return 'aún en obra';
  if (lan.stock <= 0) return 'sin misiles';
  if (lan.cool > 0) return 'recargando';
  const d = distKm(lan.lon, lan.lat, obj.lon, obj.lat);
  const N = nivelDe(E, b);
  if (d > N.alcance) return 'fuera de alcance';
  lan.stock--; lan.cool = CFG.lanzador.recarga;
  const ex = gauss(E.rng) * CFG.misil.sigma, ey = gauss(E.rng) * CFG.misil.sigma;
  const p = destino(obj.lon, obj.lat, Math.atan2(ex, ey), Math.hypot(ex, ey));
  const m = {
    id: E.sig++, de: b, contra: dueno(obj), objetivo: obj, lo0: lan.lon, la0: lan.lat, lo1: p[0], la1: p[1],
    t: 0, T: Math.max(0.5, distKm(lan.lon, lan.lat, p[0], p[1]) / N.vel), lon: lan.lon, lat: lan.lat, asig: 0, vivo: true,
  };
  E.misiles.push(m);
  E.bandos[b].stats.lanzados++;
  E.eventos.push({ tipo: 'lanzamiento', de: b, contra: m.contra, lon: lan.lon, lat: lan.lat });
  return '';
}

// Pasa al siguiente nivel de misil (más alcance y velocidad, misiles más caros).
function mejorar(E, b) {
  const B = E.bandos[b], sig = CFG.niveles[B.nivel + 1];
  if (!sig) return 'no hay más mejoras';
  if (B.dinero < sig.mejora) return 'falta dinero';
  B.dinero -= sig.mejora; B.nivel++;
  E.eventos.push({ tipo: 'mejora', de: b, nivel: B.nivel });
  return '';
}

// Lanza hasta n misiles sobre obj desde los lanzadores listos más cercanos. Devuelve cuántos salieron.
function fuego(E, b, obj, n) {
  const ls = disponibles(E, b, obj).lanzadores.filter((x) => x.stock > 0 && x.cool <= 0)
    .sort((p, q) => distKm(p.lon, p.lat, obj.lon, obj.lat) - distKm(q.lon, q.lat, obj.lon, obj.lat));
  let k = 0;
  for (const l of ls) { if (k >= n) break; if (lanzar(E, b, l, obj) === '') k++; }
  return k;
}

// ───────────────────────── simulación

function impacto(E, m) {
  const M = CFG.misil, P = CFG.puntos, A = E.bandos[m.de];
  let pts = 0, dano = 0, diana = false;
  for (const x of E.inst) {
    if (x.vida <= 0) continue;
    const d = distKm(m.lo1, m.la1, x.lon, x.lat), R = M.radio + x.radio;
    if (d >= R) continue;
    const g = Math.min(x.vida, M.dano * (1 - d / R));
    x.vida -= g; x.golpe = E.t;
    const o = dueno(x);
    if (o !== m.de) {
      const O = E.bandos[o];
      O.rencor[m.de] = (O.rencor[m.de] || 0) + g; O.golpeado = E.t;
      const c = x.ciudad || x; c.danoPor[m.de] = (c.danoPor[m.de] || 0) + g;
      dano += g; pts += g * P[x.tipo];
      if (x === m.objetivo && d < x.radio * 0.5) { diana = true; pts += P.diana; }
      if (x.vida <= 0 && x.tipo !== 'ciudad') pts += P.destruir;
    }
    if (x.vida <= 0 && x.tipo !== 'ciudad') {
      if (x.ciudad.lan === x) x.ciudad.lan = null;
      if (x.ciudad.bat === x) x.ciudad.bat = null;
      E.eventos.push({ tipo: 'destruido', de: m.de, contra: o, inst: x });
    }
  }
  pts = Math.round(pts);
  A.puntos += pts;
  if (dano > 0) A.stats.impactos++;
  E.eventos.push({ tipo: 'impacto', de: m.de, contra: m.contra, lon: m.lo1, lat: m.la1, puntos: pts, dano, diana });
}

// Una ciudad se rinde: ella, su región y sus instalaciones pasan a quien más la golpeó.
function caer(E, c) {
  let conq = null, mx = 0;
  for (const f in c.danoPor) if (f !== c.dueno && E.bandos[f].vivo && c.danoPor[f] > mx) { mx = c.danoPor[f]; conq = f; }
  if (!conq) return;
  const antes = c.dueno;
  c.dueno = conq; c.ocupado = E.t; c.danoPor = {};
  for (const x of [c.lan, c.bat]) if (x) { x.stock = 0; x.cool = 0; }
  const B = E.bandos[conq];
  B.puntos += c.capital ? CFG.puntos.capital : CFG.puntos.conquista; B.stats.conquistas++;
  E.eventos.push({ tipo: 'cae', ciudad: c, de: conq, contra: antes });
  if (!E.inst.some((x) => x.tipo === 'ciudad' && x.dueno === antes)) {
    E.bandos[antes].vivo = false;
    E.eventos.push({ tipo: 'eliminado', bando: antes, de: conq });
  }
}

function paso(E, dt) {
  if (E.fin) return;
  E.t += dt;
  const C = CFG;

  // economía, obras, recargas y reparación
  for (const x of E.inst) {
    const B = E.bandos[dueno(x)];
    if (x.tipo === 'ciudad') {
      B.dinero += C.ciudad.ingreso[x.nivel] * (x.vida / x.vidaMax) * dt * (B.ia ? E.dif.ia : 1);
    } else {
      if (x.obra > 0) { x.obra -= dt; if (x.obra <= 0) { x.obra = 0; E.eventos.push({ tipo: 'listo', de: B.id, inst: x }); } }
      if (x.cool > 0) x.cool -= dt;
    }
    if (x.vida < x.vidaMax && E.t - x.golpe > 8) x.vida = Math.min(x.vidaMax, x.vida + C.reparar * ((x.ciudad || x).ocupado ? 3 : 1) * dt);
  }

  // misiles
  for (const m of E.misiles) {
    if (!m.vivo) continue;
    m.t += dt;
    if (m.t >= m.T) { m.vivo = false; impacto(E, m); continue; }
    const p = intermedio(m.lo0, m.la0, m.lo1, m.la1, m.t / m.T);
    m.lon = p[0]; m.lat = p[1];
  }

  // baterías: un interceptor por misil a la vez, primero el más próximo a impactar
  for (const x of E.inst) {
    if (x.tipo !== 'bateria' || x.obra > 0 || x.stock <= 0 || x.cool > 0) continue;
    const o = dueno(x);
    let mejor = null;
    for (const m of E.misiles) {
      if (!m.vivo || m.asig > 0 || m.de === o) continue;
      const blanco = m.objetivo.vida > 0 || m.objetivo.tipo === 'ciudad' ? dueno(m.objetivo) : m.contra;
      if (blanco !== o) continue;
      if (distKm(x.lon, x.lat, m.lon, m.lat) > C.interceptor.alcance) continue;
      if (!mejor || m.T - m.t < mejor.T - mejor.t) mejor = m;
    }
    if (!mejor) continue;
    x.stock--; x.cool = C.bateria.recarga; mejor.asig++;
    E.inter.push({ id: E.sig++, de: o, m: mejor, lon: x.lon, lat: x.lat, lo0: x.lon, la0: x.lat, vivo: true });
    E.eventos.push({ tipo: 'interceptor', de: o, lon: x.lon, lat: x.lat });
  }

  // interceptores
  for (const i of E.inter) {
    if (!i.vivo) continue;
    const m = i.m;
    if (!m.vivo) { i.vivo = false; continue; }
    const d = distKm(i.lon, i.lat, m.lon, m.lat), av = C.interceptor.vel * dt;
    if (d <= av) {
      i.vivo = false; m.asig--;
      const ok = E.rng() < C.interceptor.pk;
      if (ok) {
        m.vivo = false;
        const B = E.bandos[i.de]; B.puntos += C.puntos.intercepcion; B.stats.intercepciones++;
      }
      E.eventos.push({ tipo: ok ? 'intercepcion' : 'fallo', de: i.de, contra: m.de, lon: m.lon, lat: m.lat });
    } else {
      const p = intermedio(i.lon, i.lat, m.lon, m.lat, av / d);
      i.lon = p[0]; i.lat = p[1];
    }
  }
  if (E.misiles.length && !E.misiles[0].vivo || E.misiles.length > 64) E.misiles = E.misiles.filter((m) => m.vivo);
  if (E.inter.length && !E.inter[0].vivo || E.inter.length > 64) E.inter = E.inter.filter((i) => i.vivo);
  if (E.inst.some((x) => x.vida <= 0 && x.tipo !== 'ciudad')) E.inst = E.inst.filter((x) => x.vida > 0 || x.tipo === 'ciudad');

  // cada medio segundo: reabastecimiento automático, caídas de ciudades y fin de partida
  E.reloj += dt;
  if (E.reloj >= 0.5) {
    E.reloj -= 0.5;
    for (const id in E.bandos) {
      const B = E.bandos[id];
      if (!B.vivo || B.ia) continue;
      for (const tipo of ['bateria', 'lanzador']) {
        if (!(tipo === 'bateria' ? B.autoI : B.autoM)) continue;
        const x = E.inst.filter((y) => y.tipo === tipo && dueno(y) === id && y.obra <= 0 && y.stock < y.cap).sort((p, q) => p.stock - q.stock)[0];
        if (x) comprar(E, id, x);
      }
    }
    for (const c of E.inst) {
      if (c.tipo !== 'ciudad') continue;
      if (c.ocupado) { if (c.vida >= 60 || E.t - c.ocupado > 45) c.ocupado = 0; continue; }
      if (c.vida < umbral(c)) caer(E, c);
    }
    if (E.jugador) {
      if (!E.bandos[E.jugador].vivo) E.fin = 'derrota';
      else if (E.inst.every((x) => x.tipo !== 'ciudad' || x.dueno === E.jugador)) E.fin = 'victoria';
    } else if (Object.values(E.bandos).filter((B) => B.vivo).length === 1) E.fin = 'fin';
  }

  // IA
  for (const id in E.bandos) {
    const B = E.bandos[id];
    if (!B.vivo || !B.ia) continue;
    B.piensa -= dt;
    if (B.piensa <= 0) { B.piensa += 1; pensar(E, B); }
  }
  // el rencor se enfría despacio
  if (E.reloj < dt) for (const id in E.bandos) { const r = E.bandos[id].rencor; for (const f in r) r[f] *= 0.997; }
}

// ───────────────────────── IA: cada país tiene agresividad y vocación defensiva propias

function pensar(E, B) {
  const C = CFG, b = B.id;
  const mias = ciudadesDe(E, b);
  if (!mias.length) return;
  const bajoAtaque = E.t - B.golpeado < 15;

  // 1. a quién apunta
  if (E.t >= B.revisa || (B.enemigo && !E.bandos[B.enemigo].vivo)) {
    B.revisa = E.t + 12;
    const mio = ingresoDe(E, b), alcance = alcanceDe(E, b);
    let mejor = null, nota = -1;
    for (const f in E.bandos) {
      const F = E.bandos[f];
      if (f === b || !F.vivo) continue;
      const r = B.rencor[f] || 0;
      if (r < 5 && E.t < B.despierta) continue;
      if (f === E.jugador && r < 5) {          // al jugador se le da un respiro y no se le echan todos encima
        if (E.t < E.dif.calma) continue;
        let ya = 0; for (const o in E.bandos) if (o !== b && E.bandos[o].vivo && E.bandos[o].enemigo === f) ya++;
        if (ya >= E.dif.atacantes) continue;
      }
      const suyas = ciudadesDe(E, f);
      let dmin = 1e9, integ = 0;
      for (const s of suyas) { integ += s.vida / s.vidaMax; for (const c of mias) dmin = Math.min(dmin, distKm(c.lon, c.lat, s.lon, s.lat)); }
      if (dmin > alcance) continue;
      integ /= suyas.length || 1;
      const razon = Math.max(0.2, Math.min(2, mio / (ingresoDe(E, f) + 1)));
      const n = r * 0.5 + B.agres * (20 * razon + 25 * (1 - integ)) + E.rng() * 8 + (f === B.enemigo ? 10 : 0);
      if (n > nota) { nota = n; mejor = f; }
    }
    B.enemigo = mejor;
  }
  const enemigas = B.enemigo ? E.inst.filter((x) => dueno(x) === B.enemigo) : [];
  const cerca = (c) => { let d = 1e9; for (const e of enemigas) d = Math.min(d, distKm(c.lon, c.lat, e.lon, e.lat)); return d; };

  // 1b. mejora de misil: tarde y ya crecido, o cuando no le queda nadie a tiro
  const sig = C.niveles[B.nivel + 1];
  if (sig && B.dinero >= sig.mejora + 120 && ((E.t > 480 && mias.length >= B.ini + 6) || (E.t > B.despierta + 60 && !B.enemigo))) mejorar(E, b);

  // 2. una obra por vez
  const vivas = mias.filter((c) => c.vida > 0);
  const nLan = mias.filter((c) => c.lan).length, nBat = mias.filter((c) => c.bat).length;
  const qBat = Math.max(1, Math.round(B.defensa * vivas.length));
  const qLan = B.enemigo ? Math.max(1, Math.round(B.agres * vivas.length)) : 1;
  if (nBat < qBat && (nBat <= nLan || bajoAtaque) && B.dinero >= C.bateria.costo) {
    const c = vivas.filter((x) => !x.bat).sort((p, q) => (q.nivel + (E.t - q.golpe < 20 ? 2 : 0)) - (p.nivel + (E.t - p.golpe < 20 ? 2 : 0)))[0];
    if (c) construir(E, b, c, 'bateria');
  } else if (nLan < qLan && B.dinero >= C.lanzador.costo) {
    const c = vivas.filter((x) => !x.lan && (!B.enemigo || cerca(x) <= alcanceDe(E, b) - C.separacion)).sort((p, q) => cerca(p) - cerca(q))[0];
    if (c) construir(E, b, c, 'lanzador');
  }

  // 3. reabastecer, guardando algo si aún quiere construir
  const reserva = nBat < qBat || nLan < qLan ? 60 : 0;
  const llenar = (tipo, costo, filtro) => {
    let k = 0;
    for (const x of E.inst) {
      if (k >= 2 || B.dinero < costo + reserva) break;
      if (x.tipo === tipo && dueno(x) === b && x.obra <= 0 && x.stock < x.cap && filtro(x)) { comprar(E, b, x); k++; }
    }
  };
  const bats = () => llenar('bateria', C.interceptor.costo, () => true);
  const lans = () => { if (B.enemigo) llenar('lanzador', nivelDe(E, b).costo, (x) => enemigas.some((e) => enAlcance(E, x, e))); };
  if (bajoAtaque) { bats(); lans(); } else { lans(); bats(); }

  // 4. disparar en salvas: junta misiles y los suelta a la vez para saturar la defensa
  if (!B.enemigo) { B.salva = false; return; }
  const listos = E.inst.filter((x) => x.tipo === 'lanzador' && dueno(x) === b && x.obra <= 0 && x.stock > 0 && enemigas.some((e) => enAlcance(E, x, e)));
  const total = listos.reduce((s, x) => s + x.stock, 0);
  if (!B.salva && total >= 2 + Math.round(B.agres * 4)) B.salva = true;
  if (B.salva && total === 0) B.salva = false;
  if (!B.salva) return;
  for (const l of listos) {
    if (l.cool > 0) continue;
    let suma = 0; const op = [];
    for (const e of enemigas) {
      if (e.vida <= 0 && e.tipo !== 'ciudad' || !enAlcance(E, l, e)) continue;
      // prefiere lo cercano y la ciudad ya tocada, para rematarla en vez de repartir golpes
      const c = e.ciudad || e, prox = 1 / (1 + distKm(l.lon, l.lat, e.lon, e.lat) / 500), toque = 1.7 - c.vida / c.vidaMax;
      const w = (e.tipo === 'bateria' ? 3 : e.tipo === 'lanzador' ? (e.stock > 0 ? 3.2 : 2.4) : 1.2 + 0.6 * e.nivel) * prox * toque * toque;
      suma += w; op.push([e, w]);
    }
    let r = E.rng() * suma;
    for (const [e, w] of op) { r -= w; if (r <= 0) { lanzar(E, b, l, e); break; } }
  }
}

const IRONDOME = { CFG, crear, paso, construir, comprar, lanzar, mejorar, fuego, alcanceDe, nivelDe, umbral, disponibles, dueno, integridad, ingresoDe, ciudadesDe, distKm, destino, intermedio, dentro, mulberry32 };
if (typeof module !== 'undefined') module.exports = IRONDOME;
