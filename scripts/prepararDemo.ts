/**
 * Base de demostración para jefatura (flujo real 17G), separada de la base del piloto.
 *
 *   npm run demo:preparar              crea data/demo si no existe
 *   npm run demo:preparar -- --reiniciar  la borra y la vuelve a crear (antes de cada ensayo)
 *   npm run demo                       inicia ORBI con esa base (http://localhost:3000)
 *
 * Contenido: catastro de plantas, activos y planes de Cantillana, inventario de repuestos,
 * catálogo de códigos y un usuario por rol. Sin OTs antiguas: todo lo que se vea en la demo
 * se crea durante la demo. Las contraseñas quedan en data/demo/USUARIOS_DEMO.txt (fuera de git).
 */
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(process.cwd(), 'data', 'demo');
process.env.ORBI_DATA_DIR = DIR;

const reiniciar = process.argv.includes('--reiniciar');
if (fs.existsSync(path.join(DIR, 'orbi.sqlite'))) {
  if (!reiniciar) {
    console.log(`Ya existe una base de demo en ${DIR}.\nPara empezar de cero: npm run demo:preparar -- --reiniciar (detén antes "npm run demo").`);
    process.exit(0);
  }
  fs.rmSync(DIR, { recursive: true, force: true });
}

const { openDb, inTransaction } = await import('../server/db');
const { createUser, generatePassword } = await import('../server/auth');
const repo = await import('../server/repo');
const { STORAGE_KEYS } = await import('../src/data/storage');
const { CMMS_KEYS } = await import('../server/collections');

const PLANTA_DEMO = 'ORBI-PV-058'; // Cantillana

const USUARIOS_DEMO = [
  { username: 'demo.jefe', role: 'JEFE_OM', displayName: 'Jefe de Terreno Demo', papel: 'Ve todos los flujos; aprueba solo gasto extra' },
  { username: 'demo.supervisor', role: 'SUPERVISOR_TERRENO', displayName: 'Supervisor Demo', papel: 'Crea y asigna OTs; revisa y completa' },
  { username: 'demo.tecnico', role: 'TECNICO_OM', displayName: 'Técnico Demo', papel: 'Ejecuta en el teléfono' },
  { username: 'demo.ingeniero', role: 'INGENIERO_OM', displayName: 'Ingeniero Demo', papel: 'Ejecuta en el notebook' },
  { username: 'demo.analista', role: 'ANALISTA_OM', displayName: 'Analista Demo', papel: 'Crea OTs para el supervisor; Revisión QA' },
  { username: 'demo.centro', role: 'CENTRO_CONTROL', displayName: 'Centro de Control Demo', papel: 'Monitoreo 24/7; emergencias' },
  { username: 'demo.coordinador', role: 'COORDINADOR_OM', displayName: 'Coordinador Demo', papel: 'Contratistas y mandante; Revisión QA' },
] as const;

const nombre = (u: string) => USUARIOS_DEMO.find(x => x.username === u)!.displayName;

const db = openDb();
// Datos maestros y colecciones de ejemplo; luego se quita todo lo que dependa de OTs antiguas
repo.seedIfEmpty(db, true);
inTransaction(db, () => {
  db.exec('DELETE FROM ots');
  for (const k of [STORAGE_KEYS.DB_PTW, STORAGE_KEYS.DB_ESCALAMIENTOS, STORAGE_KEYS.HSE_CALIDAD, STORAGE_KEYS.PLANIFICACION, STORAGE_KEYS.DB_INVENTORY_MOVEMENTS]) {
    db.prepare('UPDATE collections SET data = ? WHERE name = ?').run('[]', k);
  }
  const ajustar = <T>(name: string, fn: (rows: T[]) => T[]) => {
    const rec = repo.getCollection(db, name);
    db.prepare('UPDATE collections SET data = ? WHERE name = ?').run(JSON.stringify(fn((rec?.data as T[]) ?? [])), name);
  };
  // Cantillana queda a cargo del supervisor de la demo: las OTs "Por asignar" le llegan a él
  ajustar<Record<string, unknown>>(STORAGE_KEYS.PLANTAS, rows => rows.map(p => (p.id === PLANTA_DEMO ? { ...p, supervisor: nombre('demo.supervisor'), ingeniero: nombre('demo.ingeniero') } : p)));
  ajustar<Record<string, unknown>>(CMMS_KEYS.PLANS, rows => rows.map(p => ({ ...p, responsable: nombre('demo.tecnico'), supervisor: nombre('demo.supervisor') })));
});

const lineas = ['Usuarios de la demo ORBI (base data/demo). No compartir fuera del equipo de la demo.', ''];
for (const u of USUARIOS_DEMO) {
  const password = generatePassword();
  createUser(db, { username: u.username, role: u.role, displayName: u.displayName, password });
  lineas.push(`${u.displayName.padEnd(24)} usuario: ${u.username.padEnd(18)} contraseña: ${password}   (${u.papel})`);
}
// En la demo no se pide cambio de contraseña al entrar
db.exec('UPDATE users SET must_change_password = 0');
db.close();

fs.writeFileSync(path.join(DIR, 'USUARIOS_DEMO.txt'), lineas.join('\n') + '\n', 'utf8');
console.log(`Base de demo lista en ${DIR}`);
console.log(`Usuarios y contraseñas: ${path.join(DIR, 'USUARIOS_DEMO.txt')}`);
console.log('Iniciar: npm run demo');
