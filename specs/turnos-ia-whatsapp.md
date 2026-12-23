# Spec: Sistema de turnos conversacional por WhatsApp

Estado: alcance aprobado por el propietario el 23/12/2026; iniciar implementación incremental P1.
Producto: System Turnos. Rama de origen: development. Esta especificación reemplaza el alcance anterior de integración con sitios web. Los contratos y la implementación se actualizan por etapas.

## 1. Objetivo y alcance

SaaS multi-tenant para profesionales y negocios de cualquier rubro que necesiten administrar turnos sin tener un sitio web. El dueño se registra, configura sus reglas conversando con una IA, confirma la propuesta y conecta el WhatsApp del negocio. El cliente final conversa con ese número mediante mensajes de texto y notas de voz, y puede reservar, cancelar o reprogramar. El asistente puede responder por escrito y en audio. El panel del propietario también admite conversación bidireccional por texto y voz (ver [especificación 019](019-panel-propietario-audio.md)). No necesita cuenta. El dueño conserva un panel para consultar y operar su agenda.

Fuera del MVP: widget, análisis/crawling de páginas de terceros, conexión de sitios web existentes, generación de un backend o workflow por negocio, pagos, marketing masivo, llamadas, gestión clínica y automatización de decisiones médicas. Una página pública de reservas propia no es necesaria para el MVP centrado en WhatsApp; evaluar más adelante, sin reintroducir la integración de sitios externos.

## 2. Punto de partida verificado (backend development)

- Node.js/TypeScript/Express, TypeORM, PostgreSQL; JWT, Zod, Jest.
- GET/PATCH /api/v1/admin/tenant: configuración y publicación del negocio. Ya existen maxDailyAppointments y minimumBookingNoticeHours.
- /api/v1/admin/configuration: servicios, profesionales, asignaciones profesionales-servicios, horarios del negocio y bloqueos.
- GET /api/v1/availability: consulta de disponibilidad autenticada. AvailabilityService usa hoy un intervalo fijo de 15 minutos; se requiere hacerlo configurable y mantener coherencia con creación/reprogramación.
- AppointmentService.create valida negocio publicado, servicio, horario, anticipación, límites, asignación y conflictos. Maneja conflicto de la restricción EXCL_appointments_professional_time y errores de límites/bloqueos del repositorio.
- /api/v1/admin/appointments permite listar, cancelar y reprogramar bajo autenticación administrativa. No exponer esas rutas al cliente final sin autorización específica por identidad de WhatsApp.
- POST /api/v1/auth/login existe; alta inicial solo mediante bootstrap:admin, que crea negocio y administrador en una transacción. Reutilizar ese caso de uso para el registro público con protección contra abuso.
- /api/v1/public/sites/:publicKey deriva el tenant de un sitio integrado. Sustituir su dependencia de WebsiteIntegration por un canal WhatsApp verificado, reutilizando servicios del dominio, no duplicándolos.
- system-turnos es el repo de coordinación (AGENTS.md, SDD.md, ARCHITECTURE.md, API-CONTRACT.md, DECISIONS.md y specs/). Se buscó el repo frontend previsto; no apareció entre los repos públicos encontrados. Verificar si existe localmente o en otro repositorio antes de crearlo.
- Auditoría de lectura; no se ejecutaron pruebas ni se verificó un despliegue.

## 3. Actores

1. Propietario/administrador autenticado: registra y configura su negocio, vincula canal, consulta y administra reservas.
2. Profesional: recurso reservable, uno o varios por negocio, con servicios asignados.
3. Cliente: identificado por el remitente de WhatsApp, con nombre y teléfono mínimos, puede consultar y gestionar únicamente sus propias reservas.
4. Agente configurador: interpreta lenguaje natural y propone datos estructurados; no modifica datos sin confirmación del administrador.
5. Agente recepcionista: entiende intención y ejecuta herramientas limitadas, conforme a la API, sin capacidad administrativa general.

## 4. Requisitos funcionales

