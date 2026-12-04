"use client";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import type { ReactNode } from 'react';
export function Field({label,name,value,onChange,type='text',required=false,max}:{label:string;name:string;value:string|number;onChange:(v:string)=>void;type?:string;required?:boolean;max?:string}) {
  return <div className="field"><Label htmlFor={name}>{label}{required?' *':''}</Label><Input id={name} type={type} value={value} required={required} max={max} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} onChange={e=>onChange(e.target.value)}/></div>;
}
export function Modal({title,description,onClose,children}:{title:string;description:string;onClose:()=>void;children:ReactNode}) {return <Dialog open onOpenChange={open=>!open&&onClose()}><DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>{children}</DialogContent></Dialog>}
export function FormActions({busy,onClose,label='Save'}:{busy:boolean;onClose:()=>void;label?:string}){return <div className="actions"><Button variant="outline" type="button" onClick={onClose}>Cancel</Button><Button disabled={busy} type="submit">{busy?'Saving…':label}</Button></div>}
export function ErrorMessage({message}:{message:string}){return message?<p role="alert" className="error whitespace-pre-line">{message}</p>:null}
// Only where two fields share a message does the field need naming.
const fieldNames:Record<string,string>={phone:'Phone number',kinPhone:'Next of kin phone',whatsappPhone:'WhatsApp number',dob:'Date of birth',nhisExpiry:'NHIS expiry',insuranceExpiry:'Insurance expiry',email:'Email'};
export function errorText(error:unknown){if(error&&typeof error==='object'&&'issues' in error){return (error as {issues:{path:unknown[];message:string}[]}).issues.map(i=>{const name=fieldNames[String(i.path.at(-1))];return name?`${name}: ${i.message}`:i.message}).join('\n')}return error instanceof Error?error.message:'Something went wrong. Try again.'}
export function Empty({children}:{children:ReactNode}){return <div className="empty"><p className="muted">{children}</p></div>}
