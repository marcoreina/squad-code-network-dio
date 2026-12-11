import { ROLES } from './catalog.js';
import { $, E, id } from './dom.js';
import { agentById, project, squad } from './state.js';

/* Hex grid shared with MapNetwork (axial coordinates, pointy-top). One agent per hex in the workspace. */
export const HEX_GRID=10,HEX_DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export const hexKey=h=>h.q+','+h.r;
export const hexDist=(a,b={q:0,r:0})=>(Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2;
export const validHex=h=>!!h&&Number.isInteger(h.q)&&Number.isInteger(h.r)&&hexDist(h)<=HEX_GRID;
export function hexRingAround(c,radius){if(radius===0)return[{q:c.q,r:c.r}];const out=[];let q=c.q+HEX_DIRS[4][0]*radius,r=c.r+HEX_DIRS[4][1]*radius;for(let i=0;i<6;i++)for(let j=0;j<radius;j++){out.push({q,r});q+=HEX_DIRS[i][0];r+=HEX_DIRS[i][1];}return out;}
export function nearestFreeHex(center,taken,minRadius=0){for(let rad=minRadius;rad<=HEX_GRID*2;rad++){const ring=hexRingAround(center,rad).filter(h=>validHex(h)&&!taken.has(hexKey(h))).sort((a,b)=>hexDist(a)-hexDist(b));if(ring.length)return ring[0];}return null;}
// Slots (hex in the city, desk in the office) belong to the active squad only: agents of other squads never block the map.
export const takenHexes=exceptId=>new Set(squad().filter(a=>a.id!==exceptId&&validHex(a.hex)).map(a=>hexKey(a.hex)));
// Legacy free positions (x/y of the old isometric map) are converted to the nearest hex.
export function legacyToHex(pos){const x=(pos.x-30)/78,z=(pos.y+70)/78,qf=Math.sqrt(3)/3*x-z/3,rf=2/3*z,sf=-qf-rf;let q=Math.round(qf),r=Math.round(rf),s=Math.round(sf);const dq=Math.abs(q-qf),dr=Math.abs(r-rf),ds=Math.abs(s-sf);if(dq>dr&&dq>ds)q=-r-s;else if(dr>ds)r=-q-s;return{q:q+0,r:r+0};}
export function placeAgents(agents){
 for(const a of agents){let h=validHex(a.hex)?a.hex:(a.legacyPosition?legacyToHex(a.legacyPosition):null);if(!validHex(h))h=ROLES[a.role].hex;a.hex={q:h.q,r:h.r};delete a.legacyPosition;}
}
// Positions only need to be unique inside a squad (an agent may sit in several squads): whoever repeats a hex or a desk inside
// the list moves to the nearest free one, commander first, then list order. Returns true when something moved.
export function resolveSlots(list){
 const hexes=new Set(),desks=new Set(),order=[...list].sort((a,b)=>deskRank(a)-deskRank(b));let changed=false;
 for(const a of order){
  if(!validHex(a.hex)||hexes.has(hexKey(a.hex))){const h=nearestFreeHex(validHex(a.hex)?a.hex:ROLES[a.role].hex,hexes,0)||{q:0,r:0};a.hex={q:h.q,r:h.r};changed=true;}hexes.add(hexKey(a.hex));
  if(!validDesk(a.desk)||desks.has(a.desk)){a.desk=firstFreeDesk(desks,a.role);changed=true;}desks.add(a.desk);
 }
 return changed;
}
// "Reports to": '' follows the project commander. Links may not point to self or form a cycle.
export function linkCreatesCycle(agents,agentId,linkId){const byId=new Map(agents.map(a=>[a.id,a]));let cur=linkId,steps=0;while(cur&&steps++<200){if(cur===agentId)return true;cur=byId.get(cur)?.linkId||'';}return false;}
export function sanitizeLinks(agents){const ids=new Set(agents.map(a=>a.id));for(const a of agents){if(!ids.has(a.linkId)||a.linkId===a.id)a.linkId='';}for(const a of agents){if(a.linkId&&linkCreatesCycle(agents.filter(x=>x.id!==a.id).concat({...a,linkId:''}),a.id,a.linkId))a.linkId='';}}
export const effectiveLink=(a,p=project())=>a.linkId&&p.agentIds.includes(a.linkId)&&a.linkId!==a.id?a.linkId:p.commanderId;
export function isDescendant(candidateId,ancestorId,p=project()){let cur=candidateId,steps=0;while(cur&&steps++<200){const x=agentById(cur);if(!x||x.id===p.commanderId)return false;const up=effectiveLink(x,p);if(up===ancestorId)return true;if(up===cur)return false;cur=up;}return false;}
/* Office desks (isometric office view). Layout lives in MapNetwork; one agent per desk in the workspace. */
export const OFFICE_SLOTS=MapNetwork.officeSlots(),OFFICE_ROOM_NAMES=new Map(MapNetwork.officeRooms().map(r=>[r.code,r.name])),DESK_IDS=new Set(OFFICE_SLOTS.map(d=>d.id));
export const DESK_ROOM_ORDER=['A','B','C','LAB','REC','CMD','R'],DESK_ROLE_ROOM={commander:'CMD',architect:'REC',po:'REC'};
export const ORDERED_DESKS=[...OFFICE_SLOTS].sort((a,b)=>DESK_ROOM_ORDER.indexOf(a.room)-DESK_ROOM_ORDER.indexOf(b.room));
export const validDesk=id=>typeof id==='string'&&DESK_IDS.has(id);
export const deskRoomName=id=>OFFICE_ROOM_NAMES.get(OFFICE_SLOTS.find(d=>d.id===id)?.room)||'';
// The commander starts in the Sala de Comando, the ADR/PRD reconhecedores in Reconhecimento, everyone else in the first free desk.
export function firstFreeDesk(taken,role=''){const room=DESK_ROLE_ROOM[role];if(room){const c=OFFICE_SLOTS.find(d=>d.room===room&&!taken.has(d.id));if(c)return c.id;}return ORDERED_DESKS.find(d=>!taken.has(d.id))?.id||'';}
export function deskRank(a){return a.role==='commander'?0:DESK_ROLE_ROOM[a.role]?1:2;}
export const takenDesks=exceptId=>new Set(squad().filter(a=>a.id!==exceptId&&validDesk(a.desk)).map(a=>a.desk));
export function placeDesks(agents){const taken=new Set(),order=[...agents].sort((a,b)=>deskRank(a)-deskRank(b));for(const a of order){if(!validDesk(a.desk)||taken.has(a.desk))a.desk=firstFreeDesk(taken,a.role);taken.add(a.desk);}}
export function deskSelectHTML(a){
 const taken=takenDesks(a.id),rooms=MapNetwork.officeRooms();
 const opts=rooms.map(r=>{const free=OFFICE_SLOTS.filter(d=>d.room===r.code&&(d.id===a.desk||!taken.has(d.id)));return free.length?`<optgroup label="${E(r.name)}">${free.map(d=>`<option value="${d.id}" ${d.id===a.desk?'selected':''}>${d.id}</option>`).join('')}</optgroup>`:'';}).join('');
 return`<div class="field full"><label for="agentDesk">MESA NO ESCRITÓRIO</label><select id="agentDesk" name="desk">${validDesk(a.desk)?'':'<option value="" selected>Automático (primeira mesa livre)</option>'}${opts}</select><span class="hint">Posição do agente na vista de escritório. Também dá para arrastar o agente no mapa ou dar duplo clique numa mesa vazia.</span></div>`;
}
