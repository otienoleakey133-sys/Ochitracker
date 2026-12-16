/* OchiTracker Independent Backup Engine — Stage 1
 * Owner-only local application package. No cloud writes or restores.
 * SHA-256 integrity checks; encryption and cloud infrastructure export are later stages.
 */
(function(){
"use strict";
const VERSION="1.0.0",OWNER_ID="fcad588e-c1fe-4656-b2ee-bea2ff5b5c3d";
const KEYS={trades:"ochiTrades",risk:"ochiRiskSettings",reports:"ochiReportHistory"};
const $=id=>document.getElementById(id);
function isOwner(){
 try{const a=typeof window.getOchiAuthUser==="function"?window.getOchiAuthUser():null;return !!(a&&a.userId===OWNER_ID&&!window.OCHI_VIEWER_MODE);}
 catch(_){return false;}
}
function setStatus(message,error){
 const el=$("ochiIndependentBackupStatus");
 if(el){el.textContent=message;el.style.borderColor=error?"#d9534f":"rgba(64,216,255,.3)";}
}
function stable(v){
 if(Array.isArray(v))return "["+v.map(stable).join(",")+"]";
 if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";
 return JSON.stringify(v);
}
async function sha(text){
 if(!window.crypto||!crypto.subtle)throw new Error("SHA-256 is unavailable in this browser.");
 const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
}
function readJSON(key,fallback){
 const raw=localStorage.getItem(key);if(raw===null)return fallback;
 try{return JSON.parse(raw);}catch(_){throw new Error("Local data is invalid JSON: "+key);}
}
async function readExistingDB(dbName,storeNames){
 if(!window.indexedDB)return {available:false,stores:{},note:"IndexedDB is unavailable."};
 if(typeof indexedDB.databases!=="function")return {available:false,stores:{},note:"This browser cannot safely enumerate existing databases; database export was skipped to avoid creating an empty database."};
 const known=await indexedDB.databases();
 if(!known.some(x=>x.name===dbName))return {available:false,stores:Object.fromEntries(storeNames.map(n=>[n,[]])),note:"Database does not exist on this device."};
 const db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open(dbName);
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(r.error||new Error("Could not open "+dbName+"."));
 });
 try{
  const stores={};
  for(const name of storeNames){
   if(!db.objectStoreNames.contains(name)){stores[name]=[];continue;}
   stores[name]=await new Promise((resolve,reject)=>{
    const r=db.transaction(name,"readonly").objectStore(name).getAll();
    r.onsuccess=()=>resolve(r.result||[]);
    r.onerror=()=>reject(r.error||new Error("Could not read "+dbName+"/"+name+"."));
   });
  }
  return {available:true,stores,note:"Read-only export completed."};
 }finally{db.close();}
}
async function buildPayload(){
 const trades=readJSON(KEYS.trades,[]),risk=readJSON(KEYS.risk,{}),reports=readJSON(KEYS.reports,[]);
 if(!Array.isArray(trades)||!risk||Array.isArray(risk)||!Array.isArray(reports))throw new Error("Local application datasets failed validation.");
 if(!window.OTEvidence||typeof window.OTEvidence.exportBackup!=="function")throw new Error("Evidence Lab export is unavailable. Backup stopped to avoid silently omitting screenshots.");
 const evidence=await window.OTEvidence.exportBackup();
 if(!evidence||!Array.isArray(evidence.records)||!Array.isArray(evidence.images))throw new Error("Evidence export failed validation.");
 const idb=await readExistingDB("OchiTrackerDatabase",["trades","riskSettings","reportHistory","metadata"]);
 const recoveryDB=await readExistingDB("OchiTrackerRecoveryDB",["snapshots"]);
 const recoverySnapshots=recoveryDB.stores.snapshots||[];
 return {
  app:"OchiTracker",packageType:"ochitracker-local-application-recovery",packageVersion:1,
  engineVersion:VERSION,createdAt:new Date().toISOString(),
  source:{applicationVersion:"Phase 7.26.2",scope:"local browser application data, Evidence Lab screenshots and device-local automatic recovery snapshots; excludes Supabase cloud database infrastructure, cloud records, Auth accounts and credentials",
   indexedDB:{applicationDatabase:idb.note,recoveryDatabase:recoveryDB.note}},
  datasets:{trades,riskSettings:risk,reportHistory:reports,evidence,indexedDB:idb,recoverySnapshots},
  counts:{trades:trades.length,reports:reports.length,evidenceRecords:evidence.records.length,screenshots:evidence.images.length,
   recoverySnapshots:recoverySnapshots.length,
   indexedDBStores:Object.fromEntries(Object.entries(idb.stores).map(([k,v])=>[k,v.length]))}
 };
}
function download(text,name){
 const blob=new Blob([text],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function validPayload(p){
 const d=p&&p.datasets;
 return !!(p&&p.app==="OchiTracker"&&p.packageType==="ochitracker-local-application-recovery"&&p.packageVersion===1&&d&&Array.isArray(d.trades)&&d.riskSettings&&typeof d.riskSettings==="object"&&!Array.isArray(d.riskSettings)&&Array.isArray(d.reportHistory)&&d.evidence&&Array.isArray(d.evidence.records)&&Array.isArray(d.evidence.images)&&d.indexedDB&&d.indexedDB.stores&&Array.isArray(d.recoverySnapshots));
}
async function create(){
 if(!isOwner())throw new Error("Owner authorization required.");
 setStatus("Collecting journal, risk settings, reports, evidence and local database records…");
 const payload=await buildPayload(),checksums={};
 for(const [name,value] of Object.entries(payload.datasets))checksums[name]=await sha(stable(value));
 const manifest={algorithm:"SHA-256",createdAt:payload.createdAt,checksums,counts:payload.counts,packageVersion:1};
 const envelope={format:"OchiTracker Independent Recovery Package",manifest,payload};
 manifest.packageChecksum=await sha(JSON.stringify(envelope));
 download(JSON.stringify(envelope,null,2),"OchiTracker-Independent-Recovery-"+new Date().toISOString().replace(/[:.]/g,"-")+".json");
 const dbWarnings=[];
 if(!payload.datasets.indexedDB.available)dbWarnings.push("main IndexedDB: "+payload.source.indexedDB.applicationDatabase);
 if(!payload.source.indexedDB.recoveryDatabase.includes("Read-only export completed"))dbWarnings.push("automatic snapshots: "+payload.source.indexedDB.recoveryDatabase);
 setStatus("Package created. Trades: "+payload.counts.trades+" · Reports: "+payload.counts.reports+" · Evidence: "+payload.counts.evidenceRecords+" · Screenshots: "+payload.counts.screenshots+" · Automatic snapshots: "+payload.counts.recoverySnapshots+". "+(dbWarnings.length?"CHECK: "+dbWarnings.join(" | ")+".":"Local database exports included.")+" Save it to Android Downloads. This is not a cloud database backup.");
}
async function verify(){
 if(!isOwner())throw new Error("Owner authorization required.");
 const input=$("ochiIndependentVerifyFile");
 if(!input||!input.files||!input.files.length)throw new Error("Choose the downloaded recovery JSON file first.");
 const text=await input.files[0].text();if(!text.trim())throw new Error("Selected file is empty.");
 const env=JSON.parse(text);
 if(!env||env.format!=="OchiTracker Independent Recovery Package"||!env.manifest||!validPayload(env.payload))throw new Error("Invalid or incomplete OchiTracker recovery package.");
 const m=env.manifest;if(m.algorithm!=="SHA-256"||!m.checksums)throw new Error("Missing SHA-256 manifest.");
 const failures=[];
 for(const [name,value] of Object.entries(env.payload.datasets)){if(await sha(stable(value))!==m.checksums[name])failures.push(name);}
 const countOK=JSON.stringify(m.counts)===JSON.stringify(env.payload.counts);
 const unsigned={format:env.format,manifest:{...m},payload:env.payload};delete unsigned.manifest.packageChecksum;
 const packageOK=await sha(JSON.stringify(unsigned))===m.packageChecksum;
 if(failures.length||!countOK||!packageOK)throw new Error("FAILED: checksum mismatch ("+failures.join(", ")+"), counts match="+countOK+", package checksum="+packageOK+". Do not use this file for recovery.");
 setStatus("VERIFIED: "+Object.keys(m.checksums).length+" dataset checksums, record counts and complete package checksum all match. This verifies file integrity only, not cloud completeness or restore readiness. Created: "+new Date(env.payload.createdAt).toLocaleString()+".");
}
window.createOchiIndependentBackup=()=>create().catch(e=>{console.error(e);setStatus("Backup failed: "+(e.message||e),true);alert("Backup failed: "+(e.message||e));});
window.verifyOchiIndependentBackup=()=>verify().catch(e=>{console.error(e);setStatus("Verification failed: "+(e.message||e),true);alert("Verification failed: "+(e.message||e));});
function applyAccess(){const panel=$("ochiIndependentBackupPanel");if(panel)panel.hidden=!isOwner();}
const recoveryControls=$("ochiRecoveryControls");
if(recoveryControls&&window.MutationObserver){
 const observer=new MutationObserver(applyAccess);
 observer.observe(recoveryControls,{attributes:true,attributeFilter:["hidden"]});
}
document.addEventListener("DOMContentLoaded",applyAccess);
window.addEventListener("focus",applyAccess);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)applyAccess();});
applyAccess();
})();