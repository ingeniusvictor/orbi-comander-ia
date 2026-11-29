/**
 * Encabezado de página común (estructura tipo SoftWrench):
 *  - título grande
 *  - migas de pan debajo ("Inicio / OT Center / Por aprobar")
 *  - "Registros encontrados: N" a la derecha cuando la vista es una lista
 *  - barra de herramientas con las acciones de la página
 *  - children debajo (pestañas, filtros)
 * Solo usa tokens de color, funciona en tema claro y oscuro.
 */
import React from 'react';

type Props = {
  titulo: string;
  migas?: string[];
  registros?: number;
  acciones?: React.ReactNode;
  children?: React.ReactNode;
};

export default function PageHeader({ titulo, migas, registros, acciones, children }: Props) {
  return (
    <header className="mb-6 border-b border-line pb-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[1.75rem] leading-tight text-balance">
            {titulo}
          </h1>
          {migas && migas.length > 0 && (
            <nav aria-label="Ruta" className="mt-1">
              <ol className="flex flex-wrap items-center text-sm text-ink-muted">
                {migas.map((m, i) => (
                  <li key={`${m}-${i}`} className="flex items-center">
                    {i > 0 && <span aria-hidden="true" className="px-1.5 text-ink-subtle">/</span>}
                    <span className={i === migas.length - 1 ? 'text-ink font-medium' : undefined}>{m}</span>
                  </li>
                ))}
              </ol>
            </nav>
          )}
        </div>
        {typeof registros === 'number' && (
          <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
            Registros encontrados: <span className="font-semibold text-ink">{registros.toLocaleString('es-CL')}</span>
          </p>
        )}
      </div>
      {acciones && (
        <div role="toolbar" aria-label="Acciones de la página" className="mt-4 flex flex-wrap items-center gap-2">
          {acciones}
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}
