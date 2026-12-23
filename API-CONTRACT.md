# API-CONTRACT.md — Contrato entre Frontend y Backend

**Transición aprobada (23/12/2026):** el canal principal será WhatsApp, sin sitios externos. Los contratos `/public/sites/:publicKey` existentes se documentan como legado hasta completar el reemplazo; no se amplían. Los endpoints de la sección nueva son propuestos hasta verificar su implementación. Ver [especificación aprobada](specs/turnos-ia-whatsapp.md).

## 1. Objetivo

Este documento define las reglas y contratos que utilizarán el frontend y el backend de System Turnos para comunicarse.

El objetivo es evitar que cada agente interprete de manera diferente los endpoints, datos, errores o reglas de comunicación.

Las definiciones detalladas de cada funcionalidad se establecerán en las especificaciones correspondientes dentro de `specs/`.

## 2. Principios

1. El backend es la fuente de verdad de las reglas de negocio.
2. El frontend consume la API y no implementa reglas críticas de negocio.
3. Los contratos deben ser explícitos.
4. Los cambios incompatibles deben documentarse y coordinarse.
5. Los errores deben tener una estructura consistente.
6. Las fechas y horarios deben manejarse explícitamente.
7. El contexto del tenant debe respetarse en todas las operaciones protegidas.

## 3. Tecnología

La API será REST sobre HTTP/HTTPS.

Tecnologías objetivo del backend:

- Node.js.
- TypeScript.
- Express.

El frontend utilizará:

- Next.js.
- TypeScript.

## 4. Prefijo de API

El backend utilizará inicialmente:

`/api/v1`

Ejemplos conceptuales:

`GET /api/v1/tenants/{tenantId}`

`GET /api/v1/availability`

Las rutas definitivas se establecerán en las especificaciones correspondientes.

## 5. Formato de datos

Las solicitudes y respuestas de la API utilizarán JSON cuando corresponda.

Header esperado:

`Content-Type: application/json`

Las respuestas deben mantener una estructura consistente.

## 6. Identificadores

Los recursos tendrán identificadores únicos.

El formato definitivo de los identificadores será establecido durante el diseño del backend y deberá mantenerse consistente entre API, base de datos y frontend.

El frontend no debe asumir un formato específico que no esté documentado.

## 7. Fechas y horarios

Las fechas y horarios son especialmente importantes para un sistema de reservas.

La API debe distinguir entre:

- Fecha.
- Hora local.
- Fecha y hora.
- Zona horaria.

El tenant tendrá una zona horaria explícita.

Para el contexto inicial:

`America/Argentina/Buenos_Aires`

No se deben enviar ni interpretar fechas de forma ambigua.

Las reglas definitivas de serialización y almacenamiento serán establecidas antes de implementar funcionalidades sensibles al tiempo.

## 8. Multi-tenancy

Las operaciones protegidas deben ejecutarse dentro del contexto de un tenant.

El frontend no debe poder seleccionar arbitrariamente un tenant para acceder a información a la que el usuario no tiene autorización.

El backend debe determinar y validar el tenant según el mecanismo de autenticación/autorización establecido.

Las APIs públicas que utilizan un slug u otro identificador público también deben validar que el recurso solicitado pertenezca al contexto correcto.

## 9. Autenticación

La autenticación administrativa será definida en una especificación específica.

Las rutas públicas de reserva no requerirán una cuenta de cliente en el MVP.

Las rutas administrativas requerirán autenticación.

La API debe diferenciar claramente:

- Recursos públicos.
- Recursos autenticados.
- Recursos autorizados para un tenant.

## 10. Autorización

Autenticación y autorización son conceptos separados.

Estar autenticado no implica tener acceso a todos los tenants o recursos.

El backend debe verificar permisos antes de permitir operaciones administrativas.

## 11. Respuestas HTTP

La API debe utilizar códigos HTTP semánticamente apropiados.

Como referencia:

