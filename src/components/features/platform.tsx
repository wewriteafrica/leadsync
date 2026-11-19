"use client";
import {useState} from "react";
import {Plus,Trash} from "@phosphor-icons/react";
import {backend} from "@/lib/backend";
import {Business,Entry,Module,Store,money} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from "@/components/ui/table";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";
import {InviteAdministrator} from "./invite-administrator";
import {toast} from "sonner";

const blank=(module:Module="leadsync"):Business=>({id:crypto.randomUUID(),name:"",currency:"GHS",timezone:"UTC",module});
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
const sum=(list:Entry[],field:"total_amount"|"amount_paid")=>list.reduce((n,e)=>n+e[field],0);

export function Platform({store,entries,commit}:{store:Store;entries:Entry[];commit:(s:Store)=>Promise<void>}){
 const [editing,setEditing]=useState<Business|null>(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [inviting,setInviting]=useState<Business|null>(null);
 const existing=(b:Business)=>store.businesses.some(x=>x.id===b.id);
 const open=(b:Business)=>{setError("");setConfirm(false);setEditing(b)};

 async function save(b:Business){
  const clean={...b,name:b.name.trim()};
  if(!clean.name)throw Error("Enter a business name");
  new Intl.NumberFormat(undefined,{style:"currency",currency:clean.currency});
  new Intl.DateTimeFormat(undefined,{timeZone:clean.timezone});
  if(backend){const {error}=await backend.from("businesses").upsert({id:clean.id,name:clean.name,currency:clean.currency,timezone:clean.timezone,module:clean.module},{onConflict:"id"});if(error)throw error;}
  await commit({...store,businesses:existing(b)?store.businesses.map(x=>x.id===b.id?clean:x):[...store.businesses,clean]});
 }

 async function setModule(b:Business,module:Module){
  setBusy(true);setError("");
  try{
   if(backend){
    const {error}=await backend.from("businesses").update({module}).eq("id",b.id);if(error)throw error;
    if(module==="hms"){const {error:clinic}=await backend.from("hms_workspaces").upsert({business_id:b.id},{onConflict:"business_id"});if(clinic)throw clinic;}
   }
   await commit({...store,businesses:store.businesses.map(x=>x.id===b.id?{...x,module}:x)});
   toast.success(module==="hms"?"Clinic / HMS enabled":"LeadSync enabled");
  }catch(e){setError(errorText(e))}finally{setBusy(false)}
 }

 async function remove(b:Business){
  setBusy(true);setError("");
  try{
   if(backend){const {error}=await backend.from("businesses").delete().eq("id",b.id);if(error)throw error;}
   await commit({...store,businesses:store.businesses.filter(x=>x.id!==b.id),entries:store.entries.filter(e=>e.business_id!==b.id)});
   setEditing(null);toast.success("Business deleted");
  }catch(e){setError(errorText(e))}finally{setBusy(false)}
 }

 const businesses=store.businesses;
 const leads=entries.filter(e=>e.kind==="lead"),sales=entries.filter(e=>e.kind==="sale");
 const per=(b:Business,kind:"lead"|"sale")=>entries.filter(e=>e.business_id===b.id&&e.kind===kind);
 const revenue=[...new Set(businesses.map(b=>b.currency))].map(c=>{const rows=sales.filter(e=>businesses.find(b=>b.id===e.business_id)?.currency===c);return rows.length?money(sum(rows,"amount_paid"),c):"";}).filter(Boolean).join(" · ")||"—";

 return <>
  {error&&<p role="alert" className="error">{error}</p>}
  <div className="actions"><Button onClick={()=>open(blank())}><Plus/>Add business</Button></div>
  <section className="metrics" aria-label="Platform metrics">
   {[["Tenants",String(businesses.length),`${businesses.filter(b=>b.module==="hms").length} on Clinic / HMS`],["Leads",String(leads.length),"Across every tenant"],["Sales",String(sales.length),"Across every tenant"],["Revenue collected",revenue,"Payments received"]].map(([label,value,help])=><Card key={label}><CardContent><p className="muted">{label}</p><p className="metric-value">{value}</p><p className="caption-5">{help}</p></CardContent></Card>)}
  </section>
  <Card>
   <CardHeader><CardTitle>Tenants</CardTitle><CardDescription>Choose the product each business runs and open its settings.</CardDescription></CardHeader>
   <CardContent className="stack">
    {businesses.map(b=><div className="performance" key={b.id}><span className="business-avatar">{b.name[0]??"?"}</span><div><strong>{b.name}</strong><p className="muted">{b.currency} · {b.timezone}</p></div><Badge variant={b.module==="hms"?"secondary":"outline"}>{b.module==="hms"?"Clinic / HMS":"LeadSync"}</Badge><div className="actions"><Button variant="outline" size="sm" disabled={busy} onClick={()=>void setModule(b,b.module==="hms"?"leadsync":"hms")}>{b.module==="hms"?"Use LeadSync":"Use Clinic / HMS"}</Button><Button variant="ghost" size="sm" onClick={()=>open(b)}>Manage</Button></div></div>)}
    {!businesses.length&&<p className="muted">No tenants yet. Add the first business to get started.</p>}
   </CardContent>
  </Card>
  <Card>
   <CardHeader><CardTitle>Tenant report</CardTitle><CardDescription>Activity for the selected date range.</CardDescription></CardHeader>
   <CardContent>
    <Table>
     <TableHeader><TableRow>{["Tenant","Product","Leads","Sales","Sale value","Collected"].map(h=><TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
     <TableBody>{businesses.map(b=>{const rows=per(b,"sale");return <TableRow key={b.id}><TableCell><strong>{b.name}</strong></TableCell><TableCell><Badge variant={b.module==="hms"?"secondary":"outline"}>{b.module==="hms"?"HMS":"LeadSync"}</Badge></TableCell><TableCell>{per(b,"lead").length}</TableCell><TableCell>{rows.length}</TableCell><TableCell>{money(sum(rows,"total_amount"),b.currency)}</TableCell><TableCell>{money(sum(rows,"amount_paid"),b.currency)}</TableCell></TableRow>})}</TableBody>
    </Table>
    {!businesses.length&&<p className="muted">Nothing to report yet.</p>}
   </CardContent>
  </Card>
  {editing&&<Dialog open onOpenChange={o=>!o&&setEditing(null)}><DialogContent><DialogHeader><DialogTitle>{existing(editing)?"Manage business":"New business"}</DialogTitle><DialogDescription>Name, currency, timezone and product apply to this tenant.</DialogDescription></DialogHeader>
   <form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{await save(editing);toast.success("Business saved");setEditing(null);}catch(x){setError(errorText(x))}finally{setBusy(false)}}}>
    <Label htmlFor="tenant-name">Business name</Label>
    <Input id="tenant-name" required value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/>
    <Choice label="Currency" value={editing.currency} options={["GHS","USD","GBP","EUR","NGN","INR","AED"]} onChange={currency=>setEditing({...editing,currency})}/>
    <Choice label="Timezone" value={editing.timezone} options={["UTC","America/New_York","America/Chicago","Europe/London","Africa/Lagos","Africa/Accra","Asia/Dubai","Asia/Kolkata"]} onChange={timezone=>setEditing({...editing,timezone})}/>
    <Choice label="Product" value={editing.module} options={[{value:"leadsync",label:"LeadSync (default)"},{value:"hms",label:"Clinic / HMS"}]} onChange={v=>setEditing({...editing,module:v as Module})}/>
    <p className="caption-5">{editing.module==="hms"?"The tenant opens Clinic / HMS; its clinic workspace is created automatically.":"The tenant opens the default LeadSync workspace."}</p>
    {existing(editing)&&<Button type="button" variant="outline" disabled={busy} onClick={()=>{setInviting(store.businesses.find(b=>b.id===editing.id)!);setEditing(null)}}>Invite administrator</Button>}
    <Button type="submit" disabled={busy}>{busy?"Saving…":"Save business"}</Button>
    {existing(editing)&&<Button type="button" variant="destructive" disabled={busy} onClick={()=>confirm?void remove(editing):setConfirm(true)}><Trash/>{confirm?"Confirm delete":"Delete business"}</Button>}
   </form>
  </DialogContent></Dialog>}
  {inviting&&<InviteAdministrator tenant={inviting} onClose={()=>setInviting(null)}/>}
 </>;
}
