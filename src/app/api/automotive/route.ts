import {createClient} from '@supabase/supabase-js';
import {applyAuto,commandSchema,type AutoState} from '@/lib/automotive/domain';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function handle(request:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key||!secret)return reply({error:'Automotive server setup is incomplete. Configure the server Supabase key.'},503);
 const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];if(!token)return reply({error:'Sign in to continue.'},401);
 const businessId=new URL(request.url).searchParams.get('business');if(!businessId||! /^[0-9a-f-]{36}$/i.test(businessId))return reply({error:'Select a business.'},400);
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const auth=createClient(url,key,options);const {data:{user},error}=await auth.auth.getUser(token);if(error?.name==='AuthRetryableFetchError')return reply({error:'The server could not be reached. Check your connection and try again.'},503);if(error||!user)return reply({error:'Sign in again.'},401);
 const db=createClient(url,secret,options);
 const member=await db.from('business_members').select('role').eq('user_id',user.id).eq('business_id',businessId).maybeSingle();
 if(member.error)return reply({error:'Could not verify business access.'},503);if(!member.data)return reply({error:'No access to this business.'},403);
 const tenant=await db.from('businesses').select('module').eq('id',businessId).single();if(tenant.error||tenant.data.module!=='automotive')return reply({error:'Automotive is not enabled for this business.'},403);
 const workspace=await db.from('automotive_workspaces').select('state,revision').eq('business_id',businessId).single();
 if(workspace.error)return reply({error:'Automotive database setup is incomplete. Apply the automotive setup SQL.'},503);
 const catalogue=await db.from('tenant_services').select('id,name,active').eq('business_id',businessId);if(catalogue.error)return reply({error:'Service catalogue setup is incomplete.'},503);
 if(request.method==='GET')return reply({state:workspace.data.state,services:catalogue.data});
 try{
  const raw=await request.text();if(raw.length>20000)return reply({error:'Request too large.'},413);
  const command=commandSchema.parse(JSON.parse(raw));let lead;
  if(command.type==='lead.convert'){
   // 425 only for a lead that is not on the server yet (it may still be uploading
   // from an offline device); database failures and access denials are not retryable.
   const found=await db.from('leads').select('id,customer_name,phone,created_by').eq('business_id',businessId).eq('id',command.data.leadId).maybeSingle();
   if(found.error)return reply({error:'Could not look up the lead. Try again shortly.'},503);
   if(!found.data)return reply({error:'The lead has not reached the server yet. The conversion will be retried after it uploads.'},425);
   if(member.data.role==='receptionist'&&found.data.created_by!==user.id)return reply({error:'You can only convert leads you recorded.'},403);
   lead={id:found.data.id,customer_name:found.data.customer_name,phone:found.data.phone};
  }
  const state=workspace.data.state as AutoState,next=applyAuto(state,command,{id:user.id,role:member.data.role},catalogue.data,lead);
  if(next!==state){const saved=await db.from('automotive_workspaces').update({state:next,revision:workspace.data.revision+1}).eq('business_id',businessId).eq('revision',workspace.data.revision).select('revision').maybeSingle();if(saved.error)return reply({error:'Could not save automotive records.'},503);if(!saved.data)return reply({error:'Another staff member changed these records. Refresh and retry; your form is still open.'},409)}
  return reply({state:next,services:catalogue.data});
 }catch(cause){return reply({error:cause instanceof Error?cause.message:'Invalid request.'},400)}
}
export const GET=handle;export const POST=handle;
