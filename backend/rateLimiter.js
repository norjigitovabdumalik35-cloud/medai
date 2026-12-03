import crypto from 'node:crypto';
import { getRateLimitConfig } from './config.js';

export function fault(status, code, publicMessage, retryAfterSec) {
  return Object.assign(new Error(publicMessage),{status,code,publicMessage,retryAfterSec});
}
export function createRequestGuard(options = {}) {
  const cfg = getRateLimitConfig();
  const hits = new Map(), active = new Map(), seen = new Map();
  const salt = crypto.randomBytes(32);
  let live = 0, lastSweep = 0;
  function sweep(now) {
    if (now - lastSweep < 10000) return;
    lastSweep = now;
    for (const [key,b] of hits) if (b.until <= now) hits.delete(key);
    for (const [key,expiry] of seen) if (expiry <= now) seen.delete(key);
  }
  function check({ip,userId,endpoint,ai}) {
    const now = Date.now(); sweep(now);
    const ipMax = options.ipBurst ?? cfg.maxPerIp;
    const userMax = options.userBurst ?? cfg.maxPerUser;
    const shortMax = options.ipBurst ?? (ai ? cfg.burstMax : Math.max(25,cfg.burstMax*3));
    const endpointMax = options.endpointBurst ?? (ai ? Math.max(4,Math.ceil(userMax*0.85)) : 90);
    const kind = ai ? 'ai' : 'read';
    const limits = [
      ['burst:'+kind+':'+ip,shortMax,cfg.burstWindowMs],
      ['ip:'+kind+':'+ip,ai ? ipMax : ipMax*4,cfg.windowMs],
      ['user:'+kind+':'+userId,ai ? userMax : userMax*5,cfg.windowMs],
      ['ep:'+userId+':'+endpoint,endpointMax,cfg.windowMs]
    ];
    for (const [key,max,ms] of limits) {
      const b = hits.get(key);
      if (b && now<b.until && b.count>=max) throw fault(429,'RATE_LIMIT','Please wait before sending more requests.',Math.max(1,Math.ceil((b.until-now)/1000)));
      if (!b && hits.size>65536) throw fault(503,'CAPACITY','Server is busy.',1);
    }
    for (const [key,,ms] of limits) {
      let b = hits.get(key);
      if (!b || now>=b.until) { b = {count:0,until:now+ms}; hits.set(key,b); }
      b.count++;
    }
  }
  function lease({userId,ip,scope,endpoint,requestId,payload}) {
    const now = Date.now(); sweep(now);
    const owner = 'u:'+userId, address = 'i:'+ip, resource = scope ? 'r:'+userId+':'+scope : '';
    const id = requestId && 'id:'+userId+':'+requestId;
    const signature = payload && 'sig:'+crypto.createHmac('sha256',salt).update(JSON.stringify([userId,scope,endpoint,payload])).digest('base64url');
    if ((id && seen.get(id)>now) || (signature && seen.get(signature)>now)) throw fault(409,'DUPLICATE_REQUEST','This request was already received.');
    if (resource && active.has(resource)) throw fault(409,'CONVERSATION_BUSY','Another request in this conversation is still running.');
    if (live>=(options.totalConcurrent??32) || (active.get(owner)||0)>=(options.userConcurrent??3) || (active.get(address)||0)>=(options.ipConcurrent??16)) {
      throw fault(429,'CONCURRENT_LIMIT','Please wait for an active request to finish.',1);
    }
    if (seen.size>=65536) throw fault(503,'CAPACITY','Server is busy.',1);
    for (const key of [id,signature]) if (key) seen.set(key,Infinity);
    live++;
    const keys = [owner,address,...(resource?[resource]:[])];
    for (const key of keys) active.set(key,(active.get(key)||0)+1);
    let released = false;
    return (success=true) => {
      if (released) return;
      released = true; live--;
      for (const key of keys) {
        const count = active.get(key)-1;
        if (count) active.set(key,count); else active.delete(key);
      }
      if (id) { if(success) seen.set(id,Date.now()+600000); else seen.delete(id); }
      if (signature) { if(success) seen.set(signature,Date.now()+1250); else seen.delete(signature); }
    };
  }
  return {check, lease, reset(){hits.clear();seen.clear();}};
}

