/**
 * MÓDULO 17A — Fase 4: prueba de pantallas del piloto (Playwright + Edge).
 *
 * Técnico en un teléfono:
 *   inicia sesión → ve solo sus OTs → abre la OT preventiva generada por el plan mensual →
 *   confirma llegada → responde el checklist (valor fuera de rango y foto por pregunta) →
 *   registra sus HH → pierde la señal, saca una foto de evidencia → vuelve la señal y todo se sincroniza.
 * Jefe de terreno y supervisor en un PC (17G: flujo real de OTs):
 *   inicia sesión → ve los planes preventivos → comprueba en el servidor el trabajo del técnico.
 *
 * Las capturas de cada paso quedan en test-results/ (útiles para la presentación a gerencia).
 */
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { E2E_USERS } from './users';

const OT_PM = 'PM-4790-20261128';

async function login(page: Page, user: { username: string; password: string }) {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(user.username);
  await page.getByLabel('Contraseña').fill(user.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/** Imagen JPEG real generada en el navegador (la app la reduce antes de subirla). */
async function makeJpeg(page: Page, color: string): Promise<Buffer> {
  const dataUrl = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 900;
    const g = canvas.getContext('2d')!;
    g.fillStyle = c;
    g.fillRect(0, 0, 1200, 900);
    return canvas.toDataURL('image/jpeg', 0.85);
  }, color);
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function apiOT(page: Page, codigo: string) {
  const res = await page.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } });
  expect(res.ok()).toBeTruthy();
  return ((await res.json()).ots as any[]).find(o => o.codigo === codigo);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/piloto/${name}.png`, fullPage: false });
}

test.describe.configure({ mode: 'serial' });

let tecnicoCtx: BrowserContext;
let tecnico: Page;

test.beforeAll(async ({ browser }, info) => {
  tecnicoCtx = await browser.newContext(info.project.use);
  tecnico = await tecnicoCtx.newPage();
  tecnico.on('dialog', d => d.accept());
});

test.afterAll(async () => {
  await tecnicoCtx?.close();
});

test('1. el técnico inicia sesión y ve solo sus OTs', async () => {
  await login(tecnico, E2E_USERS.tecnico);
  // En el teléfono la bandeja de terreno ocupa la pantalla completa
  await expect(tecnico.getByText('Mis OT Asignadas')).toBeVisible();
  await expect(tecnico.getByText(OT_PM, { exact: true }).first()).toBeVisible();
  const visibles = await tecnico.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } }).then(r => r.json());
  expect(visibles.ots.every((o: any) => /v[ií]ctor le[oó]n/i.test(`${o.responsable} ${o.tecnicoAsignado ?? ''}`))).toBeTruthy();
  await shot(tecnico, '01-tecnico-bandeja');
});

test('2. abre la OT preventiva generada por el plan y confirma su llegada', async () => {
  await tecnico.getByText(OT_PM, { exact: true }).first().click();
  await tecnico.getByRole('button', { name: 'Confirmar llegada' }).click();
  // 17G: confirmar la llegada inicia el trabajo
  await expect.poll(async () => (await apiOT(tecnico, OT_PM))?.estado, { timeout: 10_000 }).toBe('En progreso');
});

test('3. responde el checklist: valor fuera de rango y foto por pregunta', async () => {
  await tecnico.getByRole('button', { name: 'Checklist', exact: true }).click();
  await tecnico.getByPlaceholder('Valor (0 a 1400)').fill('1550');
  await expect(tecnico.getByText('Fuera de rango')).toBeVisible();

  const foto = tecnico.locator('label', { hasText: 'Foto requerida' }).first().locator('input[type=file]');
  await foto.setInputFiles({ name: 'modulos.jpg', mimeType: 'image/jpeg', buffer: await makeJpeg(tecnico, '#2a6') });
  await expect(tecnico.getByText('Foto agregada a la pregunta.')).toBeVisible();

  await tecnico.getByRole('button', { name: 'Guardar checklist' }).click();
  await expect.poll(async () => {
    const ot = await apiOT(tecnico, OT_PM);
    const irr = ot?.checklistExecution?.find((c: any) => c.unidad === 'W/m²');
    const conFoto = ot?.checklistExecution?.filter((c: any) => c.fotos?.length).length;
    return irr?.fueraDeRango === true && irr?.hallazgo === true && conFoto >= 1;
  }, { timeout: 15_000 }).toBe(true);
  await shot(tecnico, '02-checklist');
});

test('4. registra sus horas hombre', async () => {
  await tecnico.getByRole('button', { name: 'Recursos', exact: true }).click();
  await tecnico.getByRole('button', { name: /Registrar mis horas/ }).click();
  await expect.poll(async () => (await apiOT(tecnico, OT_PM))?.hhReales, { timeout: 10_000 }).toBe(4);
});

test('5. sin señal: la foto queda en el teléfono y se sincroniza sola al volver la conexión', async () => {
  await tecnico.getByRole('button', { name: 'Fotos', exact: true }).click();
  await tecnico.getByPlaceholder(/Etiqueta: Ej/).fill('Módulos después de inspección');
  const jpeg = await makeJpeg(tecnico, '#a63');

  await tecnicoCtx.setOffline(true);
  const evidencia = tecnico.locator('label', { hasText: 'Tomar o elegir foto' }).locator('input[type=file]');
  await evidencia.setInputFiles({ name: 'evidencia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(tecnico.getByText(/Sin señal/).first()).toBeVisible();
  await expect(tecnico.getByText(/sin sincronizar/)).toBeVisible();
  await shot(tecnico, '03-sin-senal');

  await tecnicoCtx.setOffline(false);
  await expect(tecnico.getByText(/sin sincronizar/)).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => {
    const ot = await apiOT(tecnico, OT_PM);
    const ev = ot?.evidencePack?.find((e: any) => e.label === 'Módulos después de inspección');
    return Boolean(ev?.fileId && ev.fileUrl?.startsWith('/api/files/'));
  }, { timeout: 15_000 }).toBe(true);
  await shot(tecnico, '04-sincronizado');
});

test('6. el Jefe de terreno ve los planes y el trabajo del técnico', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctx.newPage();
  await login(jefe, E2E_USERS.jefe);
  await jefe.getByRole('button', { name: 'Activos y Preventivos' }).click();
  await expect(jefe.getByRole('cell', { name: '4790' })).toBeVisible();
  await expect(jefe.getByRole('cell', { name: '4736' })).toBeVisible();
  await shot(jefe, '05-jefe-planes');

  const ot = await apiOT(jefe, OT_PM);
  expect(ot.estado).toBe('En progreso');
  expect(ot.hhReales).toBe(4);
  expect(ot.lifecycleHistory.at(-1).usuario).toBe('Víctor León');
  expect(ot.evidencePack.some((e: any) => e.fileId)).toBeTruthy();
  const audit = await jefe.request.get('/api/audit', { headers: { 'X-ORBI-Request': '1' } }).then(r => r.json());
  expect(audit.events.some((e: any) => e.usuarioRol.startsWith('Víctor León') && /Evidencia/.test(e.accion))).toBeTruthy();
  await ctx.close();
});

test('7. terreno legible: botones de 44 px, sin letra menor a 12 px y modo sol que se recuerda', async () => {
  await tecnico.goto('/');
  await tecnico.getByText(OT_PM, { exact: true }).first().click();
  await tecnico.getByRole('button', { name: 'Checklist', exact: true }).click();
  // Botones de estado del checklist: al menos 44 px de alto (uso con guantes)
  const hecho = tecnico.getByRole('button', { name: /Hecho/ }).first();
  const caja = await hecho.boundingBox();
  expect(caja!.height).toBeGreaterThanOrEqual(44);
  // Ningún texto visible de la vista de terreno bajo 12 px
  const minimo = await tecnico.evaluate(() => {
    const raiz = document.getElementById('vista-terreno-container')!;
    let min = 99;
    raiz.querySelectorAll('*').forEach(el => {
      const e = el as HTMLElement;
      if (!e.offsetParent || !e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) return;
      min = Math.min(min, parseFloat(getComputedStyle(e).fontSize));
    });
    return min;
  });
  expect(minimo).toBeGreaterThanOrEqual(12);
  // Modo sol: tema claro que se mantiene al recargar
  await tecnico.getByRole('button', { name: 'Modo sol' }).first().click();
  await expect(tecnico.locator('#vista-terreno-container')).toHaveClass(/tema-sol/);
  await tecnico.waitForTimeout(500); // esperar el fin de la transición de colores
  await shot(tecnico, '06-modo-sol');
  await tecnico.reload();
  await expect(tecnico.locator('#vista-terreno-container')).toHaveClass(/tema-sol/);
  await tecnico.getByRole('button', { name: 'Modo oscuro' }).first().click();
  await expect(tecnico.locator('#vista-terreno-container')).not.toHaveClass(/tema-sol/);
});

test('8. sin señal desde el inicio: la app y Vista Terreno (cargada aparte) abren desde el teléfono', async () => {
  // El service worker debe controlar la página y haber guardado el módulo de terreno
  await tecnico.evaluate(() => navigator.serviceWorker.ready);
  await tecnico.reload();
  await expect.poll(() => tecnico.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true);
  await expect(tecnico.getByText('Mis OT Asignadas')).toBeVisible();
  // Una segunda recarga con señal dispara la limpieza de archivos viejos: no debe borrar el módulo de terreno
  await tecnico.reload();
  await expect(tecnico.getByText('Mis OT Asignadas')).toBeVisible();
  await tecnico.waitForTimeout(1500);

  await tecnicoCtx.setOffline(true);
  await tecnico.reload();
  await expect(tecnico.getByText('Mis OT Asignadas')).toBeVisible({ timeout: 15_000 });
  await expect(tecnico.getByText(OT_PM, { exact: true }).first()).toBeVisible();
  await tecnicoCtx.setOffline(false);
});

test('9. hallazgo del checklist: el técnico crea un correctivo de seguimiento vinculado (17B)', async () => {
  await tecnico.goto('/');
  await tecnico.getByText(OT_PM, { exact: true }).first().click();
  await tecnico.getByRole('button', { name: 'Checklist', exact: true }).click();
  // La irradiancia fuera de rango quedó marcada como hallazgo en el paso 3
  await tecnico.getByRole('button', { name: 'Crear correctivo por este hallazgo' }).first().click();
  await tecnico.getByLabel('¿Qué falla encontraste y qué hay que hacer?').fill('Piranómetro marca 1550 W/m²; revisar calibración');
  await tecnico.getByLabel('Prioridad').selectOption('Alta');
  await tecnico.getByRole('button', { name: 'Crear correctivo', exact: true }).click();
  await expect(tecnico.getByText(/Correctivo SEG-/).first()).toBeVisible();
  await shot(tecnico, '07-correctivo-seguimiento');

  await expect.poll(async () => {
    const res = await tecnico.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } });
    const ots = (await res.json()).ots as any[];
    const seg = ots.find(o => o.otOrigen === OT_PM);
    const origen = ots.find(o => o.codigo === OT_PM);
    return Boolean(seg && seg.tipo === 'Correctiva' && seg.prioridad === 'Alta' && origen?.otsSeguimiento?.includes(seg.codigo));
  }, { timeout: 15_000 }).toBe(true);
});

test('10. el supervisor asigna el correctivo del hallazgo desde "Por asignar" (17G)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const sup = await ctx.newPage();
  await login(sup, E2E_USERS.supervisor);
  await sup.getByRole('button', { name: 'ORBI OT Center' }).click();
  await sup.getByRole('tab', { name: /Por asignar/ }).click();
  // El supervisor ve primero las de sus plantas; si hace falta, todas
  const todas = sup.getByLabel(/Ver todas las plantas/);
  if (await todas.isVisible().catch(() => false)) await todas.check();
  // La bandeja es una tabla: la fila muestra el origen (hallazgo) y los días esperando
  const fila = sup.getByRole('row').filter({ hasText: `Hallazgo en la OT ${OT_PM}` }).first();
  await expect(fila).toBeVisible();
  await expect(fila.getByText(/^(Hoy|\d+ días?)$/)).toBeVisible();
  await fila.getByRole('button', { name: 'Asignar' }).click();
  const panel = sup.getByRole('region', { name: /Asignación de la OT/ });
  await panel.getByLabel('Técnico responsable').selectOption({ label: 'Víctor León' });
  await shot(sup, '08-por-asignar');
  await panel.getByRole('button', { name: 'Asignar', exact: true }).click();

  await expect.poll(async () => {
    const res = await sup.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } });
    const seg = ((await res.json()).ots as any[]).find(o => o.otOrigen === OT_PM);
    return seg ? `${seg.estado}|${seg.responsable}` : '';
  }, { timeout: 15_000 }).toBe('Asignada|Víctor León');
  await ctx.close();
});

test('11. el Jefe de terreno revisa el tablero de plazos (17B)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctx.newPage();
  await login(jefe, E2E_USERS.jefe);
  await jefe.getByRole('button', { name: 'ORBI OT Center' }).click();
  await jefe.getByRole('tab', { name: 'Plazos' }).click();
  await expect(jefe.getByText('Cumplimiento a tiempo')).toBeVisible();
  // La OT del plan mensual muestra su fecha objetivo del contrato
  await expect(jefe.getByRole('rowheader', { name: 'Cantillana' }).first()).toBeVisible();
  await jefe.getByLabel('Agrupar por').selectOption('cliente');
  await shot(jefe, '09-plazos');
  const res = await jefe.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } });
  const pm = ((await res.json()).ots as any[]).find(o => o.codigo === OT_PM);
  expect(pm.fechaObjetivo).toBe('2026-11-28');
  expect(pm.fechaObjetivoLimite).toBeTruthy();
  await ctx.close();
});

/** OT simple (sin checklist, fotos ni AST) creada por el supervisor con su sesión. */
function otSimple(codigo: string, extra: Record<string, unknown> = {}) {
  const hoy = new Date().toISOString().slice(0, 10);
  return {
    codigo, plantaId: 'ORBI-PV-058', plantaNombre: 'Cantillana', activo: 'Cerco perimetral', tipo: 'Inspección', prioridad: 'Media', criticidad: 'Media',
    responsable: 'Víctor León', tecnicoAsignado: 'Víctor León', supervisor: 'Mauricio Valdés', fechaInicio: hoy, fechaLimite: hoy, estado: 'Asignada',
    avance: 0, hhEstimadas: 2, hhReales: 0, observaciones: 'Inspección del cerco perimetral', origen: 'Supervisor Terreno', impacto: 'Bajo',
    riesgoDisponibilidad: 'No aplica', requiereEvidencia: false, requiereChecklist: false, requiereAST: false, ...extra,
  };
}
const H = { 'X-ORBI-Request': '1' };

test('12. el supervisor completa varias OTs a la vez desde "Por revisar" (17G)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const sup = await ctx.newPage();
  await login(sup, E2E_USERS.supervisor);
  await expect(sup.getByRole('button', { name: 'ORBI OT Center' })).toBeVisible();
  // Dos OTs del supervisor que el técnico termina (por la API con su propia sesión)
  const codigos = ['OT-E2E-REV-1', 'OT-E2E-REV-2'];
  for (const c of codigos) {
    const r = await sup.request.post('/api/ots', { headers: H, data: { ot: otSimple(c) } });
    expect(r.status()).toBe(201);
    let ot = await apiOT(tecnico, c);
    let p = await tecnico.request.patch(`/api/ots/${c}`, { headers: H, data: { baseVersion: ot._version, changes: {}, transition: { to: 'En progreso' } } });
    expect(p.ok()).toBeTruthy();
    ot = (await p.json()).ot;
    p = await tecnico.request.patch(`/api/ots/${c}`, { headers: H, data: {
      baseVersion: ot._version,
      changes: { laborLines: [{ id: `hh-${c}`, tecnico: 'Víctor León', fecha: ot.fechaInicio, horaInicio: '08:00', horaFin: '10:00', horas: 2 }] },
      transition: { to: 'Por revisar', comentario: 'Cerco sin novedades' },
    } });
    expect(p.ok()).toBeTruthy();
  }

  // Recargar para traer del servidor las OTs creadas y terminadas por la API
  await sup.reload();
  await sup.getByRole('button', { name: 'ORBI OT Center' }).click();
  await sup.getByRole('tab', { name: /Por revisar/ }).click();
  await expect(sup.getByRole('row').filter({ hasText: codigos[0] })).toBeVisible();
  await expect(sup.getByRole('row').filter({ hasText: codigos[0] }).getByText('Revisión del supervisor')).toBeVisible();
  await sup.getByLabel(/Seleccionar las que puedo completar/).check();
  await shot(sup, '10-por-revisar');
  await sup.getByRole('button', { name: /^Completar \d+/ }).click();
  await expect(sup.getByText(/Se completaron \d+ OT/)).toBeVisible();

  // Cada OT quedó completada en el servidor, con el usuario real
  await expect.poll(async () => {
    const ots = (await (await sup.request.get('/api/ots', { headers: H })).json()).ots as any[];
    return codigos.map(c => { const o = ots.find(x => x.codigo === c); return `${o?.estado}|${o?.completadaPor}`; }).join(',');
  }, { timeout: 15_000 }).toBe('Completada|Mauricio Valdés,Completada|Mauricio Valdés');
  await ctx.close();
});

test('13. al programar una visita se suma el correctivo pendiente de la planta (17B)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctx.newPage();
  await login(jefe, E2E_USERS.jefe);
  await jefe.getByRole('button', { name: 'ORBI Workspace' }).click();
  await jefe.getByRole('tab', { name: 'Lista' }).click();
  await jefe.getByRole('row').filter({ hasText: OT_PM }).getByRole('button', { name: /Programar|Reprogramar/ }).click();

  // El correctivo creado en el paso 9 y asignado en el 10 aparece para resolverlo en el mismo viaje
  const pendiente = jefe.getByRole('group', { name: /Correctivos pendientes en/ });
  await expect(pendiente).toBeVisible();
  await pendiente.getByRole('checkbox').first().check();
  await shot(jefe, '11-visita-con-correctivo');
  await jefe.getByRole('button', { name: /\+1 correctivo/ }).click();

  await expect.poll(async () => {
    const ots = (await (await jefe.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } })).json()).ots as any[];
    const seg = ots.find(o => o.otOrigen === OT_PM);
    const pm = ots.find(o => o.codigo === OT_PM);
    return seg && pm ? `${seg.estado}|${seg.fechaInicio === pm.fechaInicio}` : '';
  }, { timeout: 15_000 }).toBe('Programada|true');
  await ctx.close();
});

test('14. el permiso de trabajo recibe su número del servidor al guardarlo (17E)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctx.newPage();
  await login(jefe, E2E_USERS.jefe);
  await expect(jefe.getByRole('button', { name: 'ORBI OT Center' })).toBeVisible();
  const ots = (await (await jefe.request.get('/api/ots', { headers: { 'X-ORBI-Request': '1' } })).json()).ots as any[];
  const plantaId = ots.find(o => o.codigo === OT_PM).plantaId;

  await jefe.getByRole('button', { name: 'ORBI OT Center' }).click();
  await jefe.getByRole('tab', { name: 'Permisos de trabajo' }).click();
  await jefe.getByRole('button', { name: 'Crear permiso de trabajo' }).click();
  await jefe.locator('select').filter({ has: jefe.locator('option', { hasText: '-- Seleccione Planta --' }) }).selectOption(plantaId);
  await jefe.locator('select').filter({ has: jefe.locator('option', { hasText: '-- Seleccione OT Primaria --' }) }).selectOption(OT_PM);
  await expect(jefe.getByText('Se asigna al guardar')).toBeVisible();
  await jefe.getByRole('button', { name: 'Crear permiso y enviar a terreno' }).click();
  await expect(jefe.getByText(/PT-[A-Z0-9]+-\d{4}-\d{3}/).first()).toBeVisible({ timeout: 10_000 });
  await jefe.waitForTimeout(700); // fin de la animación de cierre del formulario
  await shot(jefe, '12-permiso-numerado');
  await ctx.close();
});

test('15. flujo real (17G): el supervisor crea la OT asignada → el técnico la ejecuta en el teléfono → Por revisar → el supervisor la completa → el jefe de terreno la ve Completada', async ({ browser }) => {
  const codigo = 'OT-E2E-FLUJO-17G';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const sup = await ctx.newPage();
  await login(sup, E2E_USERS.supervisor);
  await expect(sup.getByRole('button', { name: 'ORBI OT Center' })).toBeVisible();
  // El supervisor crea la OT para su técnico: nace "Asignada", sin aprobación previa
  const creada = await sup.request.post('/api/ots', { headers: H, data: { ot: otSimple(codigo, { estado: 'Nueva', observaciones: 'Revisar portón del acceso norte' }) } });
  expect(creada.status()).toBe(201);
  expect((await creada.json()).ot.estado).toBe('Asignada');

  // El técnico la ve en su teléfono, inicia, registra lo que hizo y termina
  await tecnico.goto('/');
  await tecnico.getByText(codigo, { exact: true }).first().click();
  await expect(tecnico.getByRole('region', { name: 'Estado de la OT' })).toBeVisible();
  await tecnico.getByRole('button', { name: 'Confirmar llegada' }).click();
  await expect.poll(async () => (await apiOT(tecnico, codigo))?.estado, { timeout: 10_000 }).toBe('En progreso');
  await tecnico.getByRole('button', { name: 'Recursos', exact: true }).click();
  await tecnico.getByLabel('¿Qué encontraste?').fill('Portón con bisagra suelta');
  await tecnico.getByLabel('¿Qué hiciste?').fill('Se apretó y lubricó la bisagra');
  await tecnico.getByLabel('Horas trabajadas hoy').fill('2');
  await tecnico.getByRole('button', { name: /Guardar recursos/ }).click();
  await expect.poll(async () => (await apiOT(tecnico, codigo))?.hhReales, { timeout: 10_000 }).toBe(2);
  await tecnico.getByRole('button', { name: 'Cierre', exact: true }).click();
  await shot(tecnico, '13-terminar-ot');
  await tecnico.getByRole('button', { name: 'Terminar: enviar a revisión del supervisor' }).click();
  await expect.poll(async () => (await apiOT(tecnico, codigo))?.estado, { timeout: 15_000 }).toBe('Por revisar');

  // El supervisor la completa desde la bandeja "Por revisar"
  // Recargar para traer del servidor lo que hizo el técnico
  await sup.reload();
  await sup.getByRole('button', { name: 'ORBI OT Center' }).click();
  await sup.getByRole('tab', { name: /Por revisar/ }).click();
  const fila = sup.getByRole('row').filter({ hasText: codigo });
  await expect(fila).toBeVisible();
  await fila.getByRole('checkbox').check();
  await sup.getByRole('button', { name: /^Completar 1/ }).click();
  await expect(sup.getByText(/Se completaron 1 OT/)).toBeVisible();
  await expect.poll(async () => {
    const o = await apiOT(sup, codigo);
    return `${o?.estado}|${o?.completadaPor}`;
  }, { timeout: 15_000 }).toBe('Completada|Mauricio Valdés');
  await ctx.close();

  // El jefe de terreno la ve Completada y el flujo en el Inicio
  const ctxJ = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctxJ.newPage();
  await login(jefe, E2E_USERS.jefe);
  await expect(jefe.getByRole('region', { name: 'Flujo de OTs' })).toBeVisible();
  const ot = await apiOT(jefe, codigo);
  expect(ot.estado).toBe('Completada');
  expect(ot.lifecycleHistory.map((h: any) => `${h.estadoNuevo}·${h.usuario}`).slice(-3)).toEqual(['En progreso·Víctor León', 'Por revisar·Víctor León', 'Completada·Mauricio Valdés']);
  await shot(jefe, '14-jefe-flujo');
  await ctxJ.close();
});

test('16. Nueva OT en una sola pantalla: el supervisor la crea con técnico (Asignada) y sin técnico (Por asignar)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const sup = await ctx.newPage();
  await login(sup, E2E_USERS.supervisor);
  await sup.getByRole('button', { name: 'ORBI OT Center' }).click();

  const crear = async (descripcion: string, tecnico: string, esperado: RegExp) => {
    await sup.getByRole('button', { name: 'Nueva OT' }).click();
    const dialogo = sup.getByRole('dialog', { name: 'Nueva OT' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Crear OT' })).toBeDisabled();
    await dialogo.getByLabel('Equipo o lugar').fill('Inversor 2.14');
    await dialogo.getByLabel('Descripción del trabajo').fill(descripcion);
    await dialogo.getByLabel('Técnico o ingeniero').selectOption(tecnico);
    await expect(dialogo.getByText(esperado)).toBeVisible();
    if (tecnico) {
      await shot(sup, '16-nueva-ot');
      // Mismo formulario en tema oscuro (para revisar contraste)
      await sup.evaluate(() => document.documentElement.classList.add('tema-oscuro'));
      await dialogo.getByText('Más opciones').click();
      await shot(sup, '16-nueva-ot-oscuro');
      await dialogo.getByText('Más opciones').click();
      await sup.evaluate(() => document.documentElement.classList.remove('tema-oscuro'));
    }
    await dialogo.getByRole('button', { name: 'Crear OT' }).click();
    await expect(dialogo).toBeHidden();
    let creada: any;
    await expect.poll(async () => {
      const res = await sup.request.get('/api/ots', { headers: H });
      creada = ((await res.json()).ots as any[]).find(o => o.observaciones === descripcion);
      return creada?.estado;
    }, { timeout: 15_000 }).toBeTruthy();
    return creada;
  };

  const conTecnico = await crear('E2E 16: reapretar borneras del inversor', 'Víctor León', /Nace «Asignada»/);
  expect(conTecnico.estado).toBe('Asignada');
  expect(conTecnico.responsable).toBe('Víctor León');
  expect(conTecnico.codigo).toMatch(/^OT-\d{4}-\d{3}$/);

  const sinTecnico = await crear('E2E 16: revisar ventilación de la sala', '', /Nace «Por asignar»/);
  expect(sinTecnico.estado).toBe('Por asignar');
  expect(sinTecnico.responsable || '').toBe('');
  expect(sinTecnico.codigo).not.toBe(conTecnico.codigo);

  // Abrir el archivo SharePoint ya no crea OTs de ejemplo (antes agregaba 4 OTs inventadas de Cantillana)
  const antes = ((await (await sup.request.get('/api/ots', { headers: H })).json()).ots as any[]).length;
  await sup.getByRole('tab', { name: /Archivo SharePoint/ }).click();
  await sup.waitForTimeout(1500);
  const despues = (await (await sup.request.get('/api/ots', { headers: H })).json()).ots as any[];
  expect(despues.length).toBe(antes);
  await ctx.close();
});

test('17. diálogos propios: "Recargar datos desde el servidor" pide confirmación en ORBI (no en el navegador) y se puede cancelar', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const jefe = await ctx.newPage();
  let nativo = false;
  jefe.on('dialog', d => { nativo = true; void d.dismiss(); });
  await login(jefe, E2E_USERS.jefe);
  await jefe.getByRole('button', { name: 'Configuración' }).click();
  await jefe.getByRole('button', { name: 'Recargar datos desde el servidor' }).click();
  const dialogo = jefe.getByRole('alertdialog', { name: '¿Recargar los datos desde el servidor?' });
  await expect(dialogo).toBeVisible();
  await shot(jefe, '17-dialogo-propio');
  await jefe.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(jefe.getByRole('button', { name: 'Recargar datos desde el servidor' })).toBeVisible();
  expect(nativo).toBe(false);

  // Carga de técnicos con fechas reales (sin cuadrillas ni sugerencias simuladas)
  await jefe.getByRole('button', { name: 'ORBI OT Center' }).click();
  await jefe.getByRole('tab', { name: 'Programación', exact: true }).click();
  await jefe.getByRole('tab', { name: 'Carga de técnicos' }).click();
  await expect(jefe.getByRole('heading', { name: 'Horas estimadas por día' })).toBeVisible();
  await expect(jefe.getByText('Cuadrilla')).toHaveCount(0);
  await shot(jefe, '17-carga-tecnicos');
  await jefe.evaluate(() => document.documentElement.classList.add('tema-oscuro'));
  await shot(jefe, '17-carga-tecnicos-oscuro');
  await ctx.close();
});
