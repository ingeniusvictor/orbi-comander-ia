/**
 * Diálogos propios en lugar de confirm() y prompt() del navegador (17L).
 * Los nativos bloquean la pantalla, no siguen el tema, se ven distintos en cada navegador
 * y en el teléfono pueden quedar ocultos. Uso:
 *   if (!(await confirmar({ titulo: '¿Eliminar el permiso?', accion: 'Eliminar', peligro: true }))) return;
 *   const motivo = await pedirTexto({ titulo: 'Motivo de la devolución', minimo: 5 });
 *   const codigo = await elegirOpcion({ titulo: 'Motivo de la pausa', opciones: [{ valor, texto }] });
 * Cada función devuelve una promesa: null (o false) si la persona cancela.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import Button from './ui/Button';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';

const EVENT = 'orbi:dialogo';

type Pedido =
  | { tipo: 'confirmar'; titulo: string; mensaje?: string; accion?: string; peligro?: boolean; responder: (v: boolean) => void }
  | { tipo: 'texto'; titulo: string; mensaje?: string; etiqueta?: string; inicial?: string; minimo?: number; largo?: boolean; accion?: string; responder: (v: string | null) => void }
  | { tipo: 'opcion'; titulo: string; mensaje?: string; etiqueta?: string; opciones: { valor: string; texto: string }[]; inicial?: string; accion?: string; responder: (v: string | null) => void };

type SinResponder<T> = T extends unknown ? Omit<T, 'tipo' | 'responder'> : never;

function abrir(p: Pedido) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: p }));
}

export function confirmar(o: SinResponder<Extract<Pedido, { tipo: 'confirmar' }>>): Promise<boolean> {
  return new Promise(res => abrir({ ...o, tipo: 'confirmar', responder: res }));
}

export function pedirTexto(o: SinResponder<Extract<Pedido, { tipo: 'texto' }>>): Promise<string | null> {
  return new Promise(res => abrir({ ...o, tipo: 'texto', responder: res }));
}

export function elegirOpcion(o: SinResponder<Extract<Pedido, { tipo: 'opcion' }>>): Promise<string | null> {
  return new Promise(res => abrir({ ...o, tipo: 'opcion', responder: res }));
}

export default function DialogoHost() {
  const [cola, setCola] = useState<Pedido[]>([]);
  useEffect(() => {
    const onPedido = (e: Event) => setCola(prev => [...prev, (e as CustomEvent<Pedido>).detail]);
    window.addEventListener(EVENT, onPedido);
    return () => window.removeEventListener(EVENT, onPedido);
  }, []);
  const actual = cola[0];
  if (!actual) return null;
  const cerrar = () => setCola(prev => prev.slice(1));
  return <React.Fragment key={cola.length + actual.titulo}><Dialogo pedido={actual} alCerrar={cerrar} /></React.Fragment>;
}

function Dialogo({ pedido, alCerrar }: { pedido: Pedido; alCerrar: () => void }) {
  const idTitulo = useId();
  const idCampo = useId();
  const [valor, setValor] = useState(pedido.tipo === 'confirmar' ? '' : pedido.inicial ?? (pedido.tipo === 'opcion' ? pedido.opciones[0]?.valor ?? '' : ''));
  const foco = useRef<HTMLElement | null>(null);
  const anterior = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    foco.current?.focus();
    const previo = anterior.current;
    return () => { if (previo instanceof HTMLElement) previo.focus(); };
  }, []);

  const responder = (aceptado: boolean) => {
    if (pedido.tipo === 'confirmar') pedido.responder(aceptado);
    else pedido.responder(aceptado ? valor.trim() : null);
    alCerrar();
  };
  const minimo = pedido.tipo === 'texto' ? pedido.minimo ?? 1 : pedido.tipo === 'opcion' ? 1 : 0;
  const valido = pedido.tipo === 'confirmar' || valor.trim().length >= minimo;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-page/80 p-4 backdrop-blur-sm"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); responder(false); } }}>
      <form role={pedido.tipo === 'confirmar' ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={idTitulo}
        onSubmit={e => { e.preventDefault(); if (valido) responder(true); }}
        className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-2xl">
        <h2 id={idTitulo} className="text-base font-semibold text-ink text-pretty">{pedido.titulo}</h2>
        {pedido.mensaje && <p className="mt-2 whitespace-pre-line text-sm text-ink-muted text-pretty">{pedido.mensaje}</p>}

        {pedido.tipo === 'texto' && (
          <div className="mt-4">
            {pedido.etiqueta && <label htmlFor={idCampo} className="mb-1 block text-xs font-medium text-ink-muted">{pedido.etiqueta}</label>}
            {pedido.largo ? (
              <textarea id={idCampo} ref={el => { foco.current = el; }} className={textareaClass} rows={3} value={valor} maxLength={1000}
                aria-label={pedido.etiqueta ? undefined : pedido.titulo} onChange={e => setValor(e.target.value)} />
            ) : (
              <input id={idCampo} ref={el => { foco.current = el; }} className={inputClass} value={valor} maxLength={300}
                aria-label={pedido.etiqueta ? undefined : pedido.titulo} onChange={e => setValor(e.target.value)} />
            )}
            {minimo > 1 && <p className="mt-1 text-xs text-ink-muted">Mínimo {minimo} caracteres.</p>}
          </div>
        )}
        {pedido.tipo === 'opcion' && (
          <div className="mt-4">
            <label htmlFor={idCampo} className="mb-1 block text-xs font-medium text-ink-muted">{pedido.etiqueta ?? 'Elige una opción'}</label>
            <select id={idCampo} ref={el => { foco.current = el; }} className={selectClass} value={valor} onChange={e => setValor(e.target.value)}>
              {pedido.opciones.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          {/* En una acción peligrosa el foco parte en Cancelar, para que un Enter no la ejecute por error */}
          <Button variant="ghost" onClick={() => responder(false)} autoFocus={pedido.tipo === 'confirmar' && pedido.peligro}>Cancelar</Button>
          <Button type="submit" variant={pedido.tipo === 'confirmar' && pedido.peligro ? 'danger' : 'primary'} disabled={!valido}
            autoFocus={pedido.tipo === 'confirmar' && !pedido.peligro}>
            {pedido.accion ?? (pedido.tipo === 'confirmar' ? 'Aceptar' : 'Guardar')}
          </Button>
        </div>
      </form>
    </div>
  );
}
