"use client";
import {useId,useMemo} from 'react';
import {Combobox} from '@base-ui/react/combobox';
import {MagnifyingGlass,CaretDown,Check,X} from '@phosphor-icons/react';
import {Label} from '@/components/ui/label';

type Option={value:string;label:string};
export function SearchChoice({label,value,options,onChange,placeholder='Search by name, phone or registration…',disabled=false}:{label:string;value:string;options:Option[];onChange:(value:string)=>void;placeholder?:string;disabled?:boolean}){
 const id=useId();
 const items=useMemo(()=>options.map(option=>({...option})),[options]);
 const selected=items.find(item=>item.value===value)??null;
 return <div className="field min-w-0"><Label htmlFor={id}>{label}</Label>
 <Combobox.Root items={items} value={selected} onValueChange={item=>onChange(item?.value??'')} isItemEqualToValue={(a,b)=>a.value===b.value} itemToStringLabel={item=>item.label} autoHighlight openOnInputClick modal={false} disabled={disabled}>
  <Combobox.InputGroup className="relative w-full min-w-0">
   <MagnifyingGlass aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
   <Combobox.Input id={id} placeholder={placeholder} autoComplete="off" className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent py-1 pl-8 pr-16 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm"/>
   <div className="absolute inset-y-0 right-1 flex items-center">
    <Combobox.Clear type="button" aria-label={`Clear ${label.toLowerCase()}`} className="flex size-7 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="size-4"/></Combobox.Clear>
    <Combobox.Trigger type="button" aria-label={`Show ${label.toLowerCase()} options`} className="flex size-7 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><CaretDown className="size-4"/></Combobox.Trigger>
   </div>
  </Combobox.InputGroup>
  <Combobox.Portal><Combobox.Positioner sideOffset={4} align="start" className="z-50 w-(--anchor-width) max-w-(--available-width)"><Combobox.Popup className="max-h-(--available-height) overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md">
   <Combobox.Empty className="px-3 py-4 text-sm text-muted-foreground">No matches found. Try another name or phone number.</Combobox.Empty>
   <Combobox.List className="max-h-[min(calc(var(--available-height)-2px),16rem)] overflow-y-auto overscroll-contain p-1">{(item:Option)=><Combobox.Item key={item.value} value={item} className="relative flex cursor-default items-start gap-2 rounded-md py-2 pr-8 pl-3 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"><span className="min-w-0 break-words">{item.label}</span><Combobox.ItemIndicator className="absolute right-2 top-2"><Check className="size-4"/></Combobox.ItemIndicator></Combobox.Item>}</Combobox.List>
  </Combobox.Popup></Combobox.Positioner></Combobox.Portal>
 </Combobox.Root></div>;
}
