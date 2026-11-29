/**
 * Capturas de las pantallas principales (PC y teléfono) para revisar el diseño antes y después de cada cambio.
 *   npm run capturas                         → docs/auditoria-ux/capturas-actuales/
 *   CAPTURAS_DIR=docs/auditoria-ux/x npm run capturas
 * Usa la misma base temporal con datos demo que la prueba de pantallas (no toca la base del piloto).
 */
import { test, type Page } from '@playwright/test';
import { E2E_USERS } from '../e2e/users';

const DIR = process.env.CAPTURAS_DIR || 'docs/auditoria-ux/capturas-actuales';
/** CAPTURAS_TEMA=oscuro para capturar con el tema oscuro (por defecto, claro). */
const TEMA = process.env.CAPTURAS_TEMA === 'oscuro' ? 'oscuro' : 'claro';

async function login(page: Page, user: { username: string; password: string }) {
  await page.addInitScript((tema) => { try { localStorage.setItem('orbi_tema', tema); } catch { /* sin almacenamiento */ } }, TEMA);
  await page.goto('/');
  await page.getByLabel('Usuario').fill(user.username);
  await page.getByLabel('Contraseña').fill(user.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForTimeout(1500);
}

async function foto(page: Page, nombre: string, completa = true) {
  // Los módulos se cargan bajo demanda: esperar a que desaparezca "Cargando..."
  await page.getByText('Cargando...', { exact: true }).first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: completa, timeout: 20_000 });
}

async function paso(nombre: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.warn(`[capturas] ${nombre}: ${(e as Error).message.split('\n')[0]}`);
  }
}

