/**
 * 17I — Conexión IA (MCP): cada persona crea sus tokens para conectar un asistente de IA
 * (Claude, ChatGPT, Gemini u otro cliente MCP) a ORBI. La IA actúa con el rol de la persona.
 * El token se muestra una sola vez; se puede revocar en cualquier momento.
 */
import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plug, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../data/serverSync';
import { notify } from './Toaster';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { FormSection, inputClass, selectClass } from './ui/FormSection';
import { Badge } from './ui/StatusBadge';

interface TokenInfo {
  id: number;
  nombre: string;
  alcance: 'lectura' | 'escritura';
  creadoEn: string;
  expiraEn: string;
  ultimoUso: string | null;
  revocadoEn: string | null;
}

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

function estadoToken(t: TokenInfo): { texto: string; tono: 'ok' | 'neutral' | 'danger' } {
  if (t.revocadoEn) return { texto: 'Revocado', tono: 'danger' };
  if (t.expiraEn <= new Date().toISOString()) return { texto: 'Vencido', tono: 'neutral' };
  return { texto: 'Activo', tono: 'ok' };
}

function Copiable({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 pr-24 font-mono text-xs text-ink whitespace-pre-wrap break-all">{texto}</pre>
      <Button size="sm" variant="ghost" className="absolute right-2 top-2" icon={copiado ? <Check /> : <Copy />} aria-label={`Copiar ${etiqueta}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(texto);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            notify('No se pudo copiar; selecciona el texto y cópialo a mano.');
          }
        }}>
        {copiado ? 'Copiado' : 'Copiar'}
      </Button>
    </div>
  );
}

export default function ConexionIA({ userRole }: { userRole: string }) {
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [nombre, setNombre] = useState('');
  const [alcance, setAlcance] = useState<'lectura' | 'escritura'>('lectura');
  const [dias, setDias] = useState(90);
  const [nuevo, setNuevo] = useState<{ token: string; info: TokenInfo } | null>(null);
  const [revocando, setRevocando] = useState<number | null>(null);
  const [cargando, setCargando] = useState(false);
  const urlMcp = `${window.location.origin}/mcp`;
  const soloLectura = userRole === 'LECTURA_CLIENTE';

  const cargar = async () => {
    try {
      setTokens((await api<{ tokens: TokenInfo[] }>('/tokens')).tokens);
    } catch (e) {
      notify(`No se pudo cargar la lista de tokens: ${(e as Error).message}`);
    }
  };
  useEffect(() => { void cargar(); }, []);

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    try {
      const r = await api<{ token: string; info: TokenInfo }>('/tokens', { method: 'POST', body: JSON.stringify({ nombre, alcance, dias }) });
      setNuevo(r);
      setNombre('');
      await cargar();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setCargando(false);
    }
  };

  const revocar = async (id: number) => {
    try {
      await api(`/tokens/${id}`, { method: 'DELETE' });
      setRevocando(null);
      if (nuevo?.info.id === id) setNuevo(null);
      notify('Token revocado: el asistente ya no puede entrar con él.');
      await cargar();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const t = nuevo?.token ?? 'orbi_…';

  return (
    <div className="space-y-5">
      <PageHeader titulo="Conexión IA" migas={['Inicio', 'Conexión IA']} />

      <FormSection titulo="Conecta tu asistente de IA a ORBI" columnas={1}
        descripcion="Con un token, Claude, ChatGPT, Gemini u otro asistente compatible con MCP puede consultar tus OTs y, si lo permites, crearlas, asignarlas, cambiarlas de estado, registrar horas y comentar.">
        <ul className="grid gap-2 text-sm text-ink sm:grid-cols-3">
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />El asistente actúa con tu usuario y tus permisos: ve y hace solo lo que tú puedes.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />Cada cambio queda en el Registro de Auditoría como "vía IA" con el nombre del token.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />El token vence solo y puedes revocarlo cuando quieras. No hay herramientas para borrar.</li>
        </ul>
      </FormSection>

      <FormSection titulo="Crear un token" columnas={1}>
        <form onSubmit={crear} className="grid gap-4 sm:grid-cols-[1fr_12rem_10rem_auto] sm:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Nombre (para reconocerlo)</span>
            <input className={inputClass} value={nombre} onChange={e => setNombre(e.target.value)} maxLength={60} placeholder='Ej.: "Claude de mi notebook"' required />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Permiso</span>
            <select className={selectClass} value={alcance} onChange={e => setAlcance(e.target.value as 'lectura' | 'escritura')}>
              <option value="lectura">Solo consultar</option>
              {!soloLectura && <option value="escritura">Consultar y modificar</option>}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Vigencia</span>
            <select className={selectClass} value={dias} onChange={e => setDias(Number(e.target.value))}>
              {[7, 30, 90, 180, 365].map(d => <option key={d} value={d}>{d} días</option>)}
            </select>
          </label>
          <Button type="submit" variant="primary" icon={<KeyRound />} disabled={cargando || !nombre.trim()}>Crear token</Button>
        </form>
      </FormSection>

      {nuevo && (
        <FormSection titulo={`Token "${nuevo.info.nombre}" creado`} columnas={1}
          descripcion="Cópialo ahora: por seguridad no se vuelve a mostrar. Trátalo como una contraseña; quien lo tenga puede usar ORBI con tus permisos.">
          <Copiable texto={nuevo.token} etiqueta="token" />
        </FormSection>
      )}

      <FormSection titulo="Cómo conectarlo" columnas={1} descripcion={<>Dirección del servidor MCP: <span className="font-mono text-ink">{urlMcp}</span></>}>
        <div className="space-y-4 text-sm text-ink">
          <div>
            <p className="font-semibold">Claude Code (terminal)</p>
            <Copiable etiqueta="comando de Claude Code" texto={`claude mcp add --transport http orbi ${urlMcp} --header "Authorization: Bearer ${t}"`} />
          </div>
          <div>
            <p className="font-semibold">Gemini CLI (archivo ~/.gemini/settings.json)</p>
            <Copiable etiqueta="configuración de Gemini CLI" texto={JSON.stringify({ mcpServers: { orbi: { httpUrl: urlMcp, headers: { Authorization: `Bearer ${t}` } } } }, null, 2)} />
          </div>
          <div>
            <p className="font-semibold">Claude Desktop (archivo claude_desktop_config.json, con el puente mcp-remote; requiere Node)</p>
            <Copiable etiqueta="configuración de Claude Desktop" texto={JSON.stringify({ mcpServers: { orbi: { command: 'npx', args: ['-y', 'mcp-remote', urlMcp, '--header', 'Authorization:${ORBI_TOKEN}', ...(urlMcp.startsWith('http:') ? ['--allow-http'] : [])], env: { ORBI_TOKEN: `Bearer ${t}` } } } }, null, 2)} />
          </div>
          <p className="flex gap-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-ink-muted">
            <Plug className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ChatGPT, claude.ai y Gemini en la web se conectan desde sus propios servidores: necesitan ORBI publicado en internet con HTTPS y un inicio de sesión con OAuth. Eso se habilita cuando ORBI quede en el servidor de la empresa.
          </p>
        </div>
      </FormSection>

      <FormSection titulo="Mis tokens" columnas={1}>
        {tokens.length === 0 ? <p className="text-sm text-ink-muted">Aún no creas tokens.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">Mis tokens de conexión IA</caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  {['Nombre', 'Permiso', 'Estado', 'Creado', 'Vence', 'Último uso', ''].map(h => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {tokens.map(tk => {
                  const est = estadoToken(tk);
                  return (
                    <tr key={tk.id} className="border-b border-line last:border-0">
                      <td className="px-2 py-2 font-medium text-ink">{tk.nombre}</td>
                      <td className="px-2 py-2">{tk.alcance === 'escritura' ? 'Consultar y modificar' : 'Solo consultar'}</td>
                      <td className="px-2 py-2"><Badge tono={est.tono}>{est.texto}</Badge></td>
                      <td className="px-2 py-2 text-ink-muted">{fecha(tk.creadoEn)}</td>
                      <td className="px-2 py-2 text-ink-muted">{fecha(tk.expiraEn)}</td>
                      <td className="px-2 py-2 text-ink-muted">{fecha(tk.ultimoUso)}</td>
                      <td className="px-2 py-2 text-right">
                        {est.texto === 'Activo' && (revocando === tk.id ? (
                          <span className="inline-flex gap-2">
                            <Button size="sm" variant="danger" onClick={() => void revocar(tk.id)}>Confirmar</Button>
                            <Button size="sm" variant="ghost" onClick={() => setRevocando(null)}>No</Button>
                          </span>
                        ) : (
                          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setRevocando(tk.id)}>Revocar</Button>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </FormSection>
    </div>
  );
}
