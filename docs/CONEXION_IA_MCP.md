# Conectar asistentes de IA a ORBI (MCP)

ORBI tiene un servidor **MCP** (Model Context Protocol) propio. Con él, un asistente de IA (Claude, ChatGPT, Gemini u otro compatible con MCP) puede consultar y operar las órdenes de trabajo **en nombre de una persona y con sus mismos permisos**.

## Qué puede hacer el asistente

| Herramienta | Qué hace | Token necesario |
| :--- | :--- | :--- |
| `quien_soy` | Usuario, rol y permisos del token | Lectura |
| `buscar_ots` | Lista OTs por etapa (por asignar, en progreso, por revisar, vencidas…), planta, tipo, técnico o texto | Lectura |
| `ver_ot` | Detalle de una OT: estado y pasos posibles, trabajo realizado, checklist, horas, fotos, historial y comentarios | Lectura |
| `resumen_bandejas` | Cuántas OTs hay en cada etapa y las más urgentes | Lectura |
| `listar_plantas` | Plantas con su id, cliente, zona y supervisor | Lectura |
| `listar_equipo` | Personas con cuenta y su rol (no disponible para técnicos ni clientes) | Lectura |
| `crear_ot` | Crea una OT (sin técnico: "Por asignar"; con técnico: "Asignada"; gasto extra: "Por aprobar") | Escritura y rol que crea OTs |
| `asignar_ot` | Asigna o reasigna el técnico y la fecha | Escritura |
| `cambiar_estado_ot` | Mueve la OT por el flujo (iniciar, pausar con motivo, terminar, completar, devolver…) | Escritura |
| `registrar_horas` | Agrega horas hombre (el técnico, solo las suyas) | Escritura |
| `registrar_trabajo` | Diagnóstico, trabajo realizado y codificación de falla | Escritura |
| `comentar_ot` | Agrega un comentario a la bitácora | Escritura |

Ejemplos de lo que se le puede pedir: "¿Qué OTs tengo por revisar en Cantillana?", "Crea un correctivo para el inversor 2.14 de Cantillana y asígnalo a Técnico Demo", "Registra 2,5 horas de hoy de 8:00 a 10:30 en la OT-2026-004 y pásala a revisión".

## Reglas de seguridad

- **Mismos permisos que la persona.** El técnico solo ve y modifica sus OTs; solo jefatura aprueba gasto extra; un técnico no completa sus propias OTs. El servidor valida cada cambio igual que en la pantalla y responde el motivo si lo rechaza.
- **Todo queda auditado** en el Registro de Auditoría como "… vía IA (nombre del token)".
- **No hay herramientas para borrar** ni para cambiar usuarios, plantas o configuración.
- **Tokens personales:** se crean en ORBI → **Conexión IA**, con permiso "Solo consultar" o "Consultar y modificar" y una vigencia de 7 a 365 días. El token se muestra una sola vez (ORBI guarda solo una huella cifrada) y se puede revocar en cualquier momento. Máximo 10 activos por persona y 120 consultas por minuto por token.
- El servidor MCP no acepta la sesión del navegador: solo el token, en la cabecera `Authorization: Bearer orbi_…`.

## Cómo conectarlo

La pantalla **Conexión IA** muestra la dirección del servidor (`https://<servidor de ORBI>/mcp`) y, al crear un token, las instrucciones listas para copiar:

- **Claude Code:** `claude mcp add --transport http orbi <dirección>/mcp --header "Authorization: Bearer <token>"`
- **Gemini CLI:** en `~/.gemini/settings.json`, `mcpServers.orbi` con `httpUrl` y `headers.Authorization`.
- **Claude Desktop:** en `claude_desktop_config.json`, con el puente `mcp-remote` (requiere Node). En una red sin HTTPS lleva la opción `--allow-http`.

### ChatGPT, claude.ai y Gemini en la web

Estos asistentes se conectan **desde sus propios servidores en internet**, no desde el computador de la persona. Por eso necesitan:

1. ORBI publicado en internet con HTTPS (servidor de la empresa).
2. Inicio de sesión con OAuth (la persona autoriza al asistente desde la pantalla de ORBI).

Eso es la fase 3 del plan y depende de TI. Mientras tanto, funcionan Claude Code, Claude Desktop, Gemini CLI y cualquier cliente MCP que corra en un equipo de la misma red.

## Pruebas

- `tests/mcp.test.ts` (en `npm test`): un cliente MCP real recorre el flujo completo con tokens de analista, supervisor y técnico (crear sin técnico, asignar, iniciar, pausar con motivo, registrar horas y falla, terminar, completar), además de permisos por rol y alcance, tokens revocados o vencidos y auditoría.
