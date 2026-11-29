/**
 * Interruptor de tema claro / oscuro (tema claro por defecto, como SoftWrench).
 * El tema es la clase `tema-oscuro` en <html>; la paleta vive en src/index.css.
 * Se recuerda en este equipo (localStorage, con try/catch: en modo privado puede fallar).
 */
import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type Tema = 'claro' | 'oscuro';
const CLAVE = 'orbi_tema';

export function temaGuardado(): Tema {
  try {
    return localStorage.getItem(CLAVE) === 'oscuro' ? 'oscuro' : 'claro';
  } catch {
    return 'claro';
  }
}

export function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle('tema-oscuro', tema === 'oscuro');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', tema === 'oscuro' ? '#020617' : '#f3f5f8');
}

/** Se llama en main.tsx antes de dibujar la app, para que no parpadee. */
export function aplicarTemaGuardado() {
  aplicarTema(temaGuardado());
}

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [tema, setTema] = useState<Tema>(temaGuardado);
  const siguiente: Tema = tema === 'oscuro' ? 'claro' : 'oscuro';
  const etiqueta = siguiente === 'oscuro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro';

  const cambiar = () => {
    aplicarTema(siguiente);
    setTema(siguiente);
    try { localStorage.setItem(CLAVE, siguiente); } catch { /* sin almacenamiento: dura hasta recargar */ }
  };

  return (
    <button
      type="button"
      onClick={cambiar}
      aria-label={etiqueta}
      title={etiqueta}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink ${className}`}
    >
      {tema === 'oscuro' ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}
