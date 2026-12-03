import http from 'node:http';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';

export const origin='http://localhost:39879';
export const makePipe=()=>process.platform==='win32' ? `\\\\.\\pipe\\medqr-qa-${randomUUID()}` : path.join(tmpdir(),`medqr-${randomUUID()}.sock`);
export async function request(pipe,url,{method='GET',headers={},body='',signal}={}){
  for(let i=0;i<30;i++){try{
  return await new Promise((resolve,reject)=>{const req=http.request({agent:false,socketPath:pipe,path:url,method,headers:{host:new URL(origin).host,...headers},signal},resolve);req.on('error',reject);req.end(body);});
    }catch(e){if(i===29||signal?.aborted||!['ENOENT','EBUSY'].includes(e.code))throw e;await new Promise(r=>setTimeout(r,8+i*2));}}
}
export async function collect(res){const chunks=[];for await(const chunk of res)chunks.push(chunk);return Buffer.concat(chunks);}

// Local fallback for environments that disallow even loopback TCP. Chromium still
// runs the actual app. Its streaming API receives the real Node response chunks
// and cancel signals destroy the corresponding incoming server connection.
export async function bridge(page,pipe){
  let cookie='';const inflight=new Map(),stats={requests:0,chats:0,chatHeaders:[],chatDurations:[],unexpected:[],abortSignals:0};
  const syncCookie=res=>{const issued=res.headers['set-cookie'];if(issued?.length)cookie=issued[0].split(';')[0];};
  const quotes=JSON.stringify;
  const dispatch=(id,type,data)=>page.send('Runtime.evaluate',{expression:`globalThis.__medqrQAReceive(${quotes(id)},${quotes(type)},${quotes(data)})`});
  await page.send('Runtime.addBinding',{name:'__medqrQARequest'});
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const nativeFetch=window.fetch, jobs=new Map(); let seq=0;
    globalThis.__medqrQAReceive=(id,type,payload)=>{const job=jobs.get(id);if(!job)return;
      if(type==='headers'){job.resolve(new Response(new ReadableStream({start(c){job.c=c;}}),payload));return;}
      if(type==='data'){const bin=atob(payload);const bytes=Uint8Array.from(bin,v=>v.charCodeAt(0));job.c.enqueue(bytes);return;}
      job.clean();jobs.delete(id);if(type==='end'){job.c?.close();}else{const e=new Error('Local test transport interrupted');job.c?job.c.error(e):job.reject(e);}
    };
    window.fetch=(input,init={})=>{const url=new URL(typeof input==='string'?input:input.url,location.href);
      if(url.origin!==location.origin || !url.pathname.startsWith('/api/'))return nativeFetch(input,init);
      return new Promise((resolve,reject)=>{const id=String(++seq),signal=init.signal;
        const abort=()=>{const job=jobs.get(id);if(!job)return;job.clean();jobs.delete(id);const e=new DOMException('Aborted','AbortError');job.c?job.c.error(e):reject(e);__medqrQARequest(JSON.stringify({type:'abort',id}));};
        jobs.set(id,{resolve,reject,clean:()=>signal?.removeEventListener('abort',abort)});signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();
        __medqrQARequest(JSON.stringify({type:'send',id,url:url.pathname+url.search,method:init.method||'GET',headers:Object.fromEntries(new Headers(init.headers||{})),body:init.body||''}));
      });};
  }`});
  const off=page.on((method,params)=>{
    if(method==='Fetch.requestPaused'){
      const {requestId,request: req}=params,url=new URL(req.url);
      (async()=>{if(url.origin!==origin){stats.unexpected.push(url.hostname);await page.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
        const res=await request(pipe,url.pathname+url.search,{headers:cookie?{cookie}:{}});syncCookie(res);
        const body=await collect(res);const headers=Object.entries(res.headers).filter(([key])=>!['set-cookie','transfer-encoding','connection','keep-alive','content-length'].includes(key)).map(([name,value])=>({name,value:String(value)}));
        await page.send('Fetch.fulfillRequest',{requestId,responseCode:res.statusCode,responseHeaders:headers,body:body.toString('base64')});
      })().catch(async e=>{console.warn('Local asset bridge',url.pathname,e.code||e.message);await page.send('Fetch.failRequest',{requestId,errorReason:'Failed'}).catch(()=>{});});return;
    }
    if(method!=='Runtime.bindingCalled'||params.name!=='__medqrQARequest')return;
    const job=JSON.parse(params.payload);if(job.type==='abort'){stats.abortSignals++;inflight.get(job.id)?.abort();return;}
    const ctl=new AbortController();inflight.set(job.id,ctl);const start=performance.now();const chat=/\/message$/.test(job.url);
    stats.requests++;if(chat)stats.chats++;
    (async()=>{try{const res=await request(pipe,job.url,{...job,signal:ctl.signal,headers:{origin,...job.headers,...(cookie?{cookie}:{})}});syncCookie(res);if(chat)stats.chatHeaders.push(performance.now()-start);
        const headers=Object.fromEntries(Object.entries(res.headers).filter(([name])=>!['set-cookie','transfer-encoding','connection','keep-alive','content-length'].includes(name)));
        await dispatch(job.id,'headers',{status:res.statusCode,headers});
        for await(const chunk of res) await dispatch(job.id,'data',chunk.toString('base64'));
        await dispatch(job.id,'end',null);if(chat)stats.chatDurations.push(performance.now()-start);
      }catch{await dispatch(job.id,'error',null).catch(()=>{});}finally{inflight.delete(job.id);}})();
  });
  await page.send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  return {stats,getCookie:()=>cookie,close:()=>{off();for(const ctl of inflight.values())ctl.abort();}};
}
