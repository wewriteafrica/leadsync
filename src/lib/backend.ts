import { createClient } from "@supabase/supabase-js";
import type { Entry, Store, Role, Appointment } from "./model";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const backend=url&&key?createClient(url,key):null;
// Which products an account may open. Resolved once after sign in so the single
// login page can send the person to the right workspace.
export type Access={platform:boolean;leadsync:boolean;hms:boolean};
export async function fetchStore(userId:string):Promise<{store:Store;role:Role|null;access:Access}>{
 if(!backend)throw Error("Supabase is not configured");
 const [b,m,l,s,a]=(await Promise.all([backend.from("businesses").select("*"),backend.from("business_members").select("*").eq("user_id",userId),backend.from("leads").select("*"),backend.from("sales").select("*"),backend.from("appointments").select("*")]));
 for(const r of [b,m,l,s])if(r.error)throw r.error;
 const appointments:Appointment[]=a.error?[]:(a.data??[]).map(v=>({...v,sync:"server"} as Appointment));
 // Both probes tolerate a missing table so an un-migrated project still works.
 const [owner,clinic]=await Promise.all([backend.from("platform_admins").select("user_id").eq("user_id",userId).maybeSingle(),backend.from("hms_members").select("role").eq("user_id",userId).eq("active",true).maybeSingle()]);
 const platform=!owner.error&&!!owner.data,hasBusiness=!!m.data?.length,hms=!clinic.error&&!!clinic.data;
 if(!platform&&!hasBusiness&&!hms)throw Error("Your account has no workspace assigned yet. Ask the platform owner to add you to a business or a clinic.");
 const role:Role|null=platform?"platform_admin":m.data?.some(v=>v.role==="client_admin")?"client_admin":hasBusiness?"receptionist":null;
 const entries:Entry[]=[...(l.data??[]).map(v=>({...v,kind:"lead",date:v.lead_date,total_amount:0,amount_paid:0,whatsapp_consent:v.whatsapp_consent??false,whatsapp_consent_at:v.whatsapp_consent_at??undefined})),...(s.data??[]).map(v=>({...v,kind:"sale",date:v.purchase_date,status:v.payment_status,whatsapp_consent:v.whatsapp_consent??false,whatsapp_consent_at:v.whatsapp_consent_at??undefined}))].map(v=>({source:"",notes:"",product_or_service:"",customer_type:"new",payment_method:"",total_amount:0,amount_paid:0,...v,sync:"server"})) as Entry[];
 const businesses=(b.data??[]).map(v=>({...v,module:v.module==="hms"?"hms" as const:v.module==="automotive"?"automotive" as const:"leadsync" as const}));
 return {role,access:{platform,leadsync:platform||hasBusiness,hms},store:{businesses,entries,staff:[],appointments,profile:"Your account"}};
}
export async function sendAppointment(appt:Appointment){
 if(!backend)throw Error("Server is not connected; this booking remains on this device");
 const {data:{user}}=await backend.auth.getUser();if(!user)throw Error("Sign in again to sync your bookings");
 const createdBy=!appt.created_by?user.id:appt.created_by;
 const {error}=await backend.from("appointments").upsert({id:appt.id,business_id:appt.business_id,customer_name:appt.customer_name,phone:appt.phone,service:appt.service,date_time:appt.date_time,status:appt.status,notes:appt.notes,lead_id:appt.lead_id??null,created_by:createdBy},{onConflict:"id"});
 if(error)throw error;
}
/** True when the server itself refused one record (database errors carry a code), not when it was unreachable. */
export const isRefusal=(e:unknown)=>typeof e==="object"&&e!==null&&!!(e as {code?:string}).code;
export const syncMessage=(e:unknown)=>{
 const {code,message=""}=(e??{}) as {code?:string;message?:string};
 if(code==="42501")return "You do not have permission to change this record.";
 return !message||(!code&&/fetch|network/i.test(message))?"Server sync failed. Records remain on this device.":message;
};
/** Uploads a record. Resolves to the invoice number the server gave a sale. */
export async function sendEntry(entry:Entry):Promise<number|null>{
 if(!backend)throw Error("Server is not connected; record remains on this device");
 const {data:{user}}=await backend.auth.getUser();if(!user)throw Error("Sign in again to sync your records");
 const createdBy=!entry.created_by||entry.created_by==="demo"?user.id:entry.created_by;
 const common={...(entry.vehicle?{vehicle:entry.vehicle}:{}),id:entry.id,business_id:entry.business_id,customer_name:entry.customer_name,phone:entry.phone,whatsapp_consent:!!entry.whatsapp_consent,whatsapp_consent_at:entry.whatsapp_consent?entry.whatsapp_consent_at??new Date().toISOString():null,created_by:createdBy};
 const payload: Record<string, unknown>=entry.kind==="lead"?{...common,lead_date:entry.date,source:entry.source,status:entry.status,notes:entry.notes}:{...common,purchase_date:entry.date,product_or_service:entry.product_or_service,customer_type:entry.customer_type,total_amount:entry.total_amount,amount_paid:entry.amount_paid,payment_status:entry.status,payment_method:entry.payment_method};
 // "*" rather than the column name, so saving still works before the invoice migration has run.
 const table=entry.kind==="lead"?"leads":"sales";
 // Edit first, then create. An upsert is checked against the "create" rule, which
 // only accepts your own records, so an admin could never save a colleague's.
 // The original author is kept on edits.
 const edits={...payload};delete edits.id;delete edits.created_by;
 let {data,error}=await backend.from(table).update(edits).eq("id",entry.id).select("*").maybeSingle();
 if(!error&&!data)({data,error}=await backend.from(table).upsert(payload,{onConflict:"id"}).select("*").maybeSingle());
 if(error){
  // The consent columns were added recently. A request that mentions them can
  // mean (a) the migration truly has not run, or (b) PostgREST is still using
  // a stale schema cache while the new columns load. Treat it as recoverable:
  // the record stays queued and Retry sync clears it once the schema settles.
  if(/whatsapp_consent/i.test(error.message))throw Error("A record could not sync yet because the WhatsApp consent columns are not ready on the server. If you have not run 202611260001_whatsapp_messaging.sql, run it now; otherwise Retry sync in a moment.");
  throw error;
 }
 return (data as {invoice_number?:number|null}|null)?.invoice_number??null;
}

