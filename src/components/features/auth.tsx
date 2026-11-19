"use client";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {SignIn2,type SignInValues} from "@/components/ui/clean-minimal-sign-in";

export function Auth({onSignedIn}:{onSignedIn:()=>void}){
 const [recover,setRecover]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 async function submit({email,password}:SignInValues){
  setError("");setNotice("");
  if(!backend){setError("Authentication is not connected.");return;}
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
  onForgotPassword={()=>{if(busy)return;setRecover(true);setError("");setNotice("");}}
  onBackToSignIn={()=>{if(busy)return;setRecover(false);setError("");setNotice("");}}
  footer={<>
   {notice&&<p role="status" className="mt-4 text-center text-sm text-gray-600">{notice}</p>}
  </>}
 />;
}