### RF-01 Registro y acceso
Formulario de nombre comercial, email, contraseña y zona horaria (sugerir America/Argentina/Buenos_Aires, permitir cambio). Slug único generado/propuesto, sin pedir sitio web. Crear negocio en draft y administrador juntos o ninguno. No aceptar tenantId o rol proporcionado por el usuario. Validación, contraseña hasheada, unicidad y limitación de solicitudes; verificar email antes de activar canal en producción. El usuario inicia sesión con el mecanismo JWT ya existente.

### RF-02 Configuración conversacional
Chat autenticado de onboarding. Preguntar lo faltante, no inventar reglas, mantener un borrador independiente por tenant y usuario. Permitir revisar y corregir antes de confirmar. Campos:
- nombre, profesión/rubro, zona horaria;
- servicios: nombre, duración en minutos, precio opcional si se desea informar, descripción opcional;
- profesionales y sus asignaciones (para un trabajador independiente, proponer un único profesional);
- días y franjas horarias, descansos como intervalos separados, bloqueos puntuales;
- máximo de turnos diarios del negocio y anticipación mínima (horas);
- intervalo de inicio de turnos en minutos, separado de la duración del servicio: por ejemplo, cada 15 minutos para un servicio de 45;
- política de cancelación/reprogramación y datos mínimos del cliente.

Para MVP mantener horarios comunes del negocio; permitir bloqueos individuales. No prometer calendarios semanales individuales hasta especificarlos. Si un negocio necesita recursos simultáneos no representados por profesionales (mesas, equipos, cabinas), evaluar extensión explícita; no inventar capacidad.

El agente devuelve una propuesta validada por esquema; el servidor valida referencias, campos, horarios y reglas. La vista previa es editable. Confirmación aplica una versión concreta del borrador en una transacción, con control de concurrencia/idempotencia; si falla no deja configuración parcial. Cambios posteriores que afecten reservas confirmadas se rechazan o requieren resolución explícita; no borrar turnos existentes. Sólo publicar/activar por decisión explícita del dueño y cuando cumpla requisitos y canal verificado.

### RF-03 Vincular WhatsApp
Integrar con la API oficial de WhatsApp Business Platform. Cada tenant vincula su número mediante un proceso autorizado por el proveedor. No asumir que un número de WhatsApp Business actual puede coexistir sin restricciones; verificar la elegibilidad antes del piloto. Identificar tenant mediante phone_number_id validado del evento autenticado, nunca por texto del cliente ni por un tenantId que envíe. Mantener credenciales cifradas, fuera de prompts/logs/frontend. Gestionar estados desconectado, pendiente, activo y error. Verificar firma de eventos entrantes, deduplicar message_id, respetar el consentimiento y reglas de plantillas/ventana de atención de Meta. Sin envíos reales durante la prueba inicial.

### RF-04 Recepción de mensajes
El agente interpreta mensajes escritos o transcripciones de notas de voz (sujetas a verificación de canal e identidad) y ofrece respuestas por texto/audio coherentes. Si la transcripción es ambigua, solicita aclaración. El agente ofrece información del negocio y servicios reales, solicita fecha/franja, consulta disponibilidad, presenta opciones y pide confirmación inequívoca antes de una modificación. Resuelve fechas relativas en la zona horaria del negocio (mañana, próximo martes). Si hay ambigüedad pide aclaración. Si está fuera de alcance o el modelo/proveedor falla, informa y ofrece contacto humano. No inventar horarios/precios ni afirmar una operación antes de respuesta confirmada de la API. Puede identificarse como asistente virtual del negocio.

### RF-05 Reserva/gestión
Ofrecer horarios provenientes del motor. Al confirmar, revalidar disponibilidad y capacidad en la misma lógica de dominio. Ante conflicto, ofrecer opciones actualizadas; nunca duplicar una reserva por reintento del webhook. Cancelar sólo una reserva vigente del cliente autenticado por canal; si hay varias, pedir cuál. Reprogramar atómicamente: conservar la reserva original si el nuevo horario falla. Aplicar la política del negocio y conservar auditoría de actor/canal/operación. La identidad del cliente deriva del evento autenticado, no de un teléfono escrito en el chat.
El panel debe listar turnos, mostrar estados, permitir cancelación/reprogramación manual autorizadas y editar configuración sin IA.

