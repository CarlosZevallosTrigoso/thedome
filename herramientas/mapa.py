#!/usr/bin/env python3
"""Genera src/datos.js a partir de Natural Earth 1:50m (dominio público).

Uso: python3 -I herramientas/mapa.py PAISES.geojson CIUDADES.geojson CIUDADES_COMPLETO.geojson > src/datos.js
Fuentes: ne_50m_admin_0_countries, ne_10m_populated_places_simple y ne_10m_populated_places
(https://github.com/nvkelso/natural-earth-vector, carpeta geojson/).
"""
import json, math, sys

# código: (nombre, ciudades que tendrá)
SUR = {
    'ARG': ('Argentina', 8), 'BOL': ('Bolivia', 5), 'BRA': ('Brasil', 12),
    'CHL': ('Chile', 6), 'COL': ('Colombia', 6), 'ECU': ('Ecuador', 4),
    'GUY': ('Guyana', 3), 'PRY': ('Paraguay', 4), 'PER': ('Perú', 7),
    'SUR': ('Surinam', 3), 'URY': ('Uruguay', 3), 'VEN': ('Venezuela', 6),
}
NORTE = {
    'CAN': ('Canadá', 9), 'USA': ('Estados Unidos', 13), 'MEX': ('México', 9),
    'GTM': ('Guatemala', 3), 'BLZ': ('Belice', 2), 'HND': ('Honduras', 3), 'SLV': ('El Salvador', 2),
    'NIC': ('Nicaragua', 3), 'CRI': ('Costa Rica', 3), 'PAN': ('Panamá', 3),
    'CUB': ('Cuba', 5), 'HTI': ('Haití', 2), 'DOM': ('Rep. Dominicana', 3), 'JAM': ('Jamaica', 2),
}
# Cada mapa: lo que se dibuja (vista: lon0, lat0, lon1, lat1), el encuadre inicial, el paralelo de referencia de la
# proyección, la tolerancia de simplificación en grados, el área mínima de las islas (grados²) y el nivel máximo de misil.
MAPAS = {
    'sur': dict(nombre='Sudamérica', vista=(-93.0, -58.0, -30.0, 15.0), marco=(-82, -56, -34, 13.5), ref=15,
                centro=(-58, -21.5), tol=0.06, area=0.05, niveles=2, paises=SUR),
    'america': dict(nombre='América', vista=(-179.0, -58.0, -30.0, 78.0), marco=(-160, -56, -34, 70), ref=25,
                    centro=(-90, 10), tol=0.09, area=0.25, niveles=3, paises={**NORTE, **SUR}),
    # Mundo: sin lista a mano. Entran los países de 1 millón de habitantes o más, y los de CHICOS_MUNDO.
    'mundo': dict(nombre='Mundo', vista=(-181.0, -58.0, 181.0, 84.0), marco=(-170, -56, 188, 76), ref=30,
                  centro=(10, 20), tol=0.16, area=0.6, niveles=3, paises=None, meta=0.5, lider=0.12),
}
CHICOS_MUNDO = {'ISL', 'FJI', 'BTN', 'BLZ', 'GUY', 'SUR', 'MNE', 'LUX'}
# Dependencias: se dibujan como tierra neutral. Las fronteras son las de Natural Earth (control de hecho).
FUERA = {'HKG', 'PRI', 'MAC'}
PAISES_ES = {
    'TWN': 'Taiwán', 'COD': 'R. D. del Congo', 'COG': 'Congo', 'CAF': 'Rep. Centroafricana', 'DOM': 'Rep. Dominicana',
    'CZE': 'Chequia', 'ARE': 'Emiratos Árabes', 'BIH': 'Bosnia', 'PNG': 'Papúa N. Guinea', 'SWZ': 'Esuatini',
    'MKD': 'Macedonia del Norte', 'SAU': 'Arabia Saudita', 'GNQ': 'Guinea Ecuatorial', 'BLR': 'Bielorrusia',
}
NOMBRES = {
    'Bogota': 'Bogotá', 'Sao Paulo': 'São Paulo', 'Brasilia': 'Brasília', 'Asuncion': 'Asunción',
    'Medellin': 'Medellín', 'Belem': 'Belém', 'Cordoba': 'Córdoba', 'Tucuman': 'Tucumán',
    'San Miguel de Tucuman': 'Tucumán', 'Concepcion': 'Concepción', 'Valparaiso': 'Valparaíso',
    'Maracaibo': 'Maracaibo', 'Ciudad Guayana': 'Ciudad Guayana', 'Goiania': 'Goiânia',
    'Sao Luis': 'São Luís', 'Cucuta': 'Cúcuta', 'Ciudad del Este': 'Ciudad del Este',
    'Neuquen': 'Neuquén', 'Rio Gallegos': 'Río Gallegos', 'San Cristobal': 'San Cristóbal',
    'Potosi': 'Potosí', 'Santa Cruz': 'Santa Cruz', 'Paysandu': 'Paysandú',
    'Encarnacion': 'Encarnación', 'Macapa': 'Macapá', 'Cuiaba': 'Cuiabá', 'Maceio': 'Maceió',
    'Florianopolis': 'Florianópolis', 'Vitoria': 'Vitória', 'Popayan': 'Popayán',
    'Ibague': 'Ibagué', 'Maturin': 'Maturín', 'Merida': 'Mérida', 'Ciudad Bolivar': 'Ciudad Bolívar',
    'Copiapo': 'Copiapó', 'Bahia Blanca': 'Bahía Blanca', 'Santa Fe': 'Santa Fe',
    'Mexico City': 'Ciudad de México', 'Washington,  D.C.': 'Washington', 'New York': 'Nueva York', 'Havana': 'La Habana',
    'Guatemala City': 'Ciudad de Guatemala', 'Panama City': 'Ciudad de Panamá', 'Port-au-Prince': 'Puerto Príncipe',
    'Philadelphia': 'Filadelfia', 'New Orleans': 'Nueva Orleans', 'San Jose': 'San José',
    'Québec': 'Quebec', 'Higuey': 'Higüey', 'Cancun': 'Cancún', 'Merida ': 'Mérida', 'Camaguey': 'Camagüey', 'Cap-Haïtien': 'Cabo Haitiano',
    'Limon': 'Limón', 'Quetzaltenango': 'Quetzaltenango', 'David': 'David', 'Leon': 'León', 'Colon': 'Colón',
    'Culiacan': 'Culiacán', 'Torreon': 'Torreón', 'Belize City': 'Ciudad de Belice', 'Santiago de los Caballeros': 'Santiago',
    'Chiclayo': 'Chiclayo', 'Tarija': 'Tarija', 'Machala': 'Machala',
}

