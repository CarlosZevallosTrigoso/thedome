// irondome · interfaz: mapa en canvas, entrada, panel y sonido.
(function () {
  'use strict';
  const J = IRONDOME, C = J.CFG, RAD = Math.PI / 180;
  const $ = (id) => document.getElementById(id);
  const cv = $('mapa'), gp = cv.getContext('2d');
  let g = gp;               // lienzo donde se dibuja: el visible, salvo mientras se rehace la capa del mapa

  const COLOR = { ARG: '#79a9cf', BOL: '#b98b4a', BRA: '#d4c15a', CHL: '#c2552d', COL: '#d98f3a', ECU: '#8a6fa8', GUY: '#5a9a96', PRY: '#c07a93', PER: '#b0453f', SUR: '#7d8fb8', URY: '#b8b3a0', VEN: '#a85f8f',
    CAN: '#b86a5a', USA: '#6f8fc4', MEX: '#c79a45', GTM: '#7aa3b0', BLZ: '#a88a5f', HND: '#9a7fb8', SLV: '#c9785a', NIC: '#6fa08a', CRI: '#c26f86', PAN: '#8a9cc9', CUB: '#cf8b4a', HTI: '#a0607a', DOM: '#7f90a8', JAM: '#bfae5a' };
  const YO = '#8fa676', TINTA = '#e8e4d6', SUAVE = '#8d8b7c';
  let PASO = 1 / 30;       // el mapa mundial simula a la mitad de frecuencia

  // Proyección plana: equirectangular; el paralelo de referencia y el centro los fija cada mapa. Unidades: km aproximados.
  let DATOS = MAPAS.sur, mapaId = 'sur', LON0, LAT0, REF, KX;
  const KY = 111.32;
  const proy = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KY];

  let dif = 'facil';
  try { const d = localStorage.getItem('irondome.dificultad'); if (C.dificultad[d]) dif = d; } catch (e) { /* sin almacenamiento */ }
  try { const m = localStorage.getItem('irondome.mapa'); if (MAPAS[m]) mapaId = m; } catch (e) { /* sin almacenamiento */ }
  let E = null, yo = null, sel = null, sobre = null, vel = 1, mudo = false;
  let orden = null;            // orden a medio dar: { que: 'marcha', c, n } o { que: 'traslado', x }; el próximo clic elige destino
  const TIPOS = Object.keys(C.tipos), DETALLE = {
    estandar: 'Equilibrado.', senuelo: 'Tres blancos por misil. Casi sin daño: gastan los interceptores del otro.',
    preciso: 'Cae casi donde apuntas. Para baterías y lanzadores.', pesado: 'Mucho daño, lento y fácil de interceptar. Para ciudades sin escudo.' };
  let W = 0, H = 0, dpr = 1, k0 = 0.1, kr = 0.1;      // k0: mapa entero a la vista; kr: escala de referencia, la de Sudamérica entera
  const cam = { x: 0, y: 0, k: 0.1 };
  const fx = [], parte = [];
  const semilla = (() => { const s = new URLSearchParams(location.search).get('semilla'); return s ? (parseInt(s, 10) | 0) : (Date.now() & 0x7fffffff); })();

  // Los países sin color elegido a mano reciben uno apagado, repartido por el círculo cromático.
  Object.values(MAPAS).forEach((m) => m.paises.forEach((p, i) => {
    if (COLOR[p.id]) return;
    const h = (i * 137.5) % 360, s = 0.3, l = 0.5 + 0.12 * (i % 2), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    COLOR[p.id] = '#' + f(0) + f(8) + f(4);
  }));
  const color = (b) => (b === yo ? YO : COLOR[b] || SUAVE);
  const pant = (lon, lat) => { const p = proy(lon, lat); return [(p[0] - cam.x) * cam.k + W / 2, (p[1] - cam.y) * cam.k + H / 2]; };
  const alfa = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  const dinero = (v) => Math.floor(v).toLocaleString('es-PE');

  // ───────────── geometría precalculada
  const trazo = (anillos) => {
    const p = new Path2D();
    for (const r of anillos) {
      for (let i = 0; i < r.length; i += 2) { const q = proy(r[i], r[i + 1]); if (i) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }
      p.closePath();
    }
    return p;
  };
  let tierra, formas, celdas, marcos;
  function cargar(id) {
    mapaId = id; DATOS = MAPAS[id]; PASO = DATOS.paises.length > 60 ? 1 / 15 : 1 / 30;
    [LON0, LAT0] = DATOS.centro; REF = Math.cos(DATOS.ref * RAD); KX = KY * REF;
    tierra = trazo(DATOS.tierra); formas = {}; celdas = {}; marcos = {};
  for (const p of DATOS.paises) formas[p.id] = trazo(p.anillos);

  // Región de cada ciudad: la parte de su país que le queda más cerca que cualquier otra ciudad del mismo país.
  // Se calcula una vez recortando un rectángulo con las mediatrices (las ciudades no se mueven).
  for (const p of DATOS.paises) {
    const pts = p.ciudades.map((c) => proy(c[1], c[2]));
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const r of p.anillos) for (let i = 0; i < r.length; i += 2) { const q = proy(r[i], r[i + 1]); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    marcos[p.id] = [x0, y0, x1, y1];
    celdas[p.id] = pts.map((a, i) => {
      let pol = [[x0 - 50, y0 - 50], [x1 + 50, y0 - 50], [x1 + 50, y1 + 50], [x0 - 50, y1 + 50]];
      pts.forEach((b, j) => {
        if (j === i || !pol.length) return;
        const nx = b[0] - a[0], ny = b[1] - a[1], lim = (nx * (a[0] + b[0]) + ny * (a[1] + b[1])) / 2;
        const lado = (q) => nx * q[0] + ny * q[1] - lim, sal = [];
        for (let k = 0; k < pol.length; k++) {
          const u = pol[k], v = pol[(k + 1) % pol.length], du = lado(u), dv = lado(v);
          if (du <= 0) sal.push(u);
          if ((du < 0 && dv > 0) || (du > 0 && dv < 0)) { const t = du / (du - dv); sal.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); }
        }
        pol = sal;
      });
      const z = new Path2D(); pol.forEach((q, k) => (k ? z.lineTo(q[0], q[1]) : z.moveTo(q[0], q[1]))); z.closePath();
      return z;
    });
  }
  }

  function ajustar() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const [m0, m1, m2, m3] = DATOS.marco, a = proy(m0, m3), b = proy(m2, m1);
    const nuevo = Math.min(W / (b[0] - a[0]), H / (b[1] - a[1])) * 0.94;
    kr = Math.min(W / 5160, H / 7737) * 0.94;
    if (cam.k === k0 || !yo) { cam.k = nuevo; cam.x = (a[0] + b[0]) / 2; cam.y = (a[1] + b[1]) / 2; }
    k0 = nuevo;
  }

  // Posición en pantalla de una instalación. Con el mapa alejado, lanzadores y baterías
  // se separan de su ciudad lo justo para poder distinguirlos y tocarlos.
  function lugar(x) {
    const p = pant(x.lon, x.lat);
    if (x.tipo === 'ciudad') return p;
    const c = pant(x.ciudad.lon, x.ciudad.lat), dx = p[0] - c[0], dy = p[1] - c[1], d = Math.hypot(dx, dy) || 1, min = Math.max(8, Math.min(15, 15 * cam.k / kr));
    return d >= min ? p : [c[0] + dx / d * min, c[1] + dy / d * min];
  }

  // Con el mapa mundial muy alejado solo se ven las ciudades y lo propio: el resto taparía el mapa.
  const oculto = (x) => x.tipo !== 'ciudad' && cam.k < kr * 0.6 && J.dueno(x) !== yo;

  function elegir(sx, sy) {
    if (!E) return null;
    let mejor = null, dm = 15 * 15;
    for (const x of E.inst) {
      if (oculto(x)) continue;
      const p = lugar(x), d = (p[0] - sx) ** 2 + (p[1] - sy) ** 2;
      if (d < dm) { dm = d; mejor = x; }
    }
    return mejor;
  }

  // Ciudades mías sin lanzador desde las que se alcanzaría a `obj`, la más cercana primero.
  function bases(obj) {
    const R = J.alcanceDe(E, yo) - C.separacion;
    return E.inst.filter((c) => c.tipo === 'ciudad' && J.dueno(c) === yo && !c.lan && c.vida > 0 && J.distKm(c.lon, c.lat, obj.lon, obj.lat) <= R)
      .sort((p, q) => J.distKm(p.lon, p.lat, obj.lon, obj.lat) - J.distKm(q.lon, q.lat, obj.lon, obj.lat));
  }

  // ───────────── sonido sintetizado, bajo y con tope de repetición
  let ac = null; const ultimo = {};
  function son(tipo, vol) {
    if (mudo) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!ac) ac = new AC();
      const t = ac.currentTime;
      if (t - (ultimo[tipo] || -1) < 0.07) return;
      ultimo[tipo] = t;
      const gan = ac.createGain(); gan.connect(ac.destination);
      const v = (vol == null ? 1 : vol) * 0.5;
      if (tipo === 'impacto') {
        const n = ac.createBufferSource(), buf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        n.buffer = buf; n.connect(f); f.connect(gan); gan.gain.value = 0.22 * v; n.start(t);
        return;
      }
      const o = ac.createOscillator(); o.connect(gan);
      const dur = tipo === 'capitula' ? 0.9 : tipo === 'lanzamiento' ? 0.28 : 0.13;
      if (tipo === 'lanzamiento') { o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(520, t + dur); gan.gain.setValueAtTime(0.035 * v, t); }
      else if (tipo === 'intercepcion') { o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(800, t + dur); gan.gain.setValueAtTime(0.06 * v, t); }
      else if (tipo === 'capitula') { o.type = 'triangle'; o.frequency.setValueAtTime(330, t); o.frequency.setValueAtTime(440, t + 0.2); o.frequency.setValueAtTime(660, t + 0.4); gan.gain.setValueAtTime(0.08 * v, t); }
      else { o.type = 'square'; o.frequency.setValueAtTime(220, t); gan.gain.setValueAtTime(0.03 * v, t); }
      gan.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* sin audio, se juega igual */ }
  }

  // ───────────── avisos y parte
  let tAviso = 0;
  function aviso(t) { const a = $('aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 1600); }
  function anotar(t, clase) { parte.unshift([t, clase || '']); if (parte.length > 7) parte.pop(); }
  const alertas = {};

  function eventos() {
    for (const e of E.eventos) {
      const mio = e.de === yo, contraMi = e.contra === yo;
      if (e.tipo === 'lanzamiento') {
        if (mio) son('lanzamiento');
        else if (contraMi && E.t - (alertas[e.de] || -99) > 12) { alertas[e.de] = E.t; anotar(E.bandos[e.de].nombre + ' te lanza misiles', 'a'); son('alerta'); }
      } else if (e.tipo === 'impacto') {
        fx.push({ tipo: 'exp', lon: e.lon, lat: e.lat, t: 0, dur: 0.9, c: color(e.de), r: e.radio });
        if (mio && e.puntos > 0) fx.push({ tipo: 'txt', lon: e.lon, lat: e.lat, t: 0, dur: 1.4, s: (e.diana ? 'diana +' : '+') + e.puntos });
        if (mio || contraMi) son('impacto', e.dano > 0 ? 1 : 0.4);
      } else if (e.tipo === 'intercepcion' || e.tipo === 'fallo') {
        fx.push({ tipo: e.tipo === 'fallo' ? 'fallo' : 'int', lon: e.lon, lat: e.lat, t: 0, dur: 0.5, c: color(e.de) });
        if (e.tipo === 'intercepcion' && (mio || contraMi)) son('intercepcion');
      } else if (e.tipo === 'mejora') { anotar(mio ? 'Ya tienes el misil ' + C.niveles[e.nivel].nombre + '.' : E.bandos[e.de].nombre + ' estrena el misil ' + C.niveles[e.nivel].nombre, mio ? 'b' : 'a'); if (mio) son('capitula', 0.6);
      } else if (e.tipo === 'listo' && mio) anotar(e.inst.nombre + ', en servicio', 'b');
      else if (e.tipo === 'rama' && mio) { anotar(C.ramas[e.rama].nombre + ' sube a nivel ' + e.nivel, 'b'); son('capitula', 0.5); }
      else if (e.tipo === 'marcha' && contraMi && !mio) { anotar(E.bandos[e.de].nombre + ' marcha sobre ' + e.hacia.nombre + ' con ' + e.n, 'a'); son('alerta'); }
      else if (e.tipo === 'asalto' && !e.ok && (mio || contraMi)) anotar(mio ? 'Asalto rechazado en ' + e.ciudad.nombre : e.ciudad.nombre + ' rechaza el asalto', mio ? 'a' : 'b');
      else if (e.tipo === 'inquietud' && mio) { anotar(e.ciudad.nombre + ' está por sublevarse: manda un ejército', 'a'); son('alerta'); }
      else if (e.tipo === 'revuelta') { if (mio || contraMi) { anotar(e.ciudad.nombre + ' se subleva y vuelve a ' + E.bandos[e.de].nombre, mio ? 'b' : 'a'); son('alerta'); } }
      else if (e.tipo === 'completo') { anotar(e.terr.nombre + ' completo' + (mio ? ': ' + J.ventaja(e.terr.id).texto : ', de ' + E.bandos[e.de].nombre), mio ? 'b' : ''); if (mio) son('capitula'); }
      else if (e.tipo === 'incompleto' && mio) anotar(e.terr.nombre + ' ya no está completo: pierdes su ventaja', 'a');
      else if (e.tipo === 'destruido') {
        if (contraMi) { anotar('Perdiste: ' + e.inst.nombre, 'a'); if (sel === e.inst) sel = null; }
        else if (mio) anotar('Destruido: ' + e.inst.nombre, 'b');
        if (sel === e.inst) sel = null;
      } else if (e.tipo === 'cae') {
        const c = e.ciudad;
        anotar((c.capital ? 'La capital ' : '') + c.nombre + (mio ? ' es tuya' : contraMi ? ' cae ante ' + E.bandos[e.de].nombre : ' (' + E.bandos[e.contra].nombre + ') cae ante ' + E.bandos[e.de].nombre), mio ? 'b' : contraMi ? 'a' : '');
        fx.push({ tipo: 'exp', lon: c.lon, lat: c.lat, t: 0, dur: 1.6, c: color(e.de) });
        if (mio || contraMi || c.capital) son('capitula', mio || contraMi ? 1 : 0.4);
      } else if (e.tipo === 'eliminado' && e.bando !== yo) anotar(E.bandos[e.bando].nombre + ' queda fuera', '');
    }
    E.eventos.length = 0;
  }

  // ───────────── dibujo
  function figura(x, p, r) {
    g.beginPath();
    if (x.tipo === 'ciudad') g.arc(p[0], p[1], r, 0, 6.2832);
    else if (x.tipo === 'lanzador') { g.moveTo(p[0], p[1] - r * 1.15); g.lineTo(p[0] + r, p[1] + r * 0.8); g.lineTo(p[0] - r, p[1] + r * 0.8); g.closePath(); }
    else { g.moveTo(p[0], p[1] - r * 1.1); g.lineTo(p[0] + r * 1.1, p[1]); g.lineTo(p[0], p[1] + r * 1.1); g.lineTo(p[0] - r * 1.1, p[1]); g.closePath(); }
  }
  const tam = (x) => (x.tipo === 'ciudad' ? 2.6 + 1.5 * x.nivel : 4.2) * Math.min(1.7, Math.max(0.42, Math.sqrt(cam.k / kr)));

  // Curva de círculo máximo entre f0 y f1 del trayecto. Se corta donde cruza el antimeridiano para no rayar el mapa.
  function arco(lo0, la0, lo1, la1, f0, f1, n) {
    g.beginPath(); let previo = null;
    for (let i = 0; i <= n; i++) {
      const q = J.intermedio(lo0, la0, lo1, la1, f0 + (f1 - f0) * i / n), p = pant(q[0], q[1]);
      if (previo === null || Math.abs(q[0] - previo) > 180) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
      previo = q[0];
    }
  }

  function anillo(x, km, estilo, ancho, guion) {
    if (km > 2000) {        // en radios grandes la elipse ya no vale sobre un mapa plano: se traza punto a punto
      g.beginPath(); let previo = null;
      for (let i = 0; i <= 96; i++) {
        const q = J.destino(x.lon, x.lat, i * Math.PI / 48, km), lo = ((q[0] + 540) % 360) - 180, z = pant(lo, q[1]);
        if (previo === null || Math.abs(lo - previo) > 90) g.moveTo(z[0], z[1]); else g.lineTo(z[0], z[1]);
        previo = lo;
      }
      g.strokeStyle = estilo; g.lineWidth = ancho; g.setLineDash(guion || []); g.stroke(); g.setLineDash([]); return;
    }
    const p = pant(x.lon, x.lat), ry = km * cam.k, rx = ry * REF / Math.cos(x.lat * RAD);
    if (p[0] + rx < 0 || p[0] - rx > W || p[1] + ry < 0 || p[1] - ry > H) return;
    g.beginPath(); g.ellipse(p[0], p[1], rx, ry, 0, 0, 6.2832);
    g.strokeStyle = estilo; g.lineWidth = ancho; g.setLineDash(guion || []); g.stroke(); g.setLineDash([]);
  }

  const tramas = {};
  function rayas(col) {
    if (tramas[col]) return tramas[col];
    const n = 7 * dpr, o = document.createElement('canvas'); o.width = o.height = n;
    const h = o.getContext('2d'); h.strokeStyle = alfa(col, 0.45); h.lineWidth = 1.2 * dpr;
    h.beginPath(); for (let k = -1; k < 2; k++) { h.moveTo(k * n - 1, n + 1); h.lineTo(k * n + n + 1, -1); } h.stroke();
    return (tramas[col] = g.createPattern(o, 'repeat'));
  }

  // Ciudades a las que puede ir la orden en curso.
  function destinos() {
    if (!orden) return [];
    const o = orden.que === 'marcha' ? orden.c : orden.x.ciudad, sitio = orden.que === 'traslado' && (orden.x.tipo === 'lanzador' ? 'lan' : 'bat');
    return E.inst.filter((c) => c.tipo === 'ciudad' && c !== o && (sitio ? c.dueno === yo && !c[sitio] && c.vida > 0 : J.distKm(o.lon, o.lat, c.lon, c.lat) <= C.tropa.alcance));
  }

  // El mapa pintado se guarda en un lienzo aparte: se rehace al mover la cámara, al cambiar un dueño o cuatro veces
  // por segundo (la vida de las ciudades matiza el color). El resto de cuadros solo lo copia.
  const lienzo = document.createElement('canvas'); let firma = '', tCapa = -1;
  function capaMapa() {
    const ya = performance.now(), f = [cam.x, cam.y, cam.k, cv.width, cv.height, mapaId, yo, E.semilla].join() + E.terr.map((T) => T.ciudades.map((c) => c.dueno).join('')).join('');
    if (f === firma && ya - tCapa < 250) return lienzo;
    firma = f; tCapa = ya;
    if (lienzo.width !== cv.width || lienzo.height !== cv.height) { lienzo.width = cv.width; lienzo.height = cv.height; }
    g = lienzo.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#16170f'; g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * (W / 2 - cam.x * cam.k), dpr * (H / 2 - cam.y * cam.k));
    g.lineJoin = 'round'; g.lineWidth = 1 / cam.k;
    g.fillStyle = '#1f2018'; g.strokeStyle = '#2e2f25'; g.fill(tierra); g.stroke(tierra);
    const vx = W / 2 / cam.k, vy = H / 2 / cam.k;
    for (const T of E.terr) {
      const m = marcos[T.id]; if (m[0] > cam.x + vx || m[2] < cam.x - vx || m[1] > cam.y + vy || m[3] < cam.y - vy) continue;
      // cada región se pinta con el color de quien tiene su ciudad, recortada al contorno del país
      // país completo: un solo bloque, sin líneas internas y con borde grueso. Región ocupada: a rayas.
      g.save(); g.clip(formas[T.id]);
      T.ciudades.forEach((c, k) => {
        const col = color(c.dueno), z = celdas[T.id][k];
        g.fillStyle = alfa(col, (c.dueno === yo ? 0.34 : 0.19) * (0.4 + 0.6 * c.vida / c.vidaMax)); g.fill(z);
        if (J.ocupada(c)) { const t = rayas(col); t.setTransform(new DOMMatrix().scale(1 / cam.k / dpr)); g.fillStyle = t; g.fill(z); }
        if (!T.completo) { g.strokeStyle = alfa(col, c.dueno === yo ? 0.8 : 0.4); g.lineWidth = 1.3 / cam.k; g.stroke(z); }
      });
      if (T.completo) { g.strokeStyle = alfa(color(T.completo), T.completo === yo ? 0.9 : 0.5); g.lineWidth = 5 / cam.k; g.stroke(formas[T.id]); }
      g.restore();
      g.strokeStyle = alfa(TINTA, 0.42); g.lineWidth = 1 / cam.k; g.stroke(formas[T.id]);
    }
    // las coberturas de baterías ajenas apenas cambian: van en la capa
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const x of E.inst) if (x.tipo === 'bateria' && x.obra <= 0 && J.dueno(x) !== yo && !oculto(x)) anillo(x, J.alcanceBat(E, J.dueno(x)), alfa(color(J.dueno(x)), x.stock > 0 ? 0.26 : 0.1), 1, [3, 4]);
    g = gp;
    return lienzo;
  }

  function dibujar(dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#16170f'; g.fillRect(0, 0, W, H);
    if (!E) return;
    const cerca = cam.k > kr * 1.7;

    g.setTransform(1, 0, 0, 1, 0, 0); const capa = capaMapa(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(capa, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // cobertura de baterías y alcance de mis lanzadores
    const pocos = J.alcanceDe(E, yo || E.terr[0].id) < 2000 || E.inst.filter((x) => x.tipo === 'lanzador' && J.dueno(x) === yo).length < 4;   // con muchos de largo alcance, solo el elegido
    for (const x of E.inst) {
      if (x.obra > 0 || x.tipo === 'ciudad' || oculto(x)) continue;
      const propio = J.dueno(x) === yo;
      if (!propio) continue;
      if (x.tipo === 'bateria') anillo(x, J.alcanceBat(E, yo), alfa(YO, x.stock > 0 ? 0.4 : 0.1), 1, [3, 4]);
      else if (x === sel || pocos) anillo(x, J.alcanceDe(E, yo), alfa(YO, x === sel ? 0.7 : 0.13), 1);
    }
    if (sel && sel.tipo === 'ciudad' && J.dueno(sel) === yo && !sel.lan) anillo(sel, J.alcanceDe(E, yo), alfa(YO, 0.35), 1, [2, 5]);

    // líneas de tiro posibles sobre el blanco elegido
    if (sel && J.dueno(sel) !== yo && yo) {
      const q = lugar(sel);
      for (const l of J.disponibles(E, yo, sel).lanzadores) {
        const p = lugar(l);
        if (Math.abs(l.lon - sel.lon) > 25) arco(l.lon, l.lat, sel.lon, sel.lat, 0, 1, 24); else { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
        g.strokeStyle = alfa(YO, l.stock > 0 && l.cool <= 0 ? 0.5 : 0.15); g.lineWidth = 1; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
      }
      // ciudades mías desde donde un lanzador nuevo llegaría al blanco
      for (const c of bases(sel)) { const p = pant(c.lon, c.lat); g.strokeStyle = alfa(YO, 0.9); g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.arc(p[0], p[1], tam(c) + 8, 0, 6.2832); g.stroke(); g.setLineDash([]); }
    }

    // destinos de la orden en curso
    if (orden) {
      const o = orden.que === 'marcha' ? orden.c : orden.x.ciudad;
      if (orden.que === 'marcha') anillo(o, C.tropa.alcance, alfa(TINTA, 0.45), 1, [6, 5]);
      for (const c of destinos()) { const p = pant(c.lon, c.lat); g.strokeStyle = alfa(c.dueno === yo ? YO : '#b06a36', 0.95); g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.arc(p[0], p[1], tam(c) + 8, 0, 6.2832); g.stroke(); g.setLineDash([]); }
    }
    // ejércitos en marcha y traslados
    for (const v of E.viajes) {
      const p = pant(v.lon, v.lat), q = pant(v.hacia.lon, v.hacia.lat), c = color(v.de);
      if (v.de === yo || v.contra === yo) { g.strokeStyle = alfa(c, 0.6); g.lineWidth = 1.2; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]); }
      g.fillStyle = c; g.strokeStyle = '#16170f'; g.lineWidth = 1.5;
      if (v.n) {
        g.beginPath(); g.rect(p[0] - 6, p[1] - 4.5, 12, 9); g.stroke(); g.fill();
        g.fillStyle = '#16170f'; g.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v.n), p[0], p[1] + 0.5); g.textAlign = 'left';
      } else { figura(v.inst, p, 4); g.stroke(); g.fill(); }
    }

    // misiles e interceptores
    g.lineCap = 'round';
    for (const m of E.misiles) {
      if (!m.vivo) continue;
      const p = pant(m.lon, m.lat), c = color(m.de), mio = m.contra === yo || m.de === yo;
      if (!mio && (p[0] < -200 || p[1] < -200 || p[0] > W + 200 || p[1] > H + 200)) continue;
      // estela: el último tramo del arco, en dos tonos
      const f = m.t / m.T;
      g.lineWidth = 1.3; g.strokeStyle = alfa(c, 0.25); arco(m.lo0, m.la0, m.lo1, m.la1, Math.max(0, f - 0.6), f, 8); g.stroke();
      g.strokeStyle = alfa(c, 0.75); arco(m.lo0, m.la0, m.lo1, m.la1, Math.max(0, f - 0.25), f, 5); g.stroke();
      g.fillStyle = TINTA; g.beginPath(); g.arc(p[0], p[1], m.tipo === 'pesado' ? 3.4 : m.tipo === 'senuelo' ? 1.2 : 2, 0, 6.2832); g.fill();
      if (m.contra === yo || m.de === yo) { const d = pant(m.lo1, m.la1); g.strokeStyle = alfa(c, 0.5); g.lineWidth = 1; g.beginPath(); g.moveTo(d[0] - 3, d[1] - 3); g.lineTo(d[0] + 3, d[1] + 3); g.moveTo(d[0] + 3, d[1] - 3); g.lineTo(d[0] - 3, d[1] + 3); g.stroke(); }
    }
    for (const i of E.inter) {
      if (!i.vivo) continue;
      const a = pant(i.lo0, i.la0), p = pant(i.lon, i.lat);
      g.strokeStyle = alfa(color(i.de), 0.45); g.lineWidth = 0.8; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(p[0], p[1]); g.stroke();
      g.fillStyle = color(i.de); g.fillRect(p[0] - 1, p[1] - 1, 2, 2);
    }

    // instalaciones
    g.font = '10px "Fira Code", ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
    for (const x of E.inst) {
      if (oculto(x)) continue;
      const p = lugar(x);
      if (p[0] < -30 || p[1] < -30 || p[0] > W + 30 || p[1] > H + 30) continue;
      const c = color(J.dueno(x)), r = tam(x), v = x.vida / x.vidaMax;
      if (x.tipo !== 'ciudad') { const q = pant(x.ciudad.lon, x.ciudad.lat); g.strokeStyle = alfa(c, 0.35); g.lineWidth = 1; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0], p[1]); g.stroke(); }
      figura(x, p, r);
      g.fillStyle = '#16170f'; g.fill();
      if (x.obra > 0) { g.setLineDash([2, 2]); g.strokeStyle = alfa(c, 0.8); g.lineWidth = 1; g.stroke(); g.setLineDash([]); }
      else {
        g.fillStyle = alfa(c, x.tipo === 'ciudad' ? 0.15 + 0.85 * v : (x.stock > 0 ? 0.35 + 0.65 * x.stock / x.cap : 0.08)); g.fill();
        g.strokeStyle = c; g.lineWidth = 1.2; g.stroke();
      }
      if (x.tipo === 'ciudad' && x.capital) { g.beginPath(); g.arc(p[0], p[1], r + 2.5, 0, 6.2832); g.strokeStyle = alfa(c, 0.8); g.lineWidth = 1; g.stroke(); }
      if (x.tipo === 'ciudad' && x.vida <= 0) { g.strokeStyle = TINTA; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0] - r, p[1] - r); g.lineTo(p[0] + r, p[1] + r); g.moveTo(p[0] + r, p[1] - r); g.lineTo(p[0] - r, p[1] + r); g.stroke(); }
      if (v < 1 && x.vida > 0) { g.fillStyle = '#34352a'; g.fillRect(p[0] - 7, p[1] + r + 3, 14, 2); g.fillStyle = v > 0.5 ? c : '#c2552d'; g.fillRect(p[0] - 7, p[1] + r + 3, 14 * v, 2); }
      if (x.tipo === 'ciudad') {
        // guarnición: un cuadrito por ejército; resistencia: arco naranja que se cierra al sublevarse
        if (cam.k >= kr * 0.6 || x.dueno === yo) for (let i = 0; i < x.tropas; i++) { g.fillStyle = c; g.strokeStyle = '#16170f'; g.lineWidth = 1; g.beginPath(); g.rect(p[0] - x.tropas * 2.5 + i * 5, p[1] - r - 8, 4, 4); g.stroke(); g.fill(); }
        if (x.resist > 5) { g.strokeStyle = '#d9772f'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], r + 4, -1.5708, -1.5708 + 6.2832 * x.resist / 100); g.stroke(); }
      }
      if (x === sel || x === sobre) { g.strokeStyle = TINTA; g.lineWidth = 1; g.beginPath(); g.arc(p[0], p[1], r + 5.5, 0, 6.2832); g.stroke(); }
      if (x.tipo === 'ciudad' ? (cerca || x === sel || x === sobre) : (cerca && x.obra <= 0)) {
        g.fillStyle = alfa(TINTA, x.tipo === 'ciudad' ? 0.85 : 0.6);
        g.fillText(x.tipo === 'ciudad' ? x.nombre : String(x.stock), p[0] + r + 5, p[1]);
      }
    }

    // nombres de países con el mapa alejado
    if (!cerca) {
      g.font = '10px "Fira Code", ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center';
      const puestos = [];
      for (const T of [...E.terr].sort((a, b) => b.ciudades.length - a.ciudades.length)) {
        let lo = 0, la = 0; for (const c of T.ciudades) { lo += c.lon; la += c.lat; }
        const p = pant(lo / T.ciudades.length, la / T.ciudades.length);
        const t = cam.k < kr * 0.8 ? T.nombre : T.nombre.toUpperCase().split('').join(' '), an = g.measureText(t).width / 2 + 6;
        if (puestos.some((q) => Math.abs(q[0] - p[0]) < q[2] + an && Math.abs(q[1] - p[1]) < 13)) continue;   // el que no cabe aparece al acercarse
        puestos.push([p[0], p[1], an]);
        g.fillStyle = alfa(TINTA, 0.5); g.fillText(t, p[0], p[1] + 22);
      }
      g.textAlign = 'left';
    }

    // efectos
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt;
      const u = f.t / f.dur;
      if (u >= 1) { fx.splice(i, 1); continue; }
      const p = pant(f.lon, f.lat);
      if (f.tipo === 'exp') {
        const r = (f.r || 45) * cam.k;
        g.fillStyle = alfa(TINTA, 0.55 * (1 - u) ** 2); g.beginPath(); g.arc(p[0], p[1], Math.max(3, r * 0.5), 0, 6.2832); g.fill();
        g.strokeStyle = alfa(f.c, 1 - u); g.lineWidth = 1.5; g.beginPath(); g.arc(p[0], p[1], Math.max(4, r) * (0.3 + 0.7 * u), 0, 6.2832); g.stroke();
      } else if (f.tipo === 'int') {
        g.strokeStyle = alfa(TINTA, 1 - u); g.lineWidth = 1; g.beginPath();
        for (let a = 0; a < 4; a++) { const an = a * 1.5708 + 0.785, r1 = 2 + 6 * u, r2 = 5 + 9 * u; g.moveTo(p[0] + Math.cos(an) * r1, p[1] + Math.sin(an) * r1); g.lineTo(p[0] + Math.cos(an) * r2, p[1] + Math.sin(an) * r2); }
        g.stroke();
      } else if (f.tipo === 'fallo') {
        g.strokeStyle = alfa(SUAVE, 1 - u); g.lineWidth = 1; g.beginPath(); g.arc(p[0], p[1], 3 + 5 * u, 0, 6.2832); g.stroke();
      } else {
        g.fillStyle = alfa(YO, 1 - u * u); g.textAlign = 'center'; g.fillText(f.s, p[0], p[1] - 12 - 14 * u); g.textAlign = 'left';
      }
    }
  }

  // ───────────── panel
  const boton = (act, texto, der, extra, apagado) => `<button data-act="${act}" ${extra || ''} class="${apagado ? 'no' : ''}"><span>${texto}</span><span>${der || ''}</span></button>`;
  const barra = (v, c) => `<div class="barra"><i style="width:${Math.max(0, Math.min(1, v)) * 100}%;background:${c || YO}"></i></div>`;

  // Mejor ciudad mía desde la que asaltar `obj`: la de más ejércitos a distancia de marcha.
  function asaltantes(obj) {
    return E.inst.filter((c) => c.tipo === 'ciudad' && c.dueno === yo && c.tropas > 0 && J.distKm(c.lon, c.lat, obj.lon, obj.lat) <= C.tropa.alcance).sort((p, q) => q.tropas - p.tropas)[0];
  }
  const pronostico = (n, def) => { const p = (1.2 * n - def) / (0.4 * n); return p <= 0 ? 'imposible' : p >= 1 ? 'seguro' : Math.max(1, Math.round(p * 100)) + ' %'; };
  // Escribe solo si cambió, para no rehacer botones cuatro veces por segundo.
  const previo = {};
  function pon(id, h) { if (previo[id] !== h) { previo[id] = h; $(id).innerHTML = h; } }

  function panel() {
    if (!E || !yo) return;
    if (orden && (orden.que === 'marcha' ? orden.c.dueno !== yo || !orden.c.tropas : J.dueno(orden.x) !== yo || !E.inst.includes(orden.x))) orden = null;
    const B = E.bandos[yo];
    const nCiudades = E.terr.reduce((n, T) => n + T.ciudades.length, 0), mm = Math.floor(E.t / 60), ss = Math.floor(E.t % 60);
    $('cab').innerHTML = `<div class="fila grande"><span>dinero</span><b>${dinero(B.dinero)}</b></div>
      <div class="fila"><span class="tenue">ingreso</span><b>+${J.ingresoDe(E, yo).toFixed(1)}/s</b></div>
      <div class="fila"><span class="tenue">puntos</span><b>${dinero(B.puntos)}</b></div>
      <div class="fila"><span class="tenue">ciudades, de ${Math.ceil(nCiudades * E.meta)} para ganar</span><b>${J.ciudadesDe(E, yo).length}</b></div>
      <div class="fila"><span class="tenue">tiempo</span><b>${mm}:${String(ss).padStart(2, '0')}</b></div>`;
    for (const b of document.querySelectorAll('#tiempo button[data-v]')) b.classList.toggle('on', +b.dataset.v === vel);
    $('mudo').classList.toggle('on', !mudo);

    // selección
    let h = '<span class="tenue">Toca una ciudad tuya para construir, o un blanco enemigo para atacarlo.</span>';
    const x = sel;
    if (x) {
      const d = J.dueno(x), propio = d === yo, v = x.vida / x.vidaMax;
      h = `<b style="color:${color(d)}">${x.nombre}</b><span class="tenue">${x.terr.nombre}${d !== x.terr.id ? ', en manos de ' + E.bandos[d].nombre : ''}</span>${barra(v, v > 0.5 ? color(d) : '#c2552d')}`;
      if (x.tipo === 'ciudad') h += `<div class="fila"><span class="tenue">${x.capital ? 'capital' : 'ciudad'} nivel ${x.nivel}</span><b>+${J.ingresoCiudad(E, x).toFixed(1)}/s</b></div><div class="fila"><span class="tenue">${x.ocupado ? 'recién tomada, no puede caer aún' : 'se rinde bajo'}</span><b>${x.ocupado ? '' : J.umbral(x) + ' %'}</b></div>`;
      if (x.tipo === 'ciudad') {
        const T = x.terr, tiene = T.ciudades.filter((c) => c.dueno === d).length, n = T.ciudades.length;
        h += `<div class="fila"><span class="tenue">ejércitos</span><b>${x.tropas}/${C.tropa.max}</b></div>`;
        if (J.ocupada(x)) h += `<div class="fila"><span class="tenue">región ocupada (${tiene} de ${n})</span><b>rinde 50 %</b></div>` + (!E.bandos[T.id].vivo ? '' : x.tropas ? '<span class="tenue">El ejército contiene la resistencia.</span>' : `<div class="fila"><span class="h">resistencia</span><b>${Math.round(x.resist)} %</b></div>`);
        h += `<span class="tenue">${T.completo === d ? 'País completo' : 'Completar ' + T.nombre + ' da'}: ${J.ventaja(T.id).texto}.</span>`;
      }
      else h += `<div class="fila"><span class="tenue">${x.obra > 0 ? 'en obra, ' + Math.ceil(x.obra) + ' s' : x.tipo === 'lanzador' ? 'misiles' : 'interceptores'}</span><b>${x.obra > 0 ? '' : x.stock + '/' + x.cap}</b></div>`;
      if (propio && x.tipo === 'ciudad') {
        h += x.lan ? '' : boton('obra', 'Lanzador <kbd>L</kbd>', J.costo(E, yo, 'lanzador'), 'data-t="lanzador"', B.dinero < J.costo(E, yo, 'lanzador') || x.vida <= 0);
        h += x.bat ? '' : boton('obra', 'Batería <kbd>B</kbd>', J.costo(E, yo, 'bateria'), 'data-t="bateria"', B.dinero < J.costo(E, yo, 'bateria') || x.vida <= 0);
        if (!J.ocupada(x)) h += boton('recluta', 'Reclutar ejército <kbd>R</kbd>', J.costo(E, yo, 'tropa'), '', x.tropas >= C.tropa.max || x.vida < 30 || B.dinero < J.costo(E, yo, 'tropa'));
        if (x.tropas) h += boton('marcha', 'Mover todos <kbd>V</kbd>', x.tropas, 'data-n="99"') + (x.tropas > 1 ? boton('marcha', 'Mover uno', 1, 'data-n="1"') : '');
      } else if (propio && x.obra <= 0) {
        const costo = J.costo(E, yo, x.tipo === 'lanzador' ? 'misil' : 'interceptor');
        h += boton('uno', x.tipo === 'lanzador' ? 'Comprar misil' : 'Comprar interceptor', costo, '', x.stock >= x.cap || B.dinero < costo);
        h += boton('lleno', 'Llenar', (x.cap - x.stock) * costo, '', x.stock >= x.cap || B.dinero < costo);
        h += boton('muda', 'Trasladar a otra ciudad <kbd>V</kbd>', J.costo(E, yo, 'traslado'), '', B.dinero < J.costo(E, yo, 'traslado'));
        if (x.tipo === 'lanzador') h += '<span class="tenue">Con el lanzador elegido, toca un blanco enemigo para dispararle.</span>';
      } else if (!propio) {
        const a = J.disponibles(E, yo, x);
        h += `<div class="fila"><span class="tenue">a tu alcance</span><b>${a.misiles} misiles, ${a.lanzadores.length} lanz.</b></div>`;
        h += boton('fuego', 'Lanzar 1 <kbd>F</kbd>', '', 'data-n="1"', !a.listos) + boton('fuego', 'Salva de todos <kbd>G</kbd>', a.listos || '', 'data-n="99"', !a.listos);
        if (x.tipo === 'ciudad') {
          const def = J.defensaDe(x), o = asaltantes(x);
          h += `<div class="fila"><span class="tenue">defensa por tierra</span><b>${def.toFixed(1)}</b></div>`;
          if (o) h += boton('asalta', 'Asaltar con ' + o.tropas + ' desde ' + o.nombre + ' <kbd>A</kbd>', pronostico(o.tropas, def));
          else h += '<span class="tenue">No tienes ejércitos a menos de ' + C.tropa.alcance + ' km.</span>';
        }
        if (!a.lanzadores.length) {
          const bs = bases(x), sig = J.siguiente(E, yo);
          if (bs.length) h += `<span class="tenue">Fuera de alcance de tus lanzadores. Llegarías desde ${bs.slice(0, 3).map((c) => c.nombre).join(', ')}.</span>` + boton('ir', 'Ir a ' + bs[0].nombre, '', `data-id="${bs[0].id}"`);
          else if (sig) h += `<span class="tenue">Ninguna ciudad tuya llega con el misil ${J.nivelDe(E, yo).nombre}. El ${sig.nombre} alcanza ${sig.alcance} km.</span>` + boton('mejora', 'Misil ' + sig.nombre, J.costo(E, yo, 'nivel'), '', B.dinero < J.costo(E, yo, 'nivel'));
          else h += '<span class="tenue">Fuera de alcance. Toma una ciudad más cercana para acercar tus lanzadores.</span>';
        }
      }
    }
    if (orden) h = `<b>${orden.que === 'marcha' ? 'Mover ' + Math.min(orden.n, orden.c.tropas) + ' desde ' + orden.c.nombre : 'Trasladar ' + orden.x.nombre}</b><span class="tenue">${orden.que === 'marcha' ? 'Toca una ciudad marcada: si es tuya la refuerzas, si es ajena la asaltas.' : 'Toca una ciudad tuya marcada. Mientras viaja no dispara.'}</span>` + boton('cancela', 'Cancelar <kbd>Esc</kbd>');
    pon('sel', h);

    // arsenal
    let nl = 0, nb = 0, ml = 0, mb = 0, cl = 0, cb = 0;
    for (const y of E.inst) {
      if (J.dueno(y) !== yo || y.obra > 0) continue;
      if (y.tipo === 'lanzador') { nl++; ml += y.stock; cl += y.cap; } else if (y.tipo === 'bateria') { nb++; mb += y.stock; cb += y.cap; }
    }
    const N = J.nivelDe(E, yo), sig = J.siguiente(E, yo);
    const mias = J.ciudadesDe(E, yo), cm = J.costo(E, yo, 'misil'), ci = J.costo(E, yo, 'interceptor'), cn = J.costo(E, yo, 'nivel');
    pon('ars', `<div class="tipos">${TIPOS.map((k) => { const x = J.costo(E, yo, k); return `<button data-act="tipo" data-t="${k}" class="${B.tipo === k ? 'on' : ''}" title="${DETALLE[k]}">${C.tipos[k].nombre}${x ? ' +' + x : ''}</button>`; }).join('')}</div>
      <span class="tenue">${DETALLE[B.tipo]} <kbd>Q</kbd> cambia.</span>
      <div class="fila"><span class="tenue">misil ${N.nombre}</span><b>${N.alcance} km</b></div>
      ${sig ? boton('mejora', 'Mejorar a ' + sig.nombre + ' <kbd>U</kbd>', cn, `title="Alcance ${sig.alcance} km, más rápido. Cada misil pasa a costar ${sig.costo}."`, B.dinero < cn) : ''}
      ${Object.keys(C.ramas).map((k) => { const p = J.costo(E, yo, k), n = B.ramas[k]; return boton('rama', C.ramas[k].nombre + ' ' + '●'.repeat(n) + '○'.repeat(C.costoRama.length - n), p === Infinity ? 'máx' : p, `data-t="${k}" title="Cada nivel: ${C.ramas[k].efecto}"`, B.dinero < p); }).join('')}
      <div class="fila" style="margin-top:8px"><span>misiles</span><b>${ml}/${cl} en ${nl}</b></div>
      ${boton('todos', '+1 por lanzador <kbd>M</kbd>', cm, 'data-t="lanzador"', ml >= cl || B.dinero < cm)}
      ${boton('auto', 'Reponer solo', B.autoM ? 'sí' : 'no', 'data-t="autoM"')}
      <div class="fila" style="margin-top:8px"><span>interceptores</span><b>${mb}/${cb} en ${nb}</b></div>
      ${boton('todos', '+1 por batería <kbd>I</kbd>', ci, 'data-t="bateria"', mb >= cb || B.dinero < ci)}
      ${boton('auto', 'Reponer solo', B.autoI ? 'sí' : 'no', 'data-t="autoI"')}
      <div class="fila" style="margin-top:8px"><span>ejércitos</span><b>${mias.reduce((n, c) => n + c.tropas, 0)}</b></div>
      ${boton('auto', 'Guarnecer solo', B.autoG ? 'sí' : 'no', 'data-t="autoG" title="Recluta y envía un ejército a cada región ocupada que no tenga"')}`);

    // países
    const filas = Object.values(E.bandos).map((F) => ({ F, n: J.ciudadesDe(E, F.id).length })).sort((a, b) => b.n - a.n || a.F.nombre.localeCompare(b.F.nombre));
    // en mapas grandes: los doce mayores, tú y los hostiles
    const enemigo = (F) => F.vivo && (F.enemigo === yo || (F.rencor[yo] || 0) > 20), corta = filas.length > 30;
    const vis = corta ? filas.filter(({ F }, i) => F.vivo && (i < 12 || F.id === yo || enemigo(F))).slice(0, 24) : filas, vivos = filas.filter((x) => x.F.vivo).length;
    pon('lista', vis.map(({ F, n }) => {
      const hostil = F.id !== yo && F.vivo && (F.enemigo === yo || (F.rencor[yo] || 0) > 20);
      const nota = !F.vivo ? '' : F.id === yo ? 'tú' : hostil ? '<span class="h">hostil</span>' : '';
      return `<div class="pais ${F.vivo ? '' : 'fuera'}" data-pais="${F.id}"><i style="background:${color(F.id)}"></i><span>${F.nombre} ${nota}</span><span>${F.vivo ? n + (n === 1 ? ' ciudad' : ' ciudades') + ' · +' + J.ingresoDe(E, F.id).toFixed(0) : ''}</span></div>`;
    }).join('') + (corta ? `<span class="tenue">${vivos} países en pie.</span>` : ''));
    // países de los que tengo algo: cuántas regiones faltan para completarlos
    // primero los incompletos, que son los que piden atención
    pon('mios', E.terr.filter((T) => T.ciudades.some((c) => c.dueno === yo)).sort((a, b) => (a.completo === yo) - (b.completo === yo)).map((T) => {
      const n = T.ciudades.filter((c) => c.dueno === yo).length, ya = T.completo === yo;
      return `<div class="fila ${ya ? '' : 'tenue'}" title="${J.ventaja(T.id).texto}"><span>${ya ? '■' : '▨'} ${T.nombre}</span><span>${ya ? J.ventaja(T.id).texto : n + ' de ' + T.ciudades.length}</span></div>`;
    }).join(''));
    pon('parte', parte.map(([t, c]) => `<div class="${c}">${t}</div>`).join('') || '<div>Sin novedades.</div>');
  }

  // ───────────── acciones
  function intento(r) { if (r) aviso(r.charAt(0).toUpperCase() + r.slice(1)); return !r; }
  function disparar(obj, n) {
    if (!obj || J.dueno(obj) === yo) return;
    const tipo = E.bandos[yo].tipo, k = J.fuego(E, yo, obj, n, tipo);
    if (!k) { const a = J.disponibles(E, yo, obj); aviso(!a.lanzadores.length ? 'Fuera de alcance' : !a.misiles ? 'Sin misiles a tu alcance' : E.bandos[yo].dinero < J.costo(E, yo, tipo) ? 'Falta dinero para el misil ' + C.tipos[tipo].nombre : 'Recargando'); }
  }
  function todos(tipo) { let k = 0; for (const x of E.inst) if (x.tipo === tipo && J.dueno(x) === yo && x.obra <= 0 && x.stock < x.cap && J.comprar(E, yo, x) === '') k++; if (!k) aviso('Nada que reponer o falta dinero'); }
  function obra(tipo) { if (sel && sel.tipo === 'ciudad') intento(J.construir(E, yo, sel, tipo)); }

  function mover(n) {
    if (!sel || J.dueno(sel) !== yo) return;
    if (sel.tipo === 'ciudad') { if (sel.tropas) orden = { que: 'marcha', c: sel, n: n || 99 }; else aviso('No hay ejércitos en esa ciudad'); }
    else if (sel.obra > 0) aviso('Aún en obra'); else orden = { que: 'traslado', x: sel };
  }
  function cumplir(c) {
    const r = orden.que === 'marcha' ? J.marchar(E, yo, orden.c, c, orden.n) : J.trasladar(E, yo, orden.x, c);
    if (intento(r)) { if (orden.que === 'traslado') sel = null; orden = null; }
  }
  function asaltar() { if (!sel || sel.tipo !== 'ciudad' || J.dueno(sel) === yo) return; const o = asaltantes(sel); if (o) intento(J.marchar(E, yo, o, sel, o.tropas)); else aviso('Sin ejércitos cerca'); }
  function reclutar() { if (sel && sel.tipo === 'ciudad') intento(J.reclutar(E, yo, sel)); }

  function accion(b) {
    const a = b.dataset.act;
    if (a === 'otra') { location.reload(); return; }
    if (a === 'sigue') { E.meta = 1; E.fin = null; $('fin').hidden = true; panel(); return; }
    if (a === 'mudo') { mudo = !mudo; panel(); return; }
    if (a === 'vel') { vel = +b.dataset.v; panel(); return; }
    if (!E || !yo || E.fin) return;
    if (a === 'obra') obra(b.dataset.t);
    else if (a === 'recluta') reclutar();
    else if (a === 'marcha' || a === 'muda') mover(+b.dataset.n);
    else if (a === 'asalta') asaltar();
    else if (a === 'cancela') orden = null;
    else if (a === 'tipo') E.bandos[yo].tipo = b.dataset.t;
    else if (a === 'rama') intento(J.mejorarRama(E, yo, b.dataset.t));
    else if (a === 'uno') intento(J.comprar(E, yo, sel));
    else if (a === 'lleno') { while (sel.stock < sel.cap && J.comprar(E, yo, sel) === '');  }
    else if (a === 'fuego') disparar(sel, +b.dataset.n);
    else if (a === 'todos') todos(b.dataset.t);
    else if (a === 'mejora') intento(J.mejorar(E, yo));
    else if (a === 'ir') { const c = E.inst.find((y) => y.id === +b.dataset.id); if (c) { sel = c; const p = proy(c.lon, c.lat); cam.x = p[0]; cam.y = p[1]; } }
    else if (a === 'auto') E.bandos[yo][b.dataset.t] = !E.bandos[yo][b.dataset.t];
    panel();
  }

  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-act]');
    if (b) { e.preventDefault(); accion(b); return; }
    const p = e.target.closest('.pais');
    if (p && E) { const u = J.ciudadesDe(E, p.dataset.pais)[0] || E.terr.find((t) => t.id === p.dataset.pais).ciudades[0]; const c = pant(u.lon, u.lat); cam.x += (c[0] - W / 2) / cam.k; cam.y += (c[1] - H / 2) / cam.k; }
  });
  $('titulo').addEventListener('click', () => location.reload());

  // ───────────── mapa: arrastre, zoom, pellizco y clics
  const dedos = new Map(); let arrastre = null, pellizco = 0;
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function zoom(f, sx, sy) {
    const k = Math.max(k0 * 0.7, Math.min(kr * 12, cam.k * f));
    const wx = (sx - W / 2) / cam.k + cam.x, wy = (sy - H / 2) / cam.k + cam.y;
    cam.k = k; cam.x = wx - (sx - W / 2) / k; cam.y = wy - (sy - H / 2) / k;
  }
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    const p = local(e); dedos.set(e.pointerId, p);
    if (dedos.size === 1) arrastre = { x: p[0], y: p[1], cx: cam.x, cy: cam.y, movido: false, boton: e.button };
    else { arrastre = null; const [a, b] = [...dedos.values()]; pellizco = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (!dedos.has(e.pointerId)) { sobre = elegir(p[0], p[1]); cv.style.cursor = sobre ? 'pointer' : 'crosshair'; return; }
    dedos.set(e.pointerId, p);
    if (dedos.size === 2) {
      const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pellizco > 0) zoom(d / pellizco, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pellizco = d;
    } else if (arrastre) {
      const dx = p[0] - arrastre.x, dy = p[1] - arrastre.y;
      if (!arrastre.movido && Math.hypot(dx, dy) > 5) arrastre.movido = true;
      if (arrastre.movido) { cam.x = arrastre.cx - dx / cam.k; cam.y = arrastre.cy - dy / cam.k; }
    }
  });
  const soltar = (e) => {
    const p = dedos.get(e.pointerId); dedos.delete(e.pointerId);
    if (arrastre && !arrastre.movido && p && e.type === 'pointerup') clic(p[0], p[1], arrastre.boton === 2);
    if (dedos.size === 0) arrastre = null;
    pellizco = 0;
  };
  cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
  cv.addEventListener('pointerleave', () => { sobre = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p[0], p[1]); }, { passive: false });

  function clic(sx, sy, derecho) {
    if (!E || !yo || E.fin) return;
    const x = elegir(sx, sy);
    if (orden) {
      const c = x && (x.ciudad || x);
      if (derecho || !c) orden = null; else cumplir(c);
      panel(); return;
    }
    if (derecho) { if (x && J.dueno(x) !== yo) { disparar(x, 1); sel = x; } panel(); return; }
    if (x && J.dueno(x) !== yo && sel && sel.tipo === 'lanzador' && J.dueno(sel) === yo) { intento(J.lanzar(E, yo, sel, x, E.bandos[yo].tipo)); panel(); return; }
    sel = x; panel();
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.key.toLowerCase();
    if (t === ' ') { e.preventDefault(); vel = vel ? 0 : 1; }
    else if (t === '1') vel = 1; else if (t === '2') vel = 2; else if (t === '3') vel = 4;
    else if (!E || !yo || E.fin) return;
    else if (t === 'escape') { if (orden) orden = null; else sel = null; }
    else if (t === 'q') { const B = E.bandos[yo]; B.tipo = TIPOS[(TIPOS.indexOf(B.tipo) + 1) % TIPOS.length]; }
    else if (t === 'r') reclutar();
    else if (t === 'v') mover();
    else if (t === 'a') asaltar();
    else if (t === 'f') disparar(sel, 1);
    else if (t === 'g') disparar(sel, 99);
    else if (t === 'm') todos('lanzador');
    else if (t === 'i') todos('bateria');
    else if (t === 'l') obra('lanzador');
    else if (t === 'b') obra('bateria');
    else if (t === 'u') intento(J.mejorar(E, yo));
    else return;
    panel();
  });

  // ───────────── inicio, bucle y fin
  function menu() {
    const etiqueta = (v) => (v >= 20 ? 'cómodo' : v >= 11 ? 'medio' : v >= 6 ? 'difícil' : 'heroico');
    let zona = 'América';
    const lista = () => {
      if (!E || E.mapa !== mapaId) { E = J.crear(DATOS, { semilla }); E.mapa = mapaId; }      // partida de fondo, detenida, para mostrar el mapa
      const grande = DATOS.paises.length > 30, zonas = [...new Set(DATOS.paises.map((p) => p.zona))].filter(Boolean).sort();
      if (!zonas.includes(zona)) zona = '';
      $('filtro').hidden = !grande; $('zonas').innerHTML = zonas.map((z) => `<button data-z="${z}" class="${z === zona ? 'on' : ''}">${z}</button>`).join('');
      const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), busca = llano($('busca').value.trim());
      $('paises').innerHTML = DATOS.paises.filter((p) => !grande || busca ? !grande || llano(p.nombre).includes(busca) : !zona || p.zona === zona).map((p) => {
      const ing = p.ciudades.reduce((s, c) => s + C.ciudad.ingreso[c[3]], 0);
      return `<button data-pais="${p.id}"><b style="color:${COLOR[p.id]}">${p.nombre}</b><span>${p.ciudades.length} ${p.ciudades.length === 1 ? 'ciudad' : 'ciudades'} · +${ing}/s</span><span>${etiqueta(ing)}</span><span>${J.ventaja(p.id).texto}</span></button>`;
      }).join('');
    };
    $('mapas').insertAdjacentHTML('beforeend', Object.keys(MAPAS).map((k) => `<button data-m="${k}">${MAPAS[k].nombre} · ${MAPAS[k].paises.length} países</button>`).join(''));
    const elegido = () => { for (const b of document.querySelectorAll('#mapas button')) b.classList.toggle('on', b.dataset.m === mapaId); };
    $('mapas').addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (!b) return; cargar(b.dataset.m); ajustar(); lista(); elegido(); try { localStorage.setItem('irondome.mapa', mapaId); } catch (x) { /* da igual */ } });
    $('zonas').addEventListener('click', (e) => { const b = e.target.closest('button[data-z]'); if (!b) return; zona = b.dataset.z === zona ? '' : b.dataset.z; $('busca').value = ''; lista(); });
    $('busca').addEventListener('input', lista);
    lista(); elegido();
    const pintar = () => { for (const b of document.querySelectorAll('#dif button')) b.classList.toggle('on', b.dataset.d === dif); };
    $('dif').addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; dif = b.dataset.d; try { localStorage.setItem('irondome.dificultad', dif); } catch (x) { /* da igual */ } pintar(); });
    pintar();
    $('paises').addEventListener('click', (e) => { const b = e.target.closest('button[data-pais]'); if (b) empezar(b.dataset.pais); });
  }
  function empezar(id) {
    yo = id; sel = null; orden = null; fx.length = 0; parte.length = 0;
    E = J.crear(DATOS, { semilla, jugador: id, dificultad: dif });
    $('inicio').hidden = true;
    const cap = E.terr.find((T) => T.id === id).ciudades[0], p = proy(cap.lon, cap.lat);
    cam.k = kr * 1.9; cam.x = p[0]; cam.y = p[1];
    anotar('Empiezas con lanzador, batería y ' + cap.tropas + (cap.tropas === 1 ? ' ejército' : ' ejércitos') + ' en ' + cap.nombre + '.', 'b');
    son('alerta', 0.5);
    panel();
  }
  function fin() {
    const B = E.bandos[yo], s = B.stats;
    $('finT').textContent = E.fin === 'victoria' ? (E.meta < 1 ? 'Dominas el mundo' : 'Todo el mapa es tuyo') : 'Te quedaste sin ciudades';
    $('finP').innerHTML = `Puntos <b>${dinero(B.puntos)}</b> en ${Math.floor(E.t / 60)} min ${Math.floor(E.t % 60)} s.<br>Misiles lanzados ${s.lanzados}, con efecto ${s.impactos}. Intercepciones ${s.intercepciones}. Ciudades tomadas ${s.conquistas}.<br><span class="tenue">Dificultad ${{ facil: 'tranquila', normal: 'normal', dificil: 'dura' }[dif]} · ${DATOS.nombre} · semilla ${semilla}</span>`;
    $('sigue').hidden = !(E.fin === 'victoria' && E.meta < 1);
    $('fin').hidden = false;
  }

  let antes = 0, acum = 0, tPanel = 0, cuadros = 0, tFps = 0, fps = 0;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);      // al principio: un fallo en un cuadro no detiene el juego
    const real = Math.min(0.1, (ahora - antes) / 1000 || 0); antes = ahora;
    if (E && yo && !E.fin) {
      acum += real * vel;
      let n = 0;
      while (acum >= PASO && n < 12) { J.paso(E, PASO); acum -= PASO; n++; eventos(); if (E.fin) { fin(); break; } }
      if (n === 12) acum = 0;
    }
    dibujar(real);
    tPanel += real; if (tPanel > 0.25) { tPanel = 0; panel(); }
    cuadros++; tFps += real;
    if (tFps >= 1) { fps = cuadros / tFps; cuadros = 0; tFps = 0; if (E) $('rend').textContent = `${fps.toFixed(0)} c/s · ${E.misiles.length} misiles · ${E.inst.length} instalaciones`; }
  }

  window.addEventListener('resize', ajustar);
  cargar(mapaId); ajustar(); menu();
  requestAnimationFrame(cuadro);
  window.__irondome = { get E() { return E; }, cam, empezar, proy, get fps() { return fps; } };   // para pruebas y para curiosear desde la consola
})();
