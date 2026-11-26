"use client";

import {useState} from "react";
import {Business,Store} from "@/lib/model";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {Choice} from "./fields";
import {TenantServices} from "./services";
import {StaffManagement} from "./management";
import {toast} from "sonner";

export function BusinessSettings({business,store,commit}:{business:Business;store:Store;commit:(s:Store)=>Promise<void>}){
 const [draft,setDraft]=useState(business),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const saveGeneral=async(e:React.FormEvent)=>{e.preventDefault();setSaving(true);setError("");try{new Intl.NumberFormat(undefined,{style:"currency",currency:draft.currency});new Intl.DateTimeFormat(undefined,{timeZone:draft.timezone});if(backend){const {error}=await backend.from("businesses").upsert(draft);if(error)throw error;}await commit({...store,businesses:store.businesses.map(item=>item.id===draft.id?draft:item)});toast.success("Business settings saved");}catch(e){setError(e instanceof Error?e.message:"Could not save business settings");}finally{setSaving(false)}};
 const operations=draft.module==="hms"?"Clinic operations, including folder fees and insurance directories, are managed in Clinic / HMS.":draft.module==="automotive"?"Customer, car and visit records are managed in the Automotive workspace.":"Lead capture and sales recording are enabled for this business.";
 return <Tabs defaultValue="general" className="gap-6"><TabsList className="w-full justify-start overflow-x-auto" aria-label="Business settings sections"><TabsTrigger value="general">General</TabsTrigger><TabsTrigger value="services">Services</TabsTrigger><TabsTrigger value="staff">Staff</TabsTrigger><TabsTrigger value="operations">Operations</TabsTrigger><TabsTrigger value="integrations">Integrations</TabsTrigger></TabsList>
  <TabsContent value="general"><Card><CardHeader><CardTitle>General</CardTitle><CardDescription>Business identity and the defaults used when creating records.</CardDescription></CardHeader><CardContent><form className="stack max-w-lg" onSubmit={saveGeneral}><Label htmlFor={`business-name-${draft.id}`}>Business name</Label><Input id={`business-name-${draft.id}`} required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/><Choice label="Currency" value={draft.currency} options={["GHS","USD","GBP","EUR","NGN","INR","AED"]} onChange={currency=>setDraft({...draft,currency})}/><Choice label="Timezone" value={draft.timezone} options={["Africa/Accra","UTC","America/New_York","America/Chicago","Europe/London","Africa/Lagos","Asia/Dubai","Asia/Kolkata"]} onChange={timezone=>setDraft({...draft,timezone})}/>{error&&<p role="alert" className="error">{error}</p>}<Button type="submit" disabled={saving}>{saving?"Saving…":"Save general settings"}</Button></form></CardContent></Card></TabsContent>
  <TabsContent value="services"><TenantServices businessId={business.id}/></TabsContent>
  <TabsContent value="staff"><section className="stack"><Card><CardHeader><CardTitle>Staff access</CardTitle><CardDescription>Invite people and set their role for {business.name}.</CardDescription></CardHeader></Card><StaffManagement store={{...store,businesses:[business]}} commit={async next=>commit({...store,staff:next.staff})}/></section></TabsContent>
  <TabsContent value="operations"><Card><CardHeader><CardTitle>Operations</CardTitle><CardDescription>{operations}</CardDescription></CardHeader><CardContent><p className="muted">Workspace type: {draft.module==="hms"?"Clinic / HMS":draft.module==="automotive"?"Automotive":"LeadSync"}</p></CardContent></Card></TabsContent>
  <TabsContent value="integrations"><Card><CardHeader><CardTitle>Integrations</CardTitle><CardDescription>Connect external services when they are configured for this business.</CardDescription></CardHeader><CardContent className="stack"><div><strong>Google Sheets</strong><p className="muted">Not connected. A secure server integration is required before records can be sent to Sheets.</p></div><div><strong>WhatsApp</strong><p className="muted">Not connected. Patient or customer messaging requires an approved messaging connection.</p></div></CardContent></Card></TabsContent>
 </Tabs>;
}
