"use client";
import { Label } from "@/components/ui/label";
import { Select,SelectTrigger,SelectValue,SelectContent,SelectItem } from "@/components/ui/select";
export function Choice({label,value,options,onChange}:{label:string;value:string;options:(string|{value:string;label:string})[];onChange:(v:string)=>void}){return <div className="field"><Label>{label}</Label><Select value={value} onValueChange={v=>v!==null&&onChange(v)}><SelectTrigger aria-label={label} className="w-full"><SelectValue>{options.map(o=>typeof o==="string"?{value:o,label:o}:o).find(o=>o.value===value)?.label??"Choose an option"}</SelectValue></SelectTrigger><SelectContent>{options.map(o=>{const v=typeof o==="string"?o:o.value;return <SelectItem key={v} value={v}>{typeof o==="string"?o:o.label}</SelectItem>})}</SelectContent></Select></div>}

