"use client";
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {CalendarBlank,Users,Buildings,ShieldCheck,Stethoscope,ChartBar,Gear,List,ArrowClockwise,DotsThreeVertical} from '@phosphor-icons/react';
import {toast,Toaster} from 'sonner';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Alert,AlertTitle,AlertDescription} from '@/components/ui/alert';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '@/components/ui/card';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator} from '@/components/ui/dropdown-menu';
import {ChangePasswordForm} from '@/components/features/change-password';
import {backend} from '@/lib/backend';
import {loadClinic,mutateClinic} from '@/lib/hms/repository';
import type {Actor,ClinicState,Command,Appointment} from '@/lib/hms/domain';
import {PatientForm} from './patient-form';
import {ServiceEditor} from '@/components/features/services';
import {SchedulingForm} from './scheduling-form';
import {PatientList,PatientProfile} from './patients';
import {Worklists,ClinicDashboard} from './worklists';
import {Directories,ClinicSettings} from './directories';
import {ErrorMessage,errorText} from './shared';

type Page='Dashboard'|'OPD'|'Appointments'|'Patients'|'Corporate'|'Insurers'|'Staff'|'Settings'|'Profile';
type Editor={kind:'patient';id?:string}|{kind:'appointment'|'visit';patientId?:string;appointment?:Appointment}|null;
const menus=[{page:'Dashboard',icon:ChartBar},{page:'OPD',icon:Stethoscope},{page:'Appointments',icon:CalendarBlank},{page:'Patients',icon:Users},{page:'Corporate',icon:Buildings},{page:'Insurers',icon:ShieldCheck},{page:'Staff',icon:Users},{page:'Settings',icon:Gear}] as const;

