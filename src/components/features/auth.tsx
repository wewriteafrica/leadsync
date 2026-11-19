"use client";
import type {Role} from "@/lib/model";
import {demoActors} from "@/lib/hms/demo";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {SignIn2,type SignInValues} from "@/components/ui/clean-minimal-sign-in";

// The only sign-in page. A live account is routed to its product by membership
// after authentication. Demo credentials are preview-only: a LeadSync account
// carries a role, a clinic account is resolved from the shared clinic directory.
const leadsyncDemo:Record<string,Role>={"platform@leadsync.demo":"platform_admin","client@leadsync.demo":"client_admin","reception@leadsync.demo":"receptionist"};
const demoPassword="LeadSyncDemo1!";
export type DemoAccount={email:string;role:Role|null};

export function Auth({onDemo,onSignedIn}:{onDemo:(account:DemoAccount)=>void;onSignedIn:()=>void}){
 const [recover,setRecover]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 async function submit({email,password}:SignInValues){
  setError("");setNotice("");
  const address=email.trim().toLowerCase();
  if(!backend){
   if(recover){setNotice("Demo accounts do not send recovery emails. Use the demo password shown below.");return;}
   const role=leadsyncDemo[address];
   if((!role&&!demoActors[address])||password!==demoPassword){setError("Use one of the demo emails below and the demo password.");return;}
   onDemo({email:address,role:role??null});
   return;
  }
  setBusy(true);
  try{
   const result=recover
    ?await backend.auth.resetPasswordForEmail(email,{redirectTo:location.origin+"/reset-password"})
    :await backend.auth.signInWithPassword({email,password});
   if(result.error)setError(result.error.message);
   else if(recover)setNotice("If an account exists, a recovery email will arrive shortly.");
   else onSignedIn();
  }finally{setBusy(false);}
 }
 return <SignIn2
  onSubmit={submit}
  error={error}
  busy={busy}
  recover={recover}
  onForgotPassword={()=>{setRecover(true);setError("");setNotice("");}}
  onBackToSignIn={()=>{setRecover(false);setError("");setNotice("");}}
  footer={<>
   {notice&&<p role="status" className="mt-4 text-center text-sm text-gray-600">{notice}</p>}
   {!backend&&<div className="mt-6 w-full border-t border-dashed border-gray-200 pt-5">
    <div className="stack rounded-lg bg-white/70 p-4 text-sm text-gray-600">
     <strong className="text-gray-800">Demo accounts</strong>
     <p>Platform owner: <code>platform@leadsync.demo</code></p>
     <p>Client admin: <code>client@leadsync.demo</code></p>
     <p>Receptionist: <code>reception@leadsync.demo</code></p>
     <p>Clinic admin: <code>clinic@leadsync.demo</code></p>
     <p>Clinic reception: <code>frontdesk@leadsync.demo</code></p>
     <p>Clinic doctor: <code>doctor@leadsync.demo</code></p>
     <p>Password for all: <code>{demoPassword}</code></p>
     <p className="muted">For preview only. These are not real accounts. Records stay on this device. Clinic accounts open the clinic workspace.</p>
    </div>
    <Button className="mt-3 w-full" variant="outline" type="button" onClick={()=>onDemo({email:"platform@leadsync.demo",role:"platform_admin"})}>Explore demo workspace</Button>
   </div>}
  </>}
 />;
}
