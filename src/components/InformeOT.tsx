/**
 * Informe de la OT para imprimir o guardar como PDF (A4).
 *
 * Reúne en un documento lo que la ficha reparte en pestañas: datos, diagnóstico, codificación de falla,
 * checklist, horas, permisos, historial de estados, revisión y todas las fotos con su descripción.
 *
 * Fotos: una OT anual puede tener cientos. Antes de imprimir, cada foto se reduce en el equipo
 * (lado mayor 900 px, JPEG) para que el PDF no pese cientos de MB; se preparan de a 4 y se muestra el
 * avance. Se puede imprimir sin fotos. El informe se dibuja fuera de la app (portal) y, al imprimir,
 * solo él aparece en el papel.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { OT, PTW, Planta } from '../types';
import { softwrenchCodeOf } from '../domain/otStateMachine';
import Button from './ui/Button';

const LADO_MAXIMO = 900;
const CALIDAD = 0.72;
const EN_PARALELO = 4;

const TIPO_FOTO: Record<string, string> = {
  before: 'Antes', during: 'Durante', after: 'Después', hse: 'Seguridad', quality: 'Calidad', close: 'Cierre', spare: 'Repuesto', tool: 'Herramienta',
};

interface FotoInforme { key: string; url: string; grupo: string; titulo: string; detalle: string }

interface Props {
  ot: OT;
  plantas: Planta[];
  permisos: PTW[];
  generadoPor: string;
  onClose: () => void;
}

/** Todas las fotos reales de la OT: evidencias y fotos por pregunta del checklist. */
export function fotosDeLaOT(ot: OT): FotoInforme[] {
  const fotos: FotoInforme[] = [];
  for (const ev of ot.evidencePack ?? []) {
    if (!ev.fileUrl) continue;
    fotos.push({
      key: ev.evidenceId,
      url: ev.fileUrl,
      grupo: TIPO_FOTO[ev.type] ?? 'Otras',
      titulo: ev.label || ev.description || 'Foto',
      detalle: [ev.label && ev.description && ev.description !== ev.label ? ev.description : '', ev.uploadedBy, fechaHora(ev.uploadedAt)].filter(Boolean).join(' · '),
    });
  }
  (ot.checklistExecution ?? []).forEach((c, i) => {
    (c.fotos ?? []).forEach((f, j) => {
      fotos.push({ key: `chk-${i}-${f.fileId}`, url: f.url, grupo: 'Checklist', titulo: c.item, detalle: `Pregunta ${i + 1}${(c.fotos?.length ?? 0) > 1 ? `, foto ${j + 1}` : ''}` });
    });
  });
  return fotos;
}

function fechaHora(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fecha(s?: string): string {
  if (!s) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
}

async function reducir(url: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(url, { credentials: 'same-origin', signal });
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  const img = await createImageBitmap(blob);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * escala));
  canvas.height = Math.max(1, Math.round(img.height * escala));
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const reducido = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', CALIDAD));
  return URL.createObjectURL(reducido ?? blob);
}