- `200 OK`: operación exitosa.
- `201 Created`: recurso creado.
- `204 No Content`: operación exitosa sin contenido.
- `400 Bad Request`: solicitud inválida.
- `401 Unauthorized`: autenticación requerida o inválida.
- `403 Forbidden`: usuario autenticado sin permisos suficientes.
- `404 Not Found`: recurso inexistente o no accesible.
- `409 Conflict`: conflicto de estado o concurrencia.
- `422 Unprocessable Entity`: datos válidos sintácticamente pero inválidos según reglas de negocio, cuando corresponda.
- `429 Too Many Requests`: límite de solicitudes excedido.
- `500 Internal Server Error`: error inesperado del servidor.

Las especificaciones concretas podrán definir excepciones justificadas.

## 12. Estructura de errores

Las respuestas de error deben utilizar una estructura consistente.

Formato conceptual:

```json
{
  "error": {
    "code": "APPOINTMENT_CONFLICT",
    "message": "El horario seleccionado ya no está disponible."
  }
}
```

Los códigos de error deben ser estables para permitir que el frontend pueda reaccionar correctamente.

El texto de `message` está destinado a proporcionar información legible y no debe utilizarse como identificador lógico.

## 13. Validación

La validación debe realizarse en el backend aunque el frontend también valide los datos.

El frontend puede mejorar la experiencia de usuario mediante validación anticipada.

El backend debe considerar todas las solicitudes externas como no confiables.

## 14. Disponibilidad

La consulta de disponibilidad debe permitir obtener horarios posibles para un contexto determinado.

Conceptualmente:

```
GET /api/v1/availability
```

Los parámetros definitivos serán establecidos por la especificación de disponibilidad.

La consulta deberá contemplar, cuando corresponda:

- Tenant.
- Servicio.
- Profesional.
- Fecha.
- Zona horaria.
- Reglas de disponibilidad.

La respuesta debe indicar claramente los horarios disponibles y la información necesaria para mostrarlos.

## 15. Reserva

La creación de una reserva será responsabilidad del backend.

Conceptualmente:

```
POST /api/v1/appointments
```

La solicitud deberá contener la información necesaria para identificar:

- Tenant.
- Servicio.
- Profesional cuando corresponda.
- Fecha/hora solicitada.
- Datos requeridos del cliente.

El backend debe volver a comprobar la disponibilidad antes de persistir la reserva.

La disponibilidad obtenida previamente por el frontend no constituye una garantía.

## 16. Concurrencia

Una reserva puede entrar en conflicto con otra reserva creada simultáneamente.

En ese caso, el backend debe rechazar la operación de forma controlada.

El conflicto debe representarse mediante un error apropiado, inicialmente `409 Conflict` cuando corresponda.

El frontend debe poder informar al usuario que el horario dejó de estar disponible y permitirle seleccionar otro.

## 17. Cancelación

Conceptualmente:

```
POST /api/v1/appointments/{appointmentId}/cancel
```

La ruta definitiva y las reglas de cancelación serán definidas en la especificación correspondiente.

El backend debe validar que:

- La reserva existe.
- La operación está permitida.
- El actor tiene autorización.
- Se cumplen las reglas de cancelación.

## 18. Modificación y reprogramación

La modificación o reprogramación de una reserva debe considerarse una operación de negocio y no simplemente una edición arbitraria de campos.

Debe volver a validarse:

- Disponibilidad.
- Duración.
- Profesional.
- Reglas del negocio.
- Permisos.
- Concurrencia.

Las rutas definitivas se establecerán en la especificación correspondiente.

## 19. Recursos administrativos

El administrador autenticado puede consultar la configuración del tenant asociado a su identidad mediante:

```http
GET /api/v1/admin/tenant
```

La ruta no recibe `tenant_id`. El backend obtiene el tenant desde el contexto autenticado y no debe permitir que el cliente sustituya ese contexto mediante parámetros o campos de la solicitud.

La respuesta incluye únicamente la configuración necesaria para la administración del tenant:

- `id`
- `name`
- `slug`
- `timezone`
- `status`
- `maxDailyAppointments`
- `minimumBookingNoticeHours`

Una solicitud sin autenticación debe recibir `401 Unauthorized`.

## 20. Configuración administrativa de servicios

Los servicios del tenant autenticado se administran mediante:

