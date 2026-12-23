# Especificación 020 — Recepcionista conversacional de turnos (P4)

Estado: alcance aprobado por propietario 23/12/2026. Implementación inicial con canal simulado, sin conectar WhatsApp real, sin enviar mensajes a terceros ni contratar modelos. Complementa [turnos-ia-whatsapp.md](turnos-ia-whatsapp.md), RF-03/04/05/06. El panel (P3) tiene su repositorio pendiente y no bloquea el backend recepcionista. El requisito de texto y voz bidireccional se aplica también al cliente final.

## 1. Objetivo y actores

El cliente del negocio escribe o envía una nota de voz al número de WhatsApp del negocio. El agente recepcionista habla de manera natural, identifica qué servicio/fecha solicita, consulta disponibilidades reales, propone una operación, pide confirmación inequívoca y sólo entonces realiza una reserva, cancelación o reprogramación. Puede responder por texto y/o audio. No requiere cuenta de cliente. El negocio se gestiona mediante su panel. Para este incremento se prueba por un adaptador de canal simulado autenticado como administrador, no por un número real.

- Propietario: administra un tenant, sin acceso a conversaciones de otros negocios.
- Cliente: identidad asociada al canal y remitente verificados por el adaptador, no al teléfono que escriba ni a la interpretación del modelo.
- Recepcionista: rol de IA sin acceso a SQL/JWT ni herramientas administrativas. Usa lectura y propuestas estructuradas; la modificación efectiva es del backend determinístico.
- Motor existente: AppointmentService, AppointmentRepository, AvailabilityService, AppointmentManagementRepository y PostgreSQL son fuentes de verdad. No duplicar lógica de disponibilidad, límites, concurrencia o solapamientos.

## 2. Reglas de interacción

### Consultar
Mostrar servicios activos del tenant publicado, duración y precio únicamente si existe como dato informativo. Preguntar si no se sabe servicio, profesional o fecha. Las fechas relativas se interpretan en la zona horaria del negocio con fecha actual real suministrada al intérprete. Toda opción de turno debe proceder de disponibilidad consultada en backend. Mostrar inicios/fin y profesional en hora local; distinguir offsets horarios cuando corresponde. No usar un resultado previo como garantía.

### Reservar
El cliente elige un horario ofrecido para ese servicio y profesional (o cualquier profesional disponible), nombre mínimo y datos necesarios. Teléfono del canal verificado, no el escrito en texto. La IA puede proponer un borrador de acción; el servidor valida todas las referencias y reconsulta disponibilidad. Mostrar resumen exacto (servicio, fecha, hora, duración o fin, profesional cuando corresponda) y solicitar confirmación explícita en un mensaje posterior. La propuesta tiene UUID de operación generado en servidor, no por modelo. Al confirmar, revalidar en la misma lógica transaccional que la reserva existente, incluidas capacidad diaria, anticipación, intervalo, bloqueos y exclusión. Si otro cliente ganó el turno, informar conflicto y volver a consultar. No inventar una reserva.

### Cancelar y reprogramar
El agente sólo puede listar/gestionar turnos propios mediante una relación de propiedad que se creó junto a la reserva y que verifica tenant, canal e identidad del cliente. Un UUID o un teléfono coincidente con una reserva web previa no concede propiedad. Si hay varias reservas, pedir cuál. Mostrar turno, acción y nuevo horario antes de confirmar. Cancelar sólo futuros activos según reglas existentes; reprogramar atómicamente, preservando el anterior si falla el nuevo. Política textual almacenada en onboarding es informativa: no afirmar que impone una restricción automática mientras no exista una regla ejecutable. Historial de cambios identifica actor cliente/canal explícitamente, no inventar admin.

### Confirmación y cambios
Un mensaje como "sí, confirmo" sólo ejecuta una propuesta pendiente previamente mostrada al mismo cliente. Una respuesta ambigua, "sí pero a las 18", negativa o nueva consulta no autoriza la operación previa; aclarar o sustituir/revisar la propuesta. Sin pendiente, no ejecutar aunque el usuario diga "confirmo". El intérprete nunca puede llamar una herramienta de escritura directamente. Identificador y parámetros de acción los fija el servidor en la propuesta persistida. Duplicados del mismo mensaje devuelven el resultado previo; si el ID se reutiliza con contenido diferente, rechazar. No ejecutar más de una operación por confirmación.

