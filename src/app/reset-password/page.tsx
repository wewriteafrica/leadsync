"use client";
import Link from "next/link";
import {useState} from "react";
import {ArrowUpRight} from "lucide-react";
import {backend} from "@/lib/backend";
import {PasswordInput} from "@/components/ui/password-input";

export default function Reset(){
 const [message,setMessage]=useState(""),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 return <div className="min-h-dvh w-full flex items-center justify-center bg-background p-6">
  <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
   <div className="mb-8 flex items-center gap-3 text-xl font-semibold tracking-tight">
    <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><ArrowUpRight className="size-5" strokeWidth={2.5} aria-hidden="true"/></span>LeadSync
   </div>
   <h1 className="text-2xl font-semibold mb-2">Set a new password</h1>
   <p className="text-muted-foreground text-sm mb-6">Choose at least 12 characters. You can sign in with it straight away.</p>
   <form className="w-full flex flex-col gap-3" noValidate onSubmit={async e=>{
    e.preventDefault();
    if(!backend){setMessage("Authentication is not connected.");return;}
    const password=String(new FormData(e.currentTarget).get("password")??"");
    if(password.length<12){setMessage("Use at least 12 characters.");return;}
    setBusy(true);
    try{
     const {error}=await backend.auth.updateUser({password});
     if(error)setMessage(error.message);else{setMessage("");setDone(true);}
    }catch(error){
     const detail=error instanceof Error?` ${error.message}`:"";
     setMessage(`The password update could not be confirmed. The password may already have changed if a later persistence or subscriber step failed. Try signing in with your new password before retrying.${detail}`);
    }finally{setBusy(false);}
   }}>
    <label htmlFor="new-password" className="sr-only">New password</label>
    <PasswordInput id="new-password" type="password" name="password" minLength={12} required autoComplete="new-password" placeholder="New password" aria-label="New password"/>
    {message&&<p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">{message}</p>}
    {done
     ? <p role="status" className="rounded-lg border border-primary/20 bg-accent px-3 py-2 text-sm text-accent-foreground">Password updated. You can sign in with your new password.</p>
     : <button type="submit" disabled={busy} className="h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60">{busy?"Updating…":"Update password"}</button>}
   </form>
   {done
    ?<Link href="/" className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90">Go to sign in</Link>
    :<Link href="/" className="mt-5 block text-center text-sm font-medium text-muted-foreground hover:text-foreground">← Back to sign in</Link>}
  </div>
 </div>;
}
