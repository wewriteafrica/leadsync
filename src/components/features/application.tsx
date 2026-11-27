"use client";
import Link from "next/link";
import {useEffect,useRef,useState,useCallback} from "react";
import {ChartBar,Users,Buildings,Receipt,UploadSimple,Gear,Plus,WifiHigh,WifiSlash,List,ArrowUpRight,DotsThreeVertical,UserCircle,ChatCircle,CalendarCheck,ChartLine} from "@phosphor-icons/react";
import {toast,Toaster} from "sonner";
import {backend,fetchStore,sendEntry,sendAppointment,Access} from "@/lib/backend";
import {readStore,writeStore,readAccess,writeAccess} from "@/lib/storage";
import {Store,Entry,Role,Business,blankEntry,Appointment} from "@/lib/model";
const LAST_USER="leadsync:last-user";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Input} from "@/components/ui/input";
import {Skeleton} from "@/components/ui/skeleton";
import {Alert,AlertTitle,AlertDescription} from "@/components/ui/alert";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator} from "@/components/ui/dropdown-menu";
import {Dashboard} from "./dashboard";
import {Records} from "./records";
import {RecordForm} from "./record-form";
import {AutomotivePanel} from "@/components/automotive/panel";
import {Management} from "./management";
import {BusinessSettings} from "./business-settings";
import {MessagesWorkspace} from "./messages";
import {Imports} from "./imports";
import {Platform} from "./platform";
import {Appointments} from "./appointments";
import {Reports} from "./reports";
import {Auth} from "./auth";
import {ChangePasswordDialog} from "./change-password";
const menu=[{name:"Overview",icon:ChartBar},{name:"Platform",icon:Buildings},{name:"Reports",icon:ChartLine},{name:"Leads",icon:Users},{name:"Sales",icon:Receipt},{name:"Appointments",icon:CalendarCheck},{name:"Messages",icon:ChatCircle},{name:"Customers",icon:Users},{name:"Cars",icon:Buildings},{name:"Visits",icon:Receipt},{name:"Businesses",icon:Buildings},{name:"Team",icon:Users},{name:"Import & export",icon:UploadSimple},{name:"Settings",icon:Gear},{name:"Profile",icon:UserCircle}];
const isNetworkFailure=(error:unknown)=>error instanceof TypeError||(error instanceof Error&&["AuthRetryableFetchError","FetchError"].includes(error.name));
const currentMonthRange=()=>{
 const today=new Date(),date=(value:Date)=>`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}-${String(value.getDate()).padStart(2,"0")}`;
 return {from:`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-01`,to:date(today)};
};
export function Application(){
 const [store,setStore]=useState<Store|null>(null),[access,setAccess]=useState<Access|null>(null),[redirecting,setRedirecting]=useState(false),[page,setPage]=useState("Overview"),[role,setRole]=useState<Role>("platform_admin"),[business,setBusiness]=useState("all"),[from,setFrom]=useState(()=>currentMonthRange().from),[to,setTo]=useState(()=>currentMonthRange().to),[online,setOnline]=useState(true),[mobile,setMobile]=useState(false),[editing,setEditing]=useState<Entry|null>(null),[signed,setSigned]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[syncing,setSyncing]=useState(false),[passwordDialog,setPasswordDialog]=useState(false),[notice,setNotice]=useState("");
 const [currentUserId,setCurrentUserId]=useState("");
 const key=useRef(""),latest=useRef<Store|null>(null),syncLock=useRef(false);
 const commit=useCallback(async(s:Store)=>{const userId=key.current;await writeStore(userId,s);if(key.current!==userId)return;latest.current=s;setStore(s);},[]);
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   if(!backend)throw Error("Authentication is not connected.");
   // Offline reloads cannot reach Supabase auth. The last verified account is
   // remembered so the workspace still opens from this device.
   let session: {user:{id:string}}|null=null,authError:unknown=null;
   try{const result=await backend.auth.getSession();session=result.data.session;authError=result.error;}catch(e){authError=e;}
   const canRestore=!navigator.onLine||isNetworkFailure(authError);
   const userId=session?.user.id??(canRestore?localStorage.getItem(LAST_USER):null)??"";
   if(!userId){setSigned(false);if(authError&&navigator.onLine)throw authError;return;}
   key.current=userId;setCurrentUserId(userId);
   setBusiness("all");
   const cached=await readStore(userId);
   const restore=async()=>{
    const saved=await readAccess(userId);
    if(!cached||!saved||saved.userId!==userId)return false;
    const age=Date.now()-Date.parse(saved.verifiedAt);
    if(!Number.isFinite(age)||age>30*24*60*60*1000)return false;
    await commit(cached);
    setAccess(saved.access);setRole(saved.role);setSigned(true);setOnline(navigator.onLine);
    setNotice("Your last saved workspace is on this device. New leads and sales save here and sync when the connection returns.");
    if(saved.access.hms&&!saved.access.leadsync){setRedirecting(true);window.location.replace("/hms");}
    return true;
   };
   const noDeviceCopy="Connect to the internet once on this device to verify your business access. After that it opens offline.";
   if(!session){if(!canRestore){setSigned(false);if(authError)throw authError;return;}if(!await restore()){setSigned(false);setError(noDeviceCopy);}return;}
   if(!navigator.onLine){if(!await restore()){setSigned(false);setError(noDeviceCopy);}return;}
   let result;
   try{result=await fetchStore(session.user.id);}
   catch(e){if((!navigator.onLine||isNetworkFailure(e))&&await restore())return;throw e;}
   setAccess(result.access);
   // This page is the only door. A clinic-only account belongs in the clinic workspace.
   if(result.access.hms&&!result.access.leadsync){setRedirecting(true);window.location.replace("/hms");return;}
   if(!result.role){setError("Your account has no workspace assigned yet. Ask the platform owner to add you to a business.");return;}
   const pending=cached?.entries.filter(e=>e.sync==="device"&&result.store.businesses.some(b=>b.id===e.business_id))??[];
   result.store.entries=[...pending,...result.store.entries.filter(e=>!pending.some(p=>p.id===e.id))];
   // The display name lives in the on-device cache (see Settings); keep it across reloads.
   result.store.profile=cached?.profile??result.store.profile;
   localStorage.setItem(LAST_USER,session.user.id);
   await writeAccess(key.current,{userId:session.user.id,role:result.role,access:result.access,verifiedAt:new Date().toISOString()});
   await commit(result.store);setRole(result.role);setSigned(true);setOnline(true);setNotice("");
  }catch(e){setError(e instanceof Error?e.message:"Could not load the workspace");}
  finally{setLoading(false)}
 },[commit]);
 useEffect(()=>{const timer=setTimeout(()=>{void load();setOnline(navigator.onLine)},0);const update=()=>setOnline(navigator.onLine);window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{clearTimeout(timer);window.removeEventListener("online",update);window.removeEventListener("offline",update)}},[load]);
 const sync=useCallback(async()=>{if(!backend||!navigator.onLine||syncLock.current)return;syncLock.current=true;setSyncing(true);try{for(const item of latest.current?.entries.filter(e=>e.sync==="device")??[]){await sendEntry(item);const current=latest.current;if(current)await commit({...current,entries:current.entries.map(e=>e.id===item.id&&JSON.stringify(e)===JSON.stringify(item)?{...e,sync:"server"}:e)});}for(const item of latest.current?.appointments.filter(a=>a.sync==="device")??[]){await sendAppointment(item);const current=latest.current;if(current)await commit({...current,appointments:current.appointments.map(a=>a.id===item.id&&JSON.stringify(a)===JSON.stringify(item)?{...a,sync:"server"}:a)});}setError("");}catch(e){setError(e instanceof Error?e.message:"Server sync failed. Records remain on this device.");}finally{syncLock.current=false;setSyncing(false)}},[commit]);
 // Coming back online pushes device records first, then pulls anything other
 // devices recorded meanwhile. The selected business is left untouched.
 const pull=useCallback(async()=>{
  const userId=key.current;
  if(!backend||!navigator.onLine||!userId)return;
  try{
   const result=await fetchStore(userId);
   if(key.current!==userId||!latest.current)return;
   if(!result.role)return;
   await writeAccess(userId,{userId,role:result.role,access:result.access,verifiedAt:new Date().toISOString()});
   if(key.current!==userId||!latest.current)return;
   const current=latest.current;
   const pending=current.entries.filter(e=>e.sync==="device");
   result.store.entries=[...pending,...result.store.entries.filter(e=>!pending.some(p=>p.id===e.id))];
   result.store.profile=current.profile;
   await commit(result.store);
   if(key.current!==userId||!latest.current)return;
   setRole(result.role);setAccess(result.access);setNotice("");
  }catch{/* still offline or the server is unreachable; keep the device copy */}
 },[commit]);
 useEffect(()=>{if(!online||!signed)return;const timer=setTimeout(()=>{void sync().then(()=>pull())},0);return()=>clearTimeout(timer)},[online,signed,sync,pull]);
 async function saveEntries(items:Entry[]){const current=latest.current;if(!current)return;const ids=new Set(items.map(e=>e.id));await commit({...current,entries:[...items.map(e=>({...e,sync:"device" as const})),...current.entries.filter(e=>!ids.has(e.id))]});toast.success("Saved on this device");void sync();}
 async function saveAppointments(items:Appointment[],lead?:Entry){const current=latest.current;if(!current)return;const ids=new Set(items.map(a=>a.id));await commit({...current,appointments:[...(items??[]).map(a=>({...a,sync:"device" as const})),...(current.appointments??[]).filter(a=>!ids.has(a.id))],...(lead?{entries:[lead,...(current.entries??[]).filter(e=>e.id!==lead.id)]}:{})});void sync();}
 if(loading||redirecting)return <main className="loading"><Skeleton className="h-12 w-64"/><div className="metrics">{[1,2,3,4].map(i=><Skeleton key={i} className="h-40"/>)}</div><Skeleton className="h-80"/></main>;
 if(!signed||!store)return <><Auth onSignedIn={()=>void load()}/>{error&&<p className="error text-center">{error}</p>}</>;
 const commitManagement=async(next:Store)=>{
  const updates=new Map(next.businesses.map(b=>[b.id,b] as const));
  const existing=new Set(store.businesses.map(b=>b.id));
  const businesses=store.businesses.map(b=>updates.get(b.id)??b);
  businesses.push(...next.businesses.filter(b=>!existing.has(b.id)));
  await commit({...next,businesses});
 };
 const commitBusiness=async(updated:Business)=>{
  const current=latest.current;
  if(!current)throw new Error("Workspace is not loaded.");
  await commit({...current,businesses:current.businesses.map(b=>b.id===updated.id?updated:b)});
 };
 const isPlatform=role==="platform_admin";
 const allowed=store.businesses.filter(b=>b.module!=="hms");
 const selected=allowed.filter(b=>business==="all"||business===b.id);
 const canSelectBusiness=isPlatform||allowed.length>1;
 const entries=store.entries.filter(e=>selected.some(b=>b.id===e.business_id)&&(!from||e.date>=from)&&(!to||e.date<=to));
 const rolePages:Record<Role,string[]>={platform_admin:["Overview","Platform","Leads","Sales","Import & export","Settings"],client_admin:["Overview","Reports","Leads","Sales","Appointments","Messages","Team","Import & export","Settings","Profile"],receptionist:["Leads","Sales","Appointments","Messages","Profile"]};
 const automotive=selected.filter(b=>b.module==="automotive");
 if(!isPlatform&&automotive.length)rolePages[role].push("Customers","Cars","Visits");
 const nav=menu.filter(m=>rolePages[role].includes(m.name)).map(m=>({...m,label:m.name==="Platform"?(isPlatform?"Businesses":"Platform"):m.name==="Overview"?(isPlatform?"Dashboard":"Business dashboard"):m.name==="Team"?"Staff":m.name==="Settings"&&role==="client_admin"?"Business settings":m.name==="Profile"?"My profile":m.name}));
 const active=nav.some(n=>n.name===page)?page:nav[0]?.name??"Leads",pending=(store.entries.filter(e=>e.sync==="device").length)+(store.appointments?.filter(a=>a.sync==="device").length??0);
 // The Businesses page reports every tenant, so it must not inherit the
 // LeadSync-only filter in `entries`: a tenant switched to Clinic / HMS keeps
 // its recorded leads and sales, and hiding them made the report read 0.
 const platformEntries=store.entries.filter(e=>(!from||e.date>=from)&&(!to||e.date<=to));
 const accountName=store.profile;
 const workspaceName=isPlatform?"PLATFORM ADMIN":selected.length>1?"Multiple businesses":selected[0]?.name??"Assigned business";
 function navigate(name:string){setPage(name);setMobile(false)}
 const navigation=<><div className="brand"><span className="brand-symbol"><ArrowUpRight weight="bold"/></span>LeadSync</div><div className="workspace-label">{workspaceName}</div><nav aria-label="Main navigation">{nav.map(m=><Button key={m.name} className={`nav-link ${active===m.name?"selected":""}`} variant="ghost" onClick={()=>navigate(m.name)} aria-current={active===m.name?"page":undefined}><m.icon size={20}/>{m.label}{m.name==="Leads"&&<span className="nav-count">{entries.filter(e=>e.kind==="lead").length}</span>}</Button>)}</nav>{access?.hms&&<Link className="nav-link flex items-center mt-4" href="/hms">Clinic / HMS</Link>}<div className="sidebar-bottom"><div className="sync-box"><strong>{pending} awaiting server sync</strong><p>Server is the source of truth</p><Button variant="outline" disabled={syncing||!online} onClick={()=>void sync()}>{syncing?"Synchronizing…":"Retry sync"}</Button></div><div className="account"><span className="avatar">{accountName.split(" ").map(s=>s[0]).slice(0,2).join("")}</span><div><strong>{accountName}</strong><p>{role.replaceAll("_"," ")}</p></div><DropdownMenu><DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Account menu"/>}><DotsThreeVertical/></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onClick={()=>navigate(isPlatform?"Settings":"Profile")}>Change details</DropdownMenuItem><DropdownMenuItem onClick={()=>setPasswordDialog(true)}>Change password</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onClick={async()=>{key.current="";setCurrentUserId("");if(backend){const {error}=await backend.auth.signOut({scope:"local"});if(error)setError(error.message);}localStorage.removeItem(LAST_USER);setSigned(false);setStore(null);setAccess(null);latest.current=null;void load();}}>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>{passwordDialog&&<ChangePasswordDialog onClose={()=>setPasswordDialog(false)}/>}</div></div></>;
 return <><a href="#main" className="skip">Skip to content</a><aside className="desktop-sidebar">{navigation}</aside><Dialog open={mobile} onOpenChange={setMobile}><DialogContent placement="drawer" className="mobile-drawer"><DialogTitle className="sr-only">Navigation</DialogTitle><DialogDescription className="sr-only">Choose a screen</DialogDescription>{navigation}</DialogContent></Dialog><div className="app-main"><header className="topbar"><Button variant="ghost" size="icon" className="mobile-toggle" aria-label="Open navigation" onClick={()=>setMobile(true)}><List/></Button><span className="breadcrumb">Workspace <span>/</span> <strong>{active==="Platform"?"Businesses":active==="Team"?"Staff":active==="Overview"?(isPlatform?"Dashboard":active):active}</strong></span><div className="network">{online?<WifiHigh/>:<WifiSlash/>}{online?"Online":"Offline"}</div><Badge variant="outline">Live workspace</Badge></header><main id="main" className="content">{!online&&<Alert><AlertTitle>Working offline</AlertTitle><AlertDescription>{notice||"Your last saved workspace is on this device. New leads and sales save here and sync when the connection returns."}</AlertDescription></Alert>}<div className="page-title"><div><p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p><h1>{active==="Platform"?"Businesses":active==="Overview"?(isPlatform?"Dashboard":"Business overview"):active==="Team"?"Staff":active}</h1><p className="muted">{active==="Platform"?"Create tenants, choose LeadSync, Automotive or Clinic / HMS, and review every tenant's numbers.":active==="Overview"?"A clear view of your leads, sales and payments.":active==="Leads"?"Capture every inquiry. Keep the details in one place.":active==="Sales"?"Record purchases and track the payments you receive.":active==="Appointments"?"Plan and schedule customer bookings for your business.":active==="Reports"?"Summary of leads, revenue and clients for the selected period.":"Manage your assigned workspace."}</p></div>{["Overview","Leads","Sales"].includes(active)&&!isPlatform&&<Button disabled={!allowed.length} onClick={()=>{const b=selected[0]??allowed[0];setEditing(blankEntry(b.id,active==="Sales"?"sale":"lead",b.timezone));}}><Plus/>Add {active==="Sales"?"sale":"lead"}</Button>}</div>
 {error&&<Alert variant="destructive"><AlertTitle>Action needed</AlertTitle><AlertDescription>{error}<Button variant="outline" onClick={()=>void sync()}>Retry sync</Button></AlertDescription></Alert>}{!online&&<Alert><AlertTitle>You are offline</AlertTitle><AlertDescription>Entries are saved on this device. Server sync retries while this tab is open after you reconnect.</AlertDescription></Alert>}
 <div className="filters">
  {canSelectBusiness&&active!=="Platform"&&<Choice label="Business" value={business} options={[{value:"all",label:isPlatform?"All tenants":"All businesses"},...allowed.map(b=>({value:b.id,label:b.name}))]} onChange={setBusiness}/>}
  {["Platform","Overview","Reports","Leads","Sales","Import & export"].includes(active)&&<>
   <label className="field">From<Input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="field">To<Input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
   <Button variant="ghost" onClick={()=>{const range=currentMonthRange();setFrom(range.from);setTo(range.to);setBusiness("all")}}>Reset filters</Button>
  </>}
 </div>
 {["Customers","Cars","Visits"].includes(active)&&automotive.map(b=><section className="stack" key={b.id}>{automotive.length>1&&<h2>{b.name}</h2>}<AutomotivePanel key={`${b.id}-${active}-${currentUserId}`} business={b} page={active} entries={store.entries.filter(e=>e.business_id===b.id)} online={online} role={role} userId={currentUserId}/></section>)}
 {active==="Platform"&&<Platform store={store} entries={platformEntries} commit={commit}/>}{allowed.length>0&&active==="Overview"&&<Dashboard multiBusiness={isPlatform||selected.length>1} entries={entries} businesses={selected}/>}{allowed.length>0&&["Overview","Leads","Sales"].includes(active)&&<Records showPayments={active!=="Leads"} showBusiness={isPlatform||allowed.length>1} entries={entries.filter(e=>active==="Overview"||e.kind===(active==="Leads"?"lead":"sale"))} businesses={allowed} onEdit={isPlatform?undefined:setEditing}/>}{!allowed.length&&["Overview","Leads","Sales"].includes(active)&&<div className="empty"><h3>No LeadSync workspace</h3><p>{access?.hms?"Your clinic workspace holds your records. LeadSync needs a business assigned by the platform owner.":"The platform owner has not assigned a business to this account yet."}</p>{access?.hms?<Link href="/hms">Open Clinic / HMS</Link>:<Link href="/">Refresh</Link>}</div>}{active==="Reports"&&allowed.length>0&&<Reports entries={entries} businesses={selected}/>}{active==="Appointments"&&allowed.length>0&&<Appointments businesses={selected} appointments={store.appointments??[]} entries={store.entries} save={saveAppointments} userId={key.current}/>}{active==="Messages"&&selected.map(b=><MessagesWorkspace key={b.id} business={b} entries={store.entries} role={role}/>) }{["Businesses","Team","Profile"].includes(active)&&<Management key={active} page={active} store={{...store,businesses:allowed}} commit={commitManagement}/>}{active==="Settings"&&role==="platform_admin"&&<Management page="Settings" store={{...store,businesses:allowed}} commit={commitManagement}/>}{active==="Settings"&&role==="client_admin"&&selected.map(b=><section key={b.id} className="stack">{selected.length>1&&<h2>{b.name}</h2>}<BusinessSettings business={b} store={store} commit={commitManagement} commitBusiness={commitBusiness}/></section>)}{active==="Import & export"&&allowed.length>0&&<Imports key={`${role}-${business}`} canChooseBusiness={isPlatform||selected.length>1} canImport={!isPlatform} entries={entries} businesses={selected} onImport={saveEntries}/>}<footer>LeadSync · Client data, clearly recorded.<span>Sheets connection is not configured</span></footer></main></div>{editing&&<RecordForm canChooseBusiness={isPlatform||selected.length>1} key={editing.id} initial={editing} businesses={selected} onClose={()=>setEditing(null)} onSave={e=>saveEntries([e])}/>}<Toaster richColors position="bottom-right"/></>;
}