## 3. Texto y voz

Entrada simulado:
- kind=text: mensaje escrito.
- kind=audio_transcript: texto que representaría la transcripción de una nota de voz. Si la transcripción es incierta, incompleta o ambigua, pedir aclaración antes de ofrecer/confirmar. No tratar un texto de audio de baja confianza como autorización efectiva.

Salida: respuesta textual real del agente/servidor y campo audioText derivado del mismo contenido, no generado por otro modelo que pueda modificar el sentido. P4 no graba, transcribe ni sintetiza audio real de WhatsApp. P5 incorporará descarga autenticada de media, límites de duración/tamaño, STT y TTS/nota de voz con proveedores evaluados, consentimiento y retención mínima. Ofrecer respuesta escrita si voz falla; no revertir una reserva válida. No realizar llamadas telefónicas.

## 4. Arquitectura de aplicación

Adaptador de entrada autenticado -> contexto cliente confiable -> conversación persistida -> interpretación del lenguaje natural -> herramientas de lectura o propuesta de mutación -> respuesta textual + audioText -> confirmación explícita posterior -> motor determinístico -> resultado real.

En P4 separar dos módulos:
1. Adaptador de dominio recepcionista: lista negocio/servicios, disponibilidad, reservas propias, ejecuta una acción tipada idempotente. Nunca acepta una identidad proveniente del modelo. Usa el motor existente, propiedad transaccional y ledger de operaciones.
2. Conversación: mensajes persistidos, historial acotado, versión/borrador de operación pendiente, deduplicación de eventos. Proveedor de interpretación intercambiable, activado únicamente con variables servidor explícitas. Proveedor falso inyectado para pruebas. No llamadas externas ni uso/costo real en QA.

El adaptador de dominio recibe {tenantId,channel,customerKey,phone} resuelto por el servidor. Channel simulator/whatsapp son espacios distintos de identidad; en producción se resolverá a partir del webhook oficial firmado y del identificador de número/cuenta, no de una ruta pública suministrada por el usuario. El modelo no recibe credenciales, ID del tenant, identidad de otros usuarios ni notas sensibles innecesarias. Acciones con parámetros estrictos y referencias válidas.

## 5. Contrato interno de herramientas

getBusiness(ctx): {name,timezone}.
listServices(ctx): [{id,name,duration,price?}].
getAvailability(ctx,{serviceId,date,professionalId?}): [{startAt,endAt,professionals:[{id,name}]}], limitar opciones enviadas al modelo.
listMyAppointments(ctx): [{id,serviceId,professionalId,startAt,endAt,status,customerName}] exclusivamente propios.
execute(ctx,action,operationId): resultado real con vista de turno.

Action:
- {kind:"book",serviceId,professionalId?,startAt,customerName}
- {kind:"cancel",appointmentId}
- {kind:"reschedule",appointmentId,startAt,professionalId?}

operationId UUID estable, ámbito tenant/canal/cliente. Reusar ID con acción diferente es conflicto. La relación de propiedad y registro de resultado deben ser transaccionales con creación/cancelación/reprogramación. Reproducir resultado original sin duplicar. Los errores de disponibilidad se traducen a alternativas/consultar nuevamente.

## 6. Contrato HTTP provisional del simulador

POST /api/v1/admin/receptionist/simulate: endpoint interno de prueba con JWT de administrador, explícitamente habilitado sólo en entorno no productivo. Nunca habilitado en producción. No es el webhook real. El tenant viene del contexto de autenticación, no del cuerpo. Request: customerRef sintético, phone de prueba, messageId único, input {kind:"text"|"audio_transcript",text,confidence?}. Validar sintaxis, tamaño, rate-limit, identidad inmutable por conversación, ausencia de campos desconocidos. No enviar mensajes al teléfono ni usarlo para verificar una reserva anterior.

Response: texto, audioText idéntico, estado/resultado únicamente basado en backend, propuesta pendiente identificada/versionada si corresponde; nombres exactos y códigos se consolidarán contra implementación. Sin proveedor configurado, error explícito 503 o alternativa controlada; las pruebas usan provider inyectado. No crear turnos fuera de base aislada de QA.

