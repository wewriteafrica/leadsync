"use client";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {Label} from "@/components/ui/label";
import {PasswordInput} from "@/components/ui/password-input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";

export function ChangePasswordDialog({onClose}:{onClose:()=>void}){
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  return <Dialog open onOpenChange={open=>!open&&onClose()}><DialogContent>
    <DialogHeader><DialogTitle>Change password</DialogTitle><DialogDescription>{backend?"Use at least 12 characters. You stay signed in on this device.":"Demo accounts do not have a password to change."}</DialogDescription></DialogHeader>
    {!backend
      ? <><p className="muted">Demo accounts do not have a password. Sign in with a real account to change one.</p><div className="actions"><Button variant="outline" onClick={onClose}>Close</Button></div></>
      : done
        ? <><p role="status">Password updated.</p><div className="actions"><Button onClick={onClose}>Done</Button></div></>
        : <form className="stack" onSubmit={async e=>{
            e.preventDefault();
            const form=new FormData(e.currentTarget),next=String(form.get("password")??""),confirm=String(form.get("confirm")??"");
            if(next.length<12){setMessage("Use at least 12 characters.");return;}
            if(next!==confirm){setMessage("The two passwords do not match.");return;}
            setBusy(true);
            const client=backend;
            if(!client){setBusy(false);setMessage("Authentication is not connected.");return;}
            const {error}=await client.auth.updateUser({password:next});
            setBusy(false);
            if(error)setMessage(error.message);else setDone(true);
          }}>
            <div className="field"><Label htmlFor="new-password">New password</Label><PasswordInput id="new-password" name="password" autoComplete="new-password" minLength={12} required/></div>
            <div className="field"><Label htmlFor="confirm-password">Confirm new password</Label><PasswordInput id="confirm-password" name="confirm" autoComplete="new-password" minLength={12} required/></div>
            {message&&<p role="alert" className="error">{message}</p>}
            <div className="actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy?"Updatingâ€¦":"Update password"}</Button></div>
          </form>}
  </DialogContent></Dialog>;
}
