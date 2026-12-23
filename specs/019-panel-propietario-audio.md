# Especificación 019 — Panel del propietario y conversación por texto y audio (P3)

Aprobada continuidad el 23/12/2026. Complementa [018 — Configurador conversacional](018-configurador-agenda-ia.md) y [producto por WhatsApp](turnos-ia-whatsapp.md). El usuario pidió explícitamente interacción bidireccional por texto y audio, tanto en el panel como para el cliente final de WhatsApp; los respectivos canales tienen tecnologías diferentes.

## Objetivos y alcance

Construir un frontend Next.js/TypeScript independiente de Express, para escritorio y teléfono, en español. Registro, inicio/cierre de sesión, panel del negocio, chat configurador con texto y audio, previsualización íntegra y editable mediante conversación, guardado explícito y agenda administrativa. No requiere sitio web externo ni crea widget. No desplegar a producción en esta etapa. No generar un repositorio o interfaz independiente por cada rubro.

## Flujo del propietario

1. Registro: nombre comercial, correo electrónico, contraseña, zona horaria (sugerida America/Argentina/Buenos_Aires). Mostrar validaciones de API y pasar a login tras alta.
2. Inicio de sesión: sesión aislada por usuario/tenant. Mostrar nombre, estado del negocio (borrador sin activar, publicado), accesos e información de configuración. Mantener al cliente fuera de la interfaz administrativa.
3. Configurar por conversación: texto libre, ejemplos de mensajes y micrófono opcional. El servidor autentica e identifica el tenant. Cada respuesta muestra texto y ofrece audio.
4. Vista previa clara, no sólo un bloque JSON: nombre/rubro/zona, servicios/duración/precio informativo, profesionales y servicios asignados, franjas por día, descansos, bloqueos, máximo diario, anticipación mínima e intervalo entre inicios. Mostrar versión, campos faltantes y errores. Distinguir metadatos informativos que todavía no se aplican al motor.
5. Si desea cambiar algo, el propietario dicta o escribe nuevas instrucciones. Reemplazar vista previa con la nueva versión devuelta por API. Si el backend detecta edición concurrente, recargar/reanudar por chat y no confirmar una versión vieja.
6. Cuando el dueño está conforme con todo, pulsar Confirmar configuración. Deshabilitado si faltan campos, hay errores o existe solicitud en curso. Siempre confirmar la versión visible con clave idempotente estable para reintentos ambiguos; no guardar ante una frase pronunciada/escrita como "confirmo". Si el servidor confirma, mostrar resultado/estado draft, requerimientos de activación y datos persistidos. No activar WhatsApp ni publicar automáticamente.
7. Agenda administrativa: listar citas por rango con estados, permitir cancelación/reprogramación conforme a endpoints existentes, con revisión y confirmación explícita y tratamiento de conflictos. No habilitar reservas externas en esta etapa.

## Interacción por voz (nuevo requisito)

La conversación debe permitir tanto texto como audio en ambas direcciones.

### Panel del propietario
- Entrada de texto siempre disponible. El botón de micrófono permite dictar en español (preferir es-AR), solicitando permiso de micrófono sólo por interacción explícita del propietario. El texto reconocido se muestra en el campo editable, sin envío automático; puede corregirlo o cancelar. La disponibilidad de reconocimiento depende del navegador y su servicio de voz. Ante permiso denegado, falta de soporte o error, mantener texto y explicar el estado.
- Cada respuesta conserva texto y ofrece Reproducir/Detener mediante síntesis de voz del navegador en español; reproducción automática sólo si el dueño la habilita. No bloquear confirmaciones o el chat por fallas de voz. Desactivar micrófono/reproducción al salir, detener audio previo antes de iniciar otro, mantener controles accesibles.
- No contratar proveedor TTS/STT en esta fase. No iniciar micrófono en segundo plano, no guardar audio crudo en el panel. Informar que el navegador puede procesar el dictado con su servicio, según soporte.

