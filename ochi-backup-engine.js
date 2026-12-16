/* OchiTracker Independent Backup Engine — Stage 1
 * Additive, owner-only local application package. No cloud writes.
 * Package is integrity-checked, not encrypted in this release.
 */
(function(){
"use strict";
const VERSION="1.0.0";
const OWNER_ID="fcad588e-c1fe-4656-b2ee-bea2ff5b5c3d";
const APP="OchiTracker";
const KEYS={trades:"ochiTrades",risk:"ochiRiskSettings",reports:"ochiReportHistory"};
const $=id=>document.getElementById(id);
const status=(message,isError=false)=>{
 const el=$("ochiIndependentBackupStatus");
 if(el){el.textContent=message;el.style.borderColor=isError?"#d9534f":"rgba(64,216,255,.3)";}
};
const owner=()=>{
 try{
  const a=typeof window.getOchiAuthUser==="function"?window.getOchiAuthUser():null;
  return !!(a&&a.userId===OWNER_ID&&!window.OCHI_VIEWER_MODE);
 }catch(_){return false;}
}; OchiTracker Independent Backup Engine — Stage 1
 * Additive, owner-only local application package. No cloud writes.
 * Package is integrity-checked, not encrypted in this release.
 */
(function(){
"use strict";
const VERSION="1.0.0";
const OWNER_ID="fcad588e-c1fe-4656-b2ee-bea2ff5b5c3d";
const APP="OchiTracker";
const KEYS={trades:"ochiTrades",risk:"ochiRiskSettings",reports:"ochiReportHistory"};
const $=id=>document.getElementById(id);
const status=(message,isError=false)=>{
 const el=$("ochiIndependentBackupStatus");
 if(el){el.textContent=message;el.style.borderColor=isError?"#d9534f":"rgba(64,216,255,.3)";}
};
const owner=()=>{
 try{
  if(typeof OCHI_AUTH_USER!=="undefined" && OCHI_AUTH_USER && OCHI_AUTH_USER.id){
   const role=String(OCHI_AUTH_USER.role||OCHI_AUTH_USER.app_metadata?.role||"").toLowerCase();
   return role==="owner"||role==="admin"||role==="super_admin"||role==="ceo";
  }
 }catch(_){}
 try{
  const el=$("ochiRecoveryControls");
  return !!(el&&!el.hidden&&el.getAttribute("data-owner-only")!==null);
 }catch(_){return false;}
};
function stable(value){
 if(Array.isArray(value))return "["+value.map(stable).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+stable(value[k])).join(",")+"}";
 return JSON.stringify(value);
}
async function sha(text){
 if(!crypto?.subtle)throw new Error("This browser does not support SHA-256 integrity verification. Open OchiTracker in a supported secure browser.");
 const bytes=new TextEncoder().encode(text);
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function readJSON(key,fallback){
 const raw=localStorage.getItem(key);
 if(raw===null)return fallback;
 try{return JSON.parse(raw);}catch(_){throw new Error("Local data is not valid JSON: "+key);}
}
function idbOpen(){
 return new Promise((resolve,reject)=>{
  if(!("indexedDB" in window)){resolve(null);return;}
  const req=indexedDB.open("OchiTrackerDatabase");
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error||new Error("Could not open OchiTrackerDatabase."));
 });
}
function readStore(db,name){
 return new Promise((resolve,reject)=>{
  if(!db||!db.objectStoreNames.contains(name)){resolve([]);return;}
  const tx=db.transaction(name,"readonly"),req=tx.objectStore(name).getAll();
  req.onsuccess=()=>resolve(req.result||[]);
  req.onerror=()=>reject(req.error||new Error("Could not read IndexedDB store "+name));
 });
}
async function evidenceExport(){
 if(window.OTEvidence&&typeof window.OTEvidence.exportBackup==="function"){
  const e=await window.OTEvidence.exportBackup();
  if(!e||!Array.isArray(e.records)||!Array.isArray(e.images))throw new Error("Evidence export returned an unexpected structure.");
  return e;
 }
 return {records:[],images:[],note:"Evidence module was unavailable at backup time."};
}
async function buildPayload(){
 const trades=readJSON(KEYS.trades,[]);
 const risk=readJSON(KEYS.risk,{});
 const reports=readJSON(KEYS.reports,[]);
 if(!Array.isArray(trades)||!risk||Array.isArray(risk)||!Array.isArray(reports))throw new Error("One or more local application datasets failed structural validation.");
 const evidence=await evidenceExport();
 const db=await idbOpen();
 let indexedDBData={available:!!db,stores:{}};
 if(db){
  try{
   for(const store of ["trades","riskSettings","reportHistory","metadata"])indexedDBData.stores[store]=await readStore(db,store);
  }finally{db.close();}
 }
 return {
  app:APP,packageType:"ochitracker-local-application-recovery",
  packageVersion:1,engineVersion:VERSION,createdAt:new Date().toISOString(),
  source:{applicationVersion:"Phase 7.26.2",scope:"local browser application data; excludes cloud database infrastructure and credentials"},
  datasets:{trades,riskSettings:risk,reportHistory:reports,evidence,indexedDB:indexedDBData},
  counts:{trades:trades.length,reports:reports.length,evidenceRecords:evidence.records.length,screenshots:evidence.images.length,
   indexedDBStores:Object.fromEntries(Object.entries(indexedDBData.stores).map(([k,v])=>[k,v.length]))}
 };
}
function download(text,name){
 const blob=new Blob([text],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function dateStamp(){return new Date().toISOString().replace(/[:.]/g,"-");}
function validatePayload(p){
 if(!p||p.app!==APP||p.packageType!=="ochitracker-local-application-recovery"||p.packageVersion!==1)throw new Error("Not a supported OchiTracker independent recovery package.");
 const d=p.datasets;
 if(!d||!Array.isArray(d.trades)||!d.riskSettings||Array.isArray(d.riskSettings)||!Array.isArray(d.reportHistory)||!d.evidence||!Array.isArray(d.evidence.records)||!Array.isArray(d.evidence.images))throw new Error("The package is incomplete or has an invalid dataset structure.");
 return true;
}
async function create(){
 if(!owner())throw new Error("Owner access is required to create a recovery package.");
 status("Collecting local journal, settings, reports, evidence and IndexedDB records…");
 const payload=await buildPayload();
 const checksums={};
 for(const [name,value] of Object.entries(payload.datasets))checksums[name]=await sha(stable(value));
 const manifest={algorithm:"SHA-256",createdAt:payload.createdAt,checksums,counts:payload.counts,packageVersion:1};
 const envelope={format:"OchiTracker Independent Recovery Package",manifest,payload};
 const serialized=JSON.stringify(envelope);
 const packageHash=await sha(serialized);
 envelope.manifest.packageChecksum=packageHash;
 const finalText=JSON.stringify(envelope,null,2);
 download(finalText,"OchiTracker-Independent-Recovery-"+dateStamp()+".json");
 status("Package created and integrity sealed. Trades: "+payload.counts.trades+" · Reports: "+payload.counts.reports+" · Evidence: "+payload.counts.evidenceRecords+" · Screenshots: "+payload.counts.screenshots+". Save the downloaded JSON file to Android Downloads. This is a local application package, not yet a cloud/database infrastructure backup.");
}
async function verifyFile(){
 if(!owner())throw new Error("Owner access is required to verify a recovery package.");
 const input=$("ochiIndependentVerifyFile");
 if(!input||!input.files||!input.files.length)throw new Error("Select an OchiTracker independent recovery JSON file first.");
 const text=await input.files[0].text();
 if(!text.trim())throw new Error("The selected file is empty.");
 const envelope=JSON.parse(text);
 if(!envelope||envelope.format!=="OchiTracker Independent Recovery Package"||!envelope.manifest||!envelope.payload)throw new Error("This file is not an independent OchiTracker recovery package.");
 validatePayload(envelope.payload);
 const m=envelope.manifest;
 if(m.algorithm!=="SHA-256"||!m.checksums)throw new Error("The integrity manifest is missing or unsupported.");
 const results=[];
 for(const [name,value] of Object.entries(envelope.payload.datasets)){
  const actual=await sha(stable(value)),expected=m.checksums[name];
  results.push({name,ok:actual===expected});
 }
 const failed=results.filter(x=>!x.ok);
 const countCheck=JSON.stringify(m.counts)===JSON.stringify(envelope.payload.counts);
 if(failed.length||!countCheck)throw new Error("Verification FAILED. "+failed.map(x=>x.name).join(", ")+" checksum mismatch. Counts match: "+countCheck+". Package checksum matches: "+packageCheck+". Do not restore this file.");
 status("VERIFIED: all "+results.length+ " dataset checksums match, record counts agree and package checksum matches. Created: "+new Date(envelope.payload.createdAt).toLocaleString()+". This confirms file integrity, not cloud completeness or restore readiness.");
 return true;
}
window.createOchiIndependentBackup=()=>create().catch(e=>{console.error(e);status("Backup failed: "+(e.message||e),true);alert("OchiTracker backup failed: "+(e.message||e));});
window.verifyOchiIndependentBackup=()=>verifyFile().catch(e=>{console.error(e);status("Verification failed: "+(e.message||e),true);alert("Backup verification failed: "+(e.message||e));});
function applyVisibility(){
 const panel=$("ochiIndependentBackupPanel");
 if(panel)panel.hidden=!owner();
}
document.addEventListener("DOMContentLoaded",applyVisibility);
window.addEventListener("focus",applyVisibility);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)applyVisibility();});
applyVisibility();
})();