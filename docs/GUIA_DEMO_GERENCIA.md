# Guion de demostración para jefatura — ORBI O&M Work Center

Demostración de **20 a 25 minutos** del flujo real de órdenes de trabajo (OT): se crean OTs en vivo, llegan al técnico o al ingeniero, se ejecutan desde el teléfono o el notebook, vuelven a revisión y el jefe de terreno ve todo el recorrido.

El flujo completo está explicado para la operación en [FLUJO_OT.md](FLUJO_OT.md).

---

## 1. Preparación (el día anterior y 15 minutos antes)

### Base de demostración

La demo usa una base propia (`data/demo`), separada de la base del piloto. Contiene el catastro de plantas, los activos y planes de Cantillana, el inventario de repuestos y un usuario por rol. **No trae OTs antiguas:** todo lo que se vea se crea durante la demo (salvo la inspección mensual de Cantillana, que el plan preventivo genera solo).

```powershell
npm run demo:preparar -- --reiniciar
```

```powershell
npm run demo:red
```

- `demo:preparar -- --reiniciar` borra la base de demo y la crea de nuevo (detén antes ORBI). Úsalo antes de cada ensayo y antes de la presentación.
- `demo:red` compila ORBI (unos 15 segundos) y lo inicia en su versión rápida, lista para los otros notebooks y teléfonos. Al partir muestra la dirección para abrirlo desde la red (la que empieza con `192.168.`). `npm run demo` también funciona, pero es la versión de desarrollo, más lenta en los teléfonos.
- Los usuarios y contraseñas quedan en `data/demo/USUARIOS_DEMO.txt` (fuera de git). Cambian cada vez que se reinicia la base: imprime la hoja después del último reinicio.

### Usuarios (uno por papel)

| Papel en la demo | Usuario | Qué muestra |
| :--- | :--- | :--- |
| Jefe de Terreno Demo | `demo.jefe` | Ve todos los flujos; aprueba solo gasto extra |
| Supervisor Demo | `demo.supervisor` | Crea y asigna OTs; revisa y completa |
| Técnico Demo | `demo.tecnico` | Ejecuta sus OTs (en la demo, desde el teléfono) |
| Ingeniero Demo | `demo.ingeniero` | Ejecuta sus OTs (en la demo, desde el notebook) |
| Analista Demo | `demo.analista` | Crea OTs para el supervisor; Revisión QA |
| Centro de Control Demo | `demo.centro` | Monitoreo 24/7; emergencias directas al técnico |
| Coordinador Demo | `demo.coordinador` | Contratistas y mandante; Revisión QA |

La planta de la demo es **Cantillana**: su supervisor en el catastro de la demo es "Supervisor Demo", así que las OTs sin técnico le llegan a él.

Técnico e ingeniero tienen **el mismo rol de terreno**: ven y modifican solo las OTs asignadas a ellos y los dos pueden trabajar desde el teléfono o el notebook. La diferencia está en lo que jefatura les asigna (al ingeniero, por lo general, los casos más complejos). En la demo se muestra uno en cada equipo solo para enseñar las dos pantallas.

### Una sola instalación, todos conectados

ORBI se instala y se inicia **solo en un notebook** (el del presentador). Los demás notebooks y teléfonos **no instalan nada**: abren el navegador en la dirección de ese notebook (sección 4) y cada persona entra con su usuario. Así todos trabajan sobre la misma base y lo que hace uno lo ve el otro (la lista se actualiza sola cada 20 segundos y al volver a la ventana). Si cada notebook tuviera su propia instalación, cada uno tendría una base distinta y las OTs no viajarían entre ellos.

Los usuarios de la base del piloto (por ejemplo `jefe.prueba`) no existen en la base de demo: con `npm run demo` se entra con los usuarios `demo.*`.

### Equipos

- **Notebook del presentador (proyector):** jefe de terreno, supervisor y analista, cada uno en una ventana de navegador distinta (o una ventana normal y otra privada) para no cerrar sesión a cada rato.
- **Teléfono:** técnico. **Segundo notebook o tablet (opcional):** ingeniero.
- Acceso desde los teléfonos: ver la sección 4.

### Revisión 15 minutos antes