```http
GET /api/v1/admin/configuration/services
POST /api/v1/admin/configuration/services
```

Ambas rutas requieren autenticación administrativa.

El backend obtiene el `tenant_id` exclusivamente desde el contexto autenticado. El cliente no puede seleccionar otro tenant mediante el body, query string o parámetros de la ruta.

### GET /api/v1/admin/configuration/services

Devuelve los servicios pertenecientes al tenant autenticado.

Cada servicio incluye:

- `id`
- `name`
- `description`
- `duration`
- `status`

Una solicitud sin autenticación debe recibir `401 Unauthorized`.

### POST /api/v1/admin/configuration/services

Crea un servicio para el tenant autenticado.

Request:

```json
{
  "name": "Corte",
  "description": "Corte clásico",
  "duration": 30
}
```

`description` es opcional.

`duration` debe ser un entero mayor que cero.

Una creación exitosa devuelve `201 Created` con el servicio creado.

Datos inválidos deben devolver `400 Bad Request`.

El campo `tenantId`, si fuera enviado por el cliente, debe ser ignorado y nunca utilizarse para seleccionar el tenant de autorización.

## 21. Recursos públicos

## 21. Configuración administrativa de profesionales

Los profesionales del tenant autenticado se administran mediante:

```http
GET /api/v1/admin/configuration/professionals
POST /api/v1/admin/configuration/professionals
PATCH /api/v1/admin/configuration/professionals/:id/status
```

Todas las rutas requieren autenticación administrativa.

El backend obtiene el `tenant_id` exclusivamente desde el contexto autenticado. El cliente no puede seleccionar otro tenant mediante body, query string o parámetros de ruta.

### GET /api/v1/admin/configuration/professionals

Devuelve los profesionales pertenecientes al tenant autenticado.

Cada profesional incluye:

- `id`
- `name`
- `status`

Respuesta exitosa:

`200 OK`

### POST /api/v1/admin/configuration/professionals

Crea un profesional para el tenant autenticado.

Request:

```json
{
  "name": "Juan"
}
```

`name` es obligatorio y debe contener al menos un carácter después de eliminar espacios externos.

El profesional se crea inicialmente con estado `active`.

Una creación exitosa devuelve:

`201 Created`

Datos inválidos deben devolver `400 Bad Request`.

Si el cliente envía `tenantId`, ese valor debe ignorarse y nunca utilizarse para seleccionar el tenant de autorización.

### PATCH /api/v1/admin/configuration/professionals/:id/status

Modifica el estado de un profesional perteneciente al tenant autenticado.

Request:

```json
{
  "status": "inactive"
}
```

Valores permitidos:

- `active`
- `inactive`

Una modificación exitosa devuelve `200 OK`.

Si el profesional no existe dentro del tenant autenticado, devuelve `404 Not Found`.

Un estado inválido devuelve `400 Bad Request`.

Un profesional inactivo no debe considerarse disponible para nuevas reservas.


## 22. Configuración administrativa de horarios de atención

Los horarios de atención del tenant autenticado se administran mediante:

```http
GET /api/v1/admin/configuration/business-hours
POST /api/v1/admin/configuration/business-hours
```

Ambas rutas requieren autenticación administrativa.

En el MVP los horarios aplican al tenant en su conjunto. No se definen todavía horarios individuales por profesional.

El backend obtiene el `tenant_id` exclusivamente desde el contexto autenticado. El cliente no puede seleccionar otro tenant mediante el body, query string o parámetros de la ruta.

### GET /api/v1/admin/configuration/business-hours

Devuelve los horarios pertenecientes al tenant autenticado.

Cada horario incluye:

- `id`
- `dayOfWeek`
- `startTime`
- `endTime`

La respuesta es `200 OK` y los resultados se ordenan por día y hora de inicio.

### POST /api/v1/admin/configuration/business-hours

Crea un intervalo de atención para el tenant autenticado.

Request:

```json
{
  "dayOfWeek": 1,
  "startTime": "09:00",
  "endTime": "17:00"
}
```

`dayOfWeek` debe estar entre 0 y 6.

