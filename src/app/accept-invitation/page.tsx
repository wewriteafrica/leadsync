"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {backend} from "@/lib/backend";
import {PasswordInput} from "@/components/ui/password-input";
import {Button} from "@/components/ui/button";
import {Label} from "@/components/ui/label";

export default function AcceptInvitation(){
 const [email,setEmail]=useState(""),[accountId,setAccountId]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let active=true;async function load(){
  try{if(!backend)throw Error("Authentication is not configured.");const {data,error}=await backend.auth.getSession();if(error)throw error;if(!data.session)throw Error("This invitation is missing or expired. Ask your administrator for help.");if(active){setEmail(data.session.user.email??"");setAccountId(data.session.user.id);}}
  catch(cause){if(active)setError(cause instanceof Error?cause.message:"Unable to verify the invitation.")}
  finally{if(active)setLoading(false)}
 }void load();return()=>{active=false}},[]);
 return <main className="min-h-screen flex items-center justify-center p-6"><section className="stack w-full max-w-sm rounded-xl border bg-card p-6">
  <h1 className="text-2xl font-semibold">Set up your account</h1>
  {loading?<p role="status">Checking your invitation…</p>:done?<p role="status">Your password is set. Continue to your assigned workspace.</p>:email?<form className="stack" onSubmit={async event=>{
   event.preventDefault();if(busy||!backend)return;setError("");const form=new FormData(event.currentTarget),password=String(form.get("password"));
   if(password.length<12){setError("Use at least 12 characters.");return}if(password!==form.get("confirm")){setError("Passwords do not match.");return}
   setBusy(true);try{
    const {data:{user},error:authError}=await backend.auth.getUser();
    if(authError){
     const {data:{session},error:sessionError}=await backend.auth.getSession();
     if(sessionError)throw sessionError;
     if(!session||session.user.id!==accountId){setEmail("");setAccountId("");throw Error("The invitation session changed. Sign in with the invited account and reopen the invitation.");}
     throw authError;
    }
    if(!user||user.id!==accountId){setEmail("");setAccountId("");throw Error("The invitation session changed. Sign in with the invited account and reopen the invitation.");}
    const {error}=await backend.auth.updateUser({password});if(error)throw error;setDone(true)
   }catch(cause){setError(cause instanceof Error?cause.message:"The password update could not be confirmed. Try signing in before retrying.")}finally{setBusy(false)}
  }}><p className="muted">Choose a password for {email}. Use at least 12 characters.</p>
   <Label htmlFor="invite-password">Password</Label><PasswordInput id="invite-password" name="password" type="password" required minLength={12} autoComplete="new-password" disabled={busy}/>
   <Label htmlFor="invite-confirm">Confirm password</Label><PasswordInput id="invite-confirm" name="confirm" type="password" required minLength={12} autoComplete="new-password" disabled={busy}/>
   <Button type="submit" disabled={busy}>{busy?"Saving…":"Set password"}</Button>
  </form>:null}
  {error&&<p role="alert" className="error">{error}</p>}
  <Link href="/" className="underline">{done?"Continue to workspace":"Return to sign in"}</Link>
 </section></main>;
}
