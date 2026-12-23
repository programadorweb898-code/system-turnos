# P5 — Canal WhatsApp oficial y voz del recepcionista

## 1. Objetivo
Sistema SaaS de turnos para cualquier negocio sin sitio web externo. Cada negocio configura su propia agenda en el panel (P1–P3), obtiene su WhatsApp empresarial conectado a un recepcionista dedicado exclusivamente al negocio, conversa por texto o notas de voz y resuelve reservas, cancelación y reprogramación con el motor existente. P4 está integrado a development; P5 añade canal real sin delegar reglas al LLM. n8n podrá integrar recordatorios y automatizaciones posteriores, pero no sustituye el motor transaccional.

## 2. Restricciones de la primera versión
- Sólo Cloud API oficial de Meta; sin automatizar WhatsApp Web ni una sesión personal.
- No alterar cuentas o números existentes, activar webhooks Meta, enviar mensajes reales, contratar servicios ni desplegar a producción durante P5 de desarrollo. Probar con rutas HTTP reales, PostgreSQL aislado y adaptadores externos mock.
- Habilitación explícita y configuración servidor. Registro de vínculo administrado: cada phone_number_id y WABA autorizados pertenecen a un tenant; no confiar en tenant del webhook, del mensaje o de la IA. Los secretos no se guardan en repositorio, prompts, frontend ni logs. Onboarding automático de WABA/Embedded Signup y coexistencia con WhatsApp Business existentes requieren fase posterior y evaluación.
- No limitar el rubro; límites de horarios, duración, cupos y capacidad los aplica el motor, que impide turnos dobles.
- La ventana de conversación iniciada por el cliente admite respuesta de texto/nota de voz. No iniciar comunicaciones ni mandar plantillas o recordatorios en P5. Si el evento ya excedió la ventana, no enviar respuesta libre. No enviar a terceros. No garantizar costo cero en producción.
- Alcance mínimo de privacidad: ningún audio bruto en la BD ni logs; retener únicamente datos operativos acotados, con futura política de borrado y consentimiento/aviso de IA. Si falta proveedor de voz, ofrecer texto. La respuesta voz reproduce el mismo contenido del texto comprobado.

## 3. Entrada y salida
GET de verificación del webhook: modo subscribe y verify token comparado de forma segura, devuelve hub.challenge sólo si coincide. POST: HMAC-SHA256 del cuerpo binario exacto y App Secret; validar antes de parsear y rechazar firmas incorrectas, payloads inválidos y excesivos. Resolver la identidad del cliente desde remitente legítimo y la del negocio desde cuenta/número registrados. Status, campos no soportados y números desconocidos no crean turnos.

Identificador externo WAMID se transforma a UUID estable para P4; duplicados y payload conflictivo no generan nuevas operaciones. Persistir evento antes del ACK, con procesamiento duradero, orden/concurrencia controlados y reintentos acotados; no bloquear respuesta HTTP mientras conversa con modelo. Guardar estado de respuesta saliente. Entrega exactamente una vez por API remota no es garantizable tras fallo ambiguo; evitar reintento ciego si la API pudo aceptar un mensaje. Distinguir fallas conocidas de estado incierto.

Notas de voz: recuperar metadata y medio autenticados por ID, límite de tamaño/duración y MIME, URL HTTPS en dominios Meta aprobados, no redirecciones arbitrarias. Transcribir con proveedor configurado explícitamente; nunca inventar confianza. El diálogo admite nota de voz pero operaciones requieren confirmación inequívoca posterior; audio sin confianza válida >=0.85 debe reconfirmarse por escrito. La síntesis usa audioText del servidor sin cambiar su significado, formato admitido por WhatsApp; si falla, conservar respuesta textual y la operación válida. No incluir un audio de confirmación si no hay turno confirmado. El envío vincula destinatario a la identidad verificada del mensaje entrante.

## 4. Criterios de aceptación
1. Verificación GET legítima, webhook firmado correcto y ataque con firma incorrecta (sin escrituras).
2. Dos tenants con cuentas separadas: enrutamiento correcto, sender y WAMID no pueden transferir permisos; un número/WABA no configurado no ejecuta nada.
3. Mensaje de texto entra, consulta agenda real, recibe oferta, propone y confirma en evento posterior. Reserva aparece en PostgreSQL de prueba. Cancelar y reprogramar sólo propio.
4. Duplicados, entrega paralela, error/reintento del worker y conflicto de horario no duplican ni pierden reservas; fallos de proveedor no inventan un resultado. Evitar reenvío remoto de estado incierto.
5. Audio OGG/Opus válido con mocks de API: metadata, descarga, transcripción, respuesta textual y TTS multimedia. No enviar audio no solicitado fuera de canal; límites y credenciales validados. Probar error de descarga, síntesis y formato, y fallback sin nueva reserva.
6. Probar firma sobre raw body en router final, degradación y aislamiento. Typecheck, build, migraciones, suite completa contra PostgreSQL aislado. CI remoto y PR borrador, sin tocar main.
7. Documentar configuración exacta y pasos para una prueba futura con número de prueba de Meta y proveedor de voz. Prueba real sólo después de autorización explícita; no declarar conectada en esta fase.