### RF-06 Notificaciones
Generar evento de confirmación luego de persistir el turno. Recordatorios y mensajes fuera de ventana mediante reglas del proveedor; registrar estado de entrega y tratar fallas por separado de la transacción de turno. Reintentos idempotentes. El MVP de demostración usa un canal simulado; producción requiere test real y credenciales autorizadas.

## 5. Arquitectura propuesta

Panel Next.js/TypeScript -> API Express -> PostgreSQL/TypeORM (fuente de verdad).
Configurador y recepcionista son dos roles de IA dentro de una capa de aplicación, con herramientas y permisos distintos. No es necesario entrenar dos modelos ni tener dos servicios independientes. El proveedor LLM es intercambiable; respuestas estructuradas y límites de uso.

WhatsApp -> webhook autenticado -> resolución de tenant y cliente -> agente recepcionista -> herramientas de dominio -> API/reserva -> mensaje de confirmación. n8n resulta útil para prototipar y orquestar automatizaciones no críticas. No dar a n8n/LLM acceso SQL directo ni credenciales administrativas de todos los tenants. Para producción comercial, verificar licencia n8n (https://github.com/n8n-io/n8n/blob/master/LICENSE.md) antes de usarlo con cuentas de clientes. Alternativa recomendada si limita el SaaS: agentes, webhook y eventos implementados en Node.js; n8n queda opcional para automatización interna compatible. El dominio no depende de n8n ni de la IA. Usar modelos gratuitos sólo para pruebas no sensibles y evaluar tarifas, privacidad y confiabilidad antes de producción; no contratar servicios todavía.

## 6. Contratos nuevos propuestos (a acordar antes de implementar)

Todos con formato de error existente { error: { code, message } }. No son endpoints implementados.

- POST /api/v1/auth/register: businessName, email, password, timezone, slug opcional. 201 negocio draft + usuario (sin hash); 400 inválido, 409 email/slug duplicado, 429 abuso. No crea sitio.
- POST /api/v1/admin/onboarding/chat: message, conversationId opcional. 200 assistantMessage, conversationId, draftVersion, draft, missingFields, validationErrors. JWT y tenant resuelto en servidor.
- POST /api/v1/admin/onboarding/confirm: conversationId, draftVersion, idempotencyKey. 200 configuración aplicada, 400 inválido, 409 versión obsoleta/conflicto. Respuesta incluye requisitos de activación.
- GET /api/v1/admin/channels/whatsapp: estado y número enmascarado. El flujo exacto de conexión depende de onboarding oficial, se especificará por separado.
- GET/POST /api/v1/webhooks/whatsapp: verificación del proveedor / recepción de eventos firmados. Validación de firma sobre cuerpo original, límites y respuesta rápida tras registrar ingreso de forma duradera; no aceptar webhooks sin identidad válida.
- Herramientas internas recepcionista: listServices, getAvailability, listMyAppointments, createAppointment, cancelMyAppointment, rescheduleMyAppointment. Tenant y cliente se asignan en backend; no son argumentos confiados al modelo. La herramienta recibe datos validados y devuelve resultado real; acciones con confirmación/idempotencia.

## 7. Seguridad, datos y errores

Aislamiento tenant en cada consulta; permisos separados y mínimos; proteger onboarding de acceso cruzado y prompt injection. Nunca enviar a un modelo datos de otros tenants, credenciales, historiales completos innecesarios o notas sensibles de clientes. Definir retención/borrado de conversaciones y privacidad en producción. En sectores sensibles, limitar al turno administrativo. No usar datos del cliente para entrenamiento. No guardar contraseñas en logs, ni permitir que el chat del dueño las manipule.
Persistencia: migraciones TypeORM aditivas para rubro, intervalo configurable, reglas de gestión, borradores versionados, conexión WhatsApp y deduplicación/auditoría de eventos según spec técnica. Mantener históricos; retiro de WebsiteIntegration en dos fases: desactivar rutas y adaptar dependencias después de pruebas; eliminación de tablas/datos sólo con backup y autorización separada.
Operaciones críticas no dependen de lenguaje natural: la API aplica reglas y controles de base. Errores de validación 400, sesiones 401/403, recursos inaccesibles 404, conflictos 409, límites 429, indisponibilidad temporal 503 cuando corresponda. No filtrar existencia de datos de otro tenant.

## 8. Criterios de aceptación y pruebas

1. Dos dueños independientes se registran; cada uno puede iniciar sesión y sólo ve su tenant. Un fallo de alta no deja negocio sin usuario. Pruebas de duplicados/concurrencia y credenciales inválidas.
2. Barbería ficticia: el dueño indica lunes a sábado 9-17, descanso 13-14, corte de 30 min, barba 15 min, máximo 12/día, inicio cada 15 min. Se muestra propuesta; todavía no se guardan las reglas hasta confirmar. Confirmación repetida no duplica datos. Si el dueño cambia a 30 min por turno, la disponibilidad y creación respetan intervalo y duración.
3. Otro rubro ficticio utiliza diferentes servicios/horarios sin crear nuevo workflow, backend ni plantilla de datos rígida. Aislamiento comprobado.
4. Dos clientes intentan reservar el mismo recurso/horario simultáneamente; sólo una operación incompatible triunfa. El límite diario se aplica también bajo concurrencia. Un inicio que no cumple intervalo, fuera de horario, en descanso, bloqueado, o sin profesional habilitado falla.
5. Cliente solicita turno por chat simulado, recibe horarios reales, elige y confirma; turno aparece en agenda. Mensajes ambiguos no crean reservas, reintentar mismo evento no duplica. Inyección de instrucciones en chat no evita permisos ni confirmación.
6. Cliente cancela o reprograma exclusivamente sus propias reservas. Reprogramación fallida no pierde el turno original. Un intento de ID/teléfono de otro cliente o tenant no filtra datos.
7. Falla LLM/WhatsApp/n8n: no inventa resultados ni revierte reserva válida. El administrador puede operar agenda directamente.
8. Cliente no necesita usuario, negocio no necesita sitio externo. No se acepta widget ni se requiere publicKey de un sitio web.
9. Pruebas determinísticas con proveedor simulado, unitarias de validación, API e integración PostgreSQL con concurrencia; e2e panel/chat simulado. Piloto con WhatsApp real sólo tras aprobación y verificación de canal.

## 9. Plan incremental

P0. Aprobar nueva especificación, actualizar ARCHITECTURE.md, DECISIONS.md, AGENTS.md (responsabilidades y alcance, no mezclar con spec), API-CONTRACT.md y specs afectadas. Mantener SDD.md como metodología y corregir referencias obsoletas.
P1. Backend: registro público reutilizando bootstrap, intervalos configurables y pruebas. Revisar migraciones/constraints y baseline de tests en development; ejecutar con DB de test aislada.
P2. Backend: configuración estructurada en borrador y confirmación transaccional. Agente configurador con proveedor simulado y luego modelo real opcional.
P3. Panel Next.js: verificar si hay frontend recuperable; registro/login, chat, preview, edición y agenda. E2E dueño.
P4. Canal simulado y agente recepcionista: separar dominio de sites, herramientas seguras, identidad cliente, deduplicación, gestión de turnos, pruebas e2e.
P5. Conexión oficial WhatsApp y notificaciones; evaluar costos/licencia/proveedor, prueba en número autorizado, no mensajes a clientes sin aprobación.
P6. Retirar integración de sitios de forma segura y entregar piloto. Sin migraciones destructivas, despliegues ni merge a main sin revisión.

Definition of Done: criterios observados, tests verdes, contrato y documentación sincronizados, cambios en ramas desde development, commits descriptivos en español, revisión de PR y prueba de flujo completo.
