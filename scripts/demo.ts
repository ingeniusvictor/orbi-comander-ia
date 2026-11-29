/**
 * Inicia ORBI con la base de demostración (data/demo), sin tocar la base del piloto.
 * Preparar antes con: npm run demo:preparar
 */
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(process.cwd(), 'data', 'demo');
if (!fs.existsSync(path.join(DIR, 'orbi.sqlite'))) {
  console.error('No existe la base de demo. Créala con: npm run demo:preparar');
  process.exit(1);
}
process.env.ORBI_DATA_DIR = DIR;
// Nunca cargar las OTs de ejemplo antiguas en la demo
process.env.ORBI_SEED_DEMO = 'false';

await import('../server');