- [ ] `npm run demo:red` corriendo y `http://localhost:3000/api/health` responde `ok`.
- [ ] Los otros notebooks abren la dirección de la red (sección 4) y cada uno entra con su usuario.
- [ ] El teléfono abre ORBI con la dirección de la red (sección 4) y el técnico entra.
- [ ] Cada ventana tiene su sesión abierta (jefe, supervisor, analista).
- [ ] Una foto de prueba a mano en el teléfono (por ejemplo, un fusible o un inversor).

---

## 2. Guion

### Paso 1 — El problema (1 min) · Jefe de terreno · Inicio

Mostrar **Inicio**: tarjetas Por asignar, Por revisar, Vencidas y Por aprobar (gasto extra), más el panel **Flujo de OTs** con cuántas hay en cada estado.

> «Hoy esto vive repartido entre SoftWrench, WhatsApp y planillas. Aquí cada OT tiene un estado, un responsable y un plazo, y la jefatura lo ve en una pantalla.»

### Paso 2 — El supervisor crea una OT y la asigna directo (3 min) · Supervisor

1. OT Center → **Nueva OT**: Correctiva, planta **Cantillana**, activo "Inversor 1.07", descripción breve.
2. En Responsables, elegir **Técnico Demo**. En Confirmación, **Crear OT**.
3. La OT queda **"Asignada"**: no pasa por aprobación.

> «La OT normal no espera aprobación: el supervisor la crea y le llega al técnico en el momento.»

### Paso 3 — El técnico la ejecuta en el teléfono (5 min) · Técnico (teléfono)

1. En **Mis OT Asignadas** aparece la OT nueva. Abrirla.
2. **Confirmar llegada e iniciar** → queda **"En progreso"**.
3. AST: marcar la declaración, un riesgo y firmar.
4. Checklist: responder los puntos (Hecho / No aplica / Hallazgo).
5. Fotos: escribir qué muestra y **Tomar o elegir foto**.
6. Recursos: codificación de falla (problema, causa, acción), **Registrar mis horas** y diagnóstico.
7. Opcional: **Pausar (con motivo)** y **Reanudar**, para mostrar que la pausa queda registrada.
8. Cierre: **Terminar: enviar a revisión del supervisor**.

> «El técnico no arma informes: el checklist, las fotos y las horas quedan en la OT mientras trabaja.»

### Paso 4 — El supervisor revisa y completa (2 min) · Supervisor

1. OT Center → **Por revisar**: la OT aparece con los días desde el término y lo que falta.
2. Abrir la ficha para mostrar checklist, fotos, horas y bitácora.
3. Seleccionar y **Completar**. Queda **"Completada"** (estado final).
4. Mencionar que también puede **Devolver a terreno** con un motivo, y la OT vuelve al técnico como "Devuelta a ejecución".

**Informe en PDF:** en la ficha de la OT, **Imprimir / PDF** abre el informe completo (datos, trabajo realizado, checklist, horas, permisos, revisión, historial, fotos agrupadas en Antes / Durante / Después con su descripción, y firmas). En el diálogo de impresión elegir "Guardar como PDF". Ejemplo con datos inventados: `docs/ejemplos/informe-ot-ejemplo.pdf` (se genera con `npx tsx tests/carga/informe-pdf.ts 30 docs/ejemplos/informe-ot-ejemplo.pdf` tras `npm run build`).

### Paso 5 — Analista → supervisor → ingeniero → Revisión QA (5 min)

1. **Analista:** Nueva OT **sin técnico** ("Sin técnico: la asigna el supervisor de la planta"), por ejemplo un inversor con caída de producción por riesgo de multa. Queda **"Por asignar"**.
2. **Supervisor:** pestaña **Por asignar** → **Asignar** al **Ingeniero Demo**.
3. **Ingeniero (notebook):** en Vista Terreno ve su lista a la izquierda y la OT completa a la derecha. La ejecuta y en Cierre elige **Terminar: requiere revisión QA**, con un comentario (por ejemplo: "fusibles quemados dos veces este año, posible falla de aislamiento").
4. **Analista:** **Por revisar** → la OT aparece en etapa "Revisión QA" con el comentario. **Completar** (o crear un correctivo de seguimiento desde la ficha).

> «Lo complejo no se cierra a ciegas: pasa a Revisión QA, y la pueden resolver supervisión, coordinación o el analista.»

### Paso 6 — Centro de Control: emergencia de fin de semana (2 min) · Centro de Control