## 5. Referencias oficiales
- [WhatsApp Business Platform Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview).
- [Meta Webhooks: firma y desafío](https://developers.facebook.com/docs/graph-api/webhooks/getting-started).
- [Webhooks y mensajes interactivos](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages).
- [P4: contrato conversacional](020-recepcionista-whatsapp.md).

Los nombres finales de variables, rutas y límites se consolidarán después de integrar y verificar los adaptadores.

## 6. Contrato de implementación

`GET /api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`: 200 texto plano con challenge válido; 403 si no coincide. `POST /api/v1/webhooks/whatsapp` recibe JSON original hasta 256 KiB, firma `X-Hub-Signature-256`. 401 firma ausente/incorrecta, 400 JSON inválido, 503 persistencia no disponible (Meta puede reintentar), 200 cuando se guardó o se ignoró un evento no aplicable. No JWT ni tenant del cliente en la ruta: la firma y la configuración verificada del número/WABA determinan el contexto. Sólo admite teléfonos remitentes E.164 representados como dígitos; identidades nuevas sin teléfono se ignoran hasta adaptar el esquema, nunca se inventa un número.

Configuración servidor exclusiva de ambiente de prueba (no se monta en NODE_ENV=production): `WHATSAPP_ENABLED=true`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCOUNTS_JSON` array con tenantId, phoneNumberId, wabaId, accessToken, graphVersion, verified:true. Un número y WABA distintos por tenant. Validar titularidad por operador antes de registrar. No divulgar credenciales. Worker de proceso efímero con inbox duradero PostgreSQL: claim/lease, etapas procesamiento, texto y audio; un ciclo activo por proceso, filas bloqueadas para proteger la concurrencia, resultado de entrega ambiguo se conserva sin reenvío ciego. No se envían mensajes fuera de ventana 24h ni plantillas. Una confirmación tardía sin propuesta previa efectivamente enviada no ejecuta ninguna mutación.

Voz opcional: `WHATSAPP_AUDIO_ENABLED=true`, `WHATSAPP_AUDIO_BASE_URL`, `WHATSAPP_AUDIO_API_KEY`, `WHATSAPP_AUDIO_STT_MODEL`, `WHATSAPP_AUDIO_TTS_MODEL`, `WHATSAPP_AUDIO_VOICE`. STT/TTS por API compatible configurada sin modelo por defecto. Ogg Opus mono, max 5 MiB y 120 segundos, se comprueba integridad/MIME/duración y pertenencia al número. Transcripción sin confianza calibrada permite consultas y propuestas, exige confirmación escrita; nota de voz TTS se genera a partir de texto determinístico, se etiqueta IA y se envía como voz (`audio.voice=true`) sólo tras texto aceptado. Texto es fallback; ningún fallo de voz revierte turnos. [Meta media](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media), [Meta audio messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages), [OpenAI-compatible STT](https://developers.openai.com/api/docs/guides/speech-to-text) (verificar compatibilidad del proveedor elegido, sin suponer suscripción).

## 7. Evidencia de implementación

[PR backend #36](https://github.com/programadorweb898-code/System-turnos-backend/pull/36), commit `536d11ef8453bb908471ae14bcb753619d8a873b`, árbol de trabajo probado idéntico al remoto. 50 suites y 376/376 pruebas aprobadas con PostgreSQL 16.16 aislado, typecheck/build y migraciones correctas. Incluye prueba de extremo a extremo que firma webhook HTTP con los bytes originales, procesa cola real, usa la API de voz y Meta simuladas a nivel HTTP, consulta el motor de reservas real, propone por voz, confirma por texto, duplica un evento sin reservar dos veces, cancela y verifica aislamiento de negocios. También comprueba fallback TTS. El worker exige que una confirmación de texto o voz con confianza suficiente llegue después del mensaje de propuesta inmediatamente anterior y después del segundo en que Meta aceptó su respuesta escrita; un resultado de envío incierto queda registrado, no se repite a ciegas. Se puede efectuar una consulta posterior sin aceptar una confirmación vieja. Se conserva la configuración P5 deshabilitada bajo producción. CI remoto pendiente al publicar PR. No se validó el número de usuario real ni proveedor de voz en vivo.