export function HmsApplication(){
 const [state,setState]=useState<ClinicState|null>(null),[actor,setActor]=useState<Actor|null>(null),[canSwitch,setCanSwitch]=useState(false),[page,setPage]=useState<Page>('Dashboard'),[editor,setEditor]=useState<Editor>(null),[profile,setProfile]=useState(''),[mobile,setMobile]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[online,setOnline]=useState(true),[refreshing,setRefreshing]=useState(false),[email,setEmail]=useState(''),[offlineBlocked,setOfflineBlocked]=useState(false);
 const refresh=useCallback(async()=>{const result=await loadClinic();setState(result.state);setActor(result.actor);setCanSwitch(result.hasLeadsync);setError('');},[]);
 // There is no clinic sign-in page: the single door at "/" authenticates, then
 // routes here. A missing session or an unassigned account goes back to it.
 useEffect(()=>{let alive=true;const timer=setTimeout(async()=>{setOnline(navigator.onLine);try{if(!backend)throw Error('Authentication is not connected.');const {data:{session}}=await backend.auth.getSession();if(!session){window.location.replace('/');return;}if(alive)setEmail(session.user.email??'');// Clinic data is never cached: say so plainly instead of failing like a denial.
if(!navigator.onLine){if(alive)setOfflineBlocked(true);return;}if(alive)await refresh();}catch(e){if(alive){if(!navigator.onLine)setOfflineBlocked(true);else setError(errorText(e))}}finally{if(alive)setLoading(false)}},0);const change=()=>{setOnline(navigator.onLine);if(navigator.onLine){void refresh().then(()=>{if(alive)setOfflineBlocked(false)}).catch(e=>{if(alive)setError(errorText(e))})}};window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{alive=false;clearTimeout(timer);window.removeEventListener('online',change);window.removeEventListener('offline',change)}},[refresh]);
 useEffect(()=>{if(!actor||editor||profile)return;const timer=setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)void refresh().catch(e=>setError(errorText(e)))},20000);return()=>clearInterval(timer)},[actor,editor,profile,refresh]);
 async function save(command:Command){if(!actor)throw Error('Sign in again.');const result=await mutateClinic(command);setState(result.state);setError('');toast.success('Saved');}
 async function signout(){if(backend){const {error}=await backend.auth.signOut();if(error){setError(error.message);return;}}window.location.replace('/')}
 if(loading)return <main className="loading"><Skeleton className="h-12 w-64"/><div className="metrics">{[1,2,3,4].map(i=><Skeleton key={i} className="h-40"/>)}</div></main>;
 if(!actor||!state)return offlineBlocked?<main className="auth"><Card className="w-full max-w-md"><CardHeader><span className="brand"><Stethoscope/>LeadSync HMS</span><CardTitle>Clinic records need a connection</CardTitle><CardDescription>Patient records stay on the clinic server and are never stored on this device. Reconnect, then open the clinic workspace again.</CardDescription></CardHeader><CardContent className="stack"><Button onClick={()=>window.location.reload()}>Try again</Button><Link href="/">Go to LeadSync</Link></CardContent></Card></main>:<HmsDenied error={error} onSignOut={()=>void signout()}/>;
 const permitted:Page[]=actor.role==='doctor'?['Appointments','OPD','Patients']:actor.role==='receptionist'?['OPD','Appointments','Patients','Corporate','Insurers']:['Dashboard','OPD','Appointments','Patients','Corporate','Insurers','Staff','Settings'];
 const active:Page=page==='Profile'||permitted.includes(page)?page:permitted[0];
 const title=active==='Profile'?'My profile':actor.role==='doctor'&&['Appointments','OPD'].includes(active)?`My ${active==='OPD'?'OPD queue':'appointments'}`:active==='OPD'?'OPD queue':active;
 const patient=state.patients.find(p=>p.id===profile);
 function navigate(next:Page){setPage(next);setMobile(false);setProfile('');setEditor(null)}
 const navigation=<><Link href="/hms" className="brand"><span className="brand-symbol"><Stethoscope/></span>LeadSync <span className="caption-5">HMS</span></Link><div className="workspace-label">{state.name}</div><nav aria-label="Clinic navigation">{menus.filter(m=>permitted.includes(m.page)).map(m=><Button key={m.page} variant="ghost" className={`nav-link ${active===m.page?'selected':''}`} aria-current={active===m.page?'page':undefined} onClick={()=>navigate(m.page)}><m.icon size={20}/>{actor.role==='doctor'&&m.page==='Appointments'?'My appointments':actor.role==='doctor'&&m.page==='OPD'?'My OPD queue':m.page}</Button>)}</nav>{canSwitch&&<Link href="/" className="nav-link flex items-center mt-4">LeadSync</Link>}<div className="sidebar-bottom"><div className="account"><span className="avatar">{actor.name.split(' ').map(v=>v[0]).slice(0,2).join('')}</span><div><strong>{actor.name}</strong><p>{actor.role==='admin'?'Clinic admin':actor.role==='doctor'?'Doctor':'Receptionist'}</p></div><DropdownMenu><DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Clinic account menu"/>}><DotsThreeVertical/></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onClick={()=>navigate('Profile')}>My profile</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onClick={()=>void signout()}>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div></div></>;
 return <><a className="skip" href="#hms-main">Skip to content</a><aside className="desktop-sidebar">{navigation}</aside><Dialog open={mobile} onOpenChange={setMobile}><DialogContent placement="drawer" className="mobile-drawer"><DialogTitle className="sr-only">Clinic navigation</DialogTitle><DialogDescription className="sr-only">Choose a clinic screen</DialogDescription>{navigation}</DialogContent></Dialog><div className="app-main"><header className="topbar"><Button className="mobile-toggle" size="icon" variant="ghost" aria-label="Open clinic navigation" onClick={()=>setMobile(true)}><List/></Button><span className="breadcrumb">{state.name}<span>/</span><strong>{title}</strong></span><div className={`network ${online?'':'offline'}`}>{online?'Online':'Offline'}</div><Button variant="ghost" size="icon" aria-label="Refresh clinic records" disabled={refreshing} onClick={async()=>{setRefreshing(true);try{await refresh()}catch(e){setError(errorText(e))}finally{setRefreshing(false)}}}><ArrowClockwise/></Button></header><main id="hms-main" className="content"><div className="page-title"><div><h1>{title}</h1><p className="muted">{active==='Dashboard'?'A clear view of today’s care and patient flow.':active==='Patients'?'One patient record, connected across appointments and visits.':active==='OPD'?'From check-in to consultation, in one queue.':active==='Appointments'?'Plan consultations and see who has checked in.':active==='Profile'?'Your account details and password.':active==='Corporate'?'Companies whose staff you bill directly.':active==='Insurers'?'Insurance providers you accept.':active==='Staff'?'People who can sign in to this clinic.':active==='Settings'?'Clinic details and the services you offer.':'Manage your clinic’s records.'}</p></div></div>
 {!online&&<Alert><AlertTitle>You are offline</AlertTitle><AlertDescription>Reconnect before saving patient records. Live HMS data is not cached on this device.</AlertDescription></Alert>}<ErrorMessage message={error}/>
 {active==='Profile'&&<ClinicProfile actor={actor} email={email} clinic={state.name} specialty={state.staff.find(d=>d.id===actor.doctorId)?.specialty}/>}
 {active==='Dashboard'&&<ClinicDashboard state={state}/>}
 {(active==='OPD'||active==='Appointments')&&<Worklists key={active} page={active} state={state} actor={actor} save={save} onBook={appointment=>setEditor({kind:'appointment',appointment})} onCheckIn={appointment=>setEditor({kind:'visit',appointment})} onWalkIn={()=>setEditor({kind:'visit'})} onPatient={setProfile}/>}
 {active==='Patients'&&<PatientList state={state} onOpen={p=>setProfile(p.id)} canRegister={actor.role!=='doctor'} onRegister={()=>setEditor({kind:'patient'})}/>}
 {['Corporate','Insurers','Staff'].includes(active)&&<Directories key={active} kind={active==='Corporate'?'companies':active==='Insurers'?'insurers':'staff'} state={state} save={save} canEdit={actor.role==='admin'}/>}
 {active==='Settings'&&actor.role==='admin'&&<><ClinicSettings state={state} save={save}/><ServiceEditor services={state.services??[]} save={service=>save({id:crypto.randomUUID(),type:'service.save',data:service})}/></>}
 <footer><span>LeadSync HMS · {state.name}</span><span>© {new Date().getFullYear()}</span></footer></main></div>
 {editor?.kind==='patient'&&<PatientForm patient={state.patients.find(p=>p.id===editor.id)} state={state} save={save} onClose={()=>setEditor(null)} onSaved={id=>{setEditor(null);setProfile(id)}}/>}
 {(editor?.kind==='appointment'||editor?.kind==='visit')&&<SchedulingForm kind={editor.kind} appointment={editor.appointment} patientId={editor.patientId} state={state} save={save} onClose={()=>setEditor(null)}/>}
 {patient&&!editor&&<PatientProfile patient={patient} state={state} actor={actor} save={save} onClose={()=>setProfile('')} onEdit={()=>setEditor({kind:'patient',id:patient.id})} onBook={()=>setEditor({kind:'appointment',patientId:patient.id})} onVisit={()=>setEditor({kind:'visit',patientId:patient.id})}/>}<Toaster richColors/></>;
}
// Shown when the session is valid but the account holds no active clinic membership.
function HmsDenied({error,onSignOut}:{error:string;onSignOut:()=>void}){
 return <main className="auth"><Card className="w-full max-w-md"><CardHeader><span className="brand"><Stethoscope/>LeadSync HMS</span><CardTitle>No clinic access</CardTitle><CardDescription>{error||'This account is not assigned to a clinic.'}</CardDescription></CardHeader><CardContent className="stack"><p className="muted">Clinic access is granted by a clinic administrator; LeadSync access is granted by the platform owner. Sign in with the account that holds your assignment.</p><Link href="/">Go to LeadSync</Link><Button variant="outline" onClick={onSignOut}>Sign out</Button></CardContent></Card></main>;
}



