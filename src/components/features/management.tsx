"use client";

import {useState} from "react";

import {Store,Role,Business,Staff} from "@/lib/model";

import {backend} from "@/lib/backend";

import {Button} from "@/components/ui/button";

import {Input} from "@/components/ui/input";

import {Label} from "@/components/ui/label";

import {Badge} from "@/components/ui/badge";

import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";

import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";

import {Choice} from "./fields";
import {Table,TableHeader,TableHead,TableRow,TableBody,TableCell} from "@/components/ui/table";

import {toast} from "sonner";
import {ChangePasswordForm} from "./change-password";

export function Management({page,store,commit}:{page:string;store:Store;commit:(s:Store)=>Promise<void>}){

 const [editing,setEditing]=useState<Business|null>(null),[error,setError]=useState("");

 const save=async(s:Store)=>{try{await commit(s);toast.success("Changes saved");return true;}catch(e){setError(String(e));return false;}};

 return <>{error&&<p role="alert" className="error">{error}</p>}{page==="Businesses"?<><div className="business-grid">{store.businesses.map(b=><Card key={b.id}><CardHeader><span className="business-avatar">{b.name[0]}</span><CardTitle>{b.name}</CardTitle><CardDescription>{b.currency} · {b.timezone}</CardDescription></CardHeader><CardContent className="stack"><Button variant="outline" onClick={()=>setEditing(b)}>Business settings</Button></CardContent></Card>)}</div></>:page==="Team"?<StaffManagement store={store} commit={commit}/>:null} 

 {editing&&<Dialog open onOpenChange={o=>!o&&setEditing(null)}><DialogContent><DialogHeader><DialogTitle>Business settings</DialogTitle><DialogDescription>Currency and timezone apply to this business.</DialogDescription></DialogHeader><form className="stack" onSubmit={async e=>{e.preventDefault();try{new Intl.NumberFormat(undefined,{style:"currency",currency:editing.currency});new Intl.DateTimeFormat(undefined,{timeZone:editing.timezone});if(backend){const {error}=await backend.from("businesses").upsert(editing);if(error)throw error;}if(await save({...store,businesses:[...store.businesses.filter(b=>b.id!==editing.id),editing]}))setEditing(null);}catch(e){setError(e instanceof Error?e.message:"Invalid business settings");}}}><Label htmlFor="business-name">Business name</Label><Input id="business-name" required value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/><Label htmlFor="business-phone">Phone</Label><Input id="business-phone" type="tel" value={editing.phone??""} onChange={e=>setEditing({...editing,phone:e.target.value})}/><Label htmlFor="business-address">Address</Label><Input id="business-address" value={editing.address??""} onChange={e=>setEditing({...editing,address:e.target.value})}/><Choice label="Currency" value={editing.currency} options={["USD","GBP","EUR","NGN","INR","AED"]} onChange={currency=>setEditing({...editing,currency})}/><Choice label="Timezone" value={editing.timezone} options={["UTC","America/New_York","America/Chicago","Europe/London","Africa/Lagos","Asia/Dubai","Asia/Kolkata"]} onChange={timezone=>setEditing({...editing,timezone})}/>{error&&<p role="alert" className="error">{error}</p>}<Button type="submit">Save business</Button></form></DialogContent></Dialog>}

 </>;

}



export function ProfilePage({store,commit,email,role}:{store:Store;commit:(s:Store)=>Promise<void>;email:string;role:Role}){
 const [name,setName]=useState(store.profile),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const roleLabel=role==="platform_admin"?"Platform owner":role==="client_admin"?"Administrator":"Receptionist";
 const initials=store.profile.split(/\s+/).filter(Boolean).map(s=>s[0]).slice(0,2).join("").toUpperCase();
 return <div className="stack max-w-3xl">
  <Card><CardHeader><div className="flex items-center gap-4"><span className="avatar size-14! text-lg">{initials}</span><div><CardTitle className="text-lg">{store.profile}</CardTitle><CardDescription>{email||"Email not available offline"}</CardDescription></div></div></CardHeader>
   <CardContent><dl className="hms-details">
    <div><dt className="muted">Role</dt><dd>{roleLabel}</dd></div>
    <div><dt className="muted">{role==="platform_admin"?"Access":store.businesses.length===1?"Business":"Businesses"}</dt><dd>{role==="platform_admin"?"All businesses":store.businesses.map(b=>b.name).join(", ")||"None assigned"}</dd></div>
   </dl></CardContent></Card>
  <Card><CardHeader><CardTitle>Your details</CardTitle><CardDescription>Your name as your team sees it on records you create.</CardDescription></CardHeader>
   <CardContent><form className="stack max-w-lg" onSubmit={async e=>{e.preventDefault();const next=name.trim();if(next.length<2){setError("Enter your name.");return;}setBusy(true);setError("");try{await commit({...store,profile:next});toast.success("Details saved");}catch(x){setError(x instanceof Error?x.message:"Could not save your details");}finally{setBusy(false)}}}>
    <div className="field"><Label htmlFor="display-name">Display name</Label><Input id="display-name" value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></div>
    <div className="field"><Label htmlFor="account-email">Email</Label><Input id="account-email" value={email} disabled readOnly/><p className="caption-5">Your sign-in email. Ask your administrator to change it.</p></div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div><Button type="submit" disabled={busy||name.trim()===store.profile}>{busy?"Saving…":"Save details"}</Button></div>
   </form></CardContent></Card>
  <Card><CardHeader><CardTitle>Password</CardTitle><CardDescription>Change the password you use to sign in.</CardDescription></CardHeader><CardContent><ChangePasswordForm/></CardContent></Card>
 </div>;
}