### Cliente por WhatsApp (P4/P5)
- Recibir mensajes de texto o notas de voz del remitente verificado. Una nota de voz se transcribe mediante adaptador STT, con consentimiento/privacidad y límites, conservando identidad del canal. Tratar transcripción como texto no confiable; si es ambigua pedir aclaración, nunca confirmar una modificación simplemente por una confianza baja.
- Respuesta de recepcionista disponible escrito y/o como nota de voz según el canal y la preferencia configurada/expresada. TTS produce audio a partir de la misma respuesta validada del servidor, no una segunda respuesta independiente que pudiera cambiar la conclusión.
- No generar audio en navegador del cliente WhatsApp: el backend debe crear/subir el archivo compatible con el canal oficial. Validar requisitos, costos, retención y proveedor al implementar, sin contratación ni audio real en P3. Si STT/TTS falla, ofrecer texto y no perder un turno válido. No almacenar audios crudos innecesariamente, limitar tamaño/duración y proteger datos del cliente. Reutilizar el mismo motor de turnos y los mismos criterios de confirmación.

## Arquitectura y seguridad

Proyecto frontend separado (repo previsto system-turnos-frontend). Conexión al backend por un BFF de Next.js de mismo origen, usando base URL del servidor configurada por entorno, lista de rutas permitidas y cookies HttpOnly para sesión, Secure en producción, SameSite y control de origen para mutaciones. Nunca almacenar JWT en localStorage, exponer clave de modelo, aceptar URL de proxy externa enviada por el navegador ni acceder a DB desde UI. Los controles front-end no sustituyen permisos del backend. Sesión expirada, errores de autenticación o proveedor, validación y conflictos se muestran con mensajes comprensibles; no mostrar trazas/sensibles.

Endpoints oficiales: POST /api/v1/auth/register, POST /api/v1/auth/login, GET /api/v1/admin/tenant, POST /api/v1/admin/onboarding/chat, POST /api/v1/admin/onboarding/confirm, GET de configuración/agenda y gestión administrativa según API-CONTRACT.md. No asumir funciones no implementadas. Modelo real requiere variables explícitas del backend; desarrollo con proveedor simulado y pruebas locales sin costos. Si no hay proveedor disponible, indicar indisponibilidad; no fingir que la IA está conectada.

## Criterios de aceptación

1. Navegador de escritorio y mobile: propietario registra e inicia sesión, ve sólo su negocio.
2. Escribe/dicta una configuración (por ejemplo barbería, lunes a sábado 9–17, cortes de 30 min, 12 turnos al día) y obtiene detalle estructurado. El audio no contiene una conclusión distinta del texto. Dictado figura editable y no envía por sí solo.
3. Solicita cambiar cierre a 18; vista previa refleja nueva versión. Confirmar deshabilitado con faltantes o error. Nada se persiste mientras conversa. Confirmación explícita guarda la versión actual.
4. Tras confirmación, muestra la agenda/configuración almacenada y estado draft; no activa canal real. Reintentos no duplican.
5. Permisos: una sesión no muestra otro tenant, JWT no visible a JS del cliente, mutaciones cross-origin rechazadas. Cerrar sesión limpia contexto y audio.
6. Si no existe voz o permiso, texto mantiene todas las funciones. Si modelo falla, error visible y borrador válido conservado. Controles funcionan con teclado y lectores de pantalla, responsive sin desbordamiento.
7. Ejecutar typecheck, build, pruebas de navegador y API simulada o backend local aislado; documentar diferencias y lo que no se verificó (micrófono/dispositivo, proveedor real, WhatsApp). Ninguna cuenta real ni producción modificada.

## Evolución

Si el panel tiene que conservar usuarios a través de dispositivos se ampliará sesión y recuperación conforme a requisitos. Una edición de configuración activa debe proteger reservas existentes. STT/TTS de WhatsApp y notas de voz requieren nueva especificación técnica de canal y proveedor. El backend seguirá como fuente de verdad y no dependerá de un navegador ni de voz.
