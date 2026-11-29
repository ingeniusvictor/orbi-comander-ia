/**
 * Inicia ORBI con la base de demostración (data/demo), sin tocar la base del piloto.
 * Preparar antes con: npm run demo:preparar
 *
 * --compilado (npm run demo:red): usa la versión compilada (dist/, más rápida en teléfonos) y permite
 * la cookie de sesión por http, porque en la red de la oficina no hay HTTPS. Solo para la demo:
 * en producción ORBI va con HTTPS y cookie segura.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const DIR = path.resolve(process.cwd(), 'data', 'demo');
if (!fs.existsSync(path.join(DIR, 'orbi.sqlite'))) {
  console.error('No existe la base de demo. Créala con: npm run demo:preparar');
  process.exit(1);
}
process.env.ORBI_DATA_DIR = DIR;
// Nunca cargar las OTs de ejemplo antiguas en la demo
process.env.ORBI_SEED_DEMO = 'false';

const compilado = process.argv.includes('--compilado');
const puerto = Number(process.env.PORT) || 3000;

// Direcciones para abrir ORBI desde otros equipos de la misma red
const direcciones = Object.values(os.networkInterfaces()).flat()
  .filter((i): i is os.NetworkInterfaceInfo => Boolean(i && i.family === 'IPv4' && !i.internal))
  .map(i => `http://${i.address}:${puerto}`);
console.log('');
console.log('ORBI demo — abre desde los otros equipos (misma red Wi-Fi):');
for (const d of direcciones) console.log(`   ${d}`);
if (!direcciones.length) console.log('   (no se encontró una red; revisa la conexión Wi-Fi)');
console.log('');

if (compilado) {
  if (!fs.existsSync(path.resolve('dist', 'server.cjs'))) {
    console.error('Falta la versión compilada. Ejecuta: npm run build');
    process.exit(1);
  }
  process.env.NODE_ENV = 'production';
  process.env.COOKIE_SECURE = 'false';
  createRequire(import.meta.url)(path.resolve('dist', 'server.cjs'));
} else {
  await import('../server');
}
