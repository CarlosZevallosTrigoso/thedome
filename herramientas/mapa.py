#!/usr/bin/env python3
"""Genera src/datos.js a partir de Natural Earth 1:50m (dominio público).

Uso: python3 -I herramientas/mapa.py PAISES.geojson CIUDADES.geojson > src/datos.js
Fuentes: ne_50m_admin_0_countries y ne_10m_populated_places_simple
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
CHICOS = {'SLV', 'BLZ', 'JAM', 'HTI', 'DOM', 'CRI', 'PAN', 'CUB'}   # su contorno no se descarta aunque sea pequeño

def generar(M, paises, lugares):
    JUGABLES = M['paises']
    tierra, jug = [], {}
    for f in paises['features']:
        cod = f['properties'].get('ADM0_A3')
        g = f['geometry']
        polis = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        anillos = [a for a in (anillo(p[0], M['vista'], M['tol'], 0.02 if cod in CHICOS else M['area']) for p in polis) if a]   # solo el contorno exterior
        if not anillos: continue
        if cod in JUGABLES: jug[cod] = anillos
        else: tierra += anillos
    por_pais = {}
    for f in lugares['features']:
        p = f['properties']
        if p.get('adm0_a3') in JUGABLES and (p['adm0_a3'] != 'ECU' or p['longitude'] > -85):   # sin Galápagos 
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
                return 0 if d < 90 else max(c['pop_max'], 1000)**0.35 * min(d, 1500)
            mejor = max((c for c in cs if c not in eleg), key=nota, default=None)
            if mejor is None or nota(mejor) == 0: break
            eleg.append(mejor)
        ciudades = []
        for c in eleg:
            pop = c['pop_max']
            nivel = 3 if pop >= 4e6 else 2 if pop >= 1e6 else 1
            ciudades.append([NOMBRES.get(c['name'], c['name']), round(c['longitude'], 2), round(c['latitude'], 2), nivel])
        salida.append({'id': cod, 'nombre': nombre, 'anillos': jug[cod], 'ciudades': ciudades})
        print(cod, [(c[0], c[3]) for c in ciudades], file=sys.stderr)
    # alcance: distancia mínima entre ciudades de cada par de países
    for a in salida:
        cerca = []
        for b in salida:
            if a is b: continue
            d = min(km(x[1:3], y[1:3]) for x in a['ciudades'] for y in b['ciudades'])
            if d < 1300: cerca.append(f"{b['id']} {d:.0f}")
        print('  ', a['id'], 'vecinos:', ', '.join(cerca), file=sys.stderr)
    return {'nombre': M['nombre'], 'marco': M['marco'], 'ref': M['ref'], 'centro': M['centro'], 'niveles': M['niveles'],
            'paises': salida, 'tierra': tierra}

def main():
    paises = json.load(open(sys.argv[1], encoding='utf-8'))
    lugares = json.load(open(sys.argv[2], encoding='utf-8'))
    datos = {k: generar(M, paises, lugares) for k, M in MAPAS.items()}
    print('// Generado por herramientas/mapa.py desde Natural Earth 1:50m (dominio público). No editar a mano.')
    print('const MAPAS = ' + json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';')
    print("if (typeof module !== 'undefined') module.exports = MAPAS;")

main()