test('PC — Jefe de terreno', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CL' });
  const p = await ctx.newPage();
  await login(p, E2E_USERS.jefe);
  const menu = (n: string) => p.getByRole('button', { name: n, exact: true }).first().click({ timeout: 8000 });
  const pestaña = (n: RegExp) => p.getByRole('tab', { name: n }).click({ timeout: 8000 });

  await paso('inicio', async () => foto(p, 'pc-01-inicio'));
  // OT Center: el menú puede llamarse "ORBI OT Center" u "Órdenes de trabajo"
  const otCenter = () => p.getByRole('button', { name: /^(ORBI OT Center|Órdenes de trabajo)$/ }).first().click({ timeout: 8000 });
  await paso('ot', async () => {
    await otCenter();
    await p.getByRole('heading', { name: 'Órdenes de trabajo' }).waitFor({ timeout: 15_000 });
    await p.locator('tbody tr').first().waitFor({ timeout: 15_000 });
    await foto(p, 'pc-02-ot-center');
  });
  await paso('ficha', async () => {
    // Abre la primera OT de la tabla y captura cada pestaña de la ficha
    await p.locator('tbody tr').first().click({ timeout: 8000 });
    await p.getByRole('heading', { name: 'Editar OT' }).waitFor({ timeout: 8000 });
    await foto(p, 'pc-03-ot-ficha');
    const pestañasFicha = [['Checklist', 'checklist'], ['Horas', 'horas'], ['Bitácora', 'bitacora'], ['Evidencias', 'evidencias'], ['Permisos', 'permisos'], ['Repuestos', 'repuestos'], ['Relacionadas', 'relacionadas']];
    for (const [i, [nombre, archivo]] of pestañasFicha.entries()) {
      await paso(`ficha-${archivo}`, async () => {
        await p.getByRole('tablist', { name: 'Pestañas de la OT' }).getByRole('tab', { name: new RegExp(`^${nombre}`) }).click({ timeout: 8000 });
        await foto(p, `pc-03${String.fromCharCode(98 + i)}-ot-ficha-${archivo}`);
      });
    }
    await p.getByRole('button', { name: 'Volver a la lista' }).click({ timeout: 8000 });
  });
  await paso('aprobar', async () => { await pestaña(/Por aprobar/); await foto(p, 'pc-04-por-aprobar'); });
  await paso('asignar', async () => { await pestaña(/Por asignar/); await foto(p, 'pc-04b-por-asignar'); });
  await paso('revisar', async () => { await pestaña(/Por revisar/); await foto(p, 'pc-05-por-revisar'); });
  await paso('plazos', async () => { await pestaña(/^Plazos/); await foto(p, 'pc-06-plazos'); });
  await paso('programacion', async () => { await pestaña(/Programación/); await foto(p, 'pc-07-programacion'); });
  await paso('permisos', async () => { await pestaña(/Permisos de trabajo/); await foto(p, 'pc-08-permisos'); });
  await paso('workspace', async () => { await menu('ORBI Workspace'); await foto(p, 'pc-09-workspace'); });
  await paso('insight', async () => { await menu('ORBI Insight Center'); await foto(p, 'pc-10-insight'); });
  await paso('maestros', async () => { await menu('Activos y Preventivos'); await foto(p, 'pc-11-activos-preventivos'); });
  await paso('matriz', async () => { await menu('Matriz de Plantas'); await foto(p, 'pc-12-matriz-plantas'); });
  await paso('organigrama', async () => { await menu('Organigrama O&M'); await foto(p, 'pc-13-organigrama'); });
  await paso('flota', async () => { await menu('Flota y Logística'); await foto(p, 'pc-14-flota'); });
  // Indicadores: cada pestaña, el diálogo del reporte PDF y su vista previa
  await paso('insight-pestañas', async () => {
    await menu('ORBI Insight Center');
    const pestañasInsight = [['Resumen ejecutivo', 'resumen'], ['Cumplimiento OT', 'cumplimiento'], ['HH y recursos', 'hh'], ['Ranking de plantas', 'ranking'], ['Clientes', 'clientes'], ['HH por tipo de OT', 'hh-tipo'], ['Reporte gerencial', 'reporte-gerencial']];
    for (const [i, [nombre, archivo]] of pestañasInsight.entries()) {
      await paso(`insight-${archivo}`, async () => {
        await p.getByRole('tablist', { name: 'Pestañas de indicadores' }).getByRole('tab', { name: nombre, exact: true }).click({ timeout: 8000 });
        await foto(p, `pc-10${String.fromCharCode(98 + i)}-insight-${archivo}`);
      });
    }
    await paso('insight-reporte', async () => {
      await p.getByRole('button', { name: 'Generar reporte PDF' }).click({ timeout: 8000 });
      await foto(p, 'pc-10i-insight-reporte-pdf', false);
      await p.getByRole('button', { name: 'Ver vista previa' }).click({ timeout: 8000 });
      await foto(p, 'pc-10j-insight-vista-previa', false);
      await p.emulateMedia({ media: 'print' });
      await p.screenshot({ path: `${DIR}/pc-10k-insight-impresion.png`, fullPage: true, timeout: 20_000 });
      await p.emulateMedia({ media: 'screen' });
      await p.getByRole('button', { name: 'Cerrar vista previa' }).click({ timeout: 8000 });
    });
  });
  // Resto de los módulos: pestañas secundarias del OT Center y menú lateral
  await paso('menu-final', async () => {
    await p.keyboard.press('Escape');
    await p.getByRole('navigation', { name: 'Módulos' }).first().evaluate(n => { n.scrollTop = n.scrollHeight; });
    await foto(p, 'pc-15-menu-final', false);
    await p.getByRole('navigation', { name: 'Módulos' }).first().evaluate(n => { n.scrollTop = 0; });
  });
  const pestañasOT = [['Evidencias', 'evidencias'], ['Permisos de trabajo', 'permisos'], ['Inventario O&M', 'inventario'], ['Cierre documental', 'cierre-documental'], ['Archivo SharePoint (simulado)', 'sharepoint']];
  for (const [i, [nombre, archivo]] of pestañasOT.entries()) {
    await paso(`ot-${archivo}`, async () => {
      await otCenter();
      await p.getByRole('tab', { name: new RegExp(`^${nombre.replace(/[()]/g, '\\$&')}`) }).first().click({ timeout: 8000 });
      await foto(p, `pc-15${String.fromCharCode(98 + i)}-ot-${archivo}`);
    });
  }
  await paso('permiso-detalle', async () => {
    await otCenter();
    await pestaña(/^Permisos de trabajo/);
    await p.getByRole('button', { pressed: false }).filter({ hasText: /PT/ }).first().click({ timeout: 8000 });
    await foto(p, 'pc-15g-ot-permiso-detalle');
  });
  await paso('matriz-ficha', async () => {
    await menu('Matriz de Plantas');
    await p.locator('tbody tr').first().click({ timeout: 8000 });
    await foto(p, 'pc-16-matriz-ficha', false);
    await p.getByRole('button', { name: 'Cerrar ficha' }).click({ timeout: 8000 });
  });
  for (const [nombre, archivo] of [['Activos', 'activos'], ['Plantillas de checklist', 'plantillas'], ['Códigos', 'codigos']]) {
    await paso(`maestros-${archivo}`, async () => {
      await menu('Activos y Preventivos');
      await p.getByRole('tab', { name: new RegExp(`^${nombre}`) }).click({ timeout: 8000 });
      await foto(p, `pc-17-maestros-${archivo}`);
    });
  }
  const otrosModulos = [
    ['Zonas Operacionales', 'zonas'], ['Personas y Carga de Trabajo', 'personas'], ['Repuestos y Herramientas', 'repuestos'],
    ['Riesgos y Escalamientos', 'riesgos'], ['HSE y Calidad', 'hse'], ['Registro de Auditoría', 'auditoria'],
    ['FOTON PRIME O&M IA', 'foton'], ['Gobernanza ORBI', 'gobernanza'], ['Presentación Ejecutiva', 'presentacion'],
    ['Preparación de Demo', 'preparacion-demo'], ['Configuración', 'configuracion'],
  ];
  for (const [i, [nombre, archivo]] of otrosModulos.entries()) {
    await paso(archivo, async () => { await menu(nombre); await foto(p, `pc-${18 + i}-${archivo}`); });
  }
  await ctx.close();
});