`startTime` y `endTime` deben utilizar formato `HH:mm`, y la hora de finalización debe ser posterior a la de inicio.

Una creación exitosa devuelve `201 Created`.

Datos inválidos deben devolver `400 Bad Request`.

Si el cliente envía `tenantId`, ese valor debe ignorarse y nunca utilizarse para seleccionar el tenant de autorización.

## 23. Asignación de servicios a profesionales

Un servicio puede ser realizado por uno o varios profesionales y un profesional puede estar habilitado para uno o varios servicios.

Las relaciones se administran mediante:

GET /api/v1/admin/configuration/professionals/:professionalId/services
PUT /api/v1/admin/configuration/professionals/:professionalId/services

El backend obtiene el tenant desde el contexto autenticado. Un tenantId enviado por el cliente nunca puede utilizarse para seleccionar otro tenant.

### GET /api/v1/admin/configuration/professionals/:professionalId/services

Devuelve los servicios asignados al profesional indicado, siempre que el profesional pertenezca al tenant autenticado.

### PUT /api/v1/admin/configuration/professionals/:professionalId/services

Reemplaza las asignaciones del profesional.

Request:

{
  "serviceIds": ["service-uuid-1", "service-uuid-2"]
}

Todos los servicios deben pertenecer al tenant autenticado. Las asignaciones duplicadas no están permitidas.

### Selección de profesional en disponibilidad

Cuando un servicio tiene un único profesional activo asignado, ese profesional queda determinado automáticamente y no existe una selección alternativa modificable.

Cuando un servicio tiene dos o más profesionales activos asignados, el cliente puede elegir:

- Cualquier profesional, seleccionado por defecto;
- un profesional específico.

La consulta de disponibilidad debe adaptarse a esa selección.

GET /api/v1/availability?serviceId=<id>&date=YYYY-MM-DD

sin professionalId representa Cualquier profesional.

GET /api/v1/availability?serviceId=<id>&professionalId=<id>&date=YYYY-MM-DD

con professionalId calcula disponibilidad únicamente para ese profesional.

En el caso Cualquier profesional, un horario es disponible si al menos uno de los profesionales activos habilitados para el servicio puede atender el intervalo completo.

Cambiar el servicio, la fecha o el profesional seleccionado requiere recalcular la disponibilidad. El frontend no debe reutilizar horarios obtenidos para un contexto diferente.

### Creación de reserva

En POST /api/v1/appointments, professionalId es opcional cuando existen varios profesionales habilitados para el servicio.

Si se omite, el backend selecciona de forma transaccional un profesional elegible y la reserva confirmada queda asociada a ese profesional.

Si se informa, el backend debe comprobar que el profesional pertenece al tenant, está activo, está habilitado para el servicio y puede atender el intervalo solicitado.

Si no existe ningún profesional elegible al momento de confirmar una reserva con Cualquier profesional, la operación debe responder 409 Conflict.

## 24. Acceso privado del cliente a un turno (propuesto; no implementado)

Especificación: `specs/017-acceso-privado-turnos-cliente.md`. Estas rutas no existen todavía en el backend. El frontend no debe llamarlas hasta que su implementación esté integrada y verificada.

Al confirmar `POST /api/v1/public/sites/:publicKey/appointments`, la respuesta `201 Created` existente se ampliará con `managementToken`, una credencial opaca generada para ese único turno. Se entrega una sola vez: ningún endpoint permite recuperarla con UUID, nombre o teléfono. El campo `id` de la reserva no autoriza operaciones.

Todas las rutas siguientes requieren `Authorization: Bearer <managementToken>`. El token debe corresponder al `:appointmentId` y al tenant identificado por `:publicKey`; la clave pública del sitio no es una credencial. El token nunca se envía en URL ni en body. Se aplica el CORS del sitio, con `Authorization` permitido en el preflight. No utilizan el JWT administrativo.

### GET /api/v1/public/sites/:publicKey/appointments/:appointmentId

Devuelve `200 OK` con `id`, `tenantName`, `serviceName`, `professionalName`, `startAt`, `endAt` y `status`. No incluye nombre, teléfono o notas del cliente.

### POST /api/v1/public/sites/:publicKey/appointments/:appointmentId/cancel

