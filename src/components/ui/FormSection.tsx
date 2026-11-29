/**
 * Formularios tipo ficha (estructura SoftWrench, más clara):
 *  - FormSection: título de sección + grilla de 1 a 4 columnas.
 *  - Field: etiqueta pequeña sobre el campo. Sin hijos muestra el valor de solo lectura en gris claro.
 *  - inputClass / selectClass / textareaClass: estilos únicos de controles para PC.
 */
import React, { useId } from 'react';

export const inputClass =
  'w-full min-h-10 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink outline-none ' +
  'placeholder:text-ink-muted/70 focus:border-accent disabled:cursor-not-allowed disabled:opacity-60';
export const selectClass = `${inputClass} pr-8`;
export const textareaClass = `${inputClass} min-h-20 py-2 leading-relaxed resize-y`;

const COLS: Record<1 | 2 | 3 | 4, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

type SectionProps = {
  titulo: string;
  descripcion?: React.ReactNode;
  columnas?: 1 | 2 | 3 | 4;
  /** Acciones a la derecha del título. */
  acciones?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
};

export function FormSection({ titulo, descripcion, columnas = 3, acciones, children, className = '' }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`rounded-[var(--radius-card)] border border-line bg-surface p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={id} className="text-base font-semibold text-ink">{titulo}</h3>
          {descripcion && <p className="mt-0.5 text-sm text-ink-muted text-pretty">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      <div className={`grid gap-x-5 gap-y-4 ${COLS[columnas]}`}>{children}</div>
    </section>
  );
}

type FieldProps = {
  label: string;
  /** Valor de solo lectura (cuando no hay hijos). */
  value?: React.ReactNode;
  /** Columnas que ocupa en la grilla. "full" = todo el ancho. */
  span?: 1 | 2 | 3 | 'full';
  /** Texto de ayuda bajo el campo. */
  hint?: React.ReactNode;
  /** Letra de código (número de OT, tag de equipo). */
  mono?: boolean;
  children?: React.ReactNode | ((id: string) => React.ReactNode);
  className?: string;
};

const SPAN: Record<string, string> = {
  1: '',
  2: 'sm:col-span-2',
  3: 'sm:col-span-2 lg:col-span-3',
  full: 'col-span-full',
};

/** Campo con etiqueta. Si `children` es una función recibe el id para enlazar la etiqueta con el control. */
export function Field({ label, value, span = 1, hint, mono, children, className = '' }: FieldProps) {
  const id = useId();
  const control = typeof children === 'function' ? children(id) : children;
  const soloLectura = children === undefined;
  const vacio = value === undefined || value === null || value === '';
  return (
    <div className={`min-w-0 ${SPAN[String(span)]} ${className}`}>
      {soloLectura ? (
        <>
          <div className="mb-1 text-xs font-medium text-ink-muted">{label}</div>
          <div
            className={`flex min-h-10 items-center rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 py-2 text-sm ${
              vacio ? 'text-ink-muted' : 'text-ink'
            } ${mono ? 'font-mono' : ''}`}
          >
            <span className="min-w-0 break-words">{vacio ? '—' : value}</span>
          </div>
        </>
      ) : (
        <>
          <label htmlFor={typeof children === 'function' ? id : undefined} className="mb-1 block text-xs font-medium text-ink-muted">
            {label}
          </label>
          {control}
        </>
      )}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export default FormSection;
