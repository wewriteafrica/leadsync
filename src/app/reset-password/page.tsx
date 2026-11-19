"use client";
import Link from "next/link";
import {useState} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {PasswordInput} from "@/components/ui/password-input";
export default function Reset(){const [message,set]=useState("");return <main className="auth"><form className="stack" onSubmit={async e=>{e.preventDefault();if(!backend){set("Authentication is not connected.");return;}const {error}=await backend.auth.updateUser({password:String(new FormData(e.currentTarget).get("password"))});set(error?error.message:"Password updated. You can return to the workspace.");}}><h1>Set a new password</h1><label htmlFor="new-password">New password</label><PasswordInput id="new-password" type="password" name="password" minLength={12} required autoComplete="new-password"/><Button type="submit">Update password</Button><p role="status">{message}</p><Link href="/">Return to LeadSync</Link></form></main>}
