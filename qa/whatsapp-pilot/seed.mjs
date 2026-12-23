// Ejecutar desde el checkout del backend, luego de compilar, con una DB local creada y vacía.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {once} from "node:events";

const stop=(reason)=>{console.error(reason);process.exit(1);};
if(process.env.PILOT_SEED_CONFIRM!=="crear-datos-ficticios"||process.env.NODE_ENV==="production")
 stop("Piloto deshabilitado: requiere PILOT_SEED_CONFIRM=crear-datos-ficticios y entorno no productivo.");
let database;
try{database=new URL(process.env.DATABASE_URL??"");}catch{stop("DATABASE_URL inválida.");}
if(!["postgres:","postgresql:"].includes(database.protocol)||!["localhost","127.0.0.1","[::1]"].includes(database.hostname)||!/^\/turnos_pilot(?:_[a-z0-9_-]+)?$/.test(database.pathname))
 stop("Usá exclusivamente PostgreSQL local con DB turnos_pilot o turnos_pilot_*. No se modificó ninguna base.");
if(process.env.WHATSAPP_ENABLED==="true"||process.env.WHATSAPP_AUDIO_ENABLED==="true")
 stop("Apagá los canales WhatsApp y audio antes de crear los datos ficticios.");
const email=process.env.PILOT_ADMIN_EMAIL??"pilot-demo@example.invalid";
const password=process.env.PILOT_ADMIN_PASSWORD??"";
if(!/^[^@\s]+@example\.invalid$/.test(email)||password.length<12)
 stop("PILOT_ADMIN_EMAIL debe ser @example.invalid y PILOT_ADMIN_PASSWORD una clave local de al menos 12 caracteres.");

let pkg;
try{pkg=JSON.parse(await readFile(resolve("package.json"),"utf8"));}catch{stop("Abrí la terminal en System-turnos-backend.");}
if(pkg.name!=="system-turnos-backend")stop("Abrí la terminal en System-turnos-backend.");
const {createApp}=await import(pathToFileURL(resolve("dist/app.js")).href);
const {AppDataSource}=await import(pathToFileURL(resolve("dist/database/data-source.js")).href);
let server,phase="inicialización";
try{
 await AppDataSource.initialize();
 phase="migraciones locales";await AppDataSource.runMigrations();
 // Puerto aleatorio loopback: nunca se habilita WhatsApp real ni se usa un
 // server existente que pueda estar conectado a otra base.
 server=createApp().listen(0,"127.0.0.1");await once(server,"listening");
 const base="http://127.0.0.1:"+server.address().port+"/api/v1";
 let token="";
 async function req(method,path,data,expected=200){
  phase=method+" "+path;
  const r=await fetch(base+path,{method,headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:data===undefined?undefined:JSON.stringify(data)});
  if(r.status!==expected){const b=await r.json().catch(()=>({}));throw new Error("HTTP "+r.status+" "+(b.error?.code??"ERROR"));}
  return r.json();
 }
 const registration=await req("POST","/auth/register",{businessName:"Barbería Demo QA",email,password,timezone:"America/Argentina/Buenos_Aires"},201);
 token=(await req("POST","/auth/login",{email,password})).accessToken;
 await req("PATCH","/admin/tenant",{maxDailyAppointments:8,appointmentIntervalMinutes:30,minimumBookingNoticeHours:0});
 const corte=await req("POST","/admin/configuration/services",{name:"Corte de pelo",duration:30},201);
 const barba=await req("POST","/admin/configuration/services",{name:"Arreglo de barba",duration:30},201);
 const professional=await req("POST","/admin/configuration/professionals",{name:"Alex (demo)"},201);
 await req("PUT","/admin/configuration/professionals/"+professional.id+"/services",{serviceIds:[corte.id,barba.id]});
 for(let dayOfWeek=0;dayOfWeek<7;dayOfWeek++)await req("POST","/admin/configuration/business-hours",{dayOfWeek,startTime:"09:00",endTime:"17:00"},201);
 await req("POST","/admin/tenant/publication",{});
 const tenant=await req("GET","/admin/tenant");
 console.log(JSON.stringify({resultado:"negocio ficticio publicado en base local",tenantId:registration.business.id,adminEmail:email,services:[corte.name,barba.name],professional:professional.name,intervalMinutes:30,maxDailyAppointments:8,timezone:"America/Argentina/Buenos_Aires",tenantStatus:tenant.status??tenant.business?.status??"publicado"},null,2));
}catch(e){
 console.error("Preparación fallida en "+phase+". Usá otra base local vacía o revisá el estado antes de reintentar. No se borraron registros.");
 process.exitCode=1;
}finally{
 if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
 if(AppDataSource.isInitialized)await AppDataSource.destroy();
}
