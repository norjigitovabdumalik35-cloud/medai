import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from '../server.js';
import { geminiEvents, extractTextFromGeminiPayload } from '../backend/geminiClient.js';
import { createRequestGuard } from '../backend/rateLimiter.js';

test('rate protection separates users, endpoints and IPs',()=>{
  const guard=createRequestGuard({userBurst:10,ipBurst:20,endpointBurst:2});
  const opts={ip:'test-ip',userId:'alice',endpoint:'messages',ai:true};
  guard.check(opts);guard.check(opts);
  assert.throws(()=>guard.check(opts), e=>e.status===429 && e.retryAfterSec>0);
  guard.check({...opts,userId:'bob'});
  guard.check({...opts,endpoint:'exam'});
});
test('scoped concurrency and same-content suppression',()=>{
  const guard=createRequestGuard({userConcurrent:1});
  const req={ip:'local',userId:'alice',endpoint:'patient',scope:'one',requestId:'aaaaaaaa',payload:'question'};
  const release=guard.lease(req);
  assert.throws(()=>guard.lease(req),{code:'DUPLICATE_REQUEST'});
  assert.throws(()=>guard.lease({...req,requestId:'bbbbbbbb',payload:'different'}),{code:'CONVERSATION_BUSY'});
  assert.throws(()=>guard.lease({...req,requestId:'cccccccc',scope:'two'}),{code:'CONCURRENT_LIMIT'});
  guard.lease({...req,userId:'bob'})(true);
  release(true);
  assert.throws(()=>guard.lease({...req,requestId:'dddddddd'}),{code:'DUPLICATE_REQUEST'});
  guard.lease({...req,requestId:'eeeeeeee',payload:'next question'})(false);
});

