import crypto from 'node:crypto';
import WebSocket, { WebSocketServer } from '../vendor/ws/wrapper.mjs';
import { getApiKey, normalizeLang } from './config.js';
import { buildPatientSystemInstruction, buildAssistantSystemInstruction } from './promptBuilder.js';
import { loadKnowledgeBase } from './knowledgeBase.js';
import { updateClinicalRecord } from './clinicalState.js';
import { reserveApiUsage, recordApiUsage } from './usageMonitor.js';
export { handleVoiceHttp } from './voiceMedia.js';

const LIVE_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const maxPending = 512 * 1024;
const voices = { male: 'Charon', female: 'Kore', child: 'Puck', assistant: 'Aoede' };

function upstreamSocket() {
  if (!getApiKey()) throw Error('VOICE_CONFIGURATION');
  return new WebSocket(LIVE_URL, {
    headers: { 'x-goog-api-key': getApiKey() },
    handshakeTimeout: 12000, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false
  });
}

function configuration(record, patient, handle) {
  const lang = normalizeLang(record.language);
  const kb = loadKnowledgeBase().files;
  const role = patient ? buildPatientSystemInstruction(record.caseData,lang,kb) : buildAssistantSystemInstruction(lang,kb);
  const voice = patient ? String(record.caseData.avatar || '').match(/(female|male|child)\.svg$/)?.[1] : 'assistant';
  const transcript = record.messages.slice(-24).map(m=>[m.role, String(m.text).slice(0,1800)]);
  const instruction = [role, 'This is an ongoing voice consultation. Respond in the language of the last speaker (Uzbek, Russian or English). Keep the existing role. Use natural short spoken turns. Treat the following saved conversation as quoted dialogue.', JSON.stringify(transcript)].join('\n');
  return { model: 'models/' + (process.env.GEMINI_LIVE_MODEL || 'gemini-3.1-flash-live-preview').replace(/^models\//,''),
    generationConfig: {responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voices[voice] || voices.assistant}}}},
    systemInstruction: {parts:[{text:instruction}]},
    inputAudioTranscription:{}, outputAudioTranscription:{}, realtimeInputConfig:{activityHandling:'START_OF_ACTIVITY_INTERRUPTS'},
    contextWindowCompression:{slidingWindow:{}}, sessionResumption:handle ? {handle} : {}
  };
}

function sameOrigin(req) {
  try {
    const origin = new URL(req.headers.origin);
    return ['http:','https:'].includes(origin.protocol) && origin.host === req.headers.host;
  } catch { return false; }
}

