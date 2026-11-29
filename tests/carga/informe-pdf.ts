/**
 * Prueba del informe PDF de una OT con muchas fotos (Edge, sin descargar navegadores).
 * Crea una OT anual con checklist, horas, diagnóstico y N fotos JPEG reales (generadas en el navegador,
 * 1600×1200 como las que deja la app tras reducirlas), abre "Imprimir / PDF" y guarda el PDF.
 *
 *   npm run build
 *   npx tsx tests/carga/informe-pdf.ts [fotos] [archivo.pdf]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

const N = Number(process.argv[2] || 30);
const SALIDA = path.resolve(process.argv[3] || `informe-ot-${N}-fotos.pdf`);
const PORT = 3151;
const ORIGEN = `http://localhost:${PORT}`;
process.env.NODE_ENV = 'production';
process.env.PORT = String(PORT);
process.env.ORBI_SEED_DEMO = 'false';
process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-informe-'));

const { openDb } = await import('../../server/db');
const { createUser } = await import('../../server/auth');
const db = openDb();
createUser(db, { username: 'inf.sup', role: 'SUPERVISOR_TERRENO', displayName: 'Supervisor Prueba', password: 'inf-sup-1234' });
db.exec('UPDATE users SET must_change_password = 0');
db.close();
createRequire(import.meta.url)('../../dist/server.cjs');
await new Promise(r => setTimeout(r, 1500));

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
await page.goto(ORIGEN);
const codigo = 'OT-2026-ANUAL';

// Datos de la OT y fotos, desde el navegador con la sesión del supervisor
const preparado = await page.evaluate(async ({ N, codigo }) => {
  const H = { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' };
  await fetch('/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ username: 'inf.sup', password: 'inf-sup-1234' }) });
  const hoy = new Date().toISOString().slice(0, 10);
  let r = await fetch('/api/ots', { method: 'POST', headers: H, body: JSON.stringify({ ot: {
    codigo, plantaId: 'ORBI-PV-058', plantaNombre: 'Cantillana', activo: '39 inversores Sungrow SG250HX', tipo: 'Preventiva', prioridad: 'Media',
    criticidad: 'Media', responsable: 'Técnico Prueba', fechaInicio: hoy, fechaLimite: hoy, estado: 'Nueva', avance: 0, hhEstimadas: 40, hhReales: 0,
    observaciones: 'MP anual de inversores: limpieza de filtros, revisión de ventiladores, apriete de conexiones y termografía.', origen: 'Supervisor Terreno',
    impacto: 'Medio', riesgoDisponibilidad: 'No aplica', requiereEvidencia: true, requiereAST: false,
  } }) });
  let ot = (await r.json()).ot;
  const pack = [];
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1200;
  const g = canvas.getContext('2d')!;
  const tipos = ['before', 'during', 'after'];
  let bytes = 0;
  for (let i = 1; i <= N; i++) {
    // Imagen con detalle (compresión parecida a una foto real)
    g.fillStyle = `hsl(${(i * 37) % 360} 35% 45%)`; g.fillRect(0, 0, 1600, 1200);
    for (let k = 0; k < 900; k++) { g.fillStyle = `hsl(${Math.random() * 360} 40% ${30 + Math.random() * 50}%)`; g.fillRect(Math.random() * 1600, Math.random() * 1200, 4 + Math.random() * 60, 4 + Math.random() * 60); }
    g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.fillText(`Inversor ${1 + ((i - 1) % 39)} · foto ${i}`, 60, 640);
    const blob: Blob = await new Promise(res => canvas.toBlob(b => res(b!), 'image/jpeg', 0.85));
    bytes += blob.size;
    const up = await fetch(`/api/ots/${codigo}/files`, { method: 'POST', headers: { 'X-ORBI-Request': '1', 'Content-Type': 'image/jpeg' }, body: blob });
    const { id, url } = await up.json();
    const tipo = tipos[Math.floor((i - 1) / Math.ceil(N / 3))] || 'after';
    pack.push({ evidenceId: `EV-${i}`, otId: codigo, type: tipo, label: `Inversor ${1 + ((i - 1) % 39)} — ${tipo === 'before' ? 'antes' : tipo === 'during' ? 'durante' : 'después'}`,
      description: 'Filtros y ventiladores', simulatedFileName: `foto_${i}.jpg`, uploadedBy: 'Técnico Prueba', uploadedAt: new Date().toISOString(), status: 'Cargada', fileId: id, fileUrl: url });
  }
  const checklistExecution = Array.from({ length: 12 }, (_, i) => ({
    item: ['Limpieza de filtros de aire', 'Revisión de ventiladores', 'Apriete de conexiones DC', 'Apriete de conexiones AC', 'Termografía de borneras', 'Revisión de SPD', 'Medición de aislamiento', 'Revisión de sellos', 'Estado de pantalla y LED', 'Revisión de cableado de comunicación', 'Limpieza exterior', 'Entorno y vegetación'][i],
    completado: i !== 7, noAplica: i === 7, hallazgo: i === 4, observacion: i === 4 ? 'Punto caliente leve en bornera del inversor 12 (6 °C sobre vecinos).' : '',
  }));
  const laborLines = [
    { id: 'L1', tecnico: 'Técnico Prueba', fecha: hoy, horaInicio: '08:30', horaFin: '13:00', horas: 4.5, actividad: 'Estación 1' },
    { id: 'L2', tecnico: 'Técnico Prueba', fecha: hoy, horaInicio: '14:00', horaFin: '18:00', horas: 4, actividad: 'Estación 2' },
  ];
  r = await fetch(`/api/ots/${codigo}`, { method: 'PATCH', headers: H, body: JSON.stringify({ baseVersion: ot._version, changes: {
    evidencePack: pack, checklistExecution, laborLines,
    diagnosticoFinalTerreno: 'Inversores operativos; filtros con suciedad moderada en estación 2; punto caliente leve en inversor 12.',
    accionRealizadaTerreno: 'Limpieza de filtros y exteriores de los 39 inversores, apriete de conexiones y termografía.',
  } }) });
  ot = (await r.json()).ot;
  return { status: r.status, fotos: ot.evidencePack.length, mbSubidos: Math.round(bytes / 1048576) };
}, { N, codigo });
console.log('OT preparada:', preparado);

await page.reload();
await page.getByText('Órdenes de trabajo').first().waitFor({ timeout: 30_000 }).catch(async () => {
  await page.screenshot({ path: path.join(os.tmpdir(), 'orbi-informe-fallo.png') });
  throw new Error(`No abrió OT Center; captura en ${path.join(os.tmpdir(), 'orbi-informe-fallo.png')}`);
});
await page.waitForTimeout(3000); await page.screenshot({ path: path.join(os.tmpdir(), 'orbi-informe-lista.png') });
await page.getByText(codigo, { exact: true }).first().click();
const t0 = Date.now();
await page.getByRole('button', { name: 'Imprimir / PDF' }).click();
await page.getByRole('button', { name: 'Imprimir o guardar PDF' }).waitFor();
await page.waitForFunction(() => !(document.querySelector('#informe-ot button[disabled]')), undefined, { timeout: 600_000 });
const tPrep = Date.now() - t0;
await page.emulateMedia({ media: 'print' });
const t1 = Date.now();
await page.pdf({ path: SALIDA, preferCSSPageSize: true, printBackground: true });
const tPdf = Date.now() - t1;
const estado = await page.locator('#informe-ot [role=status]').innerText();
if (process.env.CAPTURA) {
  // Mismo contenido que el PDF (estilos de impresión), en una sola imagen continua de ancho A4
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.screenshot({ path: process.env.CAPTURA, fullPage: true });
}
const kb = Math.round(fs.statSync(SALIDA).size / 1024);
const paginas = (fs.readFileSync(SALIDA).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(JSON.stringify({ fotos: N, preparacionSeg: +(tPrep / 1000).toFixed(1), pdfSeg: +(tPdf / 1000).toFixed(1), pdfMB: +(kb / 1024).toFixed(1), paginas, estado, archivo: SALIDA }, null, 2));
await browser.close();
try { fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }); } catch { /* base aún abierta */ }
process.exit(0);
