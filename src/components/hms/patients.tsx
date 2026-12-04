"use client";
import {SearchInput} from "@/components/ui/search-input";
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '@/components/ui/table';
import {Empty} from './shared';
import {displayDate} from '@/lib/model';
import type {Patient,ClinicState} from '@/lib/hms/domain';
export function PatientList({state,onOpen,onRegister,canRegister}:{state:ClinicState;onOpen:(p:Patient)=>void;onRegister:()=>void;canRegister:boolean}){
 const [search,setSearch]=useState(''),[page,setPage]=useState(0);
 const rows=state.patients.filter(p=>`${p.name} ${p.phone} ${p.number}`.toLowerCase().includes(search.toLowerCase())),pages=Math.max(1,Math.ceil(rows.length/10)),current=Math.min(page,pages-1);
 return <Card><CardHeader><CardTitle>Patient register</CardTitle><div className="between"><SearchInput className="max-w-sm" aria-label="Search patients" placeholder="Search name, phone or patient ID…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/>{canRegister&&<Button onClick={onRegister}>Register patient</Button>}</div></CardHeader><CardContent><Table><TableHeader><TableRow>{['Patient','Patient ID','Date of birth','Phone',''].map((v,i)=><TableHead key={i}>{v}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.slice(current*10,current*10+10).map(p=><TableRow key={p.id}><TableCell><Button variant="link" className="px-0!" onClick={()=>onOpen(p)}>{p.name}</Button></TableCell><TableCell>{p.number}</TableCell><TableCell>{displayDate(p.dob)}</TableCell><TableCell>{p.phone}</TableCell><TableCell><Button variant="outline" onClick={()=>onOpen(p)}>Open profile</Button></TableCell></TableRow>)}</TableBody></Table>{!rows.length&&<Empty>No matching patients. Try another name or register a new patient.</Empty>}<div className="pagination"><span>{rows.length} {rows.length===1?"patient":"patients"} · Page {current+1} of {pages}</span><div className="actions"><Button variant="outline" disabled={!current} onClick={()=>setPage(current-1)}>Previous</Button><Button variant="outline" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</Button></div></div></CardContent></Card>;
}
