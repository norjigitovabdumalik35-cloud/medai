import crypto from 'node:crypto';
import { MAX_MESSAGE_LENGTH, MAX_HISTORY_MESSAGES, normalizeLang } from './config.js';
import { buildPatientSystemInstruction, buildAssistantSystemInstruction } from './promptBuilder.js';
import { loadKnowledgeBase } from './knowledgeBase.js';
import { fault } from './rateLimiter.js';
import { updateClinicalRecord } from './clinicalState.js';
import { event, json } from './http.js';

export function buildGeminiContents(messages,userRole) {
  const out=[];
  let remaining=48000;
  const recent=[];
  for (let i=messages.length-1; i>=0 && recent.length<MAX_HISTORY_MESSAGES && remaining>0; i--) {
    const m=messages[i]; if (m.isIntro) continue;
    const text=String(m.text || '').slice(0,remaining);
    if(!text)continue;
    recent.push({role:m.role===userRole?'user':'model',text}); remaining-=text.length;
  }
  for(const m of recent.reverse()) {
    if (!out.length && m.role==='model') continue;
    const prev=out.at(-1);
    if(prev?.role===m.role) prev.parts[0].text+='\n'+m.text;
    else out.push({role:m.role,parts:[{text:m.text}]});
  }
  return out;
}
export async function chat({req,res,body,userId,patient,store,provider,guard,signal,ip,requestId}) {
  const id = patient ? body.sessionId : body.conversationId;
  const saved = patient ? await store.getVpSession(id,userId) : await store.getAssistantConversation(id,userId);
  if(!saved) throw fault(404,'NOT_FOUND','Conversation not found.');
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length>MAX_MESSAGE_LENGTH) throw fault(400,'BAD_MESSAGE','A message must contain 1–'+MAX_MESSAGE_LENGTH+' characters.');
  const language = normalizeLang(body.lang || saved.language);
  const stream = body.stream===true || (req.headers.accept||'').includes('text/event-stream');
  const makePayload = (question,answer,title) => patient ? {doctorMessage:question,patientMessage:answer} : {userMessage:question,assistantMessage:answer,title};
  const send = async (payload,replay=false) => {
    if (!stream) return json(res,200,payload);
    if(replay) await event(res,'chunk',{text:patient?payload.patientMessage.text:payload.assistantMessage.text},signal);
    await event(res,'done',payload,signal);res.end();
  };
  const old=saved.messages.findIndex(m=>m.requestId===requestId);
  if(old>=0) {
    const previous=saved.messages[old], answer=saved.messages[old+1];
    if(previous.text!==message || previous.requestLanguage!==language || !answer) throw fault(409,'IDEMPOTENCY_CONFLICT','This request ID already belongs to a different message.');
    res.setHeader('Idempotency-Replayed','true');
    return send(makePayload(previous,answer,saved.title),true);
  }
  if(patient && saved.finished) throw fault(409,'SESSION_FINISHED','The simulation has finished.');
  const release=guard.lease({userId,ip,scope:id,endpoint:patient?'patient':'assistant',requestId,payload:[message,language]});
  let committed=false;
  try {
    const role=patient?'doctor':'user';
    const question={id:crypto.randomUUID(),requestId,requestLanguage:language,role,text:message,timestamp:new Date().toISOString()};
    const history=[...saved.messages.slice(-MAX_HISTORY_MESSAGES),question];
    const kb=loadKnowledgeBase().files;
    const options={
      mode: patient ? 'virtual_patient' : 'ai_assistant',
      operation: patient ? 'patient_chat' : 'assistant_chat',
      lang: language,
      systemInstruction: patient ? buildPatientSystemInstruction(saved.caseData,language,kb) : buildAssistantSystemInstruction(language,kb),
      contents: buildGeminiContents(history,role),
      maxOutputTokens: patient ? 1024 : 2048,
      signal
    };
    const reply = stream ? await provider.stream({...options,onChunk:text=>event(res,'chunk',{text},signal)}) : await provider.generate(options);
    signal.throwIfAborted();
    if(typeof reply!=='string'||!reply.trim()) throw fault(502,'EMPTY_AI_RESPONSE','AI returned an empty answer.');
    const now=new Date().toISOString();
    const answer={id:crypto.randomUUID(),role:patient?'patient':'assistant',text:reply,timestamp:now};
    const updated={...saved,language,updatedAt:now,messages:[...saved.messages,question,answer]};
    if (!patient && !saved.messages.some(m=>m.role==='user')) updated.title=message.replace(/\s+/g,' ').slice(0,56)+(message.length>56?'…':'');
    if (patient) {
      await updateClinicalRecord(store, saved, current => {
        if (current.finished || current.messages.at(-1)?.id !== saved.messages.at(-1)?.id) {
          throw fault(409, 'CONVERSATION_CHANGED', 'The conversation changed. Reopen it and retry.');
        }
        return { ...current, language, updatedAt:now, messages:[...current.messages, question, answer] };
      });
    } else {
      await store.saveAssistantConversation(updated);
    }
    committed=true;
    return await send(makePayload(question,answer,updated.title));
  } finally {release(committed);}
}