def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2-la1)/2)**2 + math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2
    return 12742 * math.asin(math.sqrt(h))

def dp(pts, tol):
    """Douglas-Peucker iterativo sobre una línea abierta."""
    n = len(pts)
    if n < 3: return pts[:]
    keep = [False]*n; keep[0] = keep[-1] = True
    pila = [(0, n-1)]
    while pila:
        i, j = pila.pop()
        ax, ay = pts[i]; bx, by = pts[j]
        dx, dy = bx-ax, by-ay; L = dx*dx+dy*dy
        dmax, k = 0, -1
        for m in range(i+1, j):
            px, py = pts[m]
            if L == 0: d = (px-ax)**2 + (py-ay)**2
            else:
                t = max(0, min(1, ((px-ax)*dx+(py-ay)*dy)/L))
                d = (px-ax-t*dx)**2 + (py-ay-t*dy)**2
            if d > dmax: dmax, k = d, m
        if dmax > tol*tol:
            keep[k] = True; pila.append((i, k)); pila.append((k, j))
    return [p for p, s in zip(pts, keep) if s]

def area(r):
    return abs(sum(r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1] for i in range(len(r)-1)))/2

def anillo(r, vista, tol, area_min):
    """Simplifica un anillo cerrado; None si es muy chico o cae fuera de la vista."""
    xs = [p[0] for p in r]; ys = [p[1] for p in r]
    if max(xs) < vista[0] or min(xs) > vista[2] or max(ys) < vista[1] or min(ys) > vista[3]: return None
    if area(r) < area_min: return None
    # partir en el punto más lejano del inicio para que el cierre no se degrade
    far = max(range(len(r)), key=lambda i: (r[i][0]-r[0][0])**2 + (r[i][1]-r[0][1])**2)
    s = dp(r[:far+1], tol)[:-1] + dp(r[far:], tol)
    if len(s) < 4: return None
    plano = []
    for x, y in s: plano += [round(x, 2), round(y, 2)]
    return plano

