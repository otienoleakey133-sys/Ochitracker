/* OchiTracker Full Backup Engine — consolidated owner-only export.
 * Read-only collection from local stores and the authenticated owner's cloud rows.
 * No database writes, trade mutations, or restore actions are performed.
 */
(function(){
"use strict";
const VERSION="2.0.0",OWNER_ID="fcad588e-c1fe-4656-b2ee-bea2ff5b5c3d";
const KEYS={trades:"ochiTrades",risk:"ochiRiskSettings",reports:"ochiReportHistory"};
const $=id=>document.getElementById(id);
function isOwner(){
 try{const a=typeof window.getOchiAuthUser==="function"?window.getOchiAuthUser():null;return !!(a&&a.userId===OWNER_ID&&!window.OCHI_VIEWER_MODE);}
 catch(_){return false;}
}
function setStatus(message,error){
 const el=$("ochiFullBackupStatus");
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
 if(typeof indexedDB.databases!=="function")return {available:false,stores:{},note:"This browser cannot safely enumerate existing databases; export skipped to avoid creating an empty database."};
 const known=await indexedDB.databases();
 if(!known.some(x=>x.name===dbName))return {available:false,stores:Object.fromEntries(storeNames.map(n=>[n,[]])),note:"Database does not exist on this device."};
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error("Could not open "+dbName+"."));});
 try{
  const stores={};
  for(const name of storeNames){
   if(!db.objectStoreNames.contains(name)){stores[name]=[];continue;}
   stores[name]=await new Promise((resolve,reject)=>{const r=db.transaction(name,"readonly").objectStore(name).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error||new Error("Could not read "+dbName+"/"+name+"."));});
  }
  return {available:true,stores,note:"Read-only export completed."};
 }finally{db.close();}
}
async function readCloudRows(table,ownerColumn){
 if(typeof OCHI_SUPABASE==="undefined"||!OCHI_SUPABASE)throw new Error("Secure cloud session is not ready. Sign in again, then retry.");
 const {data:userData,error:userError}=await OCHI_SUPABASE.auth.getUser();
 if(userError||!userData||!userData.user||userData.user.id!==OWNER_ID)throw new Error("The authenticated Supabase owner session could not be verified.");
 const all=[];let from=0,batch=500;
 while(true){
  let query=OCHI_SUPABASE.from(table).select("*");
  if(ownerColumn)query=query.eq(ownerColumn,OWNER_ID);
  query=query.range(from,from+batch-1);
  const {data,error}=await query;
  if(error)throw new Error("Cloud backup could not read "+table+": "+error.message);
  if(!Array.isArray(data))throw new Error("Cloud backup received an invalid response for "+table+".");
  all.push(...data);if(data.length<batch)break;from+=batch;
  if(from>100000)throw new Error("Cloud backup safety limit reached while reading "+table+".");
 }
 return all;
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
 // Read-only, authenticated, owner-scoped cloud exports. RLS remains in force.
 const cloudTrades=await readCloudRows("trades","user_id");
 const cloudTombstones=await readCloudRows("trade_deletion_tombstones","owner_user_id");
 const cloudAppData=await readCloudRows("ochi_app_data","user_id");
 const cloudProfiles=await readCloudRows("trader_profiles","user_id");
 const cloudConsentEvents=await readCloudRows("trader_consent_events","user_id");
 const cloudCountryReference=await readCloudRows("country_reference",null);
 return {
  app:"OchiTracker",packageType:"ochitracker-full-application-data-backup",packageVersion:2,
  engineVersion:VERSION,createdAt:new Date().toISOString(),
  source:{applicationVersion:"Phase 7.26.2",scope:"local application data, Evidence Lab, available local IndexedDB stores and recovery snapshots, plus authenticated owner-scoped cloud trades and deletion tombstones",
   cloudAccess:"Authenticated owner session; read-only queries subject to Supabase RLS.",
   exclusions:["Supabase schema and migrations","RLS policies, triggers and database functions","Supabase Auth accounts and sessions","project secrets and API credentials","hosting and deployment configuration"] ,
   indexedDB:{applicationDatabase:idb.note,recoveryDatabase:recoveryDB.note}},
  datasets:{local:{trades,riskSettings:risk,reportHistory:reports,evidence,indexedDB:idb,recoverySnapshots},
   cloud:{trades:cloudTrades,deletionTombstones:cloudTombstones,appData:cloudAppData,traderProfiles:cloudProfiles,consentEvents:cloudConsentEvents,countryReference:cloudCountryReference}},
  counts:{localTrades:trades.length,reports:reports.length,evidenceRecords:evidence.records.length,screenshots:evidence.images.length,
   recoverySnapshots:recoverySnapshots.length,cloudTrades:cloudTrades.length,cloudDeletionTombstones:cloudTombstones.length,cloudAppData:cloudAppData.length,cloudProfiles:cloudProfiles.length,cloudConsentEvents:cloudConsentEvents.length,cloudCountryReference:cloudCountryReference.length,
   indexedDBStores:Object.fromEntries(Object.entries(idb.stores).map(([k,v])=>[k,v.length]))}
 };
}
function download(text,name){
 const blob=new Blob([text],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
async function create(){
 if(!isOwner())throw new Error("Owner authorization required. Viewer accounts cannot create backups.");
 const button=$("ochiCreateFullBackupButton");if(button)button.disabled=true;
 setStatus("Collecting local records, evidence, recovery snapshots and authenticated cloud records…");
 const payload=await buildPayload(),checksums={};
 for(const [name,value] of Object.entries(payload.datasets))checksums[name]=await sha(stable(value));
 const manifest={algorithm:"SHA-256",createdAt:payload.createdAt,checksums,counts:payload.counts,packageVersion:2};
 const envelope={format:"OchiTracker Full Application Data Backup",manifest,payload};
 manifest.packageChecksum=await sha(JSON.stringify(envelope));
 // Verify the finished package in memory before it is allowed to download.
 const verified={format:envelope.format,manifest:{...manifest},payload:envelope.payload};
 delete verified.manifest.packageChecksum;
 const packageOK=await sha(JSON.stringify(verified))===manifest.packageChecksum;
 for(const [name,value] of Object.entries(payload.datasets)){
  if(await sha(stable(value))!==manifest.checksums[name])throw new Error("Integrity pre-check failed for "+name+". No file was downloaded.");
 }
 if(!packageOK)throw new Error("Package integrity pre-check failed. No file was downloaded.");
 download(JSON.stringify(envelope,null,2),"OchiTracker-Full-Backup-"+new Date().toISOString().replace(/[:.]/g,"-")+".json");
 const c=payload.counts;
 const completedButton=$("ochiCreateFullBackupButton");if(completedButton)completedButton.disabled=false;
 setStatus("BACKUP CREATED AND VERIFIED · Local trades: "+c.localTrades+" · Cloud trades: "+c.cloudTrades+" · Reports: "+c.reports+" · Evidence records: "+c.evidenceRecords+" · Screenshots: "+c.screenshots+" · Recovery snapshots: "+c.recoverySnapshots+" · Cloud deletion records: "+c.cloudDeletionTombstones+" · Cloud app settings: "+c.cloudAppData+" · Profiles: "+c.cloudProfiles+" · Consent records: "+c.cloudConsentEvents+" · Country reference rows: "+c.cloudCountryReference+". Save the downloaded file to a private location. Database schema, security policies, Auth accounts and project configuration are not included.");
}
window.createOchiFullBackup=()=>create().catch(e=>{console.error(e);const button=$("ochiCreateFullBackupButton");if(button)button.disabled=false;setStatus("BACKUP FAILED — no package was downloaded: "+(e.message||e),true);});
function applyAccess(){
 const section=$("ochiFullBackupSection"),link=document.querySelector('.ochi-sidebar a[href="#ochiFullBackupSection"]');
 const allowed=isOwner();
 if(section)section.hidden=!allowed;
 if(link)link.hidden=!allowed;
}
const priorRenderAccount=window.renderOchiAccount;
if(typeof priorRenderAccount==="function")window.renderOchiAccount=function(){const r=priorRenderAccount.apply(this,arguments);applyAccess();return r;};
document.addEventListener("DOMContentLoaded",applyAccess);
window.addEventListener("focus",applyAccess);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)applyAccess();});
applyAccess();
})();