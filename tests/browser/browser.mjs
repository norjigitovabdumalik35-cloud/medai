import {spawn} from 'node:child_process';
import {mkdtemp, rm, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';

export const sleep = ms => new Promise(done => setTimeout(done, ms));
export async function until(fn, message, timeout = 15000) {
  const deadline = performance.now() + timeout;
  do { if (await fn()) return; await sleep(35); } while (performance.now() < deadline);
  throw Error(`Timed out: ${message}`);
}

export async function launchBrowser() {
  const candidates = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  let exe;
  for (const candidate of candidates) {try {await access(candidate); exe = candidate; break;} catch {}}
  if (!exe) throw Error('Chrome unavailable. Set CHROME_PATH to a Chromium executable.');
  const dir = await mkdtemp(path.join(tmpdir(), 'medqr-local-qa-'));
  const proc = spawn(exe, ['--headless=new','--remote-debugging-pipe','--no-sandbox','--disable-gpu','--disable-crashpad-for-testing',`--user-data-dir=${dir}`,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--disable-component-update','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--window-size=1280,850','about:blank'], {stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  try {
    let seq=0;const pending=new Map(),listeners=new Set();
    const receive=raw=>{
      const m=JSON.parse(raw);
      if(!m.id){for(const fn of listeners) fn(m);return;}
      const job=pending.get(m.id);if(!job) return;
      pending.delete(m.id);clearTimeout(job.timer);
      if(m.error) job.reject(Error(m.error.message));else job.resolve(m.result);
    };
    let raw='';proc.stdio[4].setEncoding('utf8');proc.stdio[4].on('data',chunk=>{raw+=chunk;let split;while((split=raw.indexOf('\0'))!==-1){const next=raw.slice(0,split);raw=raw.slice(split+1);if(next)receive(next);}});
    function call(method,params={},sessionId){return new Promise((resolve,reject)=>{
      const id=++seq, timer=setTimeout(()=>{pending.delete(id);reject(Error(`CDP timeout: ${method}`));},20000);
      pending.set(id,{resolve,reject,timer});proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
    });}
    async function page({width=1280,height=850,mobile=false}={}){
      const {targetId}=await call('Target.createTarget',{url:'about:blank',background:false});
      const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
      const send=(m,p={})=>call(m,p,sessionId);
      await Promise.all([send('Page.enable'),send('Runtime.enable'),send('Network.enable'),send('Performance.enable'),send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1})]);
      await send('Page.bringToFront');
      async function evaluate(expression,timeout=20000){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,timeout});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
      return {targetId,sessionId,send,evaluate,async go(url){await send('Page.navigate',{url});await until(()=>evaluate(`location.href===${JSON.stringify(url)} && document.readyState!=='loading'`), 'page load');},on(fn){const listener=m=>{if(m.sessionId===sessionId)fn(m.method,m.params);};listeners.add(listener);return ()=>listeners.delete(listener);},close:()=>call('Target.closeTarget',{targetId})};
    }
    const version=await call('Browser.getVersion');
    return {version:version.product,page,async close(){try{await call('Browser.close');}catch{}if(proc.exitCode===null)await Promise.race([once(proc,'exit'),sleep(2500)]);if(proc.exitCode===null)proc.kill();await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150}).catch(()=>{});}};
  }catch(err){proc.kill();throw err;}
}
