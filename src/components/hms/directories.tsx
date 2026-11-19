"use client";
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Choice} from '@/components/features/fields';
import {Field,Modal,FormActions,ErrorMessage,errorText,Empty} from './shared';
import {uid,directorySchema,staffSchema,type ClinicState,type Command,type Clinician,type Directory,type ClinicRole} from '@/lib/hms/domain';
export function Directories({kind,state,save,canEdit}:{kind:'companies'|'insurers'|'staff';state:ClinicState;save:(c:Command)=>Promise<void>;canEdit:boolean}){
 const [editing,setEditing]=useState<(Directory&{role:ClinicRole;specialty:string})|null>(null),[search,setSearch]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const label=kind==='companies'?'company':kind==='insurers'?'insurer':'staff member';
 const rows=state[kind].filter(v=>`${v.name} ${v.email}`.toLowerCase().includes(search.toLowerCase()));
 return <><div className="between"><Input className="max-w-sm" aria-label={`Search ${kind}`} placeholder={`Search ${kind}…`} value={search} onChange={e=>setSearch(e.target.value)}/>{canEdit&&<Button onClick={()=>{setError('');setEditing({id:uid(),name:'',phone:'',email:'',active:true,role:'doctor',specialty:''})}}>Add {label}</Button>}</div>
 {kind==='staff'&&<p className="muted">Staff profiles control scheduling. Live login access is provisioned separately by the system administrator.</p>}
 <div className="business-grid">{rows.map(item=><Card key={item.id}><CardHeader><CardTitle>{item.name}</CardTitle><CardDescription>{item.email||'No email recorded'}</CardDescription></CardHeader><CardContent className="stack"><Badge variant={item.active?'secondary':'outline'}>{item.active?'Active':'Inactive'}</Badge>{kind==='staff'&&<p>{(item as Clinician).role} · {(item as Clinician).specialty||'Clinic staff'}</p>}<p className="muted">{item.phone||'No phone recorded'}</p>{canEdit&&<Button variant="outline" onClick={()=>{setError('');setEditing({...item,role:(item as Clinician).role??'doctor',specialty:(item as Clinician).specialty??''})}}>Edit {label}</Button>}</CardContent></Card>)}</div>{!rows.length&&<Empty>No matching {kind}. {canEdit?'Add a record to get started.':'Ask a clinic admin to configure this directory.'}</Empty>}
 {editing&&<Modal title={`Edit ${label}`} description="Inactive entries stay in history but cannot be selected for new visits." onClose={()=>setEditing(null)}><form className="stack" onSubmit={async e=>{e.preventDefault();try{setError('');setBusy(true);const data=kind==='staff'?staffSchema.parse(editing):directorySchema.parse(editing);await save({id:uid(),type:kind==='staff'?'staff.save':'directory.save',data:kind==='staff'?data:{kind,record:data}});setEditing(null)}catch(e){setError(errorText(e))}finally{setBusy(false)}}}>
 <Field name="directory-name" label="Full name" required value={editing.name} onChange={name=>setEditing({...editing,name})}/><Field name="directory-email" label="Email" type="email" value={editing.email} onChange={email=>setEditing({...editing,email})}/><Field name="directory-phone" label="Phone" type="tel" value={editing.phone} onChange={phone=>setEditing({...editing,phone})}/>
 {kind==='staff'&&<><Choice label="Staff role" value={editing.role} options={['admin','receptionist','doctor']} onChange={role=>setEditing({...editing,role:role as ClinicRole})}/><Field name="staff-specialty" label="Specialty / department" value={editing.specialty} onChange={specialty=>setEditing({...editing,specialty})}/></>}
 <label className="check"><input type="checkbox" checked={editing.active} onChange={e=>setEditing({...editing,active:e.target.checked})}/>Active</label><ErrorMessage message={error}/><FormActions busy={busy} onClose={()=>setEditing(null)}/></form></Modal>}
 </>;
}
export function ClinicSettings({state,save}:{state:ClinicState;save:(c:Command)=>Promise<void>}){
 const [name,setName]=useState(state.name),[fee,setFee]=useState(String(state.folderFee)),[error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false);
 return <Card><CardHeader><CardTitle>Clinic settings</CardTitle><CardDescription>Fees belong to this clinic. Existing charges retain their original amounts.</CardDescription></CardHeader><CardContent><form className="stack max-w-lg" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setSaved(false);try{await save({id:uid(),type:'settings.save',data:{name,folderFee:Number(fee)}});setSaved(true)}catch(e){setError(errorText(e))}finally{setBusy(false)}}}><Field name="clinic-name" label="Clinic name" required value={name} onChange={setName}/><Field name="folder-fee" label="New folder fee (GH₵)" type="number" required value={fee} onChange={setFee}/><p className="muted">Currency: Ghana cedis · Timezone: Africa/Accra (GMT)</p><ErrorMessage message={error}/>{saved&&<p role="status">Clinic settings saved.</p>}<Button disabled={busy} type="submit">{busy?'Saving…':'Save settings'}</Button></form></CardContent></Card>;
}
