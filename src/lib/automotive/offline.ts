import {applyAuto,emptyAuto,type AutoCommand,type AutoState,type Service} from './domain';
import {readAutoCache,writeAutoCache,type AutoCache,type AutoFailure} from '@/lib/storage';
import {automotiveRequest,AutomotiveRequestError} from './repository';
import type {Role} from '@/lib/model';

export type OfflineResult={state:AutoState;services:Service[];outbox:AutoCommand[];failed:AutoFailure[];offline:boolean;hasLocalCopy:boolean;errors:string[]};

const isNetError=(e:unknown)=>e instanceof TypeError||(e instanceof Error&&e.name==='AuthRetryableFetchError');
const cacheLocks=new Map<string,Promise<void>>();
const cacheKey=(userKey:string,businessId:string)=>`${userKey}:${businessId}`;

async function withCacheLock<T>(userKey:string,businessId:string,action:()=>Promise<T>):Promise<T>{
 const key=cacheKey(userKey,businessId),previous=cacheLocks.get(key)??Promise.resolve();
 let release!:()=>void;
 const current=new Promise<void>(resolve=>{release=resolve});
 cacheLocks.set(key,current);
 await previous;
 try{
  if(typeof navigator!=='undefined'&&'locks' in navigator)return await navigator.locks.request(`leadsync-auto:${key}`,action);
  return await action();
 }
 finally{release();if(cacheLocks.get(key)===current)cacheLocks.delete(key)}
}

const resultFromCache=(cache:AutoCache,offline:boolean,errors:string[]=[]):OfflineResult=>({
 state:cache.state,services:cache.services,outbox:cache.outbox,failed:cache.failed??[],offline,hasLocalCopy:true,errors
});

async function saveOffline(userKey:string,businessId:string,cache:AutoCache,outbox:AutoCommand[],failed:AutoFailure[],error?:unknown):Promise<OfflineResult>{
 const saved={...cache,outbox,failed};
 await writeAutoCache(userKey,businessId,saved);
 return resultFromCache(saved,true,error?[error instanceof Error?error.message:'Automotive changes could not be synchronized.']:[]);
}

/** Load the workspace, falling back to the on-device mirror when offline. */
export async function autoLoad(businessId:string,userKey:string):Promise<OfflineResult>{
 const cached=await withCacheLock(userKey,businessId,()=>readAutoCache(userKey,businessId));
 if(cached?.outbox.length)return autoDrain(businessId,userKey);
 try{
  const fresh=await automotiveRequest(businessId);
  const writeResult=await withCacheLock(userKey,businessId,async()=>{
   const latest=await readAutoCache(userKey,businessId);
   if(latest?.outbox.length)return {shouldDrain:true,failed:latest.failed??[]};
   await writeAutoCache(userKey,businessId,{state:fresh.state,services:fresh.services,outbox:[],failed:latest?.failed??[]});
   return {shouldDrain:false,failed:latest?.failed??[]};
  });
  if(writeResult.shouldDrain)return autoDrain(businessId,userKey);
  return {state:fresh.state,services:fresh.services,outbox:[],failed:writeResult.failed,offline:false,hasLocalCopy:true,errors:[]};
 }catch(e){
  if(!isNetError(e)&&navigator.onLine)throw e;
  const latest=await withCacheLock(userKey,businessId,()=>readAutoCache(userKey,businessId));
  if(latest)return resultFromCache(latest,true);
  if(!isNetError(e))throw e;
  return {state:emptyAuto(),services:[],outbox:[],failed:[],offline:true,hasLocalCopy:false,errors:[]};
 }
}

/** Apply and queue one command on the local mirror. Throws on validation errors. */
export async function autoEnqueue(businessId:string,userKey:string,current:AutoState,command:AutoCommand,actor:{id:string;role:Role},services:Service[],lead?:{id:string;customer_name:string;phone:string}):Promise<{state:AutoState;outbox:AutoCommand[]}>{
 return withCacheLock(userKey,businessId,async()=>{
  const cache=await readAutoCache(userKey,businessId);
  const base=cache?.state??current;
  if(cache?.outbox.some(c=>c.id===command.id))return {state:base,outbox:cache.outbox};
  const next=applyAuto(base,command,actor,services,lead);
  const outbox=[...(cache?.outbox??[]),command];
  await writeAutoCache(userKey,businessId,{state:next,services,outbox,failed:cache?.failed??[]});
  return {state:next,outbox};
 });
}

/**
 * Push queued commands in order. Server command IDs are idempotent, and cache
 * operations are serialized per user and business so concurrent drains or
 * local edits cannot overwrite each other's outbox updates.
 */
export async function autoDrain(businessId:string,userKey:string):Promise<OfflineResult>{
 return withCacheLock(userKey,businessId,async()=>{
  const cached=await readAutoCache(userKey,businessId);
  if(!cached||!cached.outbox.length)return {
   state:cached?.state??emptyAuto(),services:cached?.services??[],outbox:[],failed:cached?.failed??[],offline:false,hasLocalCopy:!!cached,errors:[]
  };
  let {state,services}=cached;
  const outbox=[...cached.outbox],snapshot=[...cached.outbox],failed=[...(cached.failed??[])],errors:string[]=[];
  for(const command of snapshot){
   if(!outbox.some(c=>c.id===command.id))continue;
   let resolved=false;
   for(let attempt=0;attempt<2&&!resolved;attempt++){
    try{
     const result=await automotiveRequest(businessId,command);
     state=result.state;services=result.services;resolved=true;
    }catch(e){
     if(e instanceof AutomotiveRequestError&&e.status===409&&attempt===0){
      try{const fresh=await automotiveRequest(businessId);state=fresh.state;services=fresh.services;continue}
      catch(refreshError){return saveOffline(userKey,businessId,cached,outbox,failed,refreshError)}
     }
     if(e instanceof AutomotiveRequestError&&(e.status===400||e.status===409)){
      failed.push({command,status:e.status,reason:e.message});
      errors.push(`${command.type}: ${e.message}`);
      resolved=true;
      continue;
     }
     return saveOffline(userKey,businessId,cached,outbox,failed,e);
    }
   }
   if(resolved)outbox.splice(outbox.findIndex(c=>c.id===command.id),1);
  }
  const next={state,services,outbox,failed};
  await writeAutoCache(userKey,businessId,next);
  return {...resultFromCache(next,false),errors};
 });
}
