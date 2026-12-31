// irondome · lógica de la simulación. No toca el DOM: se prueba en Node (pruebas/).
'use strict';

const CFG = {
  // Niveles de misil de cada bando: lo que cambia entre uno y otro. La mejora vale para todos sus lanzadores.
  niveles: [null,
    { nombre: 'zonal', alcance: 1200, vel: 95, costo: 30 },
    { nombre: 'continental', alcance: 3200, vel: 140, costo: 45, mejora: 500 },
    { nombre: 'intercontinental', alcance: 9000, vel: 260, costo: 70, mejora: 1100 }],      // solo en mapas grandes
  // Tipos de ojiva: se eligen al disparar. Todos gastan un misil del lanzador; `extra` se paga en ese momento.
  // vel multiplica la del nivel; pk se suma a la probabilidad de intercepción; n son los blancos que ve la defensa.
  tipos: {
    estandar: { nombre: 'estándar', sigma: 22, radio: 45, dano: 55, vel: 1, pk: 0, extra: 0, n: 1 },
    senuelo: { nombre: 'señuelos', sigma: 60, radio: 25, dano: 8, vel: 1.1, pk: 0.1, extra: 0, n: 3 },
    preciso: { nombre: 'preciso', sigma: 7, radio: 18, dano: 75, vel: 1.15, pk: 0, extra: 25, n: 1 },
    pesado: { nombre: 'pesado', sigma: 28, radio: 70, dano: 105, vel: 0.65, pk: 0.2, extra: 40, n: 1 },
  },
  // Ramas de mejora, cada una con tres niveles. `paso` es lo que suma cada nivel.
  ramas: {
    velocidad: { nombre: 'Velocidad', paso: 0.2, efecto: 'misiles 20 % más rápidos' },
    poder: { nombre: 'Poder', paso: 0.18, efecto: '18 % más de daño' },
    precision: { nombre: 'Precisión', paso: 0.2, efecto: '20 % menos de dispersión' },
    escudo: { nombre: 'Escudo', paso: 0.08, efecto: 'interceptores más certeros y rápidos de recargar' },
  },
  costoRama: [160, 280, 440],
  // Ejércitos: guarniciones que resisten, sofocan la resistencia y asaltan ciudades debilitadas.
  tropa: { costo: 70, max: 5, alcance: 900, vel: 38, aguante: 5, bajaCada: 55, muro: 4 },
  traslado: { costo: 35, vel: 60 },
  region: { ingreso: 0.5, resistencia: { facil: 260, normal: 190, dificil: 150 } },   // segundos hasta sublevarse sin ejército
  // Lo que da cada país a quien tiene TODAS sus regiones (también a su dueño original, mientras no pierda ninguna).
  bonos: {
    ARG: { costoTropa: 0.75, texto: 'ejércitos 25 % más baratos' },
    BOL: { costoRama: 0.8, texto: 'mejoras 20 % más baratas' },
    BRA: { costoObra: 0.75, texto: 'obras 25 % más baratas' },
    CHL: { costoMisil: 0.85, texto: 'misiles 15 % más baratos' },
    COL: { marcha: 1.5, texto: 'ejércitos 50 % más rápidos' },
    ECU: { alcanceBat: 1.2, texto: 'baterías con 20 % más de alcance' },
    GUY: { ingreso: 1.1, texto: 'ingreso total +10 %' },
    PRY: { recarga: 0.8, texto: 'lanzadores recargan 20 % antes' },
    PER: { reparar: 1.6, texto: 'ciudades se reparan 60 % más rápido' },
    SUR: { costoInter: 0.75, texto: 'interceptores 25 % más baratos' },
    URY: { traslado: 0.4, texto: 'traslados 60 % más baratos y rápidos' },
    VEN: { velMisil: 1.15, texto: 'misiles 15 % más rápidos' },
    CAN: { reparar: 1.4, texto: 'ciudades se reparan 40 % más rápido' },
    USA: { costoRama: 0.85, texto: 'mejoras 15 % más baratas' },
    MEX: { costoTropa: 0.8, texto: 'ejércitos 20 % más baratos' },
    GTM: { costoObra: 0.9, texto: 'obras 10 % más baratas' },
    BLZ: { traslado: 0.7, texto: 'traslados 30 % más baratos y rápidos' },
    HND: { costoMisil: 0.92, texto: 'misiles 8 % más baratos' },
    SLV: { costoTropa: 0.88, texto: 'ejércitos 12 % más baratos' },
    NIC: { marcha: 1.25, texto: 'ejércitos 25 % más rápidos' },
    CRI: { ingreso: 1.08, texto: 'ingreso total +8 %' },
    PAN: { traslado: 0.5, texto: 'traslados 50 % más baratos y rápidos' },
    CUB: { alcanceBat: 1.15, texto: 'baterías con 15 % más de alcance' },
    HTI: { reparar: 1.25, texto: 'ciudades se reparan 25 % más rápido' },
    DOM: { ingreso: 1.06, texto: 'ingreso total +6 %' },
    JAM: { velMisil: 1.08, texto: 'misiles 8 % más rápidos' },
  },
  // Ventajas para los países sin una propia: a cada uno le toca siempre la misma, según su código.
  bonosComunes: [
    { costoTropa: 0.93, texto: 'ejércitos 7 % más baratos' }, { costoRama: 0.94, texto: 'mejoras 6 % más baratas' },
    { costoObra: 0.93, texto: 'obras 7 % más baratas' }, { costoMisil: 0.95, texto: 'misiles 5 % más baratos' },
    { marcha: 1.1, texto: 'ejércitos 10 % más rápidos' }, { alcanceBat: 1.05, texto: 'baterías con 5 % más de alcance' },
    { ingreso: 1.04, texto: 'ingreso total +4 %' }, { recarga: 0.95, texto: 'lanzadores recargan 5 % antes' },
    { reparar: 1.15, texto: 'ciudades se reparan 15 % más rápido' }, { costoInter: 0.93, texto: 'interceptores 7 % más baratos' },
    { traslado: 0.85, texto: 'traslados 15 % más baratos y rápidos' }, { velMisil: 1.05, texto: 'misiles 5 % más rápidos' },
  ],
  topeBono: [0.5, 1.8],    // por muchos países que se junten, ninguna ventaja pasa de aquí
  interceptor: { alcance: 320, vel: 320, pk: 0.6, costo: 12 },
  lanzador: { costo: 140, vida: 70, radio: 12, cap: 6, recarga: 3, obra: 10 },
  bateria: { costo: 120, vida: 60, radio: 14, cap: 8, recarga: 1.6, obra: 10 },
  ciudad: { vida: 100, radio: [0, 22, 30, 40], ingreso: [0, 2, 4, 7] },
  separacion: 55,          // km entre la ciudad y sus instalaciones
  reparar: 0.4,            // vida por segundo, tras 8 s sin recibir golpes
  cae: 30,                 // vida bajo la cual una ciudad se rinde y su región cambia de dueño
  caeSinCapital: 50,       // lo mismo cuando la capital de su país está en otras manos
  lider: 0.25,             // parte del continente a partir de la cual los demás se coordinan contra uno
  dineroInicial: 260,
  // ia: factor de ingreso de los países rivales. calma: segundos en que nadie ataca al jugador sin provocación.
  // atacantes: cuántos rivales pueden tenerlo de enemigo a la vez sin que él los haya golpeado. dinero y tropas: con cuánto empieza él.
  // ramas: probabilidad por segundo de que un rival rico compre una mejora.
  dificultad: {
    facil: { ia: 0.4, calma: 480, atacantes: 1, dinero: 600, ramas: 0.03, tropas: 3 },
    normal: { ia: 0.55, calma: 300, atacantes: 1, dinero: 450, ramas: 0.07, tropas: 2 },
    dificil: { ia: 0.8, calma: 90, atacantes: 3, dinero: 300, ramas: 0.15, tropas: 1 },
  },
  puntos: { ciudad: 1, bateria: 2, lanzador: 3, destruir: 20, diana: 10, intercepcion: 8, conquista: 150, capital: 300, pais: 400 },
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
    terr: [], bandos: {}, inst: [], misiles: [], inter: [], viajes: [], eventos: [],
    fin: null, sig: 1, reloj: 0, nivelMax: datos.niveles || 2,
    meta: datos.meta || 1, lider: datos.lider || CFG.lider,     // parte de las ciudades con la que se gana; umbral de la coalición
    dif: CFG.dificultad[op.dificultad] || CFG.dificultad.normal,
    resiste: CFG.region.resistencia[op.dificultad] || CFG.region.resistencia.normal,
  };
  for (const p of datos.paises) {
    const T = { id: p.id, nombre: p.nombre, anillos: p.anillos, ciudades: [], completo: p.id };
    E.terr.push(T);
    const agres = 0.3 + 0.7 * rng();
    E.bandos[p.id] = {
      id: p.id, nombre: p.nombre, dinero: p.id === E.jugador ? E.dif.dinero : CFG.dineroInicial, puntos: 0, vivo: true, ia: p.id !== E.jugador,
      agres, defensa: 0.35 + 0.45 * rng(), ini: p.ciudades.length, despierta: 70 + (1 - agres) * 150 + rng() * 30,
      nivel: p.nivel || 1, ramas: { velocidad: 0, poder: 0, precision: 0, escudo: 0 }, bono: {}, tipo: 'estandar', rencor: {}, enemigo: null, revisa: 0, salva: false, piensa: rng() * 1.5, golpeado: -99,
      autoM: false, autoI: true, autoG: false,
      stats: { lanzados: 0, impactos: 0, intercepciones: 0, conquistas: 0 },
    };
    p.ciudades.forEach((c, i) => {
      const ciudad = {
        id: E.sig++, tipo: 'ciudad', terr: T, nombre: c[0], lon: c[1], lat: c[2], nivel: c[3], capital: i === 0,
        vida: CFG.ciudad.vida, vidaMax: CFG.ciudad.vida, radio: CFG.ciudad.radio[c[3]], golpe: -99,
        lan: null, bat: null, rumbo: 0, dueno: p.id, ocupado: 0, danoPor: {}, tropas: i ? 0 : p.id === E.jugador ? E.dif.tropas : 1, bajas: 0, resist: 0,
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
  recontar(E);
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
// Vida bajo la cual se rinde. Cada ejército acuartelado la baja; sin la capital de su país, sube.
const umbral = (c) => Math.max(5, (c.terr.ciudades[0].dueno === c.dueno ? CFG.cae : CFG.caeSinCapital) - CFG.tropa.aguante * c.tropas);
// Región ajena en un país que su ocupante aún no completa: rinde la mitad y puede sublevarse.
const ocupada = (c) => c.dueno !== c.terr.id && c.terr.completo !== c.dueno;

function ventaja(id) {
  if (CFG.bonos[id]) return CFG.bonos[id];
  let h = 0; for (let i = 0; i < id.length; i++) h = h * 31 + id.charCodeAt(i) | 0;
  return CFG.bonosComunes[Math.abs(h) % CFG.bonosComunes.length];
}

// Recalcula qué países están completos y qué ventajas da eso. Se llama cada vez que una ciudad cambia de manos.
function recontar(E, avisa) {
  for (const id in E.bandos) E.bandos[id].bono = {};
  for (const T of E.terr) {
    const d = T.ciudades[0].dueno, todo = T.ciudades.every((c) => c.dueno === d) ? d : null;
    if (avisa && todo && todo !== T.completo) { E.bandos[todo].puntos += CFG.puntos.pais; E.eventos.push({ tipo: 'completo', de: todo, terr: T }); }
    if (avisa && !todo && T.completo) E.eventos.push({ tipo: 'incompleto', de: T.completo, terr: T });
    T.completo = todo;
    if (!todo) continue;
    const b = E.bandos[todo].bono, n = ventaja(T.id);
    for (const k in n) if (k !== 'texto') b[k] = (b[k] || 1) * n[k];
    for (const c of T.ciudades) c.resist = 0;
  }
}
const bono = (E, b, k) => Math.max(CFG.topeBono[0], Math.min(CFG.topeBono[1], E.bandos[b].bono[k] || 1));

// Precio de cada cosa para un bando, con sus ventajas ya aplicadas.
function costo(E, b, que) {
  const B = E.bandos[b], v = (x, k) => Math.round(x * bono(E, b, k));
  if (que === 'lanzador' || que === 'bateria') return v(CFG[que].costo, 'costoObra');
  if (que === 'misil') return v(CFG.niveles[B.nivel].costo, 'costoMisil');
  if (que === 'interceptor') return v(CFG.interceptor.costo, 'costoInter');
  if (que === 'tropa') return v(CFG.tropa.costo, 'costoTropa');
  if (que === 'traslado') return v(CFG.traslado.costo, 'traslado');
  if (que === 'nivel') { const s = siguiente(E, b); return s ? v(s.mejora, 'costoRama') : Infinity; }
  if (que in CFG.ramas) { const c = CFG.costoRama[B.ramas[que]]; return c ? v(c, 'costoRama') : Infinity; }
  if (que in CFG.tipos) return v(CFG.tipos[que].extra, 'costoMisil');
  return Infinity;
}

function integridad(T) {
  let a = 0, b = 0;
  for (const c of T.ciudades) { const w = CFG.ciudad.ingreso[c.nivel]; a += w * c.vida; b += w * c.vidaMax; }
  return a / b;
}

function ciudadesDe(E, b) { return E.inst.filter((x) => x.tipo === 'ciudad' && x.dueno === b); }

function ingresoCiudad(E, c) {
  const B = E.bandos[c.dueno];
  return CFG.ciudad.ingreso[c.nivel] * c.vida / c.vidaMax * (ocupada(c) ? CFG.region.ingreso : 1) * bono(E, c.dueno, 'ingreso') * (B.ia ? E.dif.ia : 1);
}
function ingresoDe(E, b) {
  let s = 0;
  for (const x of E.inst) if (x.tipo === 'ciudad' && x.dueno === b) s += ingresoCiudad(E, x);
  return s;
}

const nivelDe = (E, b) => CFG.niveles[E.bandos[b].nivel];
const siguiente = (E, b) => (E.bandos[b].nivel < E.nivelMax ? CFG.niveles[E.bandos[b].nivel + 1] : null);
const alcanceBat = (E, b) => CFG.interceptor.alcance * bono(E, b, 'alcanceBat');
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
  const B = E.bandos[b], c = CFG[tipo], precio = costo(E, b, tipo);
  if (!c || (tipo !== 'lanzador' && tipo !== 'bateria')) return 'tipo desconocido';
  if (ciudad.tipo !== 'ciudad' || dueno(ciudad) !== b) return 'no es tu ciudad';
  if (ciudad.vida <= 0) return 'la ciudad está en ruinas';
  if (tipo === 'lanzador' ? ciudad.lan : ciudad.bat) return 'ya tiene uno';
  if (E.viajes.some((v) => v.inst && v.inst.tipo === tipo && v.hacia === ciudad && v.de === b)) return 'ya hay uno en camino';
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio;
  const x = instalar(E, ciudad, tipo);
  E.eventos.push({ tipo: 'obra', de: b, inst: x });
  return '';
}

function comprar(E, b, x) {
  const B = E.bandos[b];
  if ((x.tipo !== 'lanzador' && x.tipo !== 'bateria') || dueno(x) !== b) return 'no es tuyo';
  if (x.obra > 0) return 'aún en obra';
  if (x.stock >= x.cap) return 'está lleno';
  const precio = costo(E, b, x.tipo === 'lanzador' ? 'misil' : 'interceptor');
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio; x.stock++;
  return '';
}

function lanzar(E, b, lan, obj, tipo) {
  const K = CFG.tipos[tipo = tipo || 'estandar'], B = E.bandos[b];
  if (!K) return 'tipo desconocido';
  if (lan.tipo !== 'lanzador' || dueno(lan) !== b) return 'no es tu lanzador';
  if (dueno(obj) === b) return 'es territorio propio';
  if (lan.obra > 0) return 'aún en obra';
  if (lan.stock <= 0) return 'sin misiles';
  if (lan.cool > 0) return 'recargando';
  const d = distKm(lan.lon, lan.lat, obj.lon, obj.lat), N = nivelDe(E, b), extra = costo(E, b, tipo);
  if (d > N.alcance) return 'fuera de alcance';
  if (B.dinero < extra) return 'falta dinero';
  B.dinero -= extra;
  lan.stock--; lan.cool = CFG.lanzador.recarga * bono(E, b, 'recarga');
  const v = N.vel * K.vel * (1 + CFG.ramas.velocidad.paso * B.ramas.velocidad) * bono(E, b, 'velMisil');
  const sigma = K.sigma * (1 - CFG.ramas.precision.paso * B.ramas.precision);
  for (let i = 0; i < K.n; i++) {
    const ex = gauss(E.rng) * sigma, ey = gauss(E.rng) * sigma;
    const p = destino(obj.lon, obj.lat, Math.atan2(ex, ey), Math.hypot(ex, ey));
    E.misiles.push({
      id: E.sig++, de: b, contra: dueno(obj), objetivo: obj, tipo, dano: K.dano * (1 + CFG.ramas.poder.paso * B.ramas.poder), radio: K.radio, pk: K.pk,
      lo0: lan.lon, la0: lan.lat, lo1: p[0], la1: p[1],
      t: 0, T: Math.max(0.5, distKm(lan.lon, lan.lat, p[0], p[1]) / v) + i * 0.35, lon: lan.lon, lat: lan.lat, asig: 0, vivo: true,
    });
  }
  B.stats.lanzados++;
  E.eventos.push({ tipo: 'lanzamiento', de: b, contra: dueno(obj), lon: lan.lon, lat: lan.lat });
  return '';
}

// Sube un nivel una de las ramas (velocidad, poder, precisión, escudo).
function mejorarRama(E, b, rama) {
  const B = E.bandos[b];
  if (!CFG.ramas[rama]) return 'mejora desconocida';
  const precio = costo(E, b, rama);
  if (precio === Infinity) return 'ya está al máximo';
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio; B.ramas[rama]++;
  E.eventos.push({ tipo: 'rama', de: b, rama, nivel: B.ramas[rama] });
  return '';
}

// ── ejércitos y traslados: lo que viaja por tierra vive en E.viajes hasta que llega

function reclutar(E, b, c) {
  const B = E.bandos[b], precio = costo(E, b, 'tropa');
  if (c.tipo !== 'ciudad' || c.dueno !== b) return 'no es tu ciudad';
  if (ocupada(c)) return 'aquí no te apoyan: trae ejércitos de otra región';
  if (c.vida < 30) return 'la ciudad está muy dañada';
  if (c.tropas >= CFG.tropa.max) return 'la guarnición está llena';
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio; c.tropas++;
  return '';
}

function partir(E, b, desde, hacia, vel, carga) {
  const km = distKm(desde.lon, desde.lat, hacia.lon, hacia.lat);
  E.viajes.push({ id: E.sig++, de: b, desde, hacia, t: 0, T: Math.max(1, km / vel), lon: desde.lon, lat: desde.lat, ...carga });
}

// Manda n ejércitos a otra ciudad: si es propia la refuerzan, si es ajena la asaltan.
function marchar(E, b, desde, hacia, n) {
  if (desde.tipo !== 'ciudad' || hacia.tipo !== 'ciudad') return 'los ejércitos van de ciudad a ciudad';
  if (desde.dueno !== b) return 'no es tu ciudad';
  if (desde === hacia) return 'ya están ahí';
  n = Math.min(n, desde.tropas);
  if (n < 1) return 'no hay ejércitos en esa ciudad';
  if (distKm(desde.lon, desde.lat, hacia.lon, hacia.lat) > CFG.tropa.alcance) return 'demasiado lejos para marchar';
  desde.tropas -= n;
  partir(E, b, desde, hacia, CFG.tropa.vel * bono(E, b, 'marcha'), { n, contra: hacia.dueno });
  E.eventos.push({ tipo: 'marcha', de: b, contra: hacia.dueno, hacia, n });
  return '';
}

// Muda un lanzador o una batería, con su carga, a otra ciudad propia que tenga el sitio libre.
function trasladar(E, b, x, hacia) {
  const B = E.bandos[b], precio = costo(E, b, 'traslado');
  if ((x.tipo !== 'lanzador' && x.tipo !== 'bateria') || dueno(x) !== b) return 'no es tuyo';
  if (x.obra > 0) return 'aún en obra';
  if (hacia.tipo !== 'ciudad' || hacia.dueno !== b) return 'solo a una ciudad tuya';
  if (hacia.vida <= 0) return 'la ciudad está en ruinas';
  const sitio = x.tipo === 'lanzador' ? 'lan' : 'bat';
  if (hacia[sitio]) return 'esa ciudad ya tiene uno';
  if (E.viajes.some((v) => v.inst && v.inst.tipo === x.tipo && v.hacia === hacia && v.de === b)) return 'ya hay uno en camino';
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio;
  const desde = x.ciudad;
  desde[sitio] = null; E.inst.splice(E.inst.indexOf(x), 1);
  partir(E, b, desde, hacia, CFG.traslado.vel / bono(E, b, 'traslado'), { inst: x, contra: b });
  return '';
}

// Fuerza que hay que superar para tomar una ciudad por tierra: su guarnición, más lo que le quede de vida.
const defensaDe = (c) => c.tropas + CFG.tropa.muro * c.vida / c.vidaMax + (c.capital ? 0.5 : 0);

function llegar(E, v) {
  const c = v.hacia, b = v.de;
  if (v.inst) {
    const x = v.inst, sitio = x.tipo === 'lanzador' ? 'lan' : 'bat';
    // si el destino cayó o se ocupó mientras viajaba, va a la ciudad propia libre más cercana
    const libre = c.dueno === b && !c[sitio] ? c : ciudadesDe(E, b).filter((y) => !y[sitio] && y.vida > 0).sort((p, q) => distKm(p.lon, p.lat, c.lon, c.lat) - distKm(q.lon, q.lat, c.lon, c.lat))[0];
    if (!libre) { E.eventos.push({ tipo: 'destruido', de: null, contra: b, inst: x }); return; }
    const p = destino(libre.lon, libre.lat, libre.rumbo + (x.tipo === 'bateria' ? 2.6 : 0), CFG.separacion);
    x.ciudad = libre; x.terr = libre.terr; x.lon = p[0]; x.lat = p[1]; x.cool = 0;
    x.nombre = (x.tipo === 'lanzador' ? 'Lanzador ' : 'Batería ') + libre.nombre;
    libre[sitio] = x; E.inst.push(x);
    E.eventos.push({ tipo: 'listo', de: b, inst: x });
    return;
  }
  if (c.dueno === b) { c.tropas += v.n; return; }
  // asalto: la suerte cuenta, pero menos que haber ablandado antes la ciudad
  const def = defensaDe(c), ata = v.n * (0.8 + 0.4 * E.rng()), O = E.bandos[c.dueno], antes = c.dueno;
  O.rencor[b] = (O.rencor[b] || 0) + 15 * v.n; O.golpeado = E.t;
  if (ata > def) {
    const quedan = Math.max(1, Math.round(v.n * (1 - def / ata)));
    E.eventos.push({ tipo: 'asalto', de: b, contra: antes, ciudad: c, ok: true });
    pasar(E, c, b); c.tropas = quedan;
  } else {
    c.tropas = Math.max(0, c.tropas - Math.floor(v.n * 0.6));
    E.eventos.push({ tipo: 'asalto', de: b, contra: antes, ciudad: c, ok: false });
  }
}

// Pasa al siguiente nivel de misil (más alcance y velocidad, misiles más caros).
function mejorar(E, b) {
  const B = E.bandos[b], sig = siguiente(E, b);
  if (!sig) return 'no hay más mejoras';
  const precio = costo(E, b, 'nivel');
  if (B.dinero < precio) return 'falta dinero';
  B.dinero -= precio; B.nivel++;
  E.eventos.push({ tipo: 'mejora', de: b, nivel: B.nivel });
  return '';
}

// Lanza hasta n misiles sobre obj desde los lanzadores listos más cercanos. Devuelve cuántos salieron.
function fuego(E, b, obj, n, tipo) {
  const ls = disponibles(E, b, obj).lanzadores.filter((x) => x.stock > 0 && x.cool <= 0)
    .sort((p, q) => distKm(p.lon, p.lat, obj.lon, obj.lat) - distKm(q.lon, q.lat, obj.lon, obj.lat));
  let k = 0;
  for (const l of ls) { if (k >= n) break; if (lanzar(E, b, l, obj, tipo) === '') k++; }
  return k;
}

// ───────────────────────── simulación

function impacto(E, m) {
  const P = CFG.puntos, A = E.bandos[m.de];
  let pts = 0, dano = 0, diana = false;
  for (const x of E.inst) {
    if (x.vida <= 0) continue;
    const d = distKm(m.lo1, m.la1, x.lon, x.lat), R = m.radio + x.radio;
    if (d >= R) continue;
    const g = Math.min(x.vida, m.dano * (1 - d / R));
    x.vida -= g; x.golpe = E.t;
    if (x.tropas > 0) { x.bajas += g; if (x.bajas >= CFG.tropa.bajaCada) { x.bajas -= CFG.tropa.bajaCada; x.tropas--; } }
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
  E.eventos.push({ tipo: 'impacto', de: m.de, contra: m.contra, lon: m.lo1, lat: m.la1, puntos: pts, dano, diana, radio: m.radio });
}

// Una ciudad se rinde: ella, su región y sus instalaciones pasan a quien más la golpeó.
function caer(E, c) {
  let conq = null, mx = 0;
  for (const f in c.danoPor) if (f !== c.dueno && E.bandos[f].vivo && c.danoPor[f] > mx) { mx = c.danoPor[f]; conq = f; }
  if (!conq) return;
  c.tropas = 0;
  pasar(E, c, conq);
}

// Cambio de manos de una ciudad, sea por misiles, asalto o sublevación.
function pasar(E, c, nuevo, revuelta) {
  const antes = c.dueno, B = E.bandos[nuevo];
  c.dueno = nuevo; c.ocupado = E.t || 1e-6; c.danoPor = {}; c.resist = 0; c.bajas = 0;
  for (const x of [c.lan, c.bat]) if (x) { x.stock = 0; x.cool = 0; }
  if (!revuelta) { B.puntos += c.capital ? CFG.puntos.capital : CFG.puntos.conquista; B.stats.conquistas++; }
  E.eventos.push({ tipo: revuelta ? 'revuelta' : 'cae', ciudad: c, de: nuevo, contra: antes });
  recontar(E, true);
  if (!E.inst.some((x) => x.tipo === 'ciudad' && x.dueno === antes)) {
    E.bandos[antes].vivo = false;
    E.viajes = E.viajes.filter((v) => v.de !== antes);
    E.eventos.push({ tipo: 'eliminado', bando: antes, de: nuevo });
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
      B.dinero += ingresoCiudad(E, x) * dt;
    } else {
      if (x.obra > 0) { x.obra -= dt; if (x.obra <= 0) { x.obra = 0; E.eventos.push({ tipo: 'listo', de: B.id, inst: x }); } }
      if (x.cool > 0) x.cool -= dt;
    }
    if (x.vida < x.vidaMax && E.t - x.golpe > 8) x.vida = Math.min(x.vidaMax, x.vida + C.reparar * ((x.ciudad || x).ocupado ? 3 : 1) * bono(E, B.id, 'reparar') * dt);
  }

  // ejércitos en marcha y traslados
  if (E.viajes.length) {
    const llegan = [];
    for (const v of E.viajes) {
      v.t += dt;
      if (v.t >= v.T) { llegan.push(v); continue; }
      const p = intermedio(v.desde.lon, v.desde.lat, v.hacia.lon, v.hacia.lat, v.t / v.T);
      v.lon = p[0]; v.lat = p[1];
    }
    if (llegan.length) { E.viajes = E.viajes.filter((v) => v.t < v.T); for (const v of llegan) if (E.bandos[v.de].vivo) llegar(E, v); }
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
  // los misiles se agrupan antes por el bando al que amenazan: con cientos de baterías ahorra casi todo el recorrido
  const amenaza = new Map();
  for (const m of E.misiles) {
    if (!m.vivo || m.asig > 0) continue;
    const blanco = m.objetivo.vida > 0 || m.objetivo.tipo === 'ciudad' ? dueno(m.objetivo) : m.contra;
    if (blanco === m.de) continue;
    const l = amenaza.get(blanco); if (l) l.push(m); else amenaza.set(blanco, [m]);
  }
  if (amenaza.size) for (const x of E.inst) {
    if (x.tipo !== 'bateria' || x.obra > 0 || x.stock <= 0 || x.cool > 0) continue;
    const o = dueno(x), contra = amenaza.get(o);
    if (!contra) continue;
    let mejor = null;
    for (const m of contra) {
      if (m.asig > 0) continue;
      if (distKm(x.lon, x.lat, m.lon, m.lat) > alcanceBat(E, o)) continue;
      if (!mejor || m.T - m.t < mejor.T - mejor.t) mejor = m;
    }
    if (!mejor) continue;
    x.stock--; x.cool = C.bateria.recarga * (1 - 0.1 * E.bandos[o].ramas.escudo); mejor.asig++;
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
      const ok = E.rng() < Math.min(0.95, C.interceptor.pk + m.pk + C.ramas.escudo.paso * E.bandos[i.de].ramas.escudo);
      if (ok) {
        m.vivo = false;
        const B = E.bandos[i.de]; B.puntos += m.tipo === 'senuelo' ? 2 : C.puntos.intercepcion; B.stats.intercepciones++;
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
      if (B.autoG) guarnecer(E, B, ciudadesDe(E, id), 60);
    }
    for (const c of E.inst) {
      if (c.tipo !== 'ciudad') continue;
      if (c.ocupado) { if (c.vida >= 60 || E.t - c.ocupado > 45) c.ocupado = 0; continue; }
      if (c.vida < umbral(c)) { caer(E, c); continue; }
      // resistencia: sube en las regiones ocupadas sin ejército mientras su país original siga en pie
      if (!ocupada(c) || !E.bandos[c.terr.id].vivo) { c.resist = 0; continue; }
      const r0 = c.resist;
      c.resist = Math.max(0, c.resist + (c.tropas > 0 ? -2 : 1) * 50 / E.resiste);
      if (r0 < 60 && c.resist >= 60) E.eventos.push({ tipo: 'inquietud', de: c.dueno, ciudad: c });
      if (c.resist >= 100) pasar(E, c, c.terr.id, true);
    }
    if (E.jugador) {
      if (!E.bandos[E.jugador].vivo) E.fin = 'derrota';
      else {
        let n = 0, m = 0; for (const x of E.inst) if (x.tipo === 'ciudad') { n++; if (x.dueno === E.jugador) m++; }
        if (m >= n * E.meta) E.fin = 'victoria';
      }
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
    const total = E.inst.filter((x) => x.tipo === 'ciudad').length, mio = ingresoDe(E, b), alcance = alcanceDe(E, b);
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
      const n = r * 0.5 + B.agres * (20 * razon + 25 * (1 - integ)) + E.rng() * 8 + (f === B.enemigo ? 10 : 0)
        + Math.max(0, suyas.length / total - E.lider) * 160;      // coalición: quien crece demasiado se vuelve el blanco de todos
      if (n > nota) { nota = n; mejor = f; }
    }
    B.enemigo = mejor;
  }
  const enemigas = B.enemigo ? E.inst.filter((x) => dueno(x) === B.enemigo) : [];
  const cerca = (c) => { let d = 1e9; for (const e of enemigas) d = Math.min(d, distKm(c.lon, c.lat, e.lon, e.lat)); return d; };

  // 1b. mejora de misil: tarde y ya crecido, o cuando no le queda nadie a tiro
  const sig = siguiente(E, b);
  if (sig && B.dinero >= costo(E, b, 'nivel') + 120 && ((E.t > 480 && mias.length >= B.ini + 6 * B.nivel) || (E.t > B.despierta + 60 && !B.enemigo))) mejorar(E, b);

  // 1c. ejércitos
  ejercitos(E, B, mias, enemigas);

  // 2. una obra por vez
  const vivas = mias.filter((c) => c.vida > 0);
  const nLan = mias.filter((c) => c.lan).length, nBat = mias.filter((c) => c.bat).length;
  const qBat = Math.max(1, Math.round(B.defensa * vivas.length));
  const qLan = B.enemigo ? Math.max(1, Math.round(B.agres * vivas.length)) : 1;
  if (nBat < qBat && (nBat <= nLan || bajoAtaque) && B.dinero >= costo(E, b, 'bateria')) {
    const c = vivas.filter((x) => !x.bat).sort((p, q) => (q.nivel + (E.t - q.golpe < 20 ? 2 : 0)) - (p.nivel + (E.t - p.golpe < 20 ? 2 : 0)))[0];
    if (c) construir(E, b, c, 'bateria');
  } else if (nLan < qLan && B.dinero >= costo(E, b, 'lanzador')) {
    const c = vivas.filter((x) => !x.lan && (!B.enemigo || cerca(x) <= alcanceDe(E, b) - C.separacion)).sort((p, q) => cerca(p) - cerca(q))[0];
    if (c) construir(E, b, c, 'lanzador');
  } else if (B.dinero > 260 && E.t > B.despierta) {
    // con todo construido, el sobrante va a mejoras: ataque o escudo según su carácter
    const op = Object.keys(C.ramas).filter((k) => costo(E, b, k) + 100 <= B.dinero);
    if (op.length && E.rng() < E.dif.ramas) mejorarRama(E, b, op.includes('escudo') && E.rng() < B.defensa * 0.7 ? 'escudo' : op[Math.floor(E.rng() * op.length)]);
  }
  // un lanzador que ya no alcanza a nadie se muda al frente
  if (B.enemigo && B.dinero >= costo(E, b, 'traslado') + 40 && E.rng() < 0.1) {
    const ocioso = mias.find((c) => c.lan && c.lan.obra <= 0 && cerca(c) > alcanceDe(E, b));
    const frente = ocioso && vivas.filter((c) => !c.lan && cerca(c) <= alcanceDe(E, b) - C.separacion).sort((p, q) => cerca(p) - cerca(q))[0];
    if (frente) trasladar(E, b, ocioso.lan, frente);
  }

  // 3. reabastecer, guardando algo si aún quiere construir
  const reserva = nBat < qBat || nLan < qLan ? 60 : 0;
  const llenar = (tipo, precio, filtro) => {
    let k = 0;
    for (const x of E.inst) {
      if (k >= 2 || B.dinero < precio + reserva) break;
      if (x.tipo === tipo && dueno(x) === b && x.obra <= 0 && x.stock < x.cap && filtro(x)) { comprar(E, b, x); k++; }
    }
  };
  const bats = () => llenar('bateria', costo(E, b, 'interceptor'), () => true);
  const lans = () => { if (B.enemigo) llenar('lanzador', costo(E, b, 'misil'), (x) => enemigas.some((e) => enAlcance(E, x, e))); };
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
    for (const [e, w] of op) { r -= w; if (r <= 0) { lanzar(E, b, l, e, ojiva(E, B, e)); break; } }
  }
}

// Qué ojiva conviene: saturar baterías cargadas, precisión para instalaciones, pesada para ciudades sin escudo.
function ojiva(E, B, e) {
  const bat = (e.ciudad || e).bat, azar = E.rng();
  if (azar < 0.35) return 'estandar';
  if (bat && bat.stock >= 3 && azar < 0.7) return 'senuelo';
  if (e.tipo !== 'ciudad') return B.dinero > 90 ? 'preciso' : 'estandar';
  return (!bat || bat.stock < 2) && e.vida > 55 && B.dinero > 110 ? 'pesado' : 'estandar';
}

// Manda un ejército a la región ocupada que está más cerca de sublevarse. Si no hay de dónde sacarlo, lo recluta
// cerca (salvo soloMover) con el dinero que pase de `reserva`. Devuelve la región que lo necesitaba.
function guarnecer(E, B, mias, reserva, soloMover) {
  const b = B.id, T = CFG.tropa, km = (p, q) => distKm(p.lon, p.lat, q.lon, q.lat);
  const mal = mias.filter((c) => !c.tropas && (soloMover ? c.resist > 25 : c.resist > 0 || (ocupada(c) && E.bandos[c.terr.id].vivo)) && !E.viajes.some((v) => v.de === b && v.n && v.hacia === c)).sort((p, q) => q.resist - p.resist)[0];
  if (!mal) return null;
  const cerca = (l) => l.sort((p, q) => km(p, mal) - km(q, mal))[0];
  const de = cerca(mias.filter((c) => c.tropas > (ocupada(c) ? 1 : 0) && km(c, mal) <= T.alcance));
  if (de) marchar(E, b, de, mal, 1);
  else if (!soloMover && B.dinero >= costo(E, b, 'tropa') + reserva) {
    const c = cerca(mias.filter((x) => !ocupada(x) && x.vida >= 30 && x.tropas < T.max && km(x, mal) <= T.alcance));
    if (c) reclutar(E, b, c);
  }
  return mal;
}

function ejercitos(E, B, mias, enemigas) {
  const b = B.id, T = CFG.tropa, km = (p, q) => distKm(p.lon, p.lat, q.lon, q.lat);
  const mal = guarnecer(E, B, mias, 25, true);
  // reclutar donde haga falta: cerca de lo que se subleva o del enemigo
  const total = mias.reduce((s, c) => s + c.tropas, 0), foco = mal || enemigas[0];
  if ((mal || B.enemigo) && total < 2 + Math.round(mias.length * (0.3 + 0.5 * B.agres)) && B.dinero >= costo(E, b, 'tropa') + (mal ? 0 : 110)) {
    const c = mias.filter((x) => !ocupada(x) && x.vida >= 40 && x.tropas < 4).sort((p, q) => km(p, foco) - km(q, foco))[0];
    if (c) reclutar(E, b, c);
  }
  // asaltar lo que esté blando y a mano
  if (!B.enemigo || E.t < B.despierta) return;
  for (const c of mias) {
    const n = c.tropas - (ocupada(c) ? 1 : 0);
    if (n < 1) continue;
    const obj = enemigas.find((e) => e.tipo === 'ciudad' && !E.viajes.some((v) => v.de === b && v.n && v.hacia === e) && km(c, e) <= T.alcance && n * 0.85 > defensaDe(e));
    if (obj) { marchar(E, b, c, obj, n); return; }
  }
}

const IRONDOME = { CFG, crear, paso, construir, comprar, lanzar, mejorar, mejorarRama, reclutar, marchar, trasladar, defensaDe, ocupada, ventaja, ingresoCiudad, costo, alcanceBat, bono, fuego, alcanceDe, nivelDe, siguiente, umbral, disponibles, dueno, integridad, ingresoDe, ciudadesDe, distKm, destino, intermedio, dentro, mulberry32 };
if (typeof module !== 'undefined') module.exports = IRONDOME;