Body opcional: `{ "reason": "Cambio de planes" }` (máximo 300 caracteres). Devuelve `200 OK` con la representación mínima del turno y estado `CANCELLED`. Repetirla con el mismo token válido no crea otro cambio.

### POST /api/v1/public/sites/:publicKey/appointments/:appointmentId/reschedule

Body: `{ "startAt": "2026-11-20T14:00:00.000Z", "professionalId": "uuid-opcional" }`. `startAt` requiere fecha-hora ISO 8601 con zona explícita. Si se omite `professionalId`, permanece el actual. El servicio no se modifica. Devuelve `200 OK` con la representación mínima y nuevo intervalo. Un conflicto devuelve `409` y deja intacto el turno original.

### Errores

- `400 INVALID_REQUEST`: datos o formato inválidos.
- `401 AUTHENTICATION_REQUIRED`: falta el bearer token.
- `404 APPOINTMENT_NOT_FOUND`: turno inexistente o credencial inválida, vencida, revocada o de otro turno/tenant. No se distingue entre esos casos.
- `409 APPOINTMENT_NOT_MODIFIABLE`: turno accesible, pero no admite el cambio por estado o fecha.
- `409 APPOINTMENT_CONFLICT`: horario o reglas de disponibilidad impiden la reprogramación.
- `429 RATE_LIMIT_EXCEEDED`: demasiadas solicitudes.

Las respuestas de estas rutas y la respuesta de creación que contiene `managementToken` deben incluir `Cache-Control: no-store`. El frontend conservará el enlace privado sin exponer el token en query string, logs, analytics ni almacenamiento local persistente.

## 25. Registro autónomo de negocio (P1)

POST /api/v1/auth/register, sin autenticación; crea negocio draft y administrador en una única transacción. No vincula sitio externo ni acredita el email. El acceso se realiza luego mediante el login existente. La verificación de email antes de activar canal real se implementará en etapa posterior.

Request:

```json
{
  "businessName": "Barbería Ejemplo",
  "timezone": "America/Argentina/Buenos_Aires",
  "email": "dueno@example.com",
  "password": "UnaClaveDePrueba123!",
  "slug": "barberia-ejemplo"
}
```

- businessName obligatorio, 1–120 caracteres después de trim.
- timezone obligatorio, identificador válido de zona horaria, 1–100 caracteres. El panel sugiere America/Argentina/Buenos_Aires.
- email obligatorio, se normaliza a minúsculas y sin espacios externos, máximo 255 caracteres.
- password obligatorio, mínimo 12 caracteres y máximo 72 bytes UTF-8.
- slug opcional, 1–80 caracteres, minúsculas/números separados por guiones. Se genera uno con sufijo único si se omite.
- Campos desconocidos (tenantId, role, status, etc.) rechazados.

201 Created: `{ business: { id, name, slug, timezone, status: "draft" }, user: { id, email, tenantId, role: "ADMIN" } }`. No incluye contraseña, hash ni token.

400 INVALID_REQUEST: datos inválidos. 409 REGISTRATION_CONFLICT: email o slug no disponible; error genérico. 429 RATE_LIMIT_EXCEEDED: máximo cinco intentos por IP/15 minutos, separado de login. Los fallos inesperados quedan en 500 con error genérico existente.

## 26. Intervalo de inicios de turnos (P1)

GET /api/v1/admin/tenant y PATCH /api/v1/admin/tenant incluyen `appointmentIntervalMinutes`. En PATCH es un campo opcional (entero 1–1440, default de tenant nuevo 15). El backend toma el tenant de JWT. 400 INVALID_REQUEST para valores inválidos. Una migración aditiva conserva datos y asigna 15 a tenants existentes.

La grilla de inicio se ancla a cada franja de atención en zona horaria del negocio. Duración del servicio e intervalo de inicio son independientes. Disponibilidad, creación y reprogramación aplican la misma regla. El cambio no cancela ni modifica turnos históricos.

## 27. Nuevos contratos pendientes

