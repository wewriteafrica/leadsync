"use client";
import {useState} from "react";
import {toast} from "sonner";
import {Plus,CalendarCheck} from "@phosphor-icons/react";
import {type Appointment,type AppointmentStatus,type Business} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Badge} from "@/components/ui/badge";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";

const STATUS_LABEL:Record<AppointmentStatus,string>={requested:"Requested",confirmed:"Confirmed",served:"Served",cancelled:"Cancelled"};
const STATUS_BADGE:Record<AppointmentStatus,"secondary"|"outline"|"default">={requested:"secondary",confirmed:"outline",served:"outline",cancelled:"outline"};
const errorText=(e:unknown)=>e instanceof Error?e.message:"Could not save the appointment.";
const localInput=(iso?:string)=>{const d=iso?new Date(iso):new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};

export function Appointments({businesses,appointments,save,userId}:{businesses:Business[];appointments:Appointment[];save:(next:Appointment[])=>Promise<void>;userId:string}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [businessId,setBusinessId]=useState(businesses[0]?.id??""),[name,setName]=useState(""),[phone,setPhone]=useState(""),[service,setService]=useState(""),[dateTime,setDateTime]=useState(localInput()),[status,setStatus]=useState<AppointmentStatus>("confirmed"),[notes,setNotes]=useState("");
 const business=(id:string)=>businesses.find(b=>b.id===id);
 const stamp=(a:Appointment)=>a.date_time?new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short",timeZone:business(a.business_id)?.timezone}).format(new Date(a.date_time)):"";
 const rows=[...appointments].filter(a=>businesses.some(b=>b.id===a.business_id)).sort((x,y)=>x.date_time.localeCompare(y.date_time));
 const upcoming=rows.filter(a=>a.status!=="cancelled");
 async function saveOne(update:Appointment){setBusy(true);setError("");try{await save(appointments.map(a=>a.id===update.id?update:a));}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 async function create(){if(!businessId||!name.trim()||!service.trim()){setError("Enter the customer name, a service and the customer's phone.");return;}if(!dateTime){setError("Choose a booking date and time.");return;}
  const conflict=rows.some(a=>a.business_id===businessId&&a.status!=="cancelled"&&a.date_time===new Date(dateTime).toISOString());
  setBusy(true);setError("");try{const id=crypto.randomUUID();await save([...appointments,{id,business_id:businessId,customer_name:name.trim(),phone:phone.trim().length?phone.trim():"—",service:service.trim(),date_time:new Date(dateTime).toISOString(),status,notes,created_by:userId,sync:"device"} as Appointment]);if(conflict)setError("That slot was already booked for another appointment.");else setError("");setOpen(false);setName("");setPhone("");setService("");setNotes("");}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 return <div className="stack">
  <div className="actions wrap"><Button disabled={!businesses.length} onClick={()=>setOpen(true)}><Plus/>Book appointment</Button></div>
  {error&&<p role="alert" className="error">{error}</p>}
  {businesses.length>1&&<><div className="actions wrap">{businesses.map(b=><Button key={b.id} variant={businessId===b.id?"secondary":"outline"} disabled={busy} onClick={()=>{setBusinessId(b.id)}}>{b.name}</Button>)}</div></>}
  <div className="business-grid">{upcoming.map(a=>{const b=business(a.business_id);return <Card key={a.id}><CardHeader><div className="between"><CardTitle>{a.customer_name}</CardTitle><Badge variant={STATUS_BADGE[a.status]}>{STATUS_LABEL[a.status]}</Badge></div><CardDescription>{a.phone}</CardDescription></CardHeader><CardContent className="stack"><strong>{a.service}</strong><p>{stamp(a)} · {b?.name}</p>{a.notes&&<p className="muted">{a.notes}</p>}<div className="actions wrap">{a.status==="requested"&&<Button variant="outline" disabled={busy} onClick={()=>saveOne({...a,status:"confirmed"})}>Confirm</Button>}{a.status==="confirmed"&&<Button variant="outline" disabled={busy} onClick={()=>saveOne({...a,status:"served"})}>Mark served</Button>}{a.status!=="cancelled"&&<Button variant="outline" disabled={busy} onClick={()=>saveOne({...a,status:"cancelled"})}>Cancel booking</Button>}</div></CardContent></Card>})}</div>
  {!upcoming.length&&<p className="muted">No upcoming appointments. Book the first one.</p>}
  {open&&<Dialog open onOpenChange={o=>!o&&!busy&&setOpen(false)}><DialogContent><DialogHeader><DialogTitle>Book an appointment</DialogTitle><DialogDescription>{businesses.length>1?"Choose the business, service, date and time.":"Book a service slot at a date and time."}</DialogDescription></DialogHeader>
  <form className="stack" onSubmit={e=>{e.preventDefault();void create();}}>
   {businesses.length>1&&<><Label>Business</Label><Choice label="Business" value={businessId} options={businesses.map(b=>({value:b.id,label:b.name}))} onChange={setBusinessId}/></>}
   <Label htmlFor="appt-name">Customer name</Label><Input id="appt-name" required value={name} onChange={e=>setName(e.target.value)}/><Label htmlFor="appt-phone">Phone number</Label><Input id="appt-phone" type="tel" value={phone} onChange={e=>setPhone(e.target.value)}/><Label htmlFor="appt-service">Service</Label><Input id="appt-service" required value={service} onChange={e=>setService(e.target.value)}/><Label htmlFor="appt-datetime">Date and time</Label><Input id="appt-datetime" type="datetime-local" value={dateTime} onChange={e=>setDateTime(e.target.value)}/><Label htmlFor="appt-status">Status</Label><Choice label="Status" value={status} options={[{value:"requested",label:"Requested"},{value:"confirmed",label:"Confirmed"},{value:"served",label:"Served"}]} onChange={v=>setStatus(v as AppointmentStatus)}/><Label htmlFor="appt-notes">Notes</Label><Input id="appt-notes" value={notes} onChange={e=>setNotes(e.target.value)}/>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="actions"><Button type="button" variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy?"Saving…":"Book appointment"}</Button></div>
  </form></DialogContent></Dialog>}
 </div>;
}