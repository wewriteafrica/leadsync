"use client";
import {useEffect,useId,useState} from 'react';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import type {Vehicle} from '@/lib/automotive/domain';
export const emptyVehicle=():Vehicle=>({make:'',model:'',registration:''});
export function VehicleFields({value,onChange,optional=false}:{value:Vehicle;onChange:(v:Vehicle)=>void;optional?:boolean}){
 const id=useId(),[catalogue,setCatalogue]=useState<Record<string,string[]>>({});
 useEffect(()=>{let active=true;fetch('/automotive-makes-models.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(active)setCatalogue(v)}).catch(()=>{});return()=>{active=false}},[]);
 const make=Object.keys(catalogue).find(m=>m.toLowerCase()===value.make.toLowerCase());
 return <fieldset className="stack"><legend className="font-semibold">Car details{optional&&<span className="font-normal text-muted-foreground"> (optional)</span>}</legend><div className="form-grid"><div className="field"><Label htmlFor={id+'make'}>Make</Label><Input id={id+'make'} list={id+'makes'} value={value.make} required={!optional} maxLength={120} onChange={e=>onChange({...value,make:e.target.value,model:''})}/><datalist id={id+'makes'}>{Object.keys(catalogue).map(m=><option key={m} value={m}/>)}</datalist></div><div className="field"><Label htmlFor={id+'model'}>Model</Label><Input id={id+'model'} list={id+'models'} required={!optional} maxLength={120} value={value.model} onChange={e=>onChange({...value,model:e.target.value})}/><datalist id={id+'models'}>{(make?catalogue[make]:[]).map(m=><option key={m} value={m}/>)}</datalist></div></div><Label htmlFor={id+'registration'}>Registration number</Label><Input id={id+'registration'} required={!optional} minLength={2} maxLength={40} value={value.registration} onChange={e=>onChange({...value,registration:e.target.value.toUpperCase()})}/><p className="caption-5">Choose a suggestion or type a missing make or model. <a href="/automotive-data-license.txt" target="_blank" rel="noreferrer" className="underline">Vehicle data credits</a> · <a href="/automotive-makes-models.json" download className="underline">Download lookup</a></p></fieldset>;
}
