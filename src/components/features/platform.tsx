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
import {SearchInput} from "@/components/ui/search-input";
import {toast} from "sonner";

const blank=(module:Module="leadsync"):Business=>({id:crypto.randomUUID(),name:"",currency:"GHS",timezone:"UTC",module,phone:"",address:""});
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
const sum=(list:Entry[],field:"total_amount"|"amount_paid")=>list.reduce((n,e)=>n+e[field],0);

export function Platform({store,entries,commit}:{store:Store;entries:Entry[];commit:(s:Store)=>Promise<void>}){
 const [editing,setEditing]=useState<Business|null>(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [inviting,setInviting]=useState<Business|null>(null),[query,setQuery]=useState("");
 const existing=(b:Business)=>store.businesses.some(x=>x.id===b.id);
 const open=(b:Business)=>{setError("");setConfirm(false);setEditing(b)};

 async function save(b:Business){
  const clean={...b,name:b.name.trim()};
  if(!clean.name)throw Error("Enter a business name");
  new Intl.NumberFormat(undefined,{style:"currency",currency:clean.currency});
  new Intl.DateTimeFormat(undefined,{timeZone:clean.timezone});
  if(backend){const {error}=await backend.from("businesses").upsert({id:clean.id,name:clean.name,currency:clean.currency,timezone:clean.timezone,module:clean.module,phone:clean.phone??"",address:clean.address??""},{onConflict:"id"});if(error)throw error;}
  await commit({...store,businesses:existing(b)?store.businesses.map(x=>x.id===b.id?clean:x):[...store.businesses,clean]});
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
 const shown=businesses.filter(b=>b.name.toLowerCase().includes(query.trim().toLowerCase()));
 const leads=entries.filter(e=>e.kind==="lead"),sales=entries.filter(e=>e.kind==="sale");
 const per=(b:Business,kind:"lead"|"sale")=>entries.filter(e=>e.business_id===b.id&&e.kind===kind);
 const revenue=[...new Set(businesses.map(b=>b.currency))].map(c=>{const rows=sales.filter(e=>businesses.find(b=>b.id===e.business_id)?.currency===c);return rows.length?money(sum(rows,"amount_paid"),c):"";}).filter(Boolean).join(" · ")||"—";

 return <>
  {error&&<p role="alert" className="error">{error}</p>}
  <section className="metrics" aria-label="Business metrics">
   {[["Tenants",String(businesses.length),`${businesses.filter(b=>b.module==="hms").length} on Clinic / HMS`],["Leads",String(leads.length),"Across every tenant"],["Sales",String(sales.length),"Across every tenant"],["Revenue collected",revenue,"Payments received"]].map(([label,value,help])=><Card key={label}><CardContent><p className="muted">{label}</p><p className="metric-value">{value}</p><p className="caption-5">{help}</p></CardContent></Card>)}
  </section>
  <Card>
   <CardHeader><CardTitle>Businesses</CardTitle><CardDescription>Every tenant, the product it runs and its activity for the selected dates.</CardDescription>
    <div className="table-controls"><SearchInput className="table-search" aria-label="Search businesses" placeholder="Search businesses…" value={query} onChange={e=>setQuery(e.target.value)}/><Button className="ml-auto" onClick={()=>open(blank())}><Plus/>Add business</Button></div>
   </CardHeader>
   <CardContent>
    <Table>
     <TableHeader><TableRow>{["Business","Product","Leads","Sales","Sale value","Collected",""].map((h,i)=><TableHead key={i} className={i>=2&&i<=5?"text-right":undefined}>{h}</TableHead>)}</TableRow></TableHeader>
     <TableBody>{shown.map(b=>{const rows=per(b,"sale");return <TableRow key={b.id}><TableCell><div className="flex items-center gap-3"><span className="business-avatar size-8! rounded-lg! text-xs">{b.name[0]?.toUpperCase()??"?"}</span><div><strong>{b.name}</strong><p className="muted">{b.currency} · {b.timezone}</p></div></div></TableCell><TableCell><Badge variant={b.module==="hms"?"secondary":"outline"}>{b.module==="hms"?"Clinic / HMS":b.module==="automotive"?"Automotive":"LeadSync"}</Badge></TableCell><TableCell className="text-right">{per(b,"lead").length}</TableCell><TableCell className="text-right">{rows.length}</TableCell><TableCell className="text-right">{money(sum(rows,"total_amount"),b.currency)}</TableCell><TableCell className="text-right">{money(sum(rows,"amount_paid"),b.currency)}</TableCell><TableCell className="text-right"><Button variant="ghost" size="sm" onClick={()=>open(b)}>Manage</Button></TableCell></TableRow>})}</TableBody>
    </Table>
    {!shown.length&&<div className="empty"><h3>{businesses.length?"No matches":"No businesses yet"}</h3><p className="muted">{businesses.length?"Try another name.":"Add the first business to get started."}</p></div>}
   </CardContent>
  </Card>
  {editing&&<Dialog open onOpenChange={o=>!o&&setEditing(null)}><DialogContent><DialogHeader><DialogTitle>{existing(editing)?"Manage business":"New business"}</DialogTitle><DialogDescription>Name, currency, timezone and product apply to this tenant.</DialogDescription></DialogHeader>
   <form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{await save(editing);toast.success("Business saved");setEditing(null);}catch(x){setError(errorText(x))}finally{setBusy(false)}}}>
    <Label htmlFor="tenant-name">Business name</Label>
    <Input id="tenant-name" required value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/>
    <Label htmlFor="tenant-phone">Phone</Label>
    <Input id="tenant-phone" type="tel" value={editing.phone??""} onChange={e=>setEditing({...editing,phone:e.target.value})}/>
    <Label htmlFor="tenant-address">Address</Label>
    <Input id="tenant-address" value={editing.address??""} onChange={e=>setEditing({...editing,address:e.target.value})}/>
    <Choice label="Currency" value={editing.currency} options={["GHS","USD","GBP","EUR","NGN","INR","AED"]} onChange={currency=>setEditing({...editing,currency})}/>
    <Choice label="Timezone" value={editing.timezone} options={["UTC","America/New_York","America/Chicago","Europe/London","Africa/Lagos","Africa/Accra","Asia/Dubai","Asia/Kolkata"]} onChange={timezone=>setEditing({...editing,timezone})}/>
    <Choice label="Product" value={editing.module} options={[{value:"leadsync",label:"LeadSync (default)"},{value:"hms",label:"Clinic / HMS"},{value:"automotive",label:"Automotive"}]} onChange={v=>setEditing({...editing,module:v as Module})}/>
    <p className="caption-5">{editing.module==="hms"?"The tenant opens Clinic / HMS; its clinic workspace is created automatically.":editing.module==="automotive"?"The tenant can track leads, customers, cars and arrival / departure times.":"The tenant opens the default LeadSync workspace."}</p>
    {existing(editing)&&<Button type="button" variant="outline" disabled={busy} onClick={()=>{setInviting(store.businesses.find(b=>b.id===editing.id)!);setEditing(null)}}>Invite administrator</Button>}
    {error&&<p role="alert" className="error">{error}</p>}
    <Button type="submit" disabled={busy}>{busy?"Saving…":"Save business"}</Button>
    {existing(editing)&&<Button type="button" variant="destructive" disabled={busy} onClick={()=>confirm?void remove(editing):setConfirm(true)}><Trash/>{confirm?"Confirm delete":"Delete business"}</Button>}
   </form>
  </DialogContent></Dialog>}
  {inviting&&<InviteAdministrator tenant={inviting} onClose={()=>setInviting(null)}/>}
 </>;
}