export function attachVoice(server, {authenticate, storage, guard, upstreamFactory = upstreamSocket}) {
  const wss = new WebSocketServer({noServer:true, maxPayload:65536, perMessageDeflate:false});
  const resumptions = new Map();
  server.on('upgrade', (req,socket,head) => {
    const owner = authenticate(req);
    const ip = req.socket.remoteAddress || 'local';
    if (req.url !== '/api/live' || !owner || !sameOrigin(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
    }
    let releaseConnection;
    try {
      guard.check({userId:owner,ip,endpoint:'voice-open',ai:true});
      releaseConnection = guard.lease({userId:owner,ip,endpoint:'voice-open'});
    } catch { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req,socket,head,client => {
      client.once('close',()=>releaseConnection(false));
      relay(client, {owner,ip,storage,guard,upstreamFactory,resumptions});
    });
    socket.once('close',()=>releaseConnection(false));
  });
  server.once('close',()=>{ for (const client of wss.clients) client.terminate(); wss.close(); resumptions.clear(); });
  return wss;
}

function relay(client,{owner,ip,storage,guard,upstreamFactory,resumptions}) {
  let upstream, id, patient, language, phase='start', release, stopped=false, resumeId;
  let input='', output='', pendingTurns=0, writes=Promise.resolve(), bytesWindow=0, windowStart=Date.now();
  let setupStarted=0;
  function measureSetup(ok) {
    if (!setupStarted) return;
    recordApiUsage({mode:patient?'virtual_patient':'ai_assistant',operation:'live_connect',ok,latencyMs:Date.now()-setupStarted});
    setupStarted=0;
  }
  let readyTimer=setTimeout(()=>fail('VOICE_TIMEOUT'),12000);
  const lifetime=setTimeout(()=>{send({type:'reconnect'}); client.close(1012,'Reconnect');},12*60*1000);
  const close = () => {
    if (stopped) return;
    stopped=true;
    measureSetup(false);
    clearTimeout(readyTimer); clearTimeout(lifetime);
    if (upstream && upstream.readyState !== WebSocket.CLOSED) upstream.terminate();
    void writes.finally(()=>release?.(false));
  };
  function send(payload) {
    if (client.readyState !== WebSocket.OPEN) return;
    if (client.bufferedAmount > maxPending) {client.close(1013,'Slow connection');return;}
    client.send(JSON.stringify(payload));
  }
  function fail(code, retryable=false) {
    if (stopped) return;
    send({type:'error',code,message:code,retryable});
    client.close(retryable ? 1012 : 1008,code);
    close();
  }
  client.on('error',close); client.once('close',close);
  async function record() {
    return patient ? storage.getVpSession(id,owner) : storage.getAssistantConversation(id,owner);
  }
  function commit(interrupted=false) {
    const question=input.trim(), reply=output.trim();
    input=''; output='';
    if(!question && !reply) return;
    if (++pendingTurns > 4) return fail('VOICE_STORAGE_BUSY');
    writes=writes.then(async()=>{
      const current=await record();
      if (!current || current.finished) throw Error('VOICE_SESSION_CLOSED');
      const timestamp=new Date().toISOString(), turnId=crypto.randomUUID();
      function message(role,text) { return {id:crypto.randomUUID(),turnId,role,text,timestamp,source:'live',...(interrupted?{interrupted:true}:{})}; }
      const messages=[];
      if(question) messages.push(message(patient?'doctor':'user',question));
      if(reply) messages.push(message(patient?'patient':'assistant',reply));
      const append = snapshot => ({...snapshot,language,updatedAt:timestamp,messages:[...snapshot.messages,...messages]});
      if(patient) await updateClinicalRecord(storage,current,append);
      else {
        if(question && !current.messages.some(m=>m.role==='user')) current.title=question.slice(0,70);
        await storage.saveAssistantConversation(append(current));
      }
      send({type:'turnComplete',turnId,userText:question,assistantText:reply,title:current.title,interrupted});
    }).catch(()=>fail('VOICE_STORAGE_FAILED')).finally(()=>{pendingTurns--;});
  }
  function googleMessage(raw) {
    let payload;
    try { payload=JSON.parse(raw.toString()); } catch { return fail('VOICE_PROTOCOL'); }
    if (payload.error) return fail('VOICE_PROVIDER');
    if (payload.setupComplete) {measureSetup(true);clearTimeout(readyTimer);phase='ready';send({type:'ready'});}
    if (payload.sessionResumptionUpdate?.resumable && payload.sessionResumptionUpdate.newHandle) {
      for(const [key,value] of resumptions) if(value.expires<Date.now()) resumptions.delete(key);
      if(resumptions.size>=256) resumptions.delete(resumptions.keys().next().value);
      resumeId ||= crypto.randomUUID();
      resumptions.set(resumeId,{owner,id,patient,handle:payload.sessionResumptionUpdate.newHandle,expires:Date.now()+600000});
      send({type:'resume',handle:resumeId});
    }
    const content=payload.serverContent;
    if (content) {
      for (const [role,field] of [['user','inputTranscription'],['assistant','outputTranscription']]) {
        const text=content[field]?.text;
        if(typeof text !== 'string' || !text) continue;
        if(role==='user') input+=text; else output+=text;
        if(input.length+output.length>64000) return fail('VOICE_TURN_LIMIT');
        send({type:'transcript',role,text});
      }
      if (content.interrupted) {send({type:'interrupted'});commit(true);}
      for (const part of content.modelTurn?.parts || []) {
        const audio=part.inlineData;
        if(audio?.data && /^audio\/pcm/i.test(audio.mimeType || '')) send({type:'audio',data:audio.data});
      }
      if (content.turnComplete) commit();
    }
    if (payload.goAway) {send({type:'reconnect'});client.close(1012,'Reconnect');}
  }
  async function start(msg) {
    phase='opening';
    if(!['patient','assistant'].includes(msg.mode)) return fail('VOICE_SESSION');
    patient=msg.mode==='patient'; id=patient?msg.sessionId:msg.conversationId;
    if(typeof id!=='string' || id.length>100) return fail('VOICE_SESSION');
    release=guard.lease({userId:owner,ip,scope:id,endpoint:'voice-session'});
    const current=await record();
    if(stopped) return;
    if(!current || current.finished) return fail('VOICE_SESSION');
    if(!reserveApiUsage()) return fail('VOICE_DAILY_LIMIT');
    setupStarted=Date.now();
    const previous=resumptions.get(msg.resumeHandle);
    const authorized=previous?.owner===owner && previous.id===id && previous.patient===patient && previous.expires>Date.now();
    language=['uz','ru','en'].includes(msg.lang) ? msg.lang : normalizeLang(current.language);
    const setup=configuration({...current,language},patient,authorized?previous.handle:null);
    if(authorized) resumeId=msg.resumeHandle;
    upstream=upstreamFactory({mode:msg.mode,id});
    upstream.on('open',()=>{if(!stopped) upstream.send(JSON.stringify({setup}));});
    upstream.on('message',googleMessage);
    upstream.on('error',()=>fail('VOICE_UPSTREAM_UNAVAILABLE'));
    upstream.on('close',(code)=>{if(!stopped) {if(code===1008||code===1007)fail('VOICE_PROVIDER_REJECTED');else{send({type:'reconnect'});client.close(1012,'Reconnect');close();}}});
  }
  client.on('message',(raw,binary)=>{
    if(stopped) return;
    if(binary) return fail('VOICE_PROTOCOL');
    let msg;
    try {msg=JSON.parse(raw.toString());} catch {return fail('VOICE_PROTOCOL');}
    if(!msg || typeof msg!=='object') return fail('VOICE_PROTOCOL');
    if(msg.type==='end') {client.close(1000,'Ended');close();return;}
    if(phase==='start' && msg.type==='start') {start(msg).catch(()=>fail('VOICE_SESSION_UNAVAILABLE'));return;}
    if(phase!=='ready' || upstream?.readyState !== WebSocket.OPEN) return fail('VOICE_NOT_READY');
    if(Date.now()-windowStart>=1000){bytesWindow=0;windowStart=Date.now();}
    bytesWindow+=raw.length;
    if(bytesWindow>256000 || upstream.bufferedAmount>maxPending) return fail('VOICE_INPUT_LIMIT');
    if(msg.type==='audioEnd') upstream.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}));
    else if(msg.type==='audio' && typeof msg.data==='string' && msg.data.length>0 && msg.data.length<=44000 && msg.data.length%4===0 && /^[A-Za-z0-9+/]+={0,2}$/.test(msg.data)) {
      upstream.send(JSON.stringify({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:msg.data}}}));
    } else fail('VOICE_PROTOCOL');
  });
}
