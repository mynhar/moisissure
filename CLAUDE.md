# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es este repositorio

Prototipo navegable de Moisissure.com, una plataforma para Quebec que coordina pruebas de aire (moho), desde la primera pregunta del cliente hasta el informe firmado en 48 h y el plan de acción. Está hecho en HTML, CSS y JavaScript sin dependencias ni paso de compilación. Reproduce tres aplicaciones (cliente, compañía y administración) sobre un núcleo de eventos simulado en el navegador.

La aplicación real se hará con **Angular 22.2 y Supabase** (Postgres con RLS, Auth, Realtime, Storage) y se desplegará en Vercel. El prototipo sirve de especificación para esa aplicación. Véase «Paso a Angular» en el README.

## Ejecutar y verificar

No hay `package.json`, ni pruebas, ni linter, ni compilación.

```bash
# Desde la raíz del repositorio (index.html está en la raíz)
python3 -m http.server 8765 --bind 127.0.0.1
# o abrir index.html directamente: funciona con file://
```

Comprobaciones rápidas:

```bash
# Sintaxis de todos los scripts
for f in js/*.js js/i18n/*.js; do node --check "$f" || echo "FALLA: $f"; done

# Las tres lenguas deben tener exactamente las mismas claves
node -e 'global.window=global;["fr","en","es"].forEach(l=>require("./js/i18n/"+l+".js"));
const f=Object.keys(I18N.fr);for(const l of["en","es"]){const d=I18N[l];
console.log(l,"faltan:",f.filter(k=>!(k in d)),"sobran:",Object.keys(d).filter(k=>!(k in I18N.fr)))}'
```

