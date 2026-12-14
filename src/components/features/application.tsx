"use client";
import Link from "next/link";
import {useEffect,useRef,useState,useCallback} from "react";
import {Buildings,UploadSimple,Gear,Plus,WifiHigh,WifiSlash,List,ArrowUpRight,DotsThreeVertical,UserCircle,ChatCircleDots,CalendarCheck,ChartLine,Stethoscope,SquaresFour,Funnel,CurrencyCircleDollar,AddressBook,Car,Garage,UsersThree} from "@phosphor-icons/react";
import {toast,Toaster} from "sonner";
import {backend,fetchStore,sendEntry,sendAppointment,isRefusal,syncMessage,Access} from "@/lib/backend";
import {readStore,writeStore,readAccess,writeAccess} from "@/lib/storage";
import {Store,Entry,Role,Business,blankEntry,Appointment} from "@/lib/model";
const LAST_USER="leadsync:last-user";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Skeleton} from "@/components/ui/skeleton";
import {Alert,AlertTitle,AlertDescription} from "@/components/ui/alert";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Choice} from "./fields";
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator} from "@/components/ui/dropdown-menu";
import {Dashboard} from "./dashboard";
import {Records} from "./records";
import {RecordForm} from "./record-form";
import {AutomotivePanel,type SaleDraft} from "@/components/automotive/panel";
import {autoDrain} from "@/lib/automotive/offline";
import {phoneKey,zonedDay} from "@/lib/time";
import {Management,ProfilePage} from "./management";
import {BusinessSettings} from "./business-settings";
import {MessagesWorkspace} from "./messages";
import {SmsPanel} from "./sms-panel";
import {runAutomaticSms} from "@/lib/sms-client";
// Confirmations and reminders are checked at most this often per device; the server makes repeats harmless.
const autoSmsDue=(businessId:string)=>{const key=`leadsync:sms-auto:${businessId}`,last=Number(localStorage.getItem(key)||0);if(Date.now()-last<3600000)return false;localStorage.setItem(key,String(Date.now()));return true};
import {Imports} from "./imports";
import {Platform} from "./platform";
import {Appointments} from "./appointments";
import {Reports} from "./reports";
import {Auth} from "./auth";
const menu=[{name:"Overview",icon:SquaresFour,group:"Overview"},{name:"Platform",icon:Buildings,group:"Overview"},{name:"Reports",icon:ChartLine,group:"Overview"},{name:"Leads",icon:Funnel,group:"Pipeline"},{name:"Sales",icon:CurrencyCircleDollar,group:"Pipeline"},{name:"Appointments",icon:CalendarCheck,group:"Pipeline"},{name:"Messages",icon:ChatCircleDots,group:"Pipeline"},{name:"Customers",icon:AddressBook,group:"Workshop"},{name:"Cars",icon:Car,group:"Workshop"},{name:"Visits",icon:Garage,group:"Workshop"},{name:"Businesses",icon:Buildings,group:"Manage"},{name:"Team",icon:UsersThree,group:"Manage"},{name:"Import & export",icon:UploadSimple,group:"Manage"},{name:"Settings",icon:Gear,group:"Manage"},{name:"Profile",icon:UserCircle,group:"Manage"}];
const roleLabel:Record<Role,string>={platform_admin:"Platform owner",client_admin:"Administrator",receptionist:"Receptionist"};
const pageCopy:Record<string,string>={Platform:"Create businesses, choose the product each one runs and compare their numbers.",Overview:"Leads, sales and payments for the selected period.",Leads:"Capture every inquiry and follow it through to a sale.",Sales:"Record purchases and track the payments you receive.",Appointments:"Plan and confirm customer bookings.",Reports:"Leads, revenue and customers for the selected period.",Messages:"Send WhatsApp messages to customers who opted in.",Customers:"Everyone who has bought from or visited your business.",Cars:"Vehicles linked to your customers.",Visits:"Check cars in and out and see what is on site.",Team:"People who can sign in to this business.","Import & export":"Bring in records from a spreadsheet or download what you have.",Settings:"Business details, services and connected channels.",Profile:"Your account details and password."};
const isNetworkFailure=(error:unknown)=>error instanceof TypeError||(error instanceof Error&&["AuthRetryableFetchError","FetchError"].includes(error.name));
const currentMonthRange=()=>{
 const today=new Date(),date=(value:Date)=>`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}-${String(value.getDate()).padStart(2,"0")}`;
 return {from:`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-01`,to:date(today)};
};
export function Application(){
 const [store,setStore]=useState<Store|null>(null),[access,setAccess]=useState<Access|null>(null),[redirecting,setRedirecting]=useState(false),[page,setPage]=useState("Overview"),[role,setRole]=useState<Role>("platform_admin"),[business,setBusiness]=useState("all"),[from,setFrom]=useState(()=>currentMonthRange().from),[to,setTo]=useState(()=>currentMonthRange().to),[online,setOnline]=useState(true),[mobile,setMobile]=useState(false),[editing,setEditing]=useState<Entry|null>(null),[signed,setSigned]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[syncing,setSyncing]=useState(false),[accountEmail,setAccountEmail]=useState(""),[notice,setNotice]=useState("");
 const [currentUserId,setCurrentUserId]=useState("");
 const key=useRef(""),latest=useRef<Store|null>(null),latestUser=useRef(""),syncLock=useRef(false),syncPending=useRef(false);
 const commit=useCallback(async(s:Store)=>{const userId=key.current;await writeStore(userId,s);if(key.current!==userId)return;latest.current=s;latestUser.current=userId;setStore(s);},[]);
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   if(!backend)throw Error("Authentication is not connected.");
   // Offline reloads cannot reach Supabase auth. The last verified account is
   // remembered so the workspace still opens from this device.
   let session: {user:{id:string;email?:string;user_metadata?:Record<string,unknown>}}|null=null,authError:unknown=null;
   try{const result=await backend.auth.getSession();session=result.data.session;authError=result.error;}catch(e){authError=e;}
   const canRestore=!navigator.onLine||isNetworkFailure(authError);
   const userId=session?.user.id??(canRestore?localStorage.getItem(LAST_USER):null)??"";
   if(!userId){setSigned(false);if(authError&&navigator.onLine)throw authError;return;}
   key.current=userId;setCurrentUserId(userId);setAccountEmail(session?.user.email??"");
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
   // Unsynced appointments survive a reload the same way unsynced leads do.
   const pendingAppts=cached?.appointments?.filter(a=>a.sync==="device"&&result.store.businesses.some(b=>b.id===a.business_id))??[];
   result.store.appointments=[...pendingAppts,...(result.store.appointments??[]).filter(a=>!pendingAppts.some(p=>p.id===a.id))];
   // The display name lives in the on-device cache (see Settings); keep it across reloads.
   const meta=session.user.user_metadata??{},fallbackName=String(meta.full_name||meta.name||(session.user.email?.split("@")[0]??"")).trim();
   result.store.profile=cached?.profile&&cached.profile!=="Your account"?cached.profile:(fallbackName||result.store.profile);
   localStorage.setItem(LAST_USER,session.user.id);
   await writeAccess(key.current,{userId:session.user.id,role:result.role,access:result.access,verifiedAt:new Date().toISOString()});
   await commit(result.store);setRole(result.role);setSigned(true);setOnline(true);setNotice("");
   if(result.role!=="platform_admin")for(const b of result.store.businesses)if(b.module!=="hms"&&autoSmsDue(b.id))void runAutomaticSms(b.id);
  }catch(e){setError(e instanceof Error?e.message:"Could not load the workspace");}
  finally{setLoading(false)}
 },[commit]);
 useEffect(()=>{const timer=setTimeout(()=>{void load();setOnline(navigator.onLine)},0);const update=()=>setOnline(navigator.onLine);window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{clearTimeout(timer);window.removeEventListener("online",update);window.removeEventListener("offline",update)}},[load]);
 const sync=useCallback(async()=>{if(!backend||!navigator.onLine)return;const syncUserId=key.current,syncStore=latest.current;if(!syncUserId||latestUser.current!==syncUserId||!syncStore)return;if(syncLock.current){syncPending.current=true;return;}syncLock.current=true;setSyncing(true);
  const automotiveBusinessIds=syncStore.businesses.filter(v=>v.module==="automotive").map(v=>v.id);
  // One refused record must not hold back the rest; losing the connection stops the run.
  const refused:string[]=[],refusedEntries=new Map<string,string>(),refusedAppointments=new Map<string,string>(),smsBusinesses=new Set<string>();const attempt=async<T,>(name:string,send:()=>Promise<T>)=>{try{return {sent:true as const,value:await send()}}catch(e){if(!isRefusal(e))throw e;refused.push(`${name}: ${syncMessage(e)}`);return {sent:false as const}}};
  let failed=false,failure:unknown;
  const sendEntries=async(kind:Entry["kind"])=>{for(const item of latest.current?.entries.filter(e=>e.sync==="device"&&e.kind===kind)??[]){if(key.current!==syncUserId||latestUser.current!==syncUserId)return;const snapshot=JSON.stringify(item);if(refusedEntries.get(item.id)===snapshot)continue;const result=await attempt(item.customer_name,()=>sendEntry(item));if(!result.sent){refusedEntries.set(item.id,snapshot);continue;}refusedEntries.delete(item.id);const invoice=result.value,current=latest.current;if(current&&key.current===syncUserId&&latestUser.current===syncUserId)await commit({...current,entries:current.entries.map(e=>e.id!==item.id?e:{...e,...(invoice?{invoice_number:invoice}:{}),...(JSON.stringify(e)===snapshot?{sync:"server" as const}:{})})});}};
  try{do{syncPending.current=false;try{
   await sendEntries("lead");
   for(const businessId of automotiveBusinessIds){if(key.current!==syncUserId||latestUser.current!==syncUserId)break;await autoDrain(businessId,syncUserId);}
   await sendEntries("sale");
   for(const item of latest.current?.appointments.filter(a=>a.sync==="device")??[]){if(key.current!==syncUserId||latestUser.current!==syncUserId)break;const snapshot=JSON.stringify(item);if(refusedAppointments.get(item.id)===snapshot)continue;if(!(await attempt(item.customer_name,()=>sendAppointment(item))).sent){refusedAppointments.set(item.id,snapshot);continue;}refusedAppointments.delete(item.id);smsBusinesses.add(item.business_id);const current=latest.current;if(current&&key.current===syncUserId&&latestUser.current===syncUserId)await commit({...current,appointments:current.appointments.map(a=>a.id===item.id&&JSON.stringify(a)===snapshot?{...a,sync:"server"}:a)});}failed=false;
  }catch(e){failed=true;failure=e;}}while(syncPending.current);if(failed)setError(syncMessage(failure));else{setError(refused.length?`${refused.length===1?"1 record was not accepted and stays":`${refused.length} records were not accepted and stay`} on this device. ${refused.slice(0,3).join(" ")}`:"");
  }
  // A booking that reached the server gets its SMS confirmation, if the business turned them on.
  for(const b of smsBusinesses)void runAutomaticSms(b);
  if(!failed){
  // Lead conversions queued offline wait for their lead; let them retry now.
  window.dispatchEvent(new Event("leadsync:entries-synced"));}}finally{syncLock.current=false;setSyncing(false)}},[commit]);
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
   const pendingAppts=(current.appointments??[]).filter(a=>a.sync==="device");
   result.store.appointments=[...pendingAppts,...(result.store.appointments??[]).filter(a=>!pendingAppts.some(p=>p.id===a.id))];
   result.store.profile=current.profile;
   await commit(result.store);
   if(key.current!==userId||!latest.current)return;
   setRole(result.role);setAccess(result.access);setNotice("");
  }catch{/* still offline or the server is unreachable; keep the device copy */}
 },[commit]);
 useEffect(()=>{if(!online||!signed)return;const timer=setTimeout(()=>{void sync().then(()=>pull())},0);return()=>clearTimeout(timer)},[online,signed,sync,pull]);
 async function saveEntries(input:Entry[]){const current=latest.current;if(!current)return;
  // A sale closes the customer's open leads in that business (matched by phone),
  // so the pipeline reflects who has actually bought.
  const won=input.filter(e=>e.kind==="sale").flatMap(sale=>current.entries.filter(l=>l.kind==="lead"&&l.business_id===sale.business_id&&l.status!=="closed"&&phoneKey(l.phone)&&phoneKey(l.phone)===phoneKey(sale.phone)&&!input.some(x=>x.id===l.id)).map(l=>({...l,status:"closed"})));
  const items=[...input,...won.filter((l,i)=>won.findIndex(x=>x.id===l.id)===i)];const ids=new Set(items.map(e=>e.id));await commit({...current,entries:[...items.map(e=>({...e,sync:"device" as const})),...current.entries.filter(e=>!ids.has(e.id))]});const label=input.length>1?`${input.length} records saved`:input[0]?.kind==="sale"?"Sale saved":"Lead saved";if(navigator.onLine)toast.success(label);else toast.success(label,{description:"It will upload when you are back online."});void sync();}
 async function saveAppointments(items:Appointment[],lead?:Entry){const current=latest.current;if(!current)return;
  // Booking moves a brand-new lead forward to "qualified".
  const linked=items.filter(a=>a.lead_id&&a.status!=="cancelled"&&!current.appointments?.some(x=>x.id===a.id)).map(a=>current.entries.find(e=>e.id===a.lead_id&&e.status==="new")).filter((e):e is Entry=>!!e).map(e=>({...e,status:"qualified",sync:"device" as const}));
  const changed=[...(lead?[lead]:[]),...linked];const ids=new Set(items.map(a=>a.id));
  await commit({...current,appointments:[...items.map(a=>({...a,sync:"device" as const})),...(current.appointments??[]).filter(a=>!ids.has(a.id))],entries:[...changed,...current.entries.filter(e=>!changed.some(c=>c.id===e.id))]});void sync();}
 if(loading||redirecting)return <main className="loading"><Skeleton className="h-12 w-64"/><div className="metrics">{[1,2,3,4].map(i=><Skeleton key={i} className="h-40"/>)}</div><Skeleton className="h-80"/></main>;
 if(!signed||!store)return <Auth onSignedIn={()=>void load()} message={error}/>;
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
 const customerTypeFor=(businessId:string,phone:string,excludeId:string):Entry["customer_type"]=>store.entries.some(e=>e.kind==="sale"&&e.id!==excludeId&&e.business_id===businessId&&phoneKey(e.phone)===phoneKey(phone))?"recurring":"new";
 // A car arriving fulfils that customer's booking for today.
 const markArrived=(b:Business,phone:string)=>{const today=zonedDay(new Date(),b.timezone);const due=(store.appointments??[]).filter(a=>a.business_id===b.id&&(a.status==="requested"||a.status==="confirmed")&&phoneKey(a.phone)===phoneKey(phone)&&zonedDay(a.date_time,b.timezone)===today);if(due.length)void saveAppointments(due.map(a=>({...a,status:"served" as const})));};
 const recordSale=(d:SaleDraft)=>{const b=store.businesses.find(x=>x.id===d.businessId);if(!b)return;const blank=blankEntry(b.id,"sale",b.timezone);setEditing({...blank,customer_name:d.customerName,phone:d.phone,product_or_service:d.serviceName,customer_type:customerTypeFor(b.id,d.phone,blank.id),payment_method:"Cash",vehicle:{make:d.make,model:d.model,registration:d.registration,carId:d.carId,customerId:d.customerId}});};
 const allowed=store.businesses.filter(b=>b.module!=="hms");
 const selected=allowed.filter(b=>business==="all"||business===b.id);
 const canSelectBusiness=isPlatform||allowed.length>1;
 const entries=store.entries.filter(e=>selected.some(b=>b.id===e.business_id)&&(!from||e.date>=from)&&(!to||e.date<=to));
 const rolePages:Record<Role,string[]>={platform_admin:["Overview","Platform","Leads","Sales","Import & export"],client_admin:["Overview","Reports","Leads","Sales","Appointments","Messages","Team","Import & export","Settings"],receptionist:["Leads","Sales","Appointments","Messages"]};
 const automotive=selected.filter(b=>b.module==="automotive");
 if(!isPlatform&&automotive.length)rolePages[role].push("Customers","Cars","Visits");
 const nav=menu.filter(m=>rolePages[role].includes(m.name)).map(m=>({...m,label:m.name==="Platform"?(isPlatform?"Businesses":"Platform"):m.name==="Overview"?"Dashboard":m.name==="Team"?"Staff":m.name==="Settings"&&role==="client_admin"?"Business settings":m.name==="Profile"?"My profile":m.name}));
 const active=page==="Profile"||nav.some(n=>n.name===page)?page:nav[0]?.name??"Leads",pending=(store.entries.filter(e=>e.sync==="device").length)+(store.appointments?.filter(a=>a.sync==="device").length??0);
 // The Businesses page reports every tenant, so it must not inherit the
 // LeadSync-only filter in `entries`: a tenant switched to Clinic / HMS keeps
 // its recorded leads and sales, and hiding them made the report read 0.
 const platformEntries=store.entries.filter(e=>(!from||e.date>=from)&&(!to||e.date<=to));
 const accountName=store.profile;
 const workspaceName=isPlatform?"Platform owner":selected.length>1?"Multiple businesses":selected[0]?.name??"Assigned business";
 function navigate(name:string){setPage(name);setMobile(false)}
 const navigation=<><div className="brand"><span className="brand-symbol"><ArrowUpRight weight="bold"/></span>LeadSync</div><div className="workspace-label">{workspaceName}</div><nav aria-label="Main navigation">{[...new Set(nav.map(m=>m.group))].map(group=><div key={group} className="nav-group">{nav.length>6&&<p className="nav-group-label">{group}</p>}{nav.filter(m=>m.group===group).map(m=><Button key={m.name} className={`nav-link ${active===m.name?"selected":""}`} variant="ghost" onClick={()=>navigate(m.name)} aria-current={active===m.name?"page":undefined}><m.icon size={18} weight={active===m.name?"fill":"regular"}/>{m.label}{m.name==="Leads"&&<span className="nav-count">{entries.filter(e=>e.kind==="lead").length}</span>}</Button>)}</div>)}</nav>{access?.hms&&<div className="product-switch"><p className="workspace-label">Other products</p><Link className="nav-link flex items-center" href="/hms"><Stethoscope size={20}/>Clinic / HMS</Link></div>}<div className="sidebar-bottom">{pending>0||!online?<div className="sync-box"><strong>{pending?`${pending} change${pending===1?"":"s"} waiting to sync`:"Working offline"}</strong><p>{online?"These will upload automatically.":"Changes save here and upload when you reconnect."}</p>{online&&pending>0&&<Button variant="outline" size="sm" disabled={syncing} onClick={()=>void sync()}>{syncing?"Syncing…":"Sync now"}</Button>}</div>:<p className="sync-ok">All changes saved</p>}<div className="account"><span className="avatar">{accountName.split(/\s+/).filter(Boolean).map(s=>s[0]).slice(0,2).join("").toUpperCase()}</span><div><strong>{accountName}</strong><p>{roleLabel[role]}</p></div><DropdownMenu><DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Account menu"/>}><DotsThreeVertical/></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onClick={()=>navigate("Profile")}>My profile</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onClick={async()=>{key.current="";latestUser.current="";setCurrentUserId("");if(backend){const {error}=await backend.auth.signOut({scope:"local"});if(error)setError(error.message);}localStorage.removeItem(LAST_USER);setSigned(false);setStore(null);setAccess(null);latest.current=null;void load();}}>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div></div></>;
 return <><a href="#main" className="skip">Skip to content</a><aside className="desktop-sidebar">{navigation}</aside><Dialog open={mobile} onOpenChange={setMobile}><DialogContent placement="drawer" className="mobile-drawer"><DialogTitle className="sr-only">Navigation</DialogTitle><DialogDescription className="sr-only">Choose a screen</DialogDescription>{navigation}</DialogContent></Dialog><div className="app-main"><header className="topbar"><Button variant="ghost" size="icon" className="mobile-toggle" aria-label="Open navigation" onClick={()=>setMobile(true)}><List/></Button><span className="breadcrumb">{workspaceName} <span>/</span> <strong>{active==="Profile"?"My profile":nav.find(n=>n.name===active)?.label??active}</strong></span><div className={`network ${online?"":"offline"}`}>{online?<WifiHigh/>:<WifiSlash/>}{online?"Online":"Offline"}</div></header><main id="main" className="content"><div className="page-title"><div><h1>{active==="Profile"?"My profile":nav.find(n=>n.name===active)?.label??active}</h1><p className="muted">{pageCopy[active]??""}</p></div>{["Overview","Leads","Sales"].includes(active)&&!isPlatform&&<Button disabled={!allowed.length} onClick={()=>{const b=selected[0]??allowed[0];setEditing(blankEntry(b.id,active==="Sales"?"sale":"lead",b.timezone));}}><Plus/>Add {active==="Sales"?"sale":"lead"}</Button>}</div>
 {!online&&<Alert><WifiSlash/><AlertTitle>You are offline</AlertTitle><AlertDescription>{notice||"You can keep recording leads and sales. They are kept on this device and upload when the connection returns."}</AlertDescription></Alert>}{error&&<Alert variant="destructive"><AlertTitle>Something needs attention</AlertTitle><AlertDescription><p>{error}</p>{pending>0&&<Button className="mt-2" size="sm" variant="outline" onClick={()=>void sync()}>Try sync again</Button>}</AlertDescription></Alert>}
 <div className="filters">
  {canSelectBusiness&&!["Platform","Settings","Profile","Team","Appointments"].includes(active)&&<Choice label="Business" value={business} options={[{value:"all",label:isPlatform?"All tenants":"All businesses"},...allowed.map(b=>({value:b.id,label:b.name}))]} onChange={setBusiness}/>}
  {["Platform","Overview","Reports","Leads","Sales","Import & export"].includes(active)&&<>
   <label className="field">From<Input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="field">To<Input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
   <Button variant="ghost" onClick={()=>{const range=currentMonthRange();setFrom(range.from);setTo(range.to);setBusiness("all")}}>Reset filters</Button>
  </>}
 </div>
 {["Customers","Cars","Visits"].includes(active)&&automotive.map(b=><section className="stack" key={b.id}>{automotive.length>1&&<h2 className="section-heading">{b.name}</h2>}<AutomotivePanel key={`${b.id}-${active}-${currentUserId}`} business={b} page={active} entries={store.entries.filter(e=>e.business_id===b.id)} online={online} role={role} userId={currentUserId} onCheckedIn={phone=>markArrived(b,phone)} onRecordSale={recordSale}/></section>)}
 {active==="Platform"&&<Platform store={store} entries={platformEntries} commit={commit}/>}{allowed.length>0&&active==="Overview"&&<Dashboard multiBusiness={isPlatform||selected.length>1} entries={entries} businesses={selected}/>}{allowed.length>0&&["Overview","Leads","Sales"].includes(active)&&<Records showPayments={active!=="Leads"} showBusiness={isPlatform||allowed.length>1} entries={entries.filter(e=>active==="Overview"||e.kind===(active==="Leads"?"lead":"sale"))} businesses={allowed} onEdit={isPlatform?undefined:setEditing} role={role} userId={currentUserId}/>}{!allowed.length&&["Overview","Leads","Sales"].includes(active)&&<div className="empty"><h3>No LeadSync workspace</h3><p>{access?.hms?"Your clinic workspace holds your records. LeadSync needs a business assigned by the platform owner.":"The platform owner has not assigned a business to this account yet."}</p>{access?.hms?<Link href="/hms">Open Clinic / HMS</Link>:<Link href="/">Refresh</Link>}</div>}{active==="Reports"&&allowed.length>0&&<Reports entries={entries} businesses={selected}/>}{active==="Appointments"&&allowed.length>0&&<Appointments businesses={allowed} appointments={store.appointments??[]} entries={store.entries} save={saveAppointments} userId={currentUserId}/>}{active==="Messages"&&selected.map(b=><section key={b.id} className="stack">{selected.length>1&&<h2 className="section-heading">{b.name}</h2>}<SmsPanel businessId={b.id} businessName={b.name} contacts={store.entries.filter(e=>e.business_id===b.id&&e.whatsapp_consent).map(e=>({name:e.customer_name,phone:e.phone,group:e.kind==="sale"?"Customers":"Leads",date:e.date}))}/><MessagesWorkspace business={b} entries={store.entries} role={role}/></section>)}{active==="Profile"&&<ProfilePage store={store} commit={commit} email={accountEmail} role={role}/>}{["Businesses","Team"].includes(active)&&<Management key={active} page={active} store={{...store,businesses:allowed}} commit={commitManagement}/>}{active==="Settings"&&role==="client_admin"&&selected.map(b=><section key={b.id} className="stack">{selected.length>1&&<h2 className="section-heading">{b.name}</h2>}<BusinessSettings business={b} store={store} commit={commitManagement} commitBusiness={commitBusiness}/></section>)}{active==="Import & export"&&allowed.length>0&&<Imports key={`${role}-${business}`} canChooseBusiness={isPlatform||selected.length>1} canImport={!isPlatform} entries={entries} businesses={selected} onImport={saveEntries}/>}<footer><span>LeadSync</span><span>© {new Date().getFullYear()}</span></footer></main></div>{editing&&<RecordForm isNew={!store.entries.some(e=>e.id===editing.id)} customerTypeFor={customerTypeFor} canChooseBusiness={isPlatform||selected.length>1} key={editing.id} initial={editing} businesses={selected.some(b=>b.id===editing.business_id)?selected:allowed} onClose={()=>setEditing(null)} onSave={e=>saveEntries([e])}/>}<Toaster richColors position="bottom-right"/></>;
}







