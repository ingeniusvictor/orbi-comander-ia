/**
 * Pestañas accesibles (role="tablist" / role="tab") con contador opcional.
 * Flechas izquierda/derecha, Inicio y Fin mueven el foco y activan la pestaña (patrón WAI-ARIA).
 * Se usan en OT Center (bandejas) y en la ficha de la OT.
 */
import React, { useRef } from 'react';

export type TabItem<K extends string = string> = {
  id: K;
  label: string;
  /** Contador al lado del nombre (p. ej. OTs por aprobar). */
  count?: number;
  /** Resalta el contador en ámbar (hay trabajo pendiente que requiere atención). */
  alerta?: boolean;
  icon?: React.ReactNode;
};

type Props<K extends string> = {
  tabs: TabItem<K>[];
  value: K | null;
  onChange: (id: K) => void;
  ariaLabel: string;
  /** Prefijo de los id de las pestañas (para aria-controls). */
  idPrefix?: string;
  className?: string;
};

export function tabId(prefix: string, id: string) {
  return `${prefix}-tab-${id}`;
}
export function panelId(prefix: string, id: string) {
  return `${prefix}-panel-${id}`;
}

export default function Tabs<K extends string>({ tabs, value, onChange, ariaLabel, idPrefix = 'tabs', className = '' }: Props<K>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    if (n < 0) return;
    e.preventDefault();
    refs.current[n]?.focus();
    onChange(tabs[n].id);
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={`flex gap-1 overflow-x-auto border-b border-line ${className}`}>
      {tabs.map((t, i) => {
        const activa = t.id === value;
        return (
          <button
            key={t.id}
            ref={el => { refs.current[i] = el; }}
            type="button"
            role="tab"
            id={tabId(idPrefix, t.id)}
            aria-selected={activa}
            aria-controls={panelId(idPrefix, t.id)}
            tabIndex={activa || (value === null && i === 0) ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={e => onKey(e, i)}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors ${
              activa ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:border-line hover:text-ink'
            }`}
          >
            {t.icon && <span aria-hidden="true" className="[&>svg]:h-4 [&>svg]:w-4">{t.icon}</span>}
            <span className="whitespace-nowrap">{t.label}</span>
            {typeof t.count === 'number' && (
              <span
                className={`min-w-6 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums leading-5 ${
                  t.alerta && t.count > 0 ? 'bg-warn/15 text-warn' : activa ? 'bg-accent/15 text-accent' : 'bg-surface-raised text-ink-muted'
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