test('stream, resume, cancellation, privacy and multiple users through HTTP',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'medqr-http-'));
  const sock=process.platform==='win32'?'\\\\.\\pipe\\medqr-'+randomUUID():path.join(dir,'api.sock');
  const counters={calls:0,aborts:0};
  let onReviewStart=()=>{}, releaseReview;
  let reviewBarrier=Promise.resolve();
  let markStarted;
  markStarted=()=>{};
  const provider={
    async generate(opts) {
      counters.calls++;
      if (opts.operation === 'evaluate_turn') {
        onReviewStart();
        await reviewBarrier;
        return JSON.stringify({ tibbiy_togrilik:22, savol_orinliligi:18, klinik_fikrlash:20 });
      }
      if (opts.operation.startsWith('exam_')) return JSON.stringify({examName:'Simulation exam',rows:[],conclusion:'Fixture result'});
      if (opts.operation === 'final_report') return JSON.stringify({tibbiy_togrilik:22});
      return 'Case answer from fixture.';
    },
    async stream(opts) {
      counters.calls++;
      await opts.onChunk('First ');markStarted();
      if(opts.contents.at(-1).parts[0].text==='Cancel this turn') {
        try {await delay(5000,null,{signal:opts.signal});}
        catch(e){counters.aborts++;throw e;}
      }
      await opts.onChunk('answer.');return 'First answer.';
    }
  };
  const server=createServer({dataDir:dir,storageOptions:{supabase:{enabled:false}},provider,limits:{userBurst:400,ipBurst:800,endpointBurst:400}});
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    await (await server.medqr.ready).close();
    await rm(dir,{recursive:true,force:true});
  });
  server.listen(sock);await once(server,'listening');
  function browser() {
    let cookie='';
    return function request(route,{method='GET',body,headers={},signal}={}) {
      return new Promise((resolve,reject)=>{
        const req=http.request({method,path:route,socketPath:sock,signal,headers:{cookie,'content-type':'application/json',...headers}},res=>{
          if(res.headers['set-cookie'])cookie=res.headers['set-cookie'][0].split(';')[0];
          const chunks=[];
          res.on('error',reject);res.on('data',d=>chunks.push(d));res.on('end',()=>{
            const text=Buffer.concat(chunks).toString('utf8');let data;
            try {data=JSON.parse(text);} catch {}
            resolve({status:res.statusCode,headers:res.headers,text,data});
          });
        });
        req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
      });
    };
  }
  const a=browser(),b=browser();
  await Promise.all([a('/api/health'),b('/api/health')]);
  const open=await a('/api/assistant/conversations',{method:'POST',body:{lang:'en'}});
  const id=open.data.conversation.id;
  const route='/api/assistant/message';
  const body={conversationId:id,message:'Explain the heart',stream:true,lang:'en'};
  const headers={'Idempotency-Key':randomUUID()};
  const first=await a(route,{method:'POST',body,headers});
  assert.equal(first.status,200);
  assert.match(first.text,/event: chunk/);assert.match(first.text,/event: done/);
  const replay=await a(route,{method:'POST',body,headers});
  assert.equal(replay.headers['idempotency-replayed'],'true');
  assert.equal(counters.calls,1);
  const dup=await a(route,{method:'POST',body,headers:{'Idempotency-Key':randomUUID()}});
  assert.equal(dup.status,409);
  const conflict=await a(route,{method:'POST',body:{...body,message:'Other question'},headers});
  assert.equal(conflict.data.code,'IDEMPOTENCY_CONFLICT');
  const next=await a(route,{method:'POST',body:{...body,message:'Explain the lungs',stream:false}});
  assert.equal(next.status,200);assert.equal(counters.calls,2);
  const history=await a('/api/assistant/conversations/'+id+'?limit=2&before=4');
  assert.equal(history.data.totalMessages,5);assert.equal(history.data.startIndex,2);
  assert.equal(history.data.conversation.messages.length,2);assert.equal(history.data.conversation.userId,undefined);
  assert.equal((await b('/api/assistant/conversations/'+id)).status,404);
  assert.equal((await b(route,{method:'POST',body})).status,404);
  const controller=new AbortController();
  const entered=new Promise(resolve=>{markStarted=resolve;});
  const pending=a(route,{method:'POST',body:{...body,message:'Cancel this turn'},signal:controller.signal}).catch(()=>{});
  await entered;
  assert.equal((await a(route,{method:'POST',body:{...body,message:'Overlapping'}})).status,409);
  controller.abort();await pending;
  for(let i=0;i<100 && !counters.aborts;i++)await delay(10);
  assert.equal(counters.aborts,1);
  assert.equal((await a('/api/assistant/conversations/'+id+'?limit=1')).data.totalMessages,5);
  assert.equal((await a(route,{method:'POST',body:{...body,message:'After cancellation',stream:false}})).status,200);
  const result=await Promise.all([a,b].map(async request=>{
    const newCase=await request('/api/vp/session/start',{method:'POST',body:{lang:'en'}});
    assert.equal(newCase.data.openingMessage.role,'patient');
    return request('/api/vp/message',{method:'POST',body:{sessionId:newCase.data.sessionId,message:'How are you feeling?',lang:'en',stream:false}});
  }));
  for(const record of result){assert.equal(record.status,200);assert.equal(record.data.patientMessage.role,'patient');}
  const histories=await a('/api/vp/history');
  const sessionId=histories.data.history[0].sessionId;
  assert.equal(histories.data.history[0].caseId,undefined);
  const scoringStarted=new Promise(resolve=>{onReviewStart=resolve;});
  reviewBarrier=new Promise(resolve=>{releaseReview=resolve;});
  const scoring=a('/api/vp/evaluate',{method:'POST',body:{sessionId}});
  await scoringStarted;
  try {
    const nextQuestion=await a('/api/vp/message',{method:'POST',body:{sessionId,message:'When did it start?',lang:'en'}});
    assert.equal(nextQuestion.status,200);
  } finally {releaseReview();}
  assert.equal((await scoring).data.stale,true);
  const currentScore=await a('/api/vp/evaluate',{method:'POST',body:{sessionId}});
  assert.equal(currentScore.data.stale,false);
  assert.equal(currentScore.data.evaluation.umumiy_ball,60);
  const exam={method:'POST',body:{sessionId,examType:'ecg',lang:'en'}};
  assert.equal((await a('/api/vp/examine',exam)).status,201);
  assert.equal((await a('/api/vp/examine',exam)).data.cached,true);
  const finished=await a('/api/vp/finish',{method:'POST',body:{sessionId,diagnosis:'Student answer'}});
  assert.equal(finished.data.report.umumiy_ball,22);
  const record=await a('/api/vp/history/'+sessionId);
  assert.equal(record.data.session.finished,true);
  assert.equal(record.data.session.messages.length,5);
  assert.equal(record.data.session.examinations.length,1);

});


test('Gemini SSE decoder assembles multi-line JSON and split UTF-8, and omits private model thoughts', async () => {
  const body = { candidates: [{content: {parts: [{thought:true,text:'private'},{text:'O‘pka • лёгкое'}]}}]};
  const lines=JSON.stringify(body,null,2).split('\n').map(line=>'data: '+line).join('\r\n');
  const bytes=Buffer.from(': heartbeat\r\n'+lines+'\r\n\r\ndata: [DONE]\r\n\r\n','utf8');
  async function* packets() {
    for(let i=0;i<bytes.length;i+=3) yield bytes.subarray(i,i+3);
  }
  const events=[];
  for await (const e of geminiEvents(packets(), new AbortController().signal)) events.push(extractTextFromGeminiPayload(e));
  assert.deepEqual(events,['O‘pka • лёгкое']);
});
