import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { ROOT_DIR } from './config.js';
import { fault } from './rateLimiter.js';

const publicDir = path.join(ROOT_DIR,'public');
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.ico':'image/x-icon','.json':'application/json; charset=utf-8'};
export function headers(res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=()');
}
export function json(res,status,data) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
export function authenticate(req) {
  const token = /(?:^|;\s*)medqr_session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  return token ? owner(token) : null;
}
function owner(token) {
  return 'u-'+crypto.createHash('sha256').update(token).digest('base64url');
}
export function establish(req,res) {
  const id=authenticate(req);
  if (id) return id;
  const token=crypto.randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie','medqr_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000'+(req.socket.encrypted?'; Secure':''));
  return owner(token);
}
export async function readJson(req,max=65536) {
  if (Number(req.headers['content-length'])>max) {req.resume(); throw fault(413,'PAYLOAD_LIMIT','Request is too large.');}
  const chunks=[];
  let size=0;
  for await(const bytes of req.iterator({destroyOnReturn:false})) {
    size+=bytes.length;
    if(size>max) {req.resume();throw fault(413,'PAYLOAD_LIMIT','Request is too large.');}
    chunks.push(bytes);
  }
  let value;
  try {value=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}
  catch {throw fault(400,'BAD_JSON','Invalid JSON.');}
  if (!value || typeof value!=='object'||Array.isArray(value)) throw fault(400,'BAD_JSON','Expected a JSON object.');
  return value;
}
export async function serve(req,res,pathname) {
  const file = path.resolve(publicDir,pathname==='/'?'index.html':'.'+decodeURIComponent(pathname));
  const ext=path.extname(file).toLowerCase();
  if (!file.startsWith(publicDir+path.sep)||!mime[ext]||path.relative(publicDir,file).split(path.sep).some(p=>p.startsWith('.'))) return json(res,404,{error:'Not found.'});
  let handle;
  try {handle=await fs.promises.open(file); if (!(await handle.stat()).isFile()) {await handle.close();return json(res,404,{error:'Not found.'});}}
  catch {return json(res,404,{error:'Not found.'});}
  res.writeHead(200,{'Content-Type':mime[ext],'Cache-Control':ext==='.html'?'no-cache':'private, max-age=0, must-revalidate'});
  if(req.method==='HEAD') {await handle.close();return res.end();}
  await pipeline(handle.createReadStream(),res).catch(()=>{});
}
export function startEvents(res) {
  if (!res.headersSent) res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
}
export async function event(res,type,data,signal) {
  signal?.throwIfAborted();
  if(res.destroyed) throw fault(499,'CANCELLED','Request cancelled.');
  startEvents(res);
  if (!res.write('event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n')) await once(res,'drain',{signal});
}
export function page(messages,params) {
  const count=messages.length;
  if(!params.has('limit')&&!params.has('before')) return {messages,startIndex:0,totalMessages:count};
  function positive(name,fallback) {
    if (!params.has(name)) return fallback;
    const raw=params.get(name);
    if (!/^\d{1,12}$/.test(raw)) throw fault(400,'BAD_CURSOR','Invalid history cursor.');
    return Number(raw);
  }
  const end=Math.min(count,positive('before',count));
  const start=Math.max(0,end-Math.min(100,Math.max(1,positive('limit',24))));
  return {messages:messages.slice(start,end),startIndex:start,totalMessages:count};
}

