"use client";
import Link from "next/link";
import {useState} from "react";
import {Lock} from "lucide-react";
import {backend} from "@/lib/backend";
import {PasswordInput} from "@/components/ui/password-input";

export default function Reset(){
 const [message,setMessage]=useState(""),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 return <div className="min-h-screen w-full flex items-center justify-center bg-white p-6">
  <div className="w-full max-w-sm bg-gradient-to-b from-sky-50/50 to-white rounded-3xl shadow-xl p-8 flex flex-col items-center border border-blue-100 text-black">
   <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-white mb-6 shadow-lg">
    <Lock className="w-7 h-7 text-black" aria-hidden="true"/>
   </div>
   <h1 className="text-2xl font-semibold mb-2 text-center">Set a new password</h1>
   <p className="text-gray-500 text-sm mb-6 text-center">Choose at least 12 characters. You can sign in with it straight away.</p>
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
    {message&&<p role="alert" className="text-sm text-red-500">{message}</p>}
    {done
     ? <p role="status" className="text-sm text-gray-700">Password updated. You can sign in with your new password.</p>
     : <button type="submit" disabled={busy} className="w-full bg-gradient-to-b from-gray-700 to-gray-900 text-white font-medium py-2 rounded-xl shadow hover:brightness-105 cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed">{busy?"Updating…":"Update password"}</button>}
   </form>
   <Link href="/" className="mt-5 text-xs font-medium hover:underline">Return to sign in</Link>
   {done&&<Link href="/" className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-lg border border-gray-200 bg-white text-sm font-medium hover:bg-gray-50">Go to sign in</Link>}
  </div>
 </div>;
}
