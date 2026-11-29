# Diseño de ORBI O&M Work Center: estructura de SoftWrench, mejorada

**Decisión (2026-11-28):** el personal usa SoftWrench a diario. ORBI debe sentirse **familiar**: misma organización de pantallas, mismos lugares para las mismas cosas y los mismos códigos de estado. Encima de eso, más claro, más rápido y con las funciones nuevas de ORBI (aprobación, plazos, cola de cierre, hallazgos, terreno sin señal).

Referencia observada en tritec.softwrench2.com (solo lectura). No copiar logos, textos ni código de SoftWrench: copiar la **estructura y los patrones de uso**.

## 1. Lo que hace SoftWrench (y ORBI imita)

| Elemento | SoftWrench | ORBI |
|---|---|---|
| Tema | Claro: contenido blanco, fondo gris muy claro; interruptor claro/oscuro arriba a la derecha | **Claro por defecto**; interruptor claro/oscuro (se recuerda por usuario). Vista Terreno conserva "Modo sol" |
| Menú lateral | Columna fija de módulos (Work Orders, Scheduler, Calendar, Timesheet, Inventory, PMs, Assets, Checklists…), botones grises con ícono | Columna fija con los módulos de ORBI agrupados; ícono + nombre; módulo activo bien marcado; plegable a íconos |
| Encabezado de página | Título grande ("Manage Work Orders") + migas ("Work Orders / List") + "Records found: N" | Título + migas + "Registros encontrados: N" a la derecha |
| Barra de acciones | "Add New", vista guardada (p. ej. "zona centro"), guardar vista, restaurar, CSV, Excel | "Nueva OT", **vistas guardadas por zona/planta**, restablecer filtros, exportar CSV |
| Lista | **Tabla**: casilla, columnas (Work Order, Site, Description, Owner, Status…), **fila de filtros bajo cada encabezado**, selector de columnas, filas de una línea | Igual: tabla con fila de filtros, orden por columna, selector de columnas, paginación, filas de una línea con el texto cortado y completo al pasar el mouse |
| Abrir registro | Clic en el número → "Edit Work Order" | Clic en la fila o el número → ficha |
| Ficha | Título "Edit Work Order"; debajo "OT / Planta / Descripción"; botones Anterior/Siguiente, Volver a la lista, Imprimir, Duplicar, Guardar; **pestañas** | Igual; Guardar como botón principal único; Anterior/Siguiente recorren la lista filtrada |
| Pestañas de la ficha | WO Details, Plans, Pre-Job Brief, Tasks, Work Logs, Actuals, Attachments, Related Info, Checklists, PR/PO, Billing… (con contador) | **Detalle · Checklist · Horas · Bitácora · Evidencias · Permisos (PT/AST) · Repuestos · Relacionadas** (contador en cada una) |
| Formulario de detalle | Grilla de 3–4 columnas; etiqueta pequeña sobre el campo; campos de solo lectura en gris; secciones: Responsabilidad, Failure Reporting (Problem/Cause/Remedy), Site Notes | Igual: secciones **Datos de la OT**, **Responsables**, **Fechas y plazo**, **Reporte de falla** (problema/causa/acción), **Notas**; solo lectura en gris claro |
| Estado | Campo con buscador y botón de historial | Selector de estado que solo ofrece las transiciones válidas + botón "Historial"; se muestra el nombre y el código SoftWrench (p. ej. "Agendada · DAPPR") |

## 2. Lo que ORBI mejora

- **Menos ruido**: en la lista nada de tarjetas, frases en cursiva, barras de progreso ni etiquetas de colores repetidas. Un solo distintivo de estado por fila.
- **Una acción principal por pantalla** (botón lleno); el resto, secundario o en menú.
- **Espacio**: márgenes de página 24 px, separación entre secciones 24–32 px, filas de tabla de 40 px (cómodas, no apretadas), letra base 14 px en PC (16 px en terreno).
- **Estados claros**: color solo para estado y alertas (tokens `ok`, `warn`, `danger`, `info`); el resto en grises.
- **Plazos y alertas visibles** en la lista (columna Plazo: "Vence en 2 días", "12 días de atraso").
- **Bandejas de trabajo** (Por aprobar, Cola de cierre, Plazos) como pestañas o vistas guardadas de la misma lista, no como pantallas distintas con otro diseño.
- Textos en español; los códigos de estado SoftWrench se muestran junto al nombre para quien está acostumbrado a ellos.

## 3. Reglas de implementación

- Colores siempre por tokens (`src/index.css`): `bg-surface`, `bg-surface-raised`, `border-line`, `text-ink`, `text-ink-muted`, `text-accent`, `ok/warn/danger/info`. Ningún color suelto nuevo (`bg-slate-900`, `text-emerald-400`…) en lo que se reescriba.
- Componentes compartidos en `src/components/ui/`: `Button`, `PageHeader`, `DataGrid`, `Tabs`, `Field`/`FormSection`, `StatusBadge`. Reutilizarlos, no copiar estilos.
- Letra: Inter (texto), Space Grotesk solo en títulos de página, JetBrains Mono solo para códigos (número de OT, tags de equipos).
- Accesibilidad: foco visible, tabla con encabezados reales, pestañas con `role="tab"`, contraste AA en claro y oscuro.
- No romper las pruebas: `npm test` y `npm run e2e` deben pasar (si un texto o rol cambia, actualizar la prueba manteniendo lo que verifica).
