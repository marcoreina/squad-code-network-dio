import { lang } from './i18n.js';
import { icon } from './icons.js';

export const $=(s,root=document)=>root.querySelector(s);
export const $$=(s,root=document)=>[...root.querySelectorAll(s)];
export const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const id=prefix=>`${prefix}-${globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}`;
export const nowISO=()=>new Date().toISOString();
export const pad=n=>String(n).padStart(2,'0');
export const clock=date=>new Date(date).toLocaleTimeString(lang(),{hour:'2-digit',minute:'2-digit',second:'2-digit'});
export const clone=value=>JSON.parse(JSON.stringify(value));
export function toast(message,type='ok'){const el=document.createElement('div');el.className='toast'+(type==='error'?' error':'');el.innerHTML=icon(type==='error'?'info':'check')+`<span>${E(message)}</span>`;$('#toastRoot').append(el);setTimeout(()=>el.remove(),5500);}
// The transmission strip is a temporary toast: it appears when a new event is logged and fades out after a few seconds (hover keeps it).
export let lastTransmission,transmissionTimer=null;
export function flashTransmission(strip,latest){
 const key=latest?latest.id:'';if(lastTransmission===undefined){lastTransmission=key;return;}if(key===lastTransmission)return;lastTransmission=key;
 const hide=()=>{if(strip.matches(':hover')){transmissionTimer=setTimeout(hide,1500);return;}strip.classList.remove('show');strip.tabIndex=-1;};
 strip.classList.add('show');strip.tabIndex=0;clearTimeout(transmissionTimer);transmissionTimer=setTimeout(hide,5000);
}
export function download(name,content,type='application/json'){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
/* Tiny, escape-first Markdown renderer for the preview (headings, lists, checkboxes, bold/italic, inline and fenced code). */
export function renderMarkdown(src){
 const out=[];let list=null,code=null,para=[];
 const inline=t=>E(t).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>');
 const flushP=()=>{if(para.length){out.push(`<p>${inline(para.join(' '))}</p>`);para=[];}},flushL=()=>{if(list){out.push(`<${list.tag}>${list.items.map(i=>`<li>${i}</li>`).join('')}</${list.tag}>`);list=null;}};
 for(const line of String(src||'').split('\n')){
  if(code){if(/^\s*```/.test(line)){out.push(`<pre><code>${E(code.join('\n'))}</code></pre>`);code=null;}else code.push(line);continue;}
  if(/^\s*```/.test(line)){flushP();flushL();code=[];continue;}
  const h=line.match(/^(#{1,4})\s+(.+)/);if(h){flushP();flushL();const n=Math.min(6,h[1].length+2);out.push(`<h${n}>${inline(h[2])}</h${n}>`);continue;}
  const ck=line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)/),ul=line.match(/^\s*[-*]\s+(.*)/),ol=line.match(/^\s*\d+[.)]\s+(.*)/);
  if(ck||ul||ol){flushP();const tag=ol&&!ul?'ol':'ul';if(!list||list.tag!==tag){flushL();list={tag,items:[]};}list.items.push(ck?`<span class="md-check">${ck[1].trim()?'☑':'☐'}</span> ${inline(ck[2])}`:inline((ul||ol)[1]));continue;}
  if(!line.trim()){flushP();flushL();continue;}
  flushL();para.push(line.trim());
 }
 if(code)out.push(`<pre><code>${E(code.join('\n'))}</code></pre>`);flushP();flushL();return out.join('');
}
export function slugOf(text){return String(text||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
export const splitList=v=>String(v||'').split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
export const money=v=>'US$ '+Number(v||0).toFixed(v>=100?0:v>=1?2:4);