FIJAS = {'USA': ['New York']}          # ciudades que van siempre, aunque la dispersión prefiera otra
ZONAS = {'North America': 'América', 'South America': 'América', 'Europe': 'Europa', 'Asia': 'Asia', 'Oceania': 'Oceanía', 'Africa': 'África'}
CHICOS = {'SLV', 'BLZ', 'JAM', 'HTI', 'DOM', 'CRI', 'PAN', 'CUB'}   # su contorno no se descarta aunque sea pequeño

def elegir_paises(paises, lugares):
    con = {f['properties']['adm0_a3'] for f in lugares['features']}
    sal = {}
    for f in paises['features']:
        q = f['properties']; c, pop = q['ADM0_A3'], q['POP_EST']
        if c in FUERA or c not in con or (pop < 1e6 and c not in CHICOS_MUNDO): continue
        polis = [f['geometry']['coordinates']] if f['geometry']['type'] == 'Polygon' else f['geometry']['coordinates']
        km2 = sum(area(a[0]) * 12364 * abs(math.cos(math.radians(a[0][0][1]))) for a in polis)
        # más ciudades cuanto más gente y más territorio, pero con rendimiento decreciente
        n = 1.5 + 1.6 * math.log10(max(pop, 1e6) / 1e6) + 0.9 * math.log10(max(km2, 1e5) / 1e5)
        sal[c] = (PAISES_ES.get(c, q['NAME_ES']), max(2, min(9, round(n))))
    return dict(sorted(sal.items(), key=lambda x: x[1][0]))

