// Junta src/ en un solo index.html sin dependencias. Uso: node herramientas/armar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const raiz = new URL('..', import.meta.url);
const leer = (f) => readFileSync(new URL('src/' + f, raiz), 'utf8');
let html = leer('plantilla.html');
for (const [marca, archivo] of [['CSS', 'estilo.css'], ['DATOS', 'datos.js'], ['LOGICA', 'logica.js'], ['INTERFAZ', 'interfaz.js']]) {
  const cuerpo = leer(archivo).trimEnd();
  if (cuerpo.includes('</script')) throw new Error(archivo + ' contiene </script');
  html = html.replace('/*__' + marca + '__*/', () => cuerpo);
}
writeFileSync(new URL('index.html', raiz), html);
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