Los endpoints conversacionales/WhatsApp y la gestión de cliente por canal son propuestos en [turnos-ia-whatsapp.md, sección 6](specs/turnos-ia-whatsapp.md#6-contratos-nuevos-propuestos-a-acordar-antes-de-implementar), no disponibles hasta su implementación y pruebas. P1 se desarrolla en ramas separadas, sin merge a development/main ni despliegue de producción.

## 28. Configuración conversacional inicial (P2, en implementación)

Consultar [especificación 018](specs/018-configurador-agenda-ia.md). Chat y confirmación son operaciones distintas. Cada respuesta de chat entrega el borrador completo y su versión: el dueño puede revisar o seguir cambiándolo. No persiste servicios, horarios ni reglas hasta confirmar una versión explícitamente. El alcance inicial es negocio draft sin agenda configurada. La edición destructiva de agendas existentes no está habilitada. El contrato preciso de las rutas y códigos se consolidará al verificar la implementación.

### Chat de configuración inicial

POST /api/v1/admin/onboarding/chat, Bearer JWT administrativo. Request `{ message: string, conversationId?: UUID }` (mensaje de 1 a 2000 caracteres). Sin conversationId inicia una conversación; con ID continúa la propia. Respuesta 200: `{ assistantMessage, conversationId, draftVersion, draft, missingFields, validationErrors }`. No guardar configuración al responder al chat ni siquiera si el propietario escribe "confirmo". El perfil y la agenda sólo se aplican en la confirmación de la versión exacta. Se conserva el borrador en PostgreSQL, no sólo memoria del modelo. Límite de chat: 10 solicitudes por usuario autenticado por minuto (429 RATE_LIMIT_EXCEEDED).

### Confirmar la vista previa

POST /api/v1/admin/onboarding/confirm. Request `{conversationId: UUID, draftVersion: integer positivo, idempotencyKey: string de 1–120 caracteres}`. Respuesta 200: `{applied: true, conversationId, draftVersion, tenantId, status: "draft", activationRequirements}`. La misma solicitud repetida no crea duplicados; la versión desactualizada, una nueva clave después de persistencia o una agenda previamente configurada producen conflicto. 400 para datos inválidos o borrador incompleto; 401/403 por autenticación/permiso; 404 para conversación inexistente o ajena; 409 por conflictos; 503 si el proveedor no está disponible en chat. El chat no envía mensajes a clientes ni activa el canal.

### Perfil informativo y proveedor

El borrador usa name, rubro, timezone, services (name, duration, description?, price?), professionals (name, serviceNames), businessHours (dayOfWeek, startTime, endTime), blockedTimes (ISO con offset, reason?, professionalName?), maxDailyAppointments, minimumBookingNoticeHours, appointmentIntervalMinutes, cancellationPolicy?, customerFields (si se omite, name y phone; si se especifica, debe incluir name y phone; notes opcional). Cuando existe, el GET/PATCH del tenant devuelve onboardingProfile con rubro, cancellationPolicy, customerFields y servicePrices; no acepta una edición directa de ese perfil. Precios, política y campos del cliente son informativos hasta etapas posteriores.

El proveedor se habilita explícitamente mediante ONBOARDING_AI_PROVIDER=openai-compatible, ONBOARDING_AI_BASE_URL, ONBOARDING_AI_MODEL y ONBOARDING_AI_API_KEY. Las credenciales residen en variables servidor, nunca en el frontend/prompt/repositorio. Sin configuración el chat retorna indisponibilidad; las pruebas usan proveedor inyectado. El adaptador exige base HTTPS, timeout 20 segundos y límite de 100 KB de respuesta; impide redirecciones. Esta etapa no requiere pago durante pruebas y no llama al proveedor real sin configuración explícita.

## 30. Recepcionista por canal simulado (P4, simulador verificado)

POST /api/v1/admin/receptionist/simulate, JWT administrativo. Endpoint de prueba, habilitación explícita en entorno no productivo; nunca canal público ni envía WhatsApp. Tenant desde JWT. Request:

```json
{
  "customerRef":"sim-cliente-1",
  "phone":"+5491100000000",
  "messageId":"99fce492-9d08-41cc-bbfa-fafe5f706da7",
  "input":{"kind":"text","text":"¿Tenés turno mañana para corte?"}
}
```

customerRef 1–64 caracteres alfanuméricos, guión o guión bajo; phone en E.164 sintético, inmutable por conversación; messageId UUID. input acepta text o audio_transcript, texto de 1–2000 caracteres y confidence opcional de 0 a 1 en audio. El audio simulado es sólo una transcripción, no un archivo ni una invocación TTS/STT. Respuesta 200: {messageId,conversationId,version,text,audioText,pending:null | {operationId,action,confirmationText,timezone,serviceName?},appointment?:vistaAutorizada}. audioText idéntico a text para que el futuro adaptador TTS no cambie la respuesta. Acción propuesta no persiste turno hasta confirmación explícita en mensaje posterior; error de negocio puede responder texto actual y alternativas; provider fallido devuelve 503. Misma identidad+messageId+contenido devuelve respuesta previa; contenido distinto devuelve 409. 400 inválido, 401 no autenticado, 404 inexistente o simulador deshabilitado, 409 conflicto, 429 límite, 503 proveedor/servicio no disponible. Confirmar sólo una propuesta propia y vigente mediante respuesta exacta inequívoca, con confianza suficiente si proviene de audio.

Herramientas de dominio internas: getBusiness, listServices, getAvailability, listMyAppointments y execute con contexto de cliente verificado. No exponerlas directamente en HTTP de cliente. Propiedad de turnos por canal, no por teléfono introducido; operación versionada e idempotente. Ver [especificación 020](specs/020-recepcionista-whatsapp.md). Habilitación: `RECEPTIONIST_SIMULATION_ENABLED=true` únicamente fuera de producción; 30 solicitudes/minuto por administrador autenticado. Confirmación posterior exacta `confirmo`, `sí, confirmo` o `confirmar`, normalizada; confianza de audio >= 0.85. Ofertas limitadas a 8 horarios y 4 profesionales por horario, validadas por el motor. Interpretación real opcional mediante `RECEPTIONIST_AI_PROVIDER=openai-compatible`, `RECEPTIONIST_AI_BASE_URL` HTTPS, `RECEPTIONIST_AI_MODEL` y `RECEPTIONIST_AI_API_KEY`. Persistencia por evento con lease/CAS y resultado idempotente; pruebas de integración HTTP reales en PostgreSQL 16.16 con proveedor falso. No hay conexión con WhatsApp ni STT/TTS real.

## 31. WhatsApp oficial y notas de voz (P5)

GET `/api/v1/webhooks/whatsapp`: query hub.mode=subscribe, hub.verify_token y hub.challenge. 200 challenge como texto plano; 403 no autorizado. POST a la misma ruta: JSON raw <=256 KiB, X-Hub-Signature-256 HMAC SHA-256 firmado por Meta. 401 firma inválida, 400 JSON inválido, 413 tamaño excesivo, 503 almacenamiento no disponible, 200 éxito o evento no aplicable ignorado. No JWT; la cuenta/phone_number_id autenticadas y configuradas determinan tenant; jamás tenant ni credenciales definidos por un mensaje. ACK sólo después de persistencia. Procesamiento asíncrono con inbox PostgreSQL y worker, orden por cliente y deduplicación WAMID. No se envían datos a terceros ni plantillas fuera de ventana 24 h. Confirmación explícita posterior a propuesta con texto aceptado por Meta y timestamps válidos; fallo de envío ambiguo no se reintenta a ciegas. El canal no se monta en NODE_ENV=production, ni por defecto. Ver [spec 021](specs/021-whatsapp-voz-p5.md) para configuración, API de audio, identidad de número y límites.

Voz en P5: nota Ogg Opus mono, 5 MiB y 120 s máximos; STT/TTS configurables, sin almacenar binarios. Si el proveedor no entrega confianza calibrada, se permiten consultas y propuestas con audio, pero no confirmación. Para confirmar debe escribir «confirmo» en mensaje posterior. Si STT devuelve confianza explícita insuficiente (<0.85) se pide repetir o texto. Si falla voz saliente, el texto y un turno confirmado permanecen válidos.