def generar(M, paises, lugares):
    mundo = M['paises'] is None
    JUGABLES = M['paises'] or elegir_paises(paises, lugares)
    region = {f['properties']['ADM0_A3']: f['properties']['CONTINENT'] for f in paises['features']}
    tierra, jug = [], {}
    for f in paises['features']:
        cod = f['properties'].get('ADM0_A3')
        g = f['geometry']
        polis = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        mayor = max(polis, key=lambda q: area(q[0]))
        def corte(q):      # (tolerancia, área mínima): en el mundo, el territorio principal de un país siempre se dibuja
            if mundo and cod in JUGABLES and q is mayor: return min(M['tol'], 0.08 * math.sqrt(area(q[0]))), 0
            return M['tol'], 0.02 if not mundo and cod in CHICOS else M['area']
        anillos = [a for a in (anillo(p[0], M['vista'], *corte(p)) for p in polis) if a]   # solo el contorno exterior
        if mundo and cod == 'RUS':      # la punta de Chukotka cruza el antimeridiano: se dibuja a continuación, pasado el 180
            anillos = [[v + 360 if i % 2 == 0 and max(a[::2]) < 0 else v for i, v in enumerate(a)] for a in anillos]   # solo el contorno exterior
        if not anillos: continue
        if cod in JUGABLES: jug[cod] = anillos
        else: tierra += anillos
    por_pais = {}
    for f in lugares['features']:
        p = f['properties']
        if p.get('adm0_a3') in JUGABLES and (p['adm0_a3'] != 'ECU' or p['longitude'] > -85) and (p['adm0_a3'] != 'FRA' or -6 < p['longitude'] < 10 and p['latitude'] > 40):   # sin Galápagos 
            por_pais.setdefault(p['adm0_a3'], []).append(p)
    salida = []
    for cod, (nombre, n) in JUGABLES.items():
        cs = por_pais[cod]
        cap = [c for c in cs if c.get('featurecla') == 'Admin-0 capital']
        cap = max(cap, key=lambda c: c['pop_max']) if cap else max(cs, key=lambda c: c['pop_max'])
        eleg = [cap] + [c for c in cs if c['name'] in FIJAS.get(cod, ())]
        while len(eleg) < n:
            # equilibrio entre tamaño y dispersión: población^0.35 por distancia a las ya elegidas
            def nota(c):
                d = min(km((c['longitude'], c['latitude']), (e['longitude'], e['latitude'])) for e in eleg)
                return 0 if d < 90 or mundo and (c.get('es') or c['name']) in {e.get('es') or e['name'] for e in eleg} else max(c['pop_max'], 1000)**(0.5 if mundo else 0.35) * min(d, 1500)
            mejor = max((c for c in cs if c not in eleg), key=nota, default=None)
            if mejor is None or nota(mejor) == 0: break
            eleg.append(mejor)
        ciudades = []
        for c in eleg:
            pop = c['pop_max']
            nivel = 3 if pop >= 4e6 or c['name'] == 'New Delhi' else 2 if pop >= 1e6 else 1
            ciudades.append([c.get('es') or NOMBRES.get(c['name'], c['name']), round(c['longitude'], 2), round(c['latitude'], 2), nivel])
        salida.append({'id': cod, 'nombre': nombre, 'anillos': jug[cod], 'ciudades': ciudades})
        if mundo: salida[-1]['zona'] = ZONAS.get(region[cod], 'África')
        print(cod, [(c[0], c[3]) for c in ciudades], file=sys.stderr)
    # alcance: distancia mínima entre ciudades de cada par de países
    for a in salida:
        if mundo:
            d = min(km(x[1:3], y[1:3]) for b in salida if b is not a for x in a['ciudades'] for y in b['ciudades'])
            if d > 1100: a['nivel'] = 2; print('  aislado', a['nombre'], round(d), file=sys.stderr)   # empieza con misil continental
            continue
        cerca = []
        for b in salida:
            if a is b: continue
            d = min(km(x[1:3], y[1:3]) for x in a['ciudades'] for y in b['ciudades'])
            if d < 1300: cerca.append(f"{b['id']} {d:.0f}")
        print('  ', a['id'], 'vecinos:', ', '.join(cerca), file=sys.stderr)
    return {'nombre': M['nombre'], 'marco': M['marco'], 'ref': M['ref'], 'centro': M['centro'], 'niveles': M['niveles'],
            **{k: M[k] for k in ('meta', 'lider') if k in M}, 'paises': salida, 'tierra': tierra}

def main():
    paises = json.load(open(sys.argv[1], encoding='utf-8'))
    lugares = json.load(open(sys.argv[2], encoding='utf-8'))
    if len(sys.argv) > 3:      # nombres en español, de la versión completa de las ciudades
        es = {(q['ADM0_A3'], q['NAME']): q.get('NAME_ES') for q in (f['properties'] for f in json.load(open(sys.argv[3], encoding='utf-8'))['features'])}
        lugares_es = {'features': []}
        for f in lugares['features']:
            q = dict(f['properties']); q['es'] = es.get((q['adm0_a3'], q['name'])); q['adm0_a3'] = {'SSD': 'SDS'}.get(q['adm0_a3'], q['adm0_a3'])
            lugares_es['features'].append({'properties': q})
    else: lugares_es = lugares
    datos = {k: generar(M, paises, lugares if M['paises'] else lugares_es) for k, M in MAPAS.items()}
    print('// Generado por herramientas/mapa.py desde Natural Earth 1:50m (dominio público). No editar a mano.')
    print('const MAPAS = ' + json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';')
    print("if (typeof module !== 'undefined') module.exports = MAPAS;")

main()
