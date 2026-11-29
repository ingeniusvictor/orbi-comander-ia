/** Código siguiente de una OT manual: OT-AAAA-NNN con el año de hoy y el mayor número usado + 1. */
export function siguienteCodigo(codigos: Iterable<string>, hoy: string): string {
  const anio = hoy.slice(0, 4);
  const re = new RegExp(`^OT-${anio}-(\\d+)$`);
  let max = 0;
  for (const c of codigos) {
    const m = re.exec(c);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `OT-${anio}-${String(max + 1).padStart(3, '0')}`;
}
