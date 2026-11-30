"use client";
import {useEffect,useState} from 'react';
import {SearchChoice} from '@/components/features/search-choice';
import {Button} from '@/components/ui/button';
import {automotiveRequest} from '@/lib/automotive/repository';
import {autoLoad} from '@/lib/automotive/offline';
import type {AutoState,Vehicle} from '@/lib/automotive/domain';
export function SaleCarChoice({businessId,value,onChange}:{businessId:string;value?:Vehicle|null;onChange:(vehicle:Vehicle,name:string,phone:string)=>void}){
 const [state,setState]=useState<AutoState|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 // Uses the same on-device copy as the Customers / Cars pages, so a sale can be
 // recorded offline for any car this device has seen (or added offline).
 useEffect(()=>{let alive=true;const userKey=localStorage.getItem('leadsync:last-user');(userKey?autoLoad(businessId,userKey).then(r=>{if(!r.hasLocalCopy)throw Error('Cars are not available offline on this device yet. Connect once to load them.');return r}):automotiveRequest(businessId)).then(r=>{if(alive){setState(r.state);setError('')}}).catch(e=>{if(alive)setError(e instanceof Error?e.message:'Could not load cars.')});return()=>{alive=false}},[businessId,retry]);
 return <div className="stack"><SearchChoice label="Customer and car" value={value?.carId??''} options={(state?.cars??[]).map(car=>({value:car.id,label:`${state?.customers.find(c=>c.id===car.customerId)?.name} · ${state?.customers.find(c=>c.id===car.customerId)?.phone} · ${car.registration} · ${car.make} ${car.model}`}))} onChange={id=>{if(!id){onChange({make:'',model:'',registration:''},'','');return;}const car=state?.cars.find(c=>c.id===id),customer=state?.customers.find(c=>c.id===car?.customerId);if(car&&customer)onChange({make:car.make,model:car.model,registration:car.registration,carId:car.id,customerId:customer.id},customer.name,customer.phone)}}/>{value?.registration&&<p className="muted">Recorded car: {value.registration} · {value.make} {value.model}</p>}{!state&&!error&&<p role="status">Loading cars…</p>}{error&&<><p role="alert" className="error">{error}</p><Button type="button" variant="outline" onClick={()=>setRetry(v=>v+1)}>Retry loading cars</Button></>}{state&&!state.cars.length&&<p className="muted">Add the customer and car under Customers and Cars first.</p>}</div>;
}