1. Nueva OT tipo **Emergencia**, prioridad Crítica, asignada directo al **Técnico Demo** (por ejemplo: "Sábado 03:10, planta desconectada, reconectador abierto").
2. Mostrar en el teléfono que le llegó **"Asignada"** al técnico, sin pasar por nadie.

### Paso 7 — Gasto extra: la única aprobación de jefatura (2 min) · Supervisor → Jefe de terreno

1. **Supervisor:** Nueva OT con la casilla **"Requiere aprobación de jefatura (gasto extra)"** (por ejemplo, cambio de aceite del transformador con empresa externa). Queda **"Nueva"**, en **Por aprobar**.
2. **Jefe de terreno:** Inicio → tarjeta **Por aprobar (gasto extra)** → **Revisar** → **Aprobar y asignar** (o Rechazar con motivo; o Marcar como cobrable al cliente).

### Paso 8 — La vista del jefe de terreno (2 min) · Jefe de terreno

- **Inicio:** el panel Flujo de OTs refleja todo lo que se hizo en la demo.
- **OT Center → Plazos:** vencidas y por vencer, por planta o por cliente.
- **Registro de Auditoría:** quién hizo cada cambio y cuándo.

> «Cada paso quedó registrado con usuario y hora. Esto es lo que hoy no podemos reconstruir.»

---

## 3. Preguntas frecuentes

| Pregunta | Respuesta |
| :--- | :--- |
| ¿Reemplaza a SoftWrench? | Por ahora corre en paralelo. Las OTs y los planes de SoftWrench se pueden importar (ya se probó con Cantillana), y cada OT importada tiene su enlace "Ver en SoftWrench". |
| ¿Qué pasa sin señal en planta? | Instalada como app (con HTTPS), el técnico abre sus OTs y trabaja sin señal; las fotos y los cambios se envían solos al volver la conexión. En la demo por la red de la oficina (sin HTTPS) el modo sin señal no está activo. |
| ¿Quién puede hacer qué? | Cada usuario tiene un rol; el servidor revisa cada cambio (por ejemplo, el técnico solo ve y modifica sus OTs, y solo jefatura aprueba gasto extra). |
| ¿Qué pasa con una OT anual de 300 o más fotos? | Se probó con 1.000 fotos en una OT: cada foto se sube y guarda en milésimas de segundo (el teléfono la reduce antes a 1.600 px). El límite es 3.000 fotos por OT. El informe PDF de 400 fotos tarda unos 15 segundos en prepararse y queda en 46 páginas (~25 MB). Sin señal, las fotos esperan en el teléfono y se suben solas. |
| ¿Las horas sirven para remuneraciones? | No. Son horas referenciales para gestionar la OT. |
| ¿Hay inteligencia artificial? | El asistente FOTON PRIME está planificado como fase siguiente (modelo local más los datos de Tritec). En esta demo no se presenta. |
| ¿Las alarmas del SCADA crean OTs? | Está listo: una alarma VCOM alta o crítica abierta más de 30 minutos crea un correctivo "Por asignar". Falta que TI habilite el acceso al portal O&M. |

---

## 4. Acceso desde los teléfonos (red de la oficina)

1. El notebook que corre `npm run demo:red` y los demás equipos deben estar en la **misma red Wi-Fi**.
2. La dirección aparece al iniciar `npm run demo:red` (la que empieza con `192.168.`; ignorar la que empieza con `172.`, que es interna de Windows). También se puede ver con:

   ```powershell
   (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Wi-Fi').IPAddress
   ```

3. En el teléfono abrir `http://<esa dirección>:3000` (por ejemplo `http://192.168.1.106:3000`).
4. Si no abre, Windows está bloqueando la conexión. La primera vez que corre Node, Windows pregunta si se permite el acceso: elegir **Redes privadas**. Si ya se respondió que no, permitir el puerto 3000 (PowerShell como administrador):

   ```powershell
   New-NetFirewallRule -DisplayName "ORBI demo 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

5. Redes de invitados o corporativas a veces aíslan los equipos entre sí. En ese caso, compartir internet desde el teléfono del presentador y conectar a él el notebook y los demás teléfonos.

Por la red de la oficina la conexión no usa HTTPS: la app funciona completa en el navegador, pero no se instala ni trabaja sin señal. Por eso `demo:red` permite la sesión sin HTTPS; es solo para la demo (en el servidor de la empresa ORBI va con HTTPS). Para el piloto en terreno ver [PILOTO_DESPLIEGUE.md](PILOTO_DESPLIEGUE.md).
