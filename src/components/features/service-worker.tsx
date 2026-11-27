"use client";
import {useEffect} from "react";

/**
 * Registers the offline shell service worker. It runs in production builds
 * only: during `next dev` the asset URLs are not content-hashed, so caching
 * them would serve stale code after edits.
 */
export function ServiceWorker(){
 useEffect(()=>{
  if(typeof navigator==="undefined"||!("serviceWorker" in navigator))return;
  if(process.env.NODE_ENV!=="production"){
   const workerUrl=new URL("/sw.js",window.location.origin).href;
   const unregister=navigator.serviceWorker.getRegistrations().then(registrations=>Promise.all(registrations.filter(registration=>[registration.installing,registration.waiting,registration.active].some(worker=>worker?.scriptURL===workerUrl)).map(registration=>registration.unregister()))).catch(()=>{});
   const clearCache=caches.delete("leadsync-shell-v2").catch(()=>false);
   void Promise.all([unregister,clearCache]);
   return;
  }
  const register=()=>{void navigator.serviceWorker.register("/sw.js").catch(()=>{})};
  if(document.readyState==="complete")register();
  else window.addEventListener("load",register,{once:true});
  return()=>window.removeEventListener("load",register);
 },[]);
 return null;
}
