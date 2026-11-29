# Flujo de una OT en ORBI

Esta guía explica, en simple, cómo avanza una orden de trabajo (OT) en ORBI: quién la crea, quién la hace y quién la da por terminada. Es el mismo flujo que usa hoy la operación.

## Quién hace qué

| Rol en ORBI | Qué hace con las OTs |
|---|---|
| **Supervisor de terreno** | Jefe directo del personal de terreno. Crea OTs y se las asigna a sus técnicos o ingenieros. Revisa lo que terminaron y lo deja **Completada**. |
| **Técnico / Ingeniero de O&M** | Ejecuta las OTs que tiene asignadas, desde el teléfono o el computador. Las inicia, las pausa si algo lo impide y avisa cuando terminó. Técnico e ingeniero tienen los mismos permisos; jefatura suele asignar al ingeniero los casos más complejos. |
| **Jefe de terreno** | Ve el estado de todo el flujo y delega en los supervisores. También puede crear OTs. Aprueba solo las OTs mayores que significan un **gasto extra**. |
| **Coordinador O&M** | Contacto con contratistas y mandante (cotizaciones, compras, subcontratos). Crea OTs y participa en la **Revisión QA**. |
| **Analista O&M** | Analiza la producción y las fallas que pueden generar multas por contrato. Crea OTs para el supervisor de la planta (sin técnico) y participa en la **Revisión QA**. Ve todas las OTs. |
| **Centro de Control** | Monitorea 24/7 reconectadores, comunicaciones y equipos. Crea OTs, incluso emergencias asignadas directo a un técnico en fines de semana o feriados. Ve todas las OTs, pero no las completa ni aprueba gastos. |
| **Planificación** | Crea OTs y los planes preventivos. |
| **Gerencia** | Ve todo y, igual que el jefe de terreno, puede aprobar gastos extra. |

## Los estados

1. **Por asignar**: la OT existe pero aún no tiene técnico. Le llega al supervisor de la planta, que elige a quién se la da.
2. **Asignada** o **Programada**: ya tiene técnico (Programada, además, tiene fecha).
3. **En progreso**: el técnico empezó el trabajo.
4. **Pausada**: el técnico tuvo que detenerse (falta un repuesto, no hay acceso, mal clima…). Siempre se indica el motivo. Cuando puede seguir, la **reanuda** y vuelve a "En progreso".
5. Al terminar, el técnico elige una de dos opciones:
   - **Por revisar**: el trabajo está hecho y el supervisor solo debe verificarlo.
   - **Revisión QA**: el trabajo está hecho, pero se encontró un problema más complejo que necesita una revisión más profunda. El técnico debe escribir cuál es el problema.
6. **Completada**: es el final. La OT cuenta para los indicadores.
   - Desde "Por revisar", el supervisor la completa, la pasa a Revisión QA o la **devuelve a terreno** con un motivo.
   - Desde "Revisión QA", la puede completar o devolver el supervisor, el coordinador o el analista. Queda registrado quién fue. Si el problema necesita otro trabajo, desde ahí mismo se crea un correctivo de seguimiento.

**Nueva (Por aprobar)**: solo para las OTs marcadas **"Requiere aprobación de jefatura (gasto extra)"**. Esperan a que el jefe de terreno o gerencia las apruebe. El resto de las OTs no espera ninguna aprobación.

Ya no hay tres firmas para cerrar: un supervisor completa la OT en un solo paso. Lo que sí se sigue exigiendo antes de completar: checklist y fotos obligatorias, horas registradas, validaciones de HSE o Calidad cuando corresponden, ningún escalamiento grave abierto y, en correctivos y emergencias, la codificación de la falla (problema, causa y acción).

## Dónde se ve cada cosa

- **OT Center → Por asignar**: OTs sin técnico. El supervisor ve primero las de sus plantas (puede ver todas) y asigna técnico y fecha.
- **OT Center → Por revisar**: OTs terminadas en terreno, con los días que llevan esperando (la meta es 3 días). Se pueden completar varias a la vez.
- **OT Center → Por aprobar**: solo los gastos extra.
- **Inicio**: las cuatro cifras del día (Por asignar, Por revisar, Vencidas y Por aprobar) y el flujo completo de OTs.
- **Vista Terreno**: el técnico ve sus OTs con botones grandes (Iniciar, Pausar, Reanudar y Terminar). En un computador, su lista queda a la izquierda y la OT completa a la derecha.

## Ejemplo 1: emergencia del Centro de Control en fin de semana

Sábado, 03:10. El Centro de Control ve que se abrió el reconectador de la planta. Crea una OT de **emergencia** y la asigna directo al técnico de turno: nace **Asignada**, sin esperar a nadie.

1. El técnico la ve en su teléfono, llega a la planta y toca **Iniciar trabajo**: queda **En progreso**.
2. Encuentra que un rayo dañó la línea. Repone el reconectador y anota qué encontró, qué hizo, sus horas y la codificación de la falla.
3. Toca **Terminar: enviar a revisión del supervisor**: queda **Por revisar**.
4. El lunes, el supervisor revisa la bandeja "Por revisar", ve lo registrado y la deja **Completada**.

Si el técnico hubiera visto algo más grave (por ejemplo, un transformador con daño), habría elegido **Terminar: requiere revisión QA** describiendo el problema. El coordinador o el analista lo revisan y deciden si hace falta otra OT.

## Ejemplo 2: el analista detecta una baja de producción

El analista O&M ve que un inversor produce menos de lo esperado y que eso puede generar una multa por contrato. Crea una OT correctiva **sin técnico**: nace **Por asignar** y le llega al supervisor de esa planta.

1. El supervisor la ve en su bandeja "Por asignar" y se la asigna a un técnico con fecha: queda **Programada**.
2. El técnico la ejecuta: **En progreso** y luego **Por revisar**.
3. El supervisor la revisa y la deja **Completada**.
4. El analista puede seguir todo el avance porque ve todas las OTs.

## Datos antiguos e importados

Las OTs que vienen de antes o de SoftWrench conservan su estado. "Cerrada" cuenta igual que "Completada", y los estados antiguos de revisión cuentan como "Por revisar". Desde SoftWrench: ejecutada (FDCOMP) se ve como "Por revisar", en revisión QA (RQARVW) como "Revisión QA", en progreso (INPROG) como "En progreso", en espera (HOLD) como "Pausada" y por agendar sin técnico (RTBSCH) como "Por asignar".