export default function InformeOT({ ot, plantas, permisos, generadoPor, onClose }: Props) {
  const fotos = useMemo(() => fotosDeLaOT(ot), [ot]);
  const [conFotos, setConFotos] = useState(true);
  const [listas, setListas] = useState<Record<string, string>>({});
  const [fallidas, setFallidas] = useState(0);
  const urlsRef = useRef<string[]>([]);

  // Preparar fotos reducidas (una sola vez por informe)
  useEffect(() => {
    if (!conFotos || fotos.length === 0) return;
    const ctrl = new AbortController();
    let i = 0;
    const trabajador = async () => {
      while (i < fotos.length && !ctrl.signal.aborted) {
        const f = fotos[i++];
        if (listas[f.key]) continue;
        try {
          const u = await reducir(f.url, ctrl.signal);
          urlsRef.current.push(u);
          setListas(prev => ({ ...prev, [f.key]: u }));
        } catch {
          if (!ctrl.signal.aborted) setFallidas(n => n + 1);
        }
      }
    };
    void Promise.all(Array.from({ length: EN_PARALELO }, trabajador));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conFotos, fotos]);

  useEffect(() => {
    document.body.classList.add('con-informe-ot');
    return () => {
      document.body.classList.remove('con-informe-ot');
      urlsRef.current.forEach(u => URL.revokeObjectURL(u));
    };
  }, []);

  const preparadas = Object.keys(listas).length;
  const listo = !conFotos || preparadas + fallidas >= fotos.length;
  const planta = plantas.find(p => p.id === ot.plantaId);
  const historial = ot.lifecycleHistory ?? [];
  const checklist = ot.checklistExecution ?? [];
  const horas = ot.laborLines ?? [];
  const totalHoras = horas.reduce((s, l) => s + (l.horas || 0), 0);
  const grupos = useMemo(() => {
    const orden = ['Antes', 'Durante', 'Después', 'Checklist', 'Cierre', 'Seguridad', 'Calidad', 'Repuesto', 'Herramienta', 'Otras'];
    const m = new Map<string, FotoInforme[]>();
    for (const f of fotos) m.set(f.grupo, [...(m.get(f.grupo) ?? []), f]);
    return [...m.entries()].sort((a, b) => orden.indexOf(a[0]) - orden.indexOf(b[0]));
  }, [fotos]);

  const contenido = (
    <div id="informe-ot" className="fixed inset-0 z-[100] overflow-auto bg-slate-200 print:static print:overflow-visible print:bg-white">
      {/* Barra (no se imprime) */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-slate-300 bg-white px-4 py-3 shadow-sm print:hidden">
        <p className="mr-auto text-sm font-semibold text-slate-900">Informe de la OT {ot.codigo}</p>
        {fotos.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4" checked={conFotos} onChange={e => setConFotos(e.target.checked)} />
            Incluir fotos ({fotos.length})
          </label>
        )}
        <span className="text-sm text-slate-600" role="status" aria-live="polite">
          {conFotos && fotos.length > 0 && (listo
            ? `${preparadas} fotos listas${fallidas ? `, ${fallidas} no se pudieron cargar` : ''}`
            : `Preparando fotos: ${preparadas + fallidas} de ${fotos.length}…`)}
        </span>
        <Button variant="primary" icon={<Printer />} disabled={!listo} onClick={() => window.print()}>Imprimir o guardar PDF</Button>
        <Button variant="ghost" icon={<X />} onClick={onClose}>Cerrar</Button>
      </div>

      {/* Documento */}
      <article className="informe-ot mx-auto my-6 max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[10.5pt] leading-snug text-slate-900 shadow print:my-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-3">
          <div>
            <p className="text-[9pt] font-semibold uppercase tracking-wide text-slate-500">ORBI O&amp;M Work Center · Informe de orden de trabajo</p>
            <h1 className="mt-1 font-display text-[18pt] font-bold leading-tight">{ot.codigo}</h1>
            <p className="text-[11pt]">{ot.plantaNombre} · {ot.activo}</p>
          </div>
          <div className="text-right text-[9.5pt]">
            <p><b>Estado:</b> {ot.estado} ({softwrenchCodeOf(ot.estado)})</p>
            <p><b>Tipo:</b> {ot.tipo} · <b>Prioridad:</b> {ot.prioridad}</p>
            {planta?.cliente && <p><b>Cliente:</b> {planta.cliente}</p>}
          </div>
        </header>

        <Seccion titulo="Datos generales">
          <Datos filas={[
            ['Planta', ot.plantaNombre], ['Activo', ot.activo],
            ['Técnico responsable', ot.responsable || '—'], ['Supervisor', ot.supervisor || '—'],
            ['Origen', ot.origen || '—'], ['Criticidad', ot.criticidad || '—'],
            ['Inicio', fecha(ot.fechaInicio)], ['Fecha límite', fecha(ot.fechaLimite)],
            ['Programada', fecha(ot.fechaProgramada)], ['Completada', fecha(ot.fechaCierre)],
            ['HH estimadas', String(ot.hhEstimadas ?? '—')], ['HH registradas', String(ot.hhReales ?? '—')],
            ...(ot.softwrench?.wonum ? [["OT SoftWrench", ot.softwrench.wonum] as [string, string]] : []),
          ]} />
          {ot.observaciones && <p className="mt-2"><b>Descripción:</b> {ot.observaciones}</p>}
        </Seccion>

        {(ot.diagnosticoFinalTerreno || ot.accionRealizadaTerreno || ot.codigoFalla) && (
          <Seccion titulo="Trabajo realizado">
            {ot.diagnosticoFinalTerreno && <p><b>Qué se encontró:</b> {ot.diagnosticoFinalTerreno}</p>}
            {ot.accionRealizadaTerreno && <p className="mt-1"><b>Qué se hizo:</b> {ot.accionRealizadaTerreno}</p>}
            {ot.codigoFalla && (
              <p className="mt-1"><b>Codificación de falla:</b> problema {ot.codigoFalla.problema} · causa {ot.codigoFalla.causa} · acción {ot.codigoFalla.accion}</p>
            )}
          </Seccion>
        )}

        {checklist.length > 0 && (
          <Seccion titulo={`Checklist (${checklist.length} puntos)`}>
            <Tabla encabezados={['#', 'Punto', 'Resultado', 'Observación', 'Fotos']} filas={checklist.map((c, i) => [
              String(i + 1), c.item,
              c.hallazgo ? 'Hallazgo' : c.noAplica ? 'No aplica' : c.completado ? 'Hecho' : 'Pendiente',
              c.observacion || '—', String(c.fotos?.length || 0),
            ])} />
          </Seccion>
        )}

        {horas.length > 0 && (
          <Seccion titulo={`Horas hombre registradas (${totalHoras.toLocaleString('es-CL')} HH)`}>
            <Tabla encabezados={['Fecha', 'Técnico', 'Inicio', 'Término', 'HH', 'Actividad']} filas={horas.map(l => [
              fecha(l.fecha), l.tecnico, l.horaInicio, l.horaFin, l.horas.toLocaleString('es-CL'), l.actividad || '—',
            ])} />
            <p className="mt-1 text-[8.5pt] text-slate-500">Horas referenciales para la gestión de la OT; no constituyen registro de asistencia ni remuneración.</p>
          </Seccion>
        )}

        {permisos.length > 0 && (
          <Seccion titulo="Permisos de trabajo">
            <Tabla encabezados={['Permiso', 'Estado']} filas={permisos.map(p => [p.codigo, p.estado])} />
          </Seccion>
        )}

        {(ot.completadaPor || ot.motivoQA || (ot.approvals?.length ?? 0) > 0) && (
          <Seccion titulo="Revisión">
            {ot.motivoQA && <p><b>Motivo de revisión QA:</b> {ot.motivoQA}</p>}
            {ot.completadaPor && <p><b>Completada por:</b> {ot.completadaPor}{ot.fechaCierre ? `, ${fecha(ot.fechaCierre)}` : ''}</p>}
            {(ot.approvals?.length ?? 0) > 0 && (
              <Tabla encabezados={['Revisión', 'Nombre', 'Fecha', 'Comentario']} filas={(ot.approvals ?? []).map(a => [a.rol, a.nombre, fechaHora(a.fecha) || a.fecha, a.comentario || '—'])} />
            )}
          </Seccion>
        )}

        {historial.length > 0 && (
          <Seccion titulo="Historial de estados">
            <Tabla encabezados={['Fecha', 'Estado', 'Usuario', 'Comentario']} filas={historial.map(h => [
              fechaHora(h.fecha) || h.fecha, h.estadoNuevo, h.usuario, h.comentario || '—',
            ])} />
          </Seccion>
        )}

        {conFotos && fotos.length > 0 && (
          <section className="mt-5">
            <h2 className="border-b border-slate-400 pb-1 font-display text-[12pt] font-semibold">Registro fotográfico ({fotos.length} fotos)</h2>
            {grupos.map(([grupo, lista]) => (
              <div key={grupo} className="mt-3">
                <h3 className="text-[10pt] font-semibold text-slate-700">{grupo} ({lista.length})</h3>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {lista.map(f => (
                    <figure key={f.key} className="break-inside-avoid border border-slate-300 p-1">
                      <div className="flex h-[52mm] items-center justify-center bg-slate-100">
                        {listas[f.key]
                          ? <img src={listas[f.key]} alt={f.titulo} className="max-h-full max-w-full object-contain" />
                          : <span className="text-[8pt] text-slate-500">Foto no disponible</span>}
                      </div>
                      <figcaption className="mt-1 text-[8pt] leading-tight">
                        <span className="font-semibold">{f.titulo}</span>
                        {f.detalle && <span className="block text-slate-600">{f.detalle}</span>}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="mt-8 grid break-inside-avoid grid-cols-2 gap-10 text-[9pt]">
          {[['Técnico responsable', ot.responsable], ['Revisó y completó', ot.completadaPor || ot.supervisor]].map(([rol, nombre]) => (
            <div key={rol}>
              <div className="h-14 border-b border-slate-500" />
              <p className="mt-1 font-semibold">{nombre || ' '}</p>
              <p className="text-slate-600">{rol}</p>
            </div>
          ))}
        </section>

        <footer className="mt-6 border-t border-slate-300 pt-2 text-[8pt] text-slate-500">
          Generado el {new Date().toLocaleString('es-CL')} por {generadoPor} desde ORBI O&amp;M Work Center.
        </footer>
      </article>
    </div>
  );

  return createPortal(contenido, document.body);
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 break-inside-avoid-page">
      <h2 className="mb-1.5 border-b border-slate-400 pb-1 font-display text-[12pt] font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Datos({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-0.5">
      {filas.map(([k, v]) => (
        <div key={k} className="flex gap-2">
          <dt className="w-36 shrink-0 text-slate-600">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Tabla({ encabezados, filas }: { encabezados: string[]; filas: string[][] }) {
  return (
    <table className="w-full border-collapse text-[9pt]">
      <thead>
        <tr>{encabezados.map(h => <th key={h} className="border border-slate-300 bg-slate-100 px-1.5 py-1 text-left font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i} className="break-inside-avoid">
            {f.map((c, j) => <td key={j} className="border border-slate-300 px-1.5 py-0.5 align-top">{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