## 7. Persistencia y concurrencia

Migraciones aditivas: vínculo de reserva a identidad de canal; ledger de operaciones; conversación por tenant/canal/cliente y versión; eventos procesados con digest y respuesta. Historial limitado, sin almacenar audio bruto. Aislar conversaciones de distintos tenants. Usar locks/constraints PostgreSQL existentes y únicos idempotentes. No mantener transacción SQL durante llamada al modelo; actualizar conversación por CAS/lock después de recibir respuesta. Si falla almacenamiento de respuesta después de modificar el turno, el resultado idempotente permite reintento sin duplicar. No ejecutar una confirmación de propuesta que quedó reemplazada.

## 8. Criterios de aceptación

1. Dos tenants publicados y configurados de rubros distintos. El cliente A ve sólo servicios y reservas del negocio A; no puede leer ni cambiar las de otro remitente/negocio ni turnos legacy por escribir su teléfono.
2. Texto de cliente pide corte para fecha futura: servicio, horarios válidos, elección, propuesta, sin nueva reserva hasta confirmación. Confirmación crea una sola reserva y aparece en agenda.
3. Audio simulado de cliente solicita cambio; transcripción incierta no autoriza operación. Respuesta textual y audioText idénticos. El cliente puede cancelar o reprogramar su turno con confirmación posterior.
4. Dos confirmaciones simultáneas para el mismo recurso incompatible: sólo una reserva válida. Reenvío de mensaje/operationId no duplica; diferente contenido con ID igual produce conflicto.
5. Intento de reprogramar a hora ocupada, fuera de regla o bloqueada: turno original se conserva; nunca se pierde o cancela automáticamente.
6. Inyección de instrucciones en el chat/modelo, IDs inventados, mensaje "confirmo" sin propuesta y confirmación ambigua no crean datos.
7. El simulador está autenticado y deshabilitado por defecto/producción; falla de proveedor no altera reservas ni afirma resultados falsos. Actores registrados correctamente.
8. Unit tests de interpretación/validación y pruebas HTTP con proveedor simulado; integración real PostgreSQL (migraciones, concurrencia, aislamiento, idempotencia, cancelación/reprogramación). Verificar typecheck/build, suite completa, contrato y PRs de desarrollo.

## 9. Fuera de alcance

Conexión real a Meta WhatsApp Cloud API, número empresarial, WABA y coexistencia, webhooks firmados, tokens, plantillas, envíos reales, STT/TTS de proveedor, cobros, publicación automática y políticas de cancelación ejecutables. Requieren especificaciones y autorización de canal/costos en etapa siguiente; no tocar producción o main.

## 10. Implementación verificada (P4)

Backend integrado en [PR #33](https://github.com/programadorweb898-code/System-turnos-backend/pull/33), sin merge ni despliegue. PostgreSQL 16.16 aislado, migraciones aplicadas, compilación y typecheck correctos, 44 suites y 335/335 pruebas aprobadas localmente. CI remoto pendiente al crear el PR.

El simulador requiere `RECEPTIONIST_SIMULATION_ENABLED=true` y entorno distinto de producción; JWT de administrador y límite de 30 solicitudes/minuto por usuario autenticado. La entrada de audio simulada requiere confianza >= 0.85 para autorizar una operación. Acepta confirmación inequívoca en un nuevo mensaje: `confirmo`, `sí, confirmo` o `confirmar` (normalización de mayúsculas, acentos y puntuación final). El servidor valida oferta previa real, limita a 8 horarios y 4 profesionales por horario, conserva propiedad por canal y utiliza operación idempotente y lease/CAS de conversación. La salida `pending` incluye timezone y serviceName opcional. Para interpretación real, configuración de servidor `RECEPTIONIST_AI_PROVIDER=openai-compatible`, `RECEPTIONIST_AI_BASE_URL` (HTTPS), `RECEPTIONIST_AI_MODEL`, `RECEPTIONIST_AI_API_KEY`; no configurada ni invocada durante las pruebas. P5 sigue pendiente para WhatsApp y audio real.
