"use client";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {Label} from "@/components/ui/label";
import {PasswordInput} from "@/components/ui/password-input";

/** Password change form used on the My profile pages. */
export function ChangePasswordForm(){
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[formKey,setFormKey]=useState(0);
  if(!backend)return <p className="muted">Password changes need the sign-in service to be connected.</p>;
  return <form key={formKey} className="stack max-w-lg" onSubmit={async e=>{
    e.preventDefault();setDone(false);
    const form=new FormData(e.currentTarget),next=String(form.get("password")??""),confirm=String(form.get("confirm")??"");
    if(next.length<12){setMessage("Use at least 12 characters.");return;}
    if(next!==confirm){setMessage("The two passwords do not match.");return;}
    const client=backend;if(!client)return;
    setBusy(true);setMessage("");
    const {error}=await client.auth.updateUser({password:next});
    setBusy(false);
    if(error)setMessage(error.message);else{setDone(true);setFormKey(k=>k+1);}
  }}>
    <div className="field"><Label htmlFor="new-password">New password</Label><PasswordInput id="new-password" name="password" autoComplete="new-password" minLength={12} required onChange={()=>setDone(false)}/></div>
    <div className="field"><Label htmlFor="confirm-password">Confirm new password</Label><PasswordInput id="confirm-password" name="confirm" autoComplete="new-password" minLength={12} required/></div>
    <p className="caption-5">At least 12 characters. You stay signed in on this device.</p>
    {message&&<p role="alert" className="error">{message}</p>}
    {done&&<p role="status" className="rounded-lg border border-primary/20 bg-accent px-3 py-2 text-sm text-accent-foreground">Password updated.</p>}
    <div><Button type="submit" disabled={busy}>{busy?"Updating…":"Update password"}</Button></div>
  </form>;
}