function ClinicProfile({actor,email,clinic,specialty}:{actor:Actor;email:string;clinic:string;specialty?:string}){
 const role=actor.role==='admin'?'Clinic admin':actor.role==='doctor'?'Doctor':'Receptionist';
 const initials=actor.name.split(/\s+/).filter(Boolean).map(v=>v[0]).slice(0,2).join('').toUpperCase();
 return <div className="stack max-w-3xl">
  <Card><CardHeader><div className="flex items-center gap-4"><span className="avatar size-14! text-lg">{initials}</span><div><CardTitle className="text-lg">{actor.name}</CardTitle><CardDescription>{email||'Email not available'}</CardDescription></div></div></CardHeader>
   <CardContent><dl className="hms-details">
    <div><dt className="muted">Role</dt><dd>{role}</dd></div>
    <div><dt className="muted">Clinic</dt><dd>{clinic}</dd></div>
    {actor.role==='doctor'&&<div><dt className="muted">Specialty / department</dt><dd>{specialty||'Not recorded'}</dd></div>}
   </dl><p className="caption-5 mt-4">Your name and role are managed by your clinic admin under Staff.</p></CardContent></Card>
  <Card><CardHeader><CardTitle>Password</CardTitle><CardDescription>Change the password you use to sign in.</CardDescription></CardHeader><CardContent><ChangePasswordForm/></CardContent></Card>
 </div>;
}
