# Moisissure.com — prototipo navegable

Prototipo en HTML, CSS y JavaScript sin dependencias. Reproduce las tres
aplicaciones (cliente, compañía y administración) sobre un núcleo de eventos
simulado, siguiendo la *Guía de construcción UX* (13 dic. 2026), el documento
*Servicio, datos y arquitectura por eventos* y las decisiones del 14 dic. 2026.

Todos los datos son ficticios: compañías, personas, expedientes, correos
`@exemple.test` y el teléfono 514 555-0123. No hay direcciones: solo las tres
primeras posiciones del código postal (FSA).

## Cómo abrirlo

- Doble clic en `index.html`: funciona directamente desde el disco (`file://`).
- O, con un servidor local, desde la raíz del repositorio:

  ```bash
  python3 -m http.server 8765
  ```

  y abrir `http://localhost:8765`.

Las fuentes (Space Grotesk, Inter, JetBrains Mono) se cargan desde Google
Fonts. Sin conexión, se usan las fuentes del sistema.

El estado se guarda en el navegador (`localStorage`). **Reiniciar**, en la
barra amarilla, vuelve todo al estado inicial.

## Barra de la demostración

| Control | Qué hace |
|---|---|
| Cliente / Compañía / Admin | Cambia de aplicación. |
| Reloj | Hora simulada. Empieza el vie. 11 dic. 2026 a las 9:00 (Montreal) y avanza a ×60: un minuto por segundo. |
| +1 h, +6 h, +12 h | Adelanta el reloj. El pg_cron simulado publica entonces los eventos de plazo (36 h, 42 h, 48 h) y los del laboratorio. |
| Guía de la demo | Seis recorridos, con enlace directo. |
| FR · EN · ES | Idioma de la interfaz (francés por defecto). |

## Seis recorridos

1. **Del diagnóstico al depósito.** `#/diagnostic`: 8 preguntas y una foto de demo. Dos compañías simuladas responden solas; Air Laurentien responde desde la vista Compañía. Luego se elige la oferta, se paga y se confirma la visita.
2. **App de campo sin conexión** (MTL-0411). Las acciones quedan en cola y salen con su hora real al volver la red.
3. **Report Studio** (MTL-0409). Tiene dos alertas: preguntar al técnico o ignorar con un motivo. Después se firma escribiendo el nombre del profesional.
4. **Reembolso de una cancelación** (MTL-0407). El administrador aprueba, se publica `refund.issued` y luego `case.closed` (cancelado).
5. **Plazo de 48 h** (MTL-0410). Con +6 h se publica `sla.escalated` y se crea una excepción. Con otras +6 h se publica `sla.breached` y el suplemento se reembolsa solo.
6. **Informe del cliente** (MTL-0405). Explicación por voz, preguntas y respuestas, y plan de acción. En ES se ve la versión generada a partir del informe firmado.

## Cómo se aplican las decisiones del 14 dic.

| Decisión | En el prototipo |
|---|---|
| `case.closed` con motivo `completed`, `no_test` o `cancelled` | Lo publica el agente de coordinación. Una nueva prueba abre un expediente hijo (`parent_case_id`). El padre no se cierra mientras la prueba hija no tenga muestras. |
| Escalera de plazos 36 h / 42 h / 48 h | `sla.at_risk` avisa a la compañía. `sla.escalated` crea una excepción con plan B. `sla.breached` reembolsa el suplemento de prioridad automáticamente. |
| `booking.confirmed` por la compañía o la plataforma | Cuenta la primera confirmación; la segunda no publica nada y lo dice. |
| Cancelación | El cliente cancela en `#/dossier/:id/annuler`. La compañía puede **liberar la cita** en su agenda: el expediente vuelve a «pagado» y se reasigna a la oferta siguiente. Coordinación propone el monto, el administrador aprueba, luego `refund.issued` y `case.closed`. |
| Tres idiomas: FR (principal), EN, ES | Interfaz completa en los tres. El profesional firma en FR o EN. La versión ES se genera a partir de la firmada, con una nota y la huella (hash) de la versión firmada. Si una sección se editó a mano, el texto firmado se muestra al lado. |
| Angular 22.2 | No aplica al prototipo. Véase «Paso a Angular». |

## Qué está simulado

- **Núcleo de eventos.** Eventos de solo inserción, con el sobre del documento (`id`, `type`, `version`, `occurred_at`, `case_id`, `actor`, `correlation_id`, `causation_id`, `pii: 'none'`, `payload`). Hay idempotencia por pareja (evento, consumidor). Ningún agente llama a otro: todos reaccionan a eventos.
- **Catálogo de 25 eventos.** Incluye los dos nuevos, `case.closed` y `sla.escalated`, marcados como «nuevo» en `#/admin/evenements`.
- **Agentes** de triaje, coordinación, informes e intérprete, además de pagos y avisos. Cada uno deja un registro visible («Registro de los agentes»).
- **Laboratorio.** Recepción 3,5 h después del envío y resultados a las 22 h.
- **Pago con Stripe**, en modo prueba, sin pedir ningún dato de tarjeta. El enlace «Simular una tarjeta rechazada» muestra el estado de error.
- **Correos y SMS.** Solo aparecen como avisos en pantalla y en el expediente.

## Supuestos de la demostración (no son decisiones)

| Concepto | Valor usado |
|---|---|
| Depósito | 150 $ |
| Tarifa de la plataforma | 15 % sobre el precio neto de la compañía |
| Suplemento de prioridad | 75 $ (+ impuestos) |
| Impuestos (TPS + TVQ) | 14,975 % |
| Plazo para responder una solicitud de oferta | 2 h |

## Pendientes y huecos encontrados

1. **Plazo de pago a las compañías: pendiente** (en estudio). En el prototipo, el administrador libera los pagos a mano.
2. **Montos de la política de cancelación: por definir.** La pantalla de cancelación lo indica. Coordinación propone hoy el depósito completo.
3. **Hueco en el catálogo.** Ningún evento registra la decisión del administrador sobre una excepción (aprobar, rechazar, mantener). El prototipo la guarda en la cola de excepciones y lo señala en pantalla. Hay que decidir si se agrega un evento (por ejemplo `exception.decided`).
4. **Palabras prohibidas.** «Urgence» y «urgente» están en la lista de palabras que el cliente no debe ver. Por eso la interfaz dice «prioridad» y «suplemento de prioridad». El nombre interno del reembolso sigue siendo `urgency_supplement`.

## Estructura

```
index.html
css/system.css    variables de diseño y los 14 componentes de la guía
css/screens.css   pantallas de las tres aplicaciones, móvil e impresión
js/i18n/*.js      textos FR, EN y ES (mismas 754 claves)
js/core.js        núcleo de eventos, proyección de estados, reloj y pg_cron simulados
js/agents.js      agentes, precios, laboratorio, firma y versión ES
js/seed.js        siete expedientes de demostración
js/ui.js          componentes y formatos de Quebec
js/app.js         enrutador, barra de la demo y delegación de eventos
js/client.js      aplicación cliente
js/pro.js         aplicación de la compañía (agenda, campo, Report Studio…)
js/admin.js       torre de control
```

## Paso a Angular 22.2

El prototipo separa lo mismo que separará la aplicación: el núcleo (eventos y
proyección), los agentes (consumidores), los componentes de interfaz y las
pantallas. Cada pantalla es una función que lee el estado proyectado y devuelve
HTML. Pasan a componentes con señales. Las acciones (`data-act`) pasan a
métodos que publican eventos. La proyección en `core.js` sirve de
especificación para las tablas y vistas de Supabase.
# moisissure
