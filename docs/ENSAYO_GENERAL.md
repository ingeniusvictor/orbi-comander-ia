# Ensayo general — ORBI con 3 notebooks y un teléfono

Objetivo: comprobar, antes de presentar a jefatura, que varios equipos trabajan sobre el mismo ORBI por la red de la oficina y que el guion de [GUIA_DEMO_GERENCIA.md](GUIA_DEMO_GERENCIA.md) se puede recorrer completo en 20–25 minutos.

## Antes de empezar (notebook servidor)

1. Detener ORBI si está abierto.
2. Base limpia y usuarios nuevos:

   ```powershell
   npm run demo:preparar -- --reiniciar
   ```

3. Iniciar ORBI para la red (compila y parte; anota la dirección `http://192.168.…:3000` que muestra):

   ```powershell
   npm run demo:red
   ```

4. Imprimir o tener a mano `data/demo/USUARIOS_DEMO.txt` (cambia en cada reinicio). No enviarlo por correo ni chat.
5. Dejar el notebook enchufado y sin suspensión durante el ensayo.

## Quién usa cada equipo

| Equipo | Usuarios | Para qué |
| :--- | :--- | :--- |
| Notebook 1 (servidor, proyector) | `demo.jefe` y `demo.supervisor` (una ventana normal y otra privada) | Presentar, crear y revisar OTs |
| Notebook 2 | `demo.analista` y, en el paso 6, `demo.centro` | OTs para el supervisor, Revisión QA, emergencia |
| Notebook 3 | `demo.ingeniero` | Ejecutar en el PC (lista a la izquierda, OT a la derecha) |
| Teléfono | `demo.tecnico` | Ejecutar en terreno con fotos |

Notebooks 2 y 3 y el teléfono **no instalan nada**: abren el navegador en la dirección del notebook 1.

## Comprobaciones de conexión (5 minutos)

- [ ] Desde cada equipo, `http://192.168.…:3000` muestra la pantalla de inicio de sesión.
- [ ] Cada persona entra con su usuario y ve su rol arriba a la derecha.
- [ ] El supervisor crea una OT de prueba asignada al técnico: aparece en el teléfono en menos de 20 segundos (o al volver a la ventana).
- [ ] El técnico cambia algo (por ejemplo "Confirmar llegada") y el supervisor lo ve sin recargar.

Si un equipo no abre la dirección: revisar que esté en la misma red Wi-Fi; si la red aísla los equipos (redes de invitados), compartir internet desde un teléfono y conectar todos a él (sección 4 de la guía).

## Recorrido del guion

Seguir los pasos 1 a 8 de [GUIA_DEMO_GERENCIA.md](GUIA_DEMO_GERENCIA.md) con el reloj a la vista. En cada paso anotar:

| Paso | Minutos | ¿Funcionó? | Qué se trabó o confundió |
| :--- | :---: | :---: | :--- |
| 1 — El problema | | | |
| 2 — Supervisor crea y asigna | | | |
| 3 — Técnico ejecuta en el teléfono (fotos) | | | |
| 4 — Supervisor revisa y completa | | | |
| 5 — Analista → supervisor → ingeniero → QA | | | |
| 6 — Emergencia del centro de control | | | |
| 7 — Gasto extra aprobado por el jefe | | | |
| 8 — Vista del jefe de terreno | | | |
| Informe PDF de una OT | | | |

## Después del ensayo

- Pasar la tabla a Claude con lo que falló o costó explicar: se corrige antes de la presentación.
- Volver a reiniciar la base (`npm run demo:preparar -- --reiniciar`) para que jefatura parta sin las OTs del ensayo, e imprimir la hoja de usuarios nueva.
