// Proxy limitado al callback de Meta. Ejecutar en terminal aparte, loopback.
// El túnel HTTPS futuro debe apuntar sólo a este puerto, no al backend.
import {createServer,request} from "node:http";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const ROUTE="/api/v1/webhooks/whatsapp",LIMIT=256*1024;
export function createPilotProxy(backendPort){
 if(!Number.isInteger(backendPort)||backendPort<1024||backendPort>65535)throw Error("Puerto de backend inválido");
 return createServer(async (req,res)=>{
  try{
   const u=new URL(req.url??"/","http://127.0.0.1");
   if(u.origin!=="http://127.0.0.1"||u.pathname!==ROUTE||!["GET","POST"].includes(req.method??"")){
    res.writeHead(404);res.end();return;
   }
   const chunks=[];let n=0;
   for await(const chunk of req){n+=chunk.length;if(n>LIMIT){res.writeHead(413);res.end();return;}chunks.push(chunk);}
   const raw=Buffer.concat(chunks);
   const headers={"content-length":String(raw.length)};
   for(const key of ["content-type","content-encoding","x-hub-signature-256"])if(typeof req.headers[key]==="string")headers[key]=req.headers[key];
   const upstream=request({hostname:"127.0.0.1",port:backendPort,path:ROUTE+u.search,method:req.method,headers,timeout:8000},response=>{
    res.writeHead(response.statusCode??502,{"content-type":response.headers["content-type"]??"text/plain","cache-control":"no-store"});
    response.pipe(res);
   });
   upstream.on("timeout",()=>{upstream.destroy();if(!res.headersSent)res.writeHead(504);res.end();});
   upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end();});
   upstream.end(raw);
  }catch{if(!res.headersSent)res.writeHead(400);res.end();}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PILOT_PROXY_PORT??3001),backendPort=Number(process.env.PORT??3000);
 if(!Number.isInteger(port)||port<1024||port>65535||port===backendPort)throw Error("Puerto único de proxy inválido");
 createPilotProxy(backendPort).listen(port,"127.0.0.1",()=>console.log("Callback local: http://127.0.0.1:"+port+ROUTE+" (sin túnel público)."));
}
