import type { Role, Store } from "./model";
import type { Access } from "./backend";
import type { AutoState, AutoCommand, Service } from "./automotive/domain";
const open=()=>new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open("leadsync-v2",1);r.onupgradeneeded=()=>r.result.createObjectStore("state");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
export async function readStore(key:string):Promise<Store|undefined>{const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction("state");const r=tx.objectStore("state").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();});}
export async function writeStore(key:string,data:Store){const db=await open();return new Promise<void>((resolve,reject)=>{const tx=db.transaction("state","readwrite");tx.objectStore("state").put(data,key);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);});}
// The last verified role and product access. Lets the workspace open offline
// from the same account; it is replaced on every successful online load.
export type AccessSnapshot={userId:string;role:Role;access:Access;verifiedAt:string};
export async function readAccess(key:string):Promise<AccessSnapshot|undefined>{const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction("state");const r=tx.objectStore("state").get(`${key}:access`);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();});}
export async function writeAccess(key:string,data:AccessSnapshot){const db=await open();return new Promise<void>((resolve,reject)=>{const tx=db.transaction("state","readwrite");tx.objectStore("state").put(data,`${key}:access`);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);});}
// Offline mirror + command outbox for an automotive workspace, keyed per user
// and business. `state` already has every local command applied; `outbox` keeps
// the commands the server has not seen yet, so recording keeps working offline
// and reconciles by replay (the server dedups by command id).
export type AutoFailure={command:AutoCommand;status:number;reason:string};
// waits: when each queued command was first told its lead is not on the server yet.
export type AutoCache={state:AutoState;services:Service[];outbox:AutoCommand[];failed?:AutoFailure[];waits?:Record<string,string>;stale?:boolean};
export async function readAutoCache(userKey:string,businessId:string):Promise<AutoCache|undefined>{const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction("state");const r=tx.objectStore("state").get(`${userKey}:auto:${businessId}`);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();});}
export async function writeAutoCache(userKey:string,businessId:string,data:AutoCache){const db=await open();return new Promise<void>((resolve,reject)=>{const tx=db.transaction("state","readwrite");tx.objectStore("state").put(data,`${userKey}:auto:${businessId}`);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);});}
