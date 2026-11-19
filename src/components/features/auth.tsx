"use client";
import type {Role} from "@/lib/model";
import {demoActors} from "@/lib/hms/demo";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {PasswordInput} from "@/components/ui/password-input";
import {Label} from "@/components/ui/label";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";

// The only sign-in page. A live account is routed to its product by membership
// after authentication. Demo credentials are preview-only: a LeadSync account
// carries a role, a clinic account is resolved from the shared clinic directory.
const leadsyncDemo:Record<string,Role>={"platform@leadsync.demo":"platform_admin","client@leadsync.demo":"client_admin","reception@leadsync.demo":"receptionist"};
const demoPassword="LeadSyncDemo1!";
export type DemoAccount={email:string;role:Role|null};

export function Auth({onDemo,onSignedIn}:{onDemo:(account:DemoAccount)=>void;onSignedIn:()=>void}){
 const [recover,setRecover]=useState(false),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 return <main className="auth"><Card className="w-full max-w-md">
  <CardHeader><span className="brand">↗ LeadSync</span><CardTitle>{recover?"Recover your password":"Welcome back"}</CardTitle><CardDescription>One sign in for LeadSync and Clinic / HMS.</CardDescription></CardHeader>
  <CardContent>
   <form className="stack" onSubmit={async e=>{
    e.preventDefault();
    if(!backend){
     if(recover){setMessage("Demo accounts do not send recovery emails. Use the demo password shown below.");return;}
     const form=new FormData(e.currentTarget),email=String(form.get("email")).trim().toLowerCase();
     const role=leadsyncDemo[email];
     if((!role&&!demoActors[email])||form.get("password")!==demoPassword){setMessage("Use one of the demo emails below and the demo password.");return;}
     onDemo({email,role:role??null});
     return;
    }
    setBusy(true);
    const form=new FormData(e.currentTarget),email=String(form.get("email"));
    const result=recover
     ?await backend.auth.resetPasswordForEmail(email,{redirectTo:location.origin+"/reset-password"})
     :await backend.auth.signInWithPassword({email,password:String(form.get("password"))});
    setBusy(false);
    if(result.error)setMessage(result.error.message);
    else if(recover)setMessage("If an account exists, a recovery email will arrive shortly.");
    else onSignedIn();
   }}>
    <div className="field"><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" autoComplete="email" required/></div>
    {!recover&&<div className="field"><Label htmlFor="password">Password</Label><PasswordInput id="password" name="password" type="password" autoComplete="current-password" required/></div>}
    {message&&<p role="status">{message}</p>}
    <Button disabled={busy} type="submit">{busy?"Please wait…":recover?"Send recovery email":"Sign in"}</Button>
    <Button type="button" variant="ghost" onClick={()=>{setRecover(!recover);setMessage("")}}>{recover?"Back to sign in":"Forgot password?"}</Button>
    {!backend&&<><hr/><div className="stack rounded-lg bg-muted p-4">
     <strong>Demo accounts</strong>
     <p>Platform owner: <code>platform@leadsync.demo</code></p>
     <p>Client admin: <code>client@leadsync.demo</code></p>
     <p>Receptionist: <code>reception@leadsync.demo</code></p>
     <p>Clinic admin: <code>clinic@leadsync.demo</code></p>
     <p>Clinic reception: <code>frontdesk@leadsync.demo</code></p>
     <p>Clinic doctor: <code>doctor@leadsync.demo</code></p>
     <p>Password for all: <code>{demoPassword}</code></p>
     <p className="muted">For preview only. These are not real accounts. Records stay on this device. Clinic accounts open the clinic workspace.</p>
    </div>
    <Button variant="outline" type="button" onClick={()=>onDemo({email:"platform@leadsync.demo",role:"platform_admin"})}>Explore demo workspace</Button></>}
   </form>
  </CardContent>
 </Card></main>;
}
