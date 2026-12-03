import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import WebSocket from '../vendor/ws/wrapper.mjs';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { createServer } from '../server.js';
import { getConfiguredModel, redactSensitive } from '../backend/config.js';

// Explicit, billable smoke test. Only fictional learning questions are sent.
const directory=await mkdtemp(path.join(os.tmpdir(),'medqr-live-check-'));
// A smoke test must never put its invented patients in a configured remote database.
const server=createServer({dataDir:directory,storageOptions:{supabase:{enabled:false}}});
const usePipe=process.argv.includes('--pipe');
let target, cookie='';
function call(route,body) {
  return new Promise((resolve,reject)=>{
    const req=http.request({...target,path:route,method:body?'POST':'GET',headers:{
      'Content-Type':'application/json',Cookie:cookie,'X-Request-Id':crypto.randomUUID()
    }},res=>{
      if(res.headers['set-cookie']) cookie=res.headers['set-cookie'][0].split(';')[0];
      const parts=[];
      res.on('data',part=>parts.push(part));
      res.once('error',reject);
      res.once('end',()=>{
        try {
          const bytes=Buffer.concat(parts);
          resolve({status:res.statusCode,body:res.headers['content-type']?.startsWith('audio/')?bytes:JSON.parse(bytes.toString())});
        } catch(e) {reject(e);}
      });
    });
    req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
}
try {
  if(usePipe) {
    target={socketPath:process.platform==='win32'?'\\\\.\\pipe\\medqr-check-'+crypto.randomUUID():path.join(directory,'check.sock')};
    server.listen(target.socketPath);
  } else {
    server.listen(0,'127.0.0.1');
  }
  await once(server,'listening');
  if(!usePipe) target={hostname:'127.0.0.1',port:server.address().port};
  const health=await call('/api/health');
  console.log(JSON.stringify({model:getConfiguredModel(),server:health.status,credentialLoaded:health.body.apiConfigured,transport:usePipe?'local IPC/HTTP':'TCP/HTTP'}));
  const assistant=await call('/api/assistant/conversations',{lang:'en'});
  const patient=await call('/api/vp/session/start',{lang:'en',mode:'random'});
  const scenarios=[
    ['assistant','/api/assistant/message',{conversationId:assistant.body.conversation?.id},'What does the left ventricle do? Answer in one sentence.','Which circulation did you just describe?'],
    ['patient','/api/vp/message',{sessionId:patient.body.sessionId},'What brought you in today? Please describe the main problem in your own words.','When did that problem first start?']
  ];
  for(const [mode,route,ids,first,followUp] of scenarios) {
    for(const [index,message] of [first,followUp].entries()) {
      const result=await call(route,{...ids,lang:'en',message});
      const reply=(result.body.assistantMessage||result.body.patientMessage)?.text;
      const ok=result.status===200 && typeof reply==='string' && reply.trim().length>0;
      console.log(JSON.stringify({mode,turn:index+1,status:result.status,ok,code:result.body.code,
        ...(ok?{reply:redactSensitive(reply).slice(0,220)}:{})}));
      if(!ok) { process.exitCode=1;break; }
    }
  }
  if(process.argv.includes('--audio')) {
    const origin=usePipe?'http://localhost':'http://127.0.0.1:'+target.port;
    const live=await new Promise(resolve=>{
      const ws=new WebSocket(origin.replace('http:','ws:')+'/api/live',{
        headers:{origin,cookie},...(usePipe?{createConnection:()=>net.connect(target.socketPath)}:{})
      });
      const timer=setTimeout(()=>finish('TIMEOUT'),16000);
      function finish(result) {clearTimeout(timer);ws.close();resolve(result);}
      ws.on('open',()=>ws.send(JSON.stringify({type:'start',mode:'assistant',lang:'uz',conversationId:assistant.body.conversation.id})));
      ws.on('message',data=>{const m=JSON.parse(data);if(m.type==='ready'||m.type==='error')finish(m.code||'READY');});
      ws.on('error',()=>finish('CONNECTION_ERROR')); ws.on('close',()=>finish('CLOSED'));
    });
    console.log(JSON.stringify({liveSetup:live})); if(live!=='READY') process.exitCode=1;
    const prompts={uz:'Assalomu alaykum, bemorning arterial qon bosimi va yurak urish tezligini tekshirishimiz kerak.',
      en:'Hello, doctor. I have been experiencing chest pain for two days.',
      ru:'Здравствуйте, доктор. У меня несколько дней болит голова.'};
    for(const [lang,text] of Object.entries(prompts)) {
      const tts=await call('/api/voice/speak',{lang,text,voice:'assistant'});
      const valid=Buffer.isBuffer(tts.body) && tts.body.toString('ascii',0,4)==='RIFF';
      console.log(JSON.stringify({tts:lang,status:tts.status,validWav:valid,code:tts.body?.code}));
      if(!valid){process.exitCode=1;break;}
      const stt=await call('/api/voice/transcribe',{lang,mimeType:'audio/wav',audio:tts.body.toString('base64')});
      console.log(JSON.stringify({transcription:lang,status:stt.status,text:stt.body.text,code:stt.body.code}));
      if(!stt.body.text)process.exitCode=1;
    }
  }
} finally {
  if(server.listening) await new Promise(resolve=>server.close(resolve));
  await (await server.medqr.ready).close();
  await rm(directory,{recursive:true,force:true});
}
