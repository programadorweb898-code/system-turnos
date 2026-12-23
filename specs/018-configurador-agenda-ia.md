# Especificación 018 — Configurador conversacional de agenda (P2)

Estado: alcance aprobado; implementación en desarrollo. Complementa [System Turnos por WhatsApp](turnos-ia-whatsapp.md), RF-02. No habilita recepción de clientes ni publicación del negocio.

## Objetivo y experiencia

El propietario inicia sesión y describe en lenguaje natural qué profesión ejerce, qué servicios ofrece y cómo quiere organizar su agenda. En cada turno el agente devuelve una respuesta conversacional y una vista previa estructurada del borrador completo. El propietario puede seguir modificando cualquier detalle: ningún mensaje, incluido "confirmo", activa automáticamente el guardado. Cuando está conforme, la interfaz muestra el detalle completo, exige una acción explícita Confirmar configuración y envía la versión revisada. Sólo entonces el backend aplica los datos, en una transacción.

Ejemplo: "Tengo una barbería, trabajo de lunes a sábado de 9 a 17, descanso de 13 a 14, cortes de 30 minutos y barba de 15, inicio cada 15 minutos, máximo 12 turnos por día". Debe preguntar datos faltantes (profesionales, asignaciones, anticipación, reglas no especificadas). Si después dice "cambiá a 18 horas", actualizar únicamente lo correspondiente en el borrador; mostrar todo otra vez. El negocio continúa draft hasta que el propietario publique/conecte el canal en fases posteriores.

## Alcance de primer incremento

Configuración inicial de negocios en estado draft que no tengan agenda, servicios o profesionales previos. No reemplazar ni borrar configuraciones existentes, reservas o datos históricos. El flujo de edición posterior de agenda activa se implementará con una especificación específica para preservar reservas. Los descansos se representan como franjas separadas; horarios por profesional no forman parte del MVP. Los bloqueos puntuales pueden ser globales o para un profesional indicado.

Los agentes de IA son capacidad de aplicación separada del Booking Engine. No tienen herramientas de modificación, JWT ni acceso directo a la base. El backend mantiene conversación y borrador, decide campos faltantes y valida JSON; la IA no es autoridad. Para desarrollo se inyecta un proveedor simulado, y se puede configurar un proveedor compatible con Chat Completions mediante credenciales explícitas de entorno. Sin credenciales el endpoint conversacional informa indisponibilidad; no simula resultados reales ni cobra de manera automática. No se usa la suscripción de ChatGPT para autenticar modelos de la aplicación.

## Modelo de borrador

Campos parciales mientras conversa; para confirmar deben satisfacerse requisitos del MVP:

- name, rubro, timezone; name/timezone pueden partir del registro y deben ser visibles.
- services: nombre único, duración positiva en minutos y descripción opcional. Precio opcional como información, sin cobros automatizados.
- professionals: nombre único, asignaciones por nombres de servicios existentes del borrador, al menos una asignación válida para ofrecer cada servicio.
- businessHours: día 0..6, horas válidas HH:mm, franjas no superpuestas. Un servicio debe caber en una franja válida.
- blockedTimes: fechas ISO con offset y fin posterior al inicio; profesional opcional del borrador.
- maxDailyAppointments, minimumBookingNoticeHours, appointmentIntervalMinutes (entero 1..1440; duración separada).
- cancellationPolicy (texto opcional) y customerFields (claves name, phone obligatorias, notes opcional). Son metadatos informativos hasta implementar la política/identidad del cliente; no afirmar que ya se aplican.

La API estricta valida límites, referencias, duplicados, rangos, zona horaria, coherencia y devuelve campos faltantes/errores de negocio. El modelo puede sugerir opciones, pero si faltan datos no los confirma por el propietario. El propietario puede corregir el borrador y recibir detalle de nuevo.

## Flujo y persistencia

Autenticación administrativa y tenant/user sólo del contexto verificado. Una conversación tiene id opaco UUID, versión incremental, borrador, historial limitado y estado abierto/aplicado. No acceder a conversaciones de otros usuarios o tenants. Cada respuesta de modelo se valida antes de guardar borrador; no guardar contenido inválido. No mantener transacción SQL abierta mientras espera el proveedor. Actualizar versión por compare-and-swap; si otra edición ocurrió, devolver conflicto, sin sobreescribir. La confirmación exige conversationId, draftVersion e idempotencyKey; repetir exactamente la operación devuelve resultado existente. Si la versión cambió, solicitar revisión. Si el tenant ya tiene configuración anterior o se modificó desde que empezó el borrador, preservar datos y reportar conflicto en vez de reemplazarlos.

En confirmación: lock del borrador y tenant, coordinación con lock de agenda existente, validar permiso y borrador otra vez, escribir reglas del tenant, servicios, profesionales y asignaciones, horarios y bloqueos dentro de una única transacción. Persistir referencia del resultado/idempotencia y onboardingProfile (rubro, política informativa, campos del cliente y precios informativos por serviceId) en la misma transacción. El perfil puede verse en la respuesta de administración del tenant; no se edita directamente por PATCH. Fallo implica rollback completo; nunca publicar automáticamente. PII/credenciales quedan fuera del contexto enviado al modelo.

## API propuesta

POST /api/v1/admin/onboarding/chat
- JSON {message: string, conversationId?: UUID}; texto máximo 2000 caracteres.
- 200 {assistantMessage, conversationId, draftVersion, draft, missingFields, validationErrors}.
- 400 datos inválidos; 401 sin sesión; 403 permiso incorrecto; 404 conversación inexistente/no propia; 409 versión/estado en conflicto; 503 proveedor no configurado/indisponible.
- Límites de uso y timeout del proveedor.

POST /api/v1/admin/onboarding/confirm
- JSON {conversationId, draftVersion, idempotencyKey}.
- 200 {applied: true, conversationId, draftVersion, tenantId, status: "draft", activationRequirements}.
- 400 borrador inválido/incompleto o request mal formado; 401/403 autenticación; 404 conversación no propia; 409 estado/versión/idempotencia conflictivos o configuración previa.

Verificar campos exactos y códigos contra código antes de integrar al contrato estable.

## Criterios de aceptación

1. Conversación autenticada inicia un borrador; cada respuesta contiene vista previa completa, versión y faltantes. Ninguna entidad de agenda se crea durante el chat.
2. El propietario modifica el borrador en otro mensaje; la versión sube y la anterior no puede confirmarse. La frase "confirmo" sola sigue sin persistir.
3. Confirmación incompleta o incorrecta rechazada; la correcta crea configuración completa en una transacción y sigue draft. Repetir solicitud idempotente no duplica servicios o profesionales.
4. Segundo tenant no puede consultar, editar ni confirmar conversación ajena. La identidad no se toma de campos o texto del usuario.
5. Dos confirmaciones concurrentes no duplican resultados. Una escritura fallida hace rollback de reglas, servicios y asignaciones. Un negocio con datos previos o alterados conserva sus datos.
6. Respuesta inválida del proveedor, error o timeout no modifica la agenda/borrador previamente válido; sin proveedor configurado no se realiza ninguna llamada. Mock local para reproducir estos casos.
7. Ejecución con PostgreSQL de pruebas, migraciones aditivas, typecheck, build, pruebas de integración HTTP con proveedor simulado y suite completa. No afirmar prueba real con LLM hasta disponer de credenciales y autorización.

## Fuera de alcance

Activación WhatsApp, mensajes reales, panel frontend, costos/contratación del proveedor, edición de agendas publicadas, precio como valor contable, política de cancelación aplicada a cliente, calendario individual recurrente y el agente recepcionista (P4/P5).
