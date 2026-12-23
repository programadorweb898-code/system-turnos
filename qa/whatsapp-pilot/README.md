# Prueba piloto de WhatsApp (sólo datos ficticios)

**Backend P5 fusionado en development** (commit `c1d514284507d7d25395747e00813eb35f68d858`).
376 pruebas del backend aprobadas, CI de PR exitoso. Este kit prepara la prueba local con una cuenta ficticia; todavía no conecta Meta, no abre un túnel ni ejecuta IA externa ni envía mensajes. No necesita frontend, hosting pago, n8n ni sitio web del negocio.

## 1. Preparar el negocio de prueba

- En PostgreSQL LOCAL crear una base nueva y vacía llamada `turnos_pilot`. No utilizar ninguna base real ni eliminar datos existentes.
- En Windows, desde PowerShell, tener Node.js >=22.9, el repositorio [System-turnos-backend](https://github.com/programadorweb898-code/System-turnos-backend) en development y este repositorio de coordinación en la misma carpeta padre (por ejemplo, `System-turnos-backend` y `system-turnos`).
- Copiar `.env.pilot.example` de esta carpeta a `.env.pilot` dentro del backend y editarlo. `.env.pilot` está ignorado por Git en el backend. Completar sólo contraseña local de PostgreSQL, un JWT_SECRET aleatorio y PILOT_ADMIN_PASSWORD de al menos 12 caracteres. Generar secretos localmente con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Nunca pegar credenciales en un chat o publicarlas en GitHub.
- Con WhatsApp y audio apagados, desde backend ejecutar:

```powershell
npm ci
npm run build
node --env-file=.env.pilot ..\system-turnos\qa\whatsapp-pilot\seed.mjs
```

El seed se niega a operar sobre bases no locales, nombres ajenos a turnos_pilot, producción o WhatsApp activo. Aplica migraciones sólo en esa DB, abre un servidor local efímero para registrar y configurar por las rutas reales, y lo cierra. No borra nada. Registra **Barbería Demo QA** y devuelve tenantId y correo ficticio (no imprime contraseña). Dos servicios de 30 min (corte y arreglo de barba), un profesional, 09:00–17:00 todos los días, intervalo 30 min, máximo ocho turnos diarios; zona Buenos Aires. Si ya se creó ese correo, no sobrescribe el negocio: usar otra DB vacía con nombre turnos_pilot_* o inspeccionar el estado.

## 2. Preparar la cuenta de test oficial (pendiente)

Abrir [Meta for Developers: apps](https://developers.facebook.com/apps/), iniciar sesión con tu propia cuenta y seleccionar/crear una app de prueba con el producto/caso de uso WhatsApp. En la configuración de API de WhatsApp identificar el **número de teléfono de prueba asignado por Meta**, su Phone Number ID y WABA ID. Añadir exclusivamente tu propio teléfono como destinatario de test y completar la verificación que te pida Meta. No migrar el número de Somos Mundo 3D ni agregar números de clientes. Si Meta solicita método de pago, no continuar sin revisar.

Guardar privadamente en .env.pilot el App Secret de la app, el token temporal de acceso de esa cuenta y un verify token aleatorio propio. La variable WHATSAPP_ACCOUNTS_JSON será una sola línea:

```text
WHATSAPP_ACCOUNTS_JSON=[{"tenantId":"UUID producido por seed","phoneNumberId":"ID del número de prueba","wabaId":"ID de WABA de prueba","accessToken":"TOKEN_LOCAL_SECRETO","graphVersion":"VERSION_VIGENTE_DE_META","verified":true}]
```

Usar la versión de Graph API indicada en la app con formato vNN.0. Confirmar que WABA/phone pertenecen al test antes de usar verified:true. No pedir ni enviar tokens por mensajería.

## 3. Texto primero: modelo sin suscripción, si hay clave

Para el ensayo con el negocio ficticio se puede usar OpenRouter. El router gratuito tiene precio de modelo $0 y actualmente limita a 50 solicitudes diarias y 20 por minuto para cuentas sin créditos suficientes; la disponibilidad de modelos y compatibilidad JSON puede variar. No agregar fallback a modelos pagos. Usar datos ficticios, no clientes ni datos personales de su agenda. Configuración de ejemplo:

```text
RECEPTIONIST_AI_PROVIDER=openai-compatible
RECEPTIONIST_AI_BASE_URL=https://openrouter.ai/api/v1
RECEPTIONIST_AI_API_KEY=CLAVE_LOCAL
RECEPTIONIST_AI_MODEL=openrouter/free
```

La clave puede ser la que el propietario decida usar; no se verificó una clave real. [Router gratuito y límites](https://openrouter.ai/docs/cookbook/get-started/free-models-router-playground), [límites actuales](https://openrouter.ai/docs/api_reference/limits). Si no se configura modelo, se puede comprobar que el canal responde con indisponibilidad, pero no el diálogo de reservas.

## 4. Callback de prueba (sólo después de autorizar exposición)

Una vez verificados cuenta, secretos de prueba y modelo, configurar WHATSAPP_ENABLED=true en .env.pilot. Mantener audio apagado al principio. En PowerShell, terminal del backend:

```powershell
node --env-file=.env.pilot dist/index.js
```

En una segunda terminal desde backend, ejecutar el proxy local que **sólo deja pasar GET/POST del webhook**:

```powershell
node --env-file=.env.pilot ..\system-turnos\qa\whatsapp-pilot\webhook-proxy.mjs
```

No publicar el puerto 3000 directamente. Si se autoriza un túnel temporal, después de instalar cloudflared desde Cloudflare oficial, abrirlo exclusivamente al proxy 3001:

```powershell
cloudflared tunnel --url http://127.0.0.1:3001
```

La URL temporal no requiere un dominio propio ([documentación oficial](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)). El endpoint público será https://URL_TEMPORAL/api/v1/webhooks/whatsapp. En Meta pegar esa URL como callback, usar el verify token local y suscribir messages. La firma del cuerpo original verifica los POST. No usar login por email delante del callback porque Meta necesita entregar los eventos sin interacción humana. No abrir puertos del router. Cerrar el túnel al terminar.

## 5. Caso de prueba humano

Desde el único teléfono autorizado de test enviar al número de prueba:
1. «Hola, ¿qué servicios tienen?»
2. «Quiero un turno para corte de pelo mañana».
3. Elegir **un horario que haya ofrecido**: «Me llamo Ana (demo), el de las 10», ajustando la hora a la oferta real.
4. Confirmar con «confirmo» por mensaje separado **después** de que llegó la propuesta. Esperar más de un segundo, porque el canal descarta confirmaciones tardías o ambiguas.
5. Pedir «Mis turnos» y verificar que figure una sola reserva en agenda.
6. Pedir reprogramar, elegir otro horario ofrecido y confirmar; después cancelar y volver a confirmar. Verificar que no exista doble reserva.
7. Si un envío no llega, revisar logs/estado de cola sin reenviarlo a ciegas.

Con el panel aún sin repo GitHub creado, puede revisar la agenda por API administrativa en localhost usando el usuario de demo. No hacerlo en la base real.

## 6. Audio, segunda etapa (sin activar todavía)

El sistema acepta notas Ogg Opus mono ≤5 MiB y ≤120 segundos. P5 ya implementa STT/TTS, pero hay que elegir un proveedor que transcriba Ogg y genere Ogg Opus mono usando los endpoints compatibles. Algunos proveedores/planes facturan audio; no se presupone gratuidad. OpenRouter documenta ambos endpoints; su formato opus requiere revisar modelos compatibles (por ejemplo Inworld TTS-2/Flash: verificar voz española, precio y salida real antes de activar). [TTS oficial](https://openrouter.ai/docs/guides/overview/multimodal/tts), [STT catálogo](https://openrouter.ai/collections/speech-to-text-models). No habilitar WHATSAPP_AUDIO_ENABLED hasta probar con una voz aprobada y conocer costo. Sin confianza calibrada, confirmar turnos por texto; las notas de voz pueden consultar y proponer. Falla de síntesis no deshace una reserva ni duplica el texto.

## 7. Evidencia y cierre

El kit se verificó sobre PostgreSQL 16 aislado: se creó el negocio publicado con los servicios y reglas definidos; proxy con challenge correcto, firma válida sobre JSON raw, rechazo de firma falsa, rutas administrativas bloqueadas y evento repetido almacenado sólo una vez. Sin llamadas externas. Cerrar túnel y procesos al acabar la futura prueba, revocar token temporal si corresponde; conservar o limpiar sólo la DB ficticia con autorización. No se ha creado ni vinculado una WABA real, no se ha expuesto el endpoint ni enviado WhatsApp en vivo.

Documentación oficial: [Meta WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview), [webhook y seguridad](https://developers.facebook.com/docs/graph-api/webhooks/getting-started).
