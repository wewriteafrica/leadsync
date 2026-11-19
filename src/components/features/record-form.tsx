"use client";
import {useState} from "react";
import {Entry,Business,entrySchema} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";
export function RecordForm({initial,businesses,onClose,onSave,canChooseBusiness=true}:{initial:Entry;businesses:Business[];canChooseBusiness?:boolean;onClose:()=>void;onSave:(v:Entry)=>Promise<void>}){
 const [v,set]=useState(initial),[errors,setErrors]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false);
 const update=(k:keyof Entry,x:string|number)=>set({...v,[k]:x});
 function field(k:keyof Entry,label:string,type="text"){return <div className="field"><Label htmlFor={k}>{label}</Label><Input id={k} type={type} value={String(v[k])} onChange={e=>update(k,type==="number"?Number(e.target.value):e.target.value)} min={type==="number"?0:undefined} step={type==="number"?"0.01":undefined} aria-invalid={!!errors[k]} aria-describedby={errors[k]?k+"-error":undefined}/>{errors[k]&&<p className="error" id={k+"-error"}>{errors[k]}</p>}</div>}
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{initial.customer_name?"Edit":"Add"} {v.kind}</DialogTitle><DialogDescription>Save the customer details below.</DialogDescription></DialogHeader><form className="stack" onSubmit={async e=>{e.preventDefault();const r=entrySchema.safeParse(v);if(!r.success){setErrors(Object.fromEntries(r.error.issues.map(i=>[i.path[0],i.message])));return;}setBusy(true);try{await onSave({...v,...r.data,status:v.kind==="sale"?(v.amount_paid===0?"unpaid":v.amount_paid===v.total_amount?"paid":"partial"):v.status});onClose();}catch(e){setErrors({form:e instanceof Error?e.message:"Save failed"});}finally{setBusy(false)}}}>
 {canChooseBusiness&&<Choice label="Business" value={v.business_id} options={businesses.map(b=>({value:b.id,label:b.name}))} onChange={x=>update("business_id",x)}/>}
 {field("customer_name","Customer name")}<div className="form-grid">{field("phone","Phone number","tel")}{field("date",v.kind==="lead"?"Lead date":"Purchase date","date")}</div>
 {v.kind==="lead"?<><div className="form-grid"><Choice label="Lead source" value={v.source} options={["Instagram","Facebook","Google","Website","WhatsApp","Referral","Other"]} onChange={x=>update("source",x)}/><Choice label="Lead status" value={v.status} options={["new","contacted","qualified","closed"]} onChange={x=>update("status",x)}/></div><div className="field"><Label htmlFor="notes">Notes</Label><Textarea id="notes" value={v.notes} onChange={e=>update("notes",e.target.value)}/></div></>:<>{field("product_or_service","Product or service")}<div className="form-grid"><Choice label="Customer type" value={v.customer_type} options={["new","recurring"]} onChange={x=>update("customer_type",x)}/><Choice label="Payment method" value={v.payment_method} options={["Card","Cash","Bank transfer","Mobile money","Other"]} onChange={x=>update("payment_method",x)}/>{field("total_amount","Total sale value","number")}{field("amount_paid","Amount paid","number")}</div><p className="muted">Payment status is calculated from the amount paid.</p></>}
 {errors.form&&<p role="alert" className="error">{errors.form}</p>}<div className="actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy?"Saving…":"Save "+v.kind}</Button></div></form></DialogContent></Dialog>;
}
