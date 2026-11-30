"use client";
import {useEffect,useState,useId} from "react";
import {backend} from "@/lib/backend";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";
import {Choice} from "./fields";
import {Badge} from "@/components/ui/badge";
import {Table,TableHeader,TableHead,TableRow,TableBody,TableCell} from "@/components/ui/table";
export type Service={id:string;name:string;active:boolean};
export function ServiceEditor({services,save}:{services:Service[];save:(s:Service)=>Promise<void>}){
 const [editing,setEditing]=useState<Service|null>(null),[name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");const fieldId=useId();
 async function persist(service:Service){setBusy(true);setError("");try{if(services.some(s=>s.id!==service.id&&s.name.toLowerCase()===service.name.toLowerCase()))throw Error("A service with that name already exists.");await save(service);setEditing(null);setName("")}catch(e){setError(e instanceof Error?e.message:"Could not save service")}finally{setBusy(false)}}
 return <Card><CardHeader><CardTitle>Services</CardTitle><CardDescription>Set the services staff can select. Deactivating a service keeps previous records intact.</CardDescription></CardHeader><CardContent className="stack">
 <form className="stack" onSubmit={e=>{e.preventDefault();const clean=name.trim();if(!clean){setError("Enter a service name.");return}void persist({id:editing?.id??crypto.randomUUID(),name:clean,active:editing?.active??true})}}><Label htmlFor={fieldId}>Service name</Label><Input id={fieldId} value={name} onChange={e=>setName(e.target.value)} required maxLength={120} disabled={busy}/><div className="actions wrap"><Button type="submit" disabled={busy}>{busy?"Saving…":editing?"Save service":"Add service"}</Button>{editing&&<Button type="button" variant="outline" disabled={busy} onClick={()=>{setEditing(null);setName("")}}>Cancel edit</Button>}</div></form>
 {error&&<p role="alert" className="error">{error}</p>}
 {!services.length&&<p className="muted">Add your first service to make it available when recording services.</p>}
 {services.length>0&&<Table><TableHeader><TableRow><TableHead>Service</TableHead><TableHead>Status</TableHead><TableHead/></TableRow></TableHeader><TableBody>{services.map(s=><TableRow key={s.id}><TableCell><strong>{s.name}</strong></TableCell><TableCell><Badge variant={s.active?"secondary":"outline"}>{s.active?"Active":"Inactive"}</Badge></TableCell><TableCell className="text-right"><Button variant="ghost" size="sm" disabled={busy} onClick={()=>{setEditing(s);setName(s.name)}}>Edit</Button><Button variant="ghost" size="sm" disabled={busy} onClick={()=>void persist({...s,active:!s.active})}>{s.active?"Deactivate":"Activate"}</Button></TableCell></TableRow>)}</TableBody></Table>}
 </CardContent></Card>;
}
// The last service list loaded online is kept on the device so sales can
// still be recorded without a connection. Service names are business settings,
// not customer data.
const servicesKey=(businessId:string)=>`leadsync:services:${businessId}`;
const cachedServices=(businessId:string):Service[]|null=>{try{const raw=localStorage.getItem(servicesKey(businessId));return raw?JSON.parse(raw) as Service[]:null}catch{return null}};
function useServices(businessId:string){
 const [state,setState]=useState<{businessId:string;items:Service[];error:string;loading:boolean}>({businessId:"",items:[],error:"",loading:true});
 useEffect(()=>{let alive=true;async function load(){try{if(!backend)throw Error("Authentication is not connected.");const {data,error}=await backend.from("tenant_services").select("id,name,active").eq("business_id",businessId).order("name");if(error)throw Error(navigator.onLine?"Could not load services. Ensure the tenant-services database setup is applied, then retry.":"Services are not available offline on this device yet. Connect once to load them.");try{localStorage.setItem(servicesKey(businessId),JSON.stringify(data??[]))}catch{/* storage full: the list still works online */}if(alive)setState({businessId,items:data??[],error:"",loading:false})}catch(e){const saved=cachedServices(businessId);if(!alive)return;if(saved)setState({businessId,items:saved,error:"",loading:false});else setState({businessId,items:[],error:e instanceof Error?e.message:"Services unavailable",loading:false})}}void load();return()=>{alive=false}},[businessId]);
 return {state:state.businessId===businessId?state:{businessId,items:[],error:"",loading:true},setState};
}
export function TenantServices({businessId}:{businessId:string}){
 const {state,setState}=useServices(businessId);
 if(state.loading)return <p role="status">Loading services…</p>;
 if(state.error)return <p role="alert" className="error">{state.error}</p>;
 return <ServiceEditor services={state.items} save={async service=>{if(!backend)throw Error("Authentication is not connected.");const {data,error}=await backend.from("tenant_services").upsert({...service,business_id:businessId}).select("id,name,active").single();if(error)throw Error(error.code==='23505'?"A service with that name already exists.":"Could not save service. Check your connection and administrator access.");setState(current=>{if(current.businessId!==businessId)return current;const items=[...current.items.filter(s=>s.id!==data.id),data].sort((a,b)=>a.name.localeCompare(b.name));try{localStorage.setItem(servicesKey(businessId),JSON.stringify(items))}catch{/* storage full: the list still works online */}return {...current,items};})}}/>;
}
export function ServiceChoice({businessId,value,original,onChange}:{businessId:string;value:string;original:string;onChange:(s:string)=>void}){
 const {state}=useServices(businessId);const options=state.items.filter(s=>s.active).map(s=>s.name);
 if(original&&!options.includes(original))options.push(original);
 return <><Choice label="Service" value={value} options={options} onChange={onChange}/>{state.loading&&<p role="status">Loading services…</p>}{state.error&&<p role="alert" className="error">{state.error}</p>}{!state.loading&&!state.error&&!state.items.some(s=>s.active)&&<p className="muted">Ask your administrator to add services under Business settings.</p>}</>;
}
