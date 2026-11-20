"use client";
import {useState} from "react";
import {backend} from "@/lib/backend";
import type {Business} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";

export function InviteAdministrator({tenant,onClose}:{tenant:Business;onClose:()=>void}){
 const [name,setName]=useState(""),[email,setEmail]=useState(""),[existing,setExisting]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
 return <Dialog open onOpenChange={open=>!open&&!busy&&onClose()}><DialogContent><DialogHeader><DialogTitle>Invite administrator</DialogTitle><DialogDescription>Give access to {tenant.name} as {tenant.module==="hms"?"a clinic administrator":"a business administrator"}.</DialogDescription></DialogHeader>
 {success?<div className="stack"><p role="status">{success}</p><Button onClick={onClose}>Done</Button></div>:<form className="stack" onSubmit={async event=>{
  event.preventDefault();if(busy)return;setBusy(true);setError("");
  try{
   if(!backend)throw Error("Authentication is not configured.");
   const {data,error:sessionError}=await backend.auth.getSession();if(sessionError)throw sessionError;
   if(!data.session)throw Error("Sign in as a Platform Admin to continue.");
   const response=await fetch("/api/platform/invitations",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({tenantId:tenant.id,name,email:email.trim(),grantExisting:existing})});
   const result=await response.json();if(!response.ok)throw Error(result.error||"The invitation could not be confirmed.");
   setSuccess(result.message);
  }catch(cause){setError(cause instanceof Error?cause.message:"The request could not be confirmed. Check the account before retrying.")}finally{setBusy(false)}
 }}>
  <Label htmlFor="admin-name">Full name</Label><Input id="admin-name" required minLength={2} maxLength={120} autoComplete="name" value={name} disabled={busy} onChange={e=>setName(e.target.value)}/>
  <Label htmlFor="admin-email">Email address</Label><Input id="admin-email" type="email" required autoComplete="email" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/>
  <label className="flex items-start gap-2"><input type="checkbox" checked={existing} disabled={busy} onChange={e=>setExisting(e.target.checked)}/><span>Grant access to an existing account</span></label>
  <p className="muted">{existing?"This grants administrator access using their current login. It does not send email or change their password.":"They will receive an email link to choose their own password."}</p>
  {error&&<p role="alert" className="error">{error}</p>}
  <Button type="submit" disabled={busy}>{busy?"Processing…":existing?"Grant administrator access":"Send invitation"}</Button>
 </form>}
 </DialogContent></Dialog>;
}
