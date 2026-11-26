"use client";

import {useMemo,useState} from "react";
import {Business,Entry,Role} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from "@/components/ui/card";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Choice} from "./fields";
import {SearchChoice} from "./search-choice";

const templates=[
 {id:"lead-follow-up",name:"Lead follow up",body:"Hello {{name}}, thank you for contacting {{business}}. A team member will get back to you shortly."},
 {id:"payment-reminder",name:"Payment reminder",body:"Hello {{name}}, this is a reminder from {{business}} about your outstanding payment. Reply if you need help."},
 {id:"service-reminder",name:"Service reminder",body:"Hello {{name}}, {{business}} is ready to assist you. Reply to arrange your next service."},
];

export function MessagesWorkspace({business,entries,role}:{business:Business;entries:Entry[];role:Role}){
 const [recipientId,setRecipientId]=useState(""),[templateId,setTemplateId]=useState(templates[0].id),[notice,setNotice]=useState("");
 const recipients=useMemo(()=>[...new Map(entries.filter(entry=>entry.business_id===business.id&&entry.whatsapp_consent&&entry.phone.trim()).map(entry=>[entry.id,entry])).values()],[business.id,entries]);
 const recipient=recipients.find(entry=>entry.id===recipientId);
 const template=templates.find(item=>item.id===templateId)??templates[0];
 const preview=template.body.replace("{{name}}",recipient?.customer_name??"Customer").replaceAll("{{business}}",business.name);
 return <section className="stack"><Card><CardHeader><CardTitle>WhatsApp messages</CardTitle><CardDescription>Only people who agreed to receive WhatsApp updates can be selected.</CardDescription></CardHeader><CardContent className="stack"><p role="status" className="muted">WhatsApp is not connected for {business.name}. A Client Admin must connect a verified Meta business number before messages can be sent.</p>{role==="client_admin"&&<p className="caption-5">Connect the number in Business settings → Integrations. Templates must be approved in the tenant’s Meta WhatsApp Business account before live sending is enabled.</p>}</CardContent></Card>
 <div className="grid gap-4 lg:grid-cols-2"><Card><CardHeader><CardTitle>New message</CardTitle><CardDescription>Choose a consented recipient and an approved template.</CardDescription></CardHeader><CardContent className="stack"><SearchChoice label="Recipient" value={recipientId} options={recipients.map(entry=>({value:entry.id,label:`${entry.customer_name} · ${entry.phone}`}))} onChange={setRecipientId} placeholder="Search a consented name or phone…"/>{!recipients.length&&<p className="muted">There are no consented recipients in this business yet. Record consent when adding or editing a lead or sale.</p>}<Choice label="Template" value={templateId} options={templates.map(item=>({value:item.id,label:item.name}))} onChange={setTemplateId}/><Label htmlFor={`message-preview-${business.id}`}>Message preview</Label><Textarea id={`message-preview-${business.id}`} value={preview} readOnly rows={5}/><Button disabled>Connect WhatsApp to send</Button></CardContent></Card>
 <Card><CardHeader><CardTitle>Delivery history</CardTitle><CardDescription>Sent, delivered, read, failed, and replied messages will appear here.</CardDescription></CardHeader><CardContent><p className="muted">No messages have been sent from this business yet.</p>{notice&&<p role="status">{notice}</p>}</CardContent></Card></div></section>;
}