export function StaffManagement({store,commit}:{store:Store;commit:(s:Store)=>Promise<void>}){

 const [staffEditing,setStaffEditing]=useState<Staff|null>(null),[invite,setInvite]=useState(false),[staffRole,setRole]=useState("receptionist"),[error,setError]=useState("");

 const save=async(s:Store)=>{try{await commit(s);toast.success("Changes saved on this device");return true;}catch(e){setError(e instanceof Error?e.message:"Could not save staff changes");return false;}};

 const visible=store.staff.filter(s=>s.businesses.some(id=>store.businesses.some(b=>b.id===id)));

 return <><div className="actions"><Button onClick={()=>{setStaffEditing(null);setRole("receptionist");setError("");setInvite(true)}}>Invite staff</Button></div>{error&&<p role="alert" className="error">{error}</p>}<Card><CardContent><Table><TableHeader><TableRow>{["Name","Email","Role","Status",""].map((h,i)=><TableHead key={i}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{visible.map(s=><TableRow key={s.id}><TableCell><strong>{s.name}</strong></TableCell><TableCell>{s.email}</TableCell><TableCell><Badge variant="secondary">{s.role==="client_admin"?"Administrator":"Receptionist"}</Badge></TableCell><TableCell><span className="muted">{s.status==="Draft invitation"?"Awaiting invitation":s.status}</span></TableCell><TableCell className="text-right"><Button variant="ghost" onClick={()=>{setStaffEditing(s);setRole(s.role);setError("");setInvite(true)}}>Edit</Button>{s.status==="Draft invitation"&&<Button variant="ghost" className="text-destructive" onClick={()=>void save({...store,staff:store.staff.filter(x=>x.id!==s.id)})}>Remove</Button>}</TableCell></TableRow>)}</TableBody></Table>{!visible.length&&<div className="empty"><h3>No staff yet</h3><p className="muted">Use Invite staff to add the people who work here.</p></div>}</CardContent></Card>{invite&&<Dialog open onOpenChange={setInvite}><DialogContent><DialogHeader><DialogTitle>{staffEditing?"Edit staff member":"Prepare staff invitation"}</DialogTitle><DialogDescription>Save their details here. Your platform owner sends the sign-in invitation.</DialogDescription></DialogHeader><form className="stack" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const assigned=staffEditing?staffEditing.businesses:store.businesses.map(b=>b.id);if(!assigned.length){setError("Assign at least one business");return;}if(await save({...store,staff:[...store.staff.filter(s=>s.id!==staffEditing?.id),{id:staffEditing?.id??crypto.randomUUID(),name:String(f.get("name")),email:String(f.get("email")),role:staffRole as Role,businesses:assigned,status:staffEditing?.status??"Draft invitation"}]}))setInvite(false);}}><Label htmlFor="staff-name">Full name</Label><Input id="staff-name" name="name" defaultValue={staffEditing?.name??""} required/><Label htmlFor="staff-email">Email</Label><Input id="staff-email" name="email" type="email" defaultValue={staffEditing?.email??""} required/><Choice label="Role" value={staffRole} options={[{value:"client_admin",label:"Administrator"},{value:"receptionist",label:"Receptionist"}]} onChange={setRole}/>{error&&<p role="alert" className="error">{error}</p>}<Button type="submit">{staffEditing?"Save staff member":"Save invitation draft"}</Button></form></DialogContent></Dialog>}</>;

}

