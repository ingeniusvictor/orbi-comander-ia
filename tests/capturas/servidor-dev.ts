/**
 * Servidor de desarrollo (con recarga de Vite) sobre una base temporal con datos demo y los usuarios
 * de prueba. Permite que varias personas o agentes tomen capturas a la vez en puertos distintos,
 * sin compilar la versión de producción:  CAPTURAS_PORT=3211 npm run capturas:dev
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'development';
process.env.PORT = process.env.CAPTURAS_PORT || '3210';
process.env.ORBI_SEED_DEMO = 'true';
process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-capturas-'));

const { openDb } = await import('../../server/db');
const { createUser } = await import('../../server/auth');
const { E2E_USERS } = await import('../e2e/users');

const db = openDb();
for (const u of Object.values(E2E_USERS)) createUser(db, u);
db.exec('UPDATE users SET must_change_password = 0');
db.close();

const tmp = process.env.ORBI_DATA_DIR!;
for (const signal of ['exit', 'SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* en uso: el sistema lo limpia luego */ }
    if (signal !== 'exit') process.exit(0);
  });
}

await import('../../server');
