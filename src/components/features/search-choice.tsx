"use client";

import {useId,useMemo} from "react";
import {Label} from "@/components/ui/label";
import {
 Combobox,ComboboxContent,ComboboxEmpty,ComboboxInput,ComboboxItem,ComboboxList,
} from "@/components/ui/combobox";

type Option={value:string;label:string};
export function SearchChoice({label,value,options,onChange,placeholder="Search by name, phone or registration…",disabled=false}:{label:string;value:string;options:Option[];onChange:(value:string)=>void;placeholder?:string;disabled?:boolean}){
 const id=useId();
 const items=useMemo(()=>options.map(option=>({...option})),[options]);
 const selected=items.find(item=>item.value===value)??null;
 return <div className="field min-w-0">
  <Label htmlFor={id}>{label}</Label>
  <Combobox items={items} value={selected} onValueChange={item=>onChange(item?.value??"")} isItemEqualToValue={(a,b)=>a.value===b.value} itemToStringLabel={item=>item.label} autoHighlight openOnInputClick modal={false} disabled={disabled}>
   <ComboboxInput id={id} placeholder={placeholder} autoComplete="off" showClear disabled={disabled}/>
   <ComboboxContent>
    <ComboboxEmpty>No matches found. Try another name or phone number.</ComboboxEmpty>
    <ComboboxList>{(item:Option)=><ComboboxItem key={item.value} value={item}><span className="min-w-0 break-words">{item.label}</span></ComboboxItem>}</ComboboxList>
   </ComboboxContent>
  </Combobox>
 </div>;
}
