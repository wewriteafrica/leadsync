"use client";
import {useState} from "react";
import {Plus,CaretLeft,CaretRight} from "@phosphor-icons/react";
import {type Appointment,type AppointmentStatus,type Business,type Entry,blankEntry} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Badge} from "@/components/ui/badge";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";
import {Table,TableHeader,TableHead,TableRow,TableBody,TableCell} from "@/components/ui/table";
import {SearchChoice} from "./search-choice";
import {zonedInput,zonedIso} from "@/lib/time";

const STATUS_LABEL:Record<AppointmentStatus,string>={requested:"Requested",confirmed:"Confirmed",served:"Served",cancelled:"Cancelled"};
const STATUS_BADGE:Record<AppointmentStatus,"secondary"|"outline"|"default">={requested:"secondary",confirmed:"outline",served:"outline",cancelled:"outline"};
const errorText=(e:unknown)=>e instanceof Error?e.message:"Could not save the appointment.";
const localInput=zonedInput;
const pad=(n:number)=>String(n).padStart(2,"0");
const phoneKey=(v:string)=>v.replace(/[^0-9]/g,"");
const tzDay=(date:Date,tz?:string)=>{if(!tz)return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;return new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).format(date);};
const WEEK=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

export function Appointments({businesses,appointments,entries,save,userId}:{businesses:Business[];appointments:Appointment[];entries:Entry[];save:(next:Appointment[],lead?:Entry)=>Promise<void>;userId:string}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[clashOk,setClashOk]=useState(false);
 const [businessId,setBusinessId]=useState(businesses[0]?.id??""),[monthOffset,setMonthOffset]=useState(0),[selectedDay,setSelectedDay]=useState<string>("");
 const [bookFor,setBookFor]=useState<"new"|"existing">("new"),[leadId,setLeadId]=useState("");
 const [name,setName]=useState(""),[phone,setPhone]=useState(""),[service,setService]=useState(""),[dateTime,setDateTime]=useState(()=>localInput(undefined,businesses[0]?.timezone)),[status,setStatus]=useState<AppointmentStatus>("confirmed"),[notes,setNotes]=useState("");
 const business=(id:string)=>businesses.find(b=>b.id===id);
 const tz=business(businessId)?.timezone;
 const shortTime=(a:Appointment)=>a.date_time?new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",timeZone:business(a.business_id)?.timezone}).format(new Date(a.date_time)):"";
 const rows=[...appointments].filter(a=>businesses.some(b=>b.id===a.business_id)).sort((x,y)=>x.date_time.localeCompare(y.date_time));
 const todayKey=tzDay(new Date(),tz);
 const dayOf=(iso:string)=>tzDay(new Date(iso),tz);
 const now=new Date(),baseYear=now.getFullYear(),baseMonth=now.getMonth();
 const view=new Date(baseYear,baseMonth+monthOffset,1),viewYear=view.getFullYear(),viewMonth=view.getMonth();
 const daysInMonth=new Date(viewYear,viewMonth+1,0).getDate(),firstWeekday=new Date(viewYear,viewMonth,1).getDay();
 const byDay:Record<string,Appointment[]>={};
 const allByDay:Record<string,Appointment[]>={};
 for(const a of rows){if(a.business_id!==businessId)continue;const k=dayOf(a.date_time);(allByDay[k]??=[]).push(a);if(a.status!=="cancelled")(byDay[k]??=[]).push(a);}
 Object.values(byDay).forEach(list=>list.sort((x,y)=>x.date_time.localeCompare(y.date_time)));
 const cells:(number|string|null)[]=[];for(let i=0;i<firstWeekday;i++)cells.push(null);for(let d=1;d<=daysInMonth;d++)cells.push(d);while(cells.length%7)cells.push(null);
 const cellKey=(d:number)=>tzDay(new Date(viewYear,viewMonth,d,12),tz);
 const cellKeyFor=(offset:number)=>offset===0?"":tzDay(new Date(baseYear,baseMonth+offset,1,12),tz);
 const selDay=selectedDay||todayKey;
 const dayApps=[...(allByDay[selDay]??[])].sort((x,y)=>Number(x.status==="cancelled")-Number(y.status==="cancelled")||x.date_time.localeCompare(y.date_time));const activeCount=(byDay[selDay]??[]).length;
 const pick=phoneKey(phone.trim());
 const people:{value:string;name:string;phone:string;leadId?:string}[]=[];
 for(const e of entries){if(e.business_id!==businessId)continue;if(e.kind==="lead"&&!people.some(p=>p.value==="lead:"+e.id))people.push({value:"lead:"+e.id,name:e.customer_name,phone:e.phone,leadId:e.id});}
 const seen=new Set<string>();
 for(const e of entries){if(e.business_id!==businessId||e.kind!=="sale")continue;const pk=phoneKey(e.phone);if(!seen.has(pk)){seen.add(pk);people.push({value:"person:"+pk,name:e.customer_name,phone:e.phone});}}
 async function saveOne(update:Appointment){setBusy(true);setError("");try{await save(appointments.map(a=>a.id===update.id?update:a));}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 function openBook(){setSelectedDay(selDay);setDateTime(selDay?`${selDay}T09:00`:localInput(undefined,tz));setClashOk(false);setError("");setBookFor("new");setLeadId("");setName("");setPhone("");setService("");setNotes("");setOpen(true);}
 async function create(){if(!businessId||!dateTime){setError("Choose a booking date and time.");return;}
  if(bookFor==="existing"){if(!leadId){setError("Choose the client to book for.");return;}const p=people.find(x=>x.value===leadId);if(!p){setError("Choose a client.");return;}}
  if(bookFor==="new"&&(!name.trim()||!phone.trim())){setError("Enter the customer's name and phone number.");return;}
  if(!service.trim()){setError("Enter the service being booked.");return;}
  const when=zonedIso(dateTime,business(businessId)?.timezone);const clash=rows.find(a=>a.business_id===businessId&&a.status!=="cancelled"&&new Date(a.date_time).getTime()===new Date(when).getTime());
  if(clash&&!clashOk){setClashOk(true);setError(`${clash.customer_name} is already booked at this time. Choose another time, or select Book anyway.`);return;}
  setBusy(true);setError("");try{const apptId=crypto.randomUUID();let apptLead=bookFor==="existing"?people.find(x=>x.value===leadId)?.leadId:undefined;let newLead:Entry|undefined;
   if(bookFor==="new"){const existingLead=entries.find(e=>e.business_id===businessId&&e.kind==="lead"&&phoneKey(e.phone)===pick);const existingCustomer=entries.find(e=>e.business_id===businessId&&e.kind==="sale"&&phoneKey(e.phone)===pick);if(existingCustomer){apptLead=undefined;}else if(existingLead){apptLead=existingLead.id;}else{newLead={...blankEntry(businessId,"lead",tz),customer_name:name.trim(),phone:phone.trim(),source:"Appointment",status:"new",notes,created_by:userId};apptLead=newLead.id;}}
   const customer_name=bookFor==="existing"?(people.find(x=>x.value===leadId)?.name??name):name.trim();
   const phoneStr=bookFor==="existing"?(people.find(x=>x.value===leadId)?.phone??phone):phone.trim();
   await save([...appointments,{id:apptId,business_id:businessId,customer_name,phone:phoneStr,service:service.trim(),date_time:when,status,notes,lead_id:apptLead,created_by:userId,sync:"device"} as Appointment],newLead);
   setError("");setClashOk(false);setOpen(false);setName("");setPhone("");setService("");setNotes("");setLeadId("");}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 return <div className="stack">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div className="actions wrap">{businesses.length>1&&<Choice label="Business" value={businessId} options={businesses.map(b=>({value:b.id,label:b.name}))} onChange={id=>{setBusinessId(id);setSelectedDay("")}}/>}</div>
   <div className="actions wrap"><Button variant="outline" onClick={()=>{setMonthOffset(m=>m-1);setSelectedDay(cellKeyFor(monthOffset-1))}} aria-label="Previous month"><CaretLeft size={16}/></Button><Button variant="ghost" onClick={()=>{setMonthOffset(0);setSelectedDay("")}}>Today</Button><Button variant="outline" onClick={()=>{setMonthOffset(m=>m+1);setSelectedDay(cellKeyFor(monthOffset+1))}} aria-label="Next month"><CaretRight size={16}/></Button><Button onClick={openBook}><Plus/>Book appointment</Button></div>
  </div>
  {error&&!open&&<p role="alert" className="error">{error}</p>}
  <Card>
   <CardHeader><CardTitle>{view.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</CardTitle><CardDescription>Appointments for {business(businessId)?.name}. Pick a day to see its bookings.</CardDescription></CardHeader>
   <CardContent><div className="calendar-grid">
    {WEEK.map(w=><div key={w} className="calendar-weekday">{w}</div>)}
    {cells.map((c,i)=>{if(c===null)return <div key={`e${i}`} className="calendar-day empty"/>;const d=c as number;const k=cellKey(d);const list=byDay[k]??[];const selected=selDay===k,today=todayKey===k;return <button key={k} type="button" className={`calendar-day ${selected?"selected":""} ${today?"today":""}`} onClick={()=>setSelectedDay(k)}><span className="calendar-date">{d}</span>{list.slice(0,3).map(a=><span key={a.id} className={`calendar-chip ${a.status}`}>{shortTime(a)} {a.customer_name.split(" ")[0]}</span>)}{list.length>3&&<span className="calendar-more">+{list.length-3} more</span>}</button>;})}
   </div></CardContent>
  </Card>
  <section className="stack">
   <div className="between"><h3 className="font-semibold">{new Intl.DateTimeFormat(undefined,{weekday:"long",month:"short",day:"numeric",timeZone:tz}).format(new Date(selDay+"T12:00:00"))}</h3>{activeCount>0&&<Badge variant="outline">{activeCount} appointment{activeCount===1?"":"s"}</Badge>}</div>
   {dayApps.length>0&&<Card><CardContent><Table><TableHeader><TableRow>{["Time","Customer","Service","Notes","Status",""].map((h,i)=><TableHead key={i}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{dayApps.map(a=><TableRow key={a.id} className={a.status==="cancelled"?"opacity-60":undefined}><TableCell><strong>{shortTime(a)}</strong></TableCell><TableCell><strong>{a.customer_name}</strong><p className="muted">{a.phone}</p></TableCell><TableCell>{a.service}</TableCell><TableCell className="max-w-56 whitespace-normal"><span className="muted">{a.notes||"—"}</span></TableCell><TableCell><Badge variant={STATUS_BADGE[a.status]}>{STATUS_LABEL[a.status]}</Badge></TableCell><TableCell className="text-right"><div className="actions">{a.status==="requested"&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>saveOne({...a,status:"confirmed"})}>Confirm</Button>}{a.status==="confirmed"&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>saveOne({...a,status:"served"})}>Mark served</Button>}{(a.status==="requested"||a.status==="confirmed")&&<Button variant="ghost" size="sm" className="text-destructive" disabled={busy} onClick={()=>saveOne({...a,status:"cancelled"})}>Cancel booking</Button>}</div></TableCell></TableRow>)}</TableBody></Table></CardContent></Card>}
   {!dayApps.length&&<p className="muted">No appointments on this day. Use Book appointment to add one.</p>}
  </section>
  {open&&<Dialog open onOpenChange={o=>{if(!o&&!busy){setOpen(false);setError("");setClashOk(false)}}}><DialogContent><DialogHeader><DialogTitle>Book an appointment</DialogTitle><DialogDescription>Book a service slot at a date and time.</DialogDescription></DialogHeader>
  <form className="stack" onSubmit={e=>{e.preventDefault();void create();}}>
   {businesses.length>1&&<Choice label="Business" value={businessId} options={businesses.map(b=>({value:b.id,label:b.name}))} onChange={setBusinessId}/>}
   <Choice label="Who is this for?" value={bookFor} options={[{value:"new",label:"New person — not a customer yet"},{value:"existing",label:"Existing client"}]} onChange={v=>{setBookFor(v as "new"|"existing");setError("");}}/>
   {bookFor==="new"?<><Label htmlFor="appt-name">Customer name</Label><Input id="appt-name" required value={name} onChange={e=>setName(e.target.value)}/><Label htmlFor="appt-phone">Phone number</Label><Input id="appt-phone" type="tel" required value={phone} onChange={e=>setPhone(e.target.value)}/></>:<SearchChoice label="Client" value={leadId} options={people.map(p=>({value:p.value,label:`${p.name} · ${p.phone}`}))} onChange={setLeadId} placeholder="Search by name or phone…"/>}
   <Label htmlFor="appt-service">Service</Label><Input id="appt-service" required value={service} onChange={e=>setService(e.target.value)}/><Label htmlFor="appt-datetime">Date and time <span className="font-normal text-muted-foreground">({business(businessId)?.timezone??"local time"})</span></Label><Input id="appt-datetime" type="datetime-local" value={dateTime} onChange={e=>{setDateTime(e.target.value);setClashOk(false);setError("")}}/><Choice label="Status" value={status} options={[{value:"requested",label:"Requested"},{value:"confirmed",label:"Confirmed"},{value:"served",label:"Served"}]} onChange={v=>setStatus(v as AppointmentStatus)}/><Label htmlFor="appt-notes">Notes</Label><Input id="appt-notes" value={notes} onChange={e=>setNotes(e.target.value)}/>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="actions"><Button type="button" variant="outline" disabled={busy} onClick={()=>{setOpen(false);setError("");setClashOk(false)}}>Cancel</Button><Button type="submit" disabled={busy}>{busy?"Saving…":clashOk?"Book anyway":"Book appointment"}</Button></div>
  </form></DialogContent></Dialog>}
 </div>;
}