**Despliegue.** Vercel publica en producción cada cambio que llega a `main` (proyecto `moisissure`, https://moisissure.vercel.app). `.vercelignore` funciona como lista de permitidos: solo se publican `index.html`, `css/`, `js/` e `img/`. Si el prototipo necesita una carpeta o un archivo nuevo en la raíz, hay que añadirlo ahí con `!`, o el sitio publicado no lo tendrá.

El estado vive en `localStorage` (clave `moisissure-prototipo-v1`). Después de cambiar los datos de demostración o la forma del estado, pulsa **Reiniciar** en la barra amarilla, o borra esa clave. Si no, el navegador sigue usando el estado anterior.

## Arquitectura

### Orden de carga y globales

Cada archivo es una IIFE que expone una global. `index.html` los carga en este orden, y ese orden importa:

`I18N` (fr, en, es) → `t()`/`tl()` (`i18n.js`) → `Core` → `Agents` → `UI` → `Seed` → `App` → pantallas (`client.js`, `pro.js` que expone `Pro`, `admin.js`) → `App.start()`.

Un archivo nuevo se agrega a mano en `index.html`, en el lugar que le corresponde.

### Núcleo de eventos (`js/core.js`)

Simula en el navegador lo que en producción hará Supabase.

- `Core.publish(type, caseId, payload, actor, {at, cause, silent})` añade el evento a `S.events`, una lista a la que solo se agregan elementos y que nunca se edita. Luego actualiza la proyección (`project()`, que deriva el estado en `Core.db.cases`) y lo entrega a los consumidores. Un `type` que no está en `CATALOG` lanza un error.
- **Catálogo de 25 eventos** (`CATALOG`). Agregar un evento implica:
  1. añadirlo a `CATALOG`, y a `NEW_EVENTS` si es nuevo respecto al v1;
  2. tratarlo en `project()` si cambia el estado del caso;
  3. si tiene consumidores, suscribirlos en `agents.js` y poner la clave `consumer.<nombre>` en los tres archivos de idioma.
- `Core.subscribe(name, types, fn, delay)` registra un consumidor. La entrega es asíncrona (`setTimeout`) y es idempotente gracias a `S.processed['<evt_id>|<consumidor>']`. Con `silent: true` el evento no se entrega a nadie; lo usan los datos de demostración.
- `Core.gen` aumenta con cada reinicio. El código asíncrono guarda `const g = Core.gen` y no hace nada si el valor cambió. Respeta este patrón en todo `setTimeout` o `await` que publique algo.
- **Reloj simulado.** Empieza el vie. 11 dic. 2026 a las 9:00 en Montreal (`Core.BASE`) y avanza 60 veces más rápido. Usa siempre `Core.Clock.now()`, nunca `Date.now()`.
- **pg_cron simulado.** `Core.addJobs(c => [{ due, run }])` declara trabajos con plazo para cada caso. `cron()` ejecuta primero el trabajo vencido más antiguo. Los eventos de plazo se publican con `{ at: due }`, para que un salto de reloj (+6 h) los deje en orden. Hay plazos en `core.js` (36 h, 42 h y 48 h) y en `agents.js` (laboratorio a 3,5 h y 22 h, cierre a 30 días).

### Agentes (`js/agents.js`)

Hay agentes de triaje, coordinación, informes e intérprete. También hay consumidores de pagos y de avisos, y compañías simuladas (`sim-providers`).

**Regla del dominio: un agente nunca llama a otro.** Reacciona a un evento y publica el suyo. Cada agente deja su rastro con `Core.log(...)`, que se ve en «Registro de los agentes». Los textos salen de `log.*` en i18n.

En `PRICING` (`quote()`) están el depósito, la tarifa de la plataforma, el suplemento y los impuestos. Son supuestos de la demostración, no decisiones.

### Interfaz (`js/app.js`, `js/ui.js` y pantallas)

- **Rutas por hash** (`#/dossier/:id/offres`), para que funcione con `file://`. Se registran con `App.route(pattern, area, view)`. El área (`client`, `pro`, `admin`) decide qué marco se dibuja. Las rutas están en francés.
- **Una vista es una función** `params => ({ title, html, redirect?, after?, decision? })` que lee `Core.db` y devuelve HTML como texto. Escapa todo dato con `UI.esc`.
- **Interacción por delegación.** No se agregan listeners por elemento:
  - `data-act="x"` → `App.actions.x(el, e)`
  - `<form data-form="x">` → `App.forms.x(form, valores)`
  - `data-file` → `App.files`
  - `data-input` → `App.inputs`

  Cada pantalla los registra al final de su archivo (`const A = App.actions, ...`).
- **Se vuelve a dibujar todo.** Cualquier evento del núcleo redibuja la pantalla actual después de 60 ms. Se conservan:
  - el valor de los campos que tienen `id` (un campo sin `id` estable pierde lo escrito);
  - los `<details data-k>` abiertos;
  - el foco.

  Con `data-fresh="1"` un campo no recupera su valor anterior. Mientras haya un `contentEditable` con el foco, el redibujo espera. El reloj y los chips de plazo (`[data-sla]`) se actualizan cada segundo sin redibujar.
- Los componentes de la guía UX y los formatos de Quebec (`money`, `hm`, `when`, zona horaria `America/Toronto`) están en `UI`. Todos los colores y tamaños salen de las variables de `css/system.css`; no se escriben valores a mano.

### Textos e idiomas

El francés es el idioma principal; el inglés y el español completan la interfaz. **No hay texto en el código:** todo pasa por `t('clave', { var })`, con los textos en `js/i18n/{fr,en,es}.js`. Las tres lenguas tienen las mismas claves (hoy 754). Si a una lengua le falta una clave, se usa el francés y la consola avisa. Toda clave nueva va en los tres archivos.

## Reglas del dominio que el código debe respetar

- **Las decisiones del 14 dic. 2026 mandan sobre los PDF de `requerimiento/`**, que están desactualizados en esos puntos. El detalle está en la tabla del README («Cómo se aplican las decisiones del 14 dic.») y en `requerimiento/flujo-del-proceso.html`, sección «Decisiones del 14 de diciembre». En resumen:
  - `case.closed` lleva un motivo (`completed`, `no_test` o `cancelled`);
  - `sla.escalated` se publica a las 42 h;
  - `booking.confirmed` lo publica la compañía o la plataforma, y vale la primera confirmación;
  - hay un flujo de cancelación;
  - el informe se firma en FR o EN, y la versión ES se genera a partir de la versión firmada, con su hash.
- **Pendientes que no hay que inventar:** el plazo de pago a las compañías y los montos de la política de cancelación. Tampoco hay todavía un evento para la decisión del administrador sobre una excepción. Lo explica la sección «Pendientes» del README.
- **Palabras que el cliente no debe ver:** «urgence» y «urgente». Se dice «priorité» o «supplément de priorité». El nombre interno (`urgent`, `urgency_supplement`) se mantiene.
- **Datos ficticios y sin datos personales.** Correos `@exemple.test`, teléfono 514 555-0123, ninguna dirección: solo los 3 primeros caracteres del código postal (FSA) y el barrio. Los eventos llevan `pii: 'none'`.
- **Sin diagnósticos médicos.** Si el cliente menciona síntomas, se le orienta a su médico y no se guardan.
- **La IA explica; un profesional firma.** Ningún informe llega al cliente sin `report.signed`.
- El cliente solo ve sus propios expedientes (`owner === 'client-demo'`), como haría la RLS en producción.

## Carpeta `requerimiento/`

Contiene las especificaciones de origen: dos PDF del 13 dic. (la guía UX y el documento sobre servicio, datos y eventos), el diagrama `flujo-del-proceso.html` y las notas `2026-12-14.txt` con las respuestas del usuario. Algunas partes de `Skills.txt` (estimación 3D, constructores con licencia RBQ) parecen venir de otro proyecto y no se aplican a Moisissure.