test('Teléfono — Técnico', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext(info.project.use);
  const p = await ctx.newPage();
  await login(p, E2E_USERS.tecnico);
  await paso('bandeja', async () => foto(p, 'tel-01-bandeja', false));
  await paso('ot', async () => { await p.getByText('PM-4790').first().click({ timeout: 8000 }); await foto(p, 'tel-02-ot-entrada', false); });
  await paso('ot-completa', async () => foto(p, 'tel-03-ot-entrada-completa'));
  // Pasos de la OT (la base de capturas es temporal: confirmar la llegada no toca la del piloto)
  const pasoOT = (n: string) => p.getByRole('button', { name: n, exact: true }).click({ timeout: 8000 });
  await paso('llegada', async () => { await p.getByRole('button', { name: 'Confirmar llegada' }).click({ timeout: 8000 }); await p.waitForTimeout(800); });
  await paso('checklist', async () => { await pasoOT('Checklist'); await foto(p, 'tel-04-checklist', false); });
  await paso('checklist-hallazgo', async () => {
    await p.getByRole('button', { name: /Hallazgo/ }).first().click({ timeout: 8000 });
    await foto(p, 'tel-05-checklist-completo');
  });
  await paso('fotos', async () => { await pasoOT('Fotos'); await foto(p, 'tel-06-fotos', false); });
  await paso('recursos', async () => { await pasoOT('Recursos'); await foto(p, 'tel-07-recursos'); });
  await paso('cierre', async () => { await pasoOT('Cierre'); await foto(p, 'tel-08-cierre', false); });
  await paso('modo-sol', async () => {
    await p.getByRole('button', { name: 'Modo sol' }).first().click({ timeout: 8000 });
    await pasoOT('Checklist');
    await foto(p, 'tel-09-checklist-modo-sol', false);
    await p.getByRole('button', { name: 'Modo oscuro' }).first().click({ timeout: 8000 });
  });
  await paso('bandeja-final', async () => { await p.getByRole('button', { name: 'Volver a la bandeja' }).click({ timeout: 8000 }); await foto(p, 'tel-10-bandeja-despues', false); });
  await ctx.close();
});

test('Teléfono — Supervisión en terreno', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext(info.project.use);
  const p = await ctx.newPage();
  await login(p, E2E_USERS.jefe);
  await paso('supervision', async () => {
    const terreno = p.getByRole('tab', { name: 'Supervisión' });
    if (!(await terreno.isVisible().catch(() => false))) {
      await p.getByRole('button', { name: /menú|Abrir menú/i }).first().click({ timeout: 8000 });
      await p.getByRole('button', { name: /Terreno/ }).first().click({ timeout: 8000 });
    }
    await p.getByRole('tab', { name: 'Supervisión' }).click({ timeout: 8000 });
    await foto(p, 'tel-11-supervision', false);
  });
  await ctx.close();
});
