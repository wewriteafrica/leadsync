import {createClient} from '@supabase/supabase-js';
import {InvitationError,processInvitation,type InvitationServices} from '@/lib/server/tenant-invitations';

export const dynamic='force-dynamic';
function services():InvitationServices{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const publicKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 const site=process.env.NEXT_PUBLIC_SITE_URL;
 // Never derive the invitation redirect from an untrusted request Host header.
 const admin=()=>{if(!url||!secret)throw new InvitationError('Server invitation credentials are not configured. Ask the platform operator to configure SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY.',503);return createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})};
 return {
  async authorize(token){
   if(!url||!publicKey)throw new InvitationError('Authentication is not configured.',503);
   const client=createClient(url,publicKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
   const {data:{user},error}=await client.auth.getUser(token);if(error||!user)throw new InvitationError('Your session has expired. Sign in again.',401);
   const owner=await client.from('platform_admins').select('user_id').eq('user_id',user.id).maybeSingle();
   if(owner.error||!owner.data)throw new InvitationError('Only Platform Admins can invite tenant administrators.',403);
   return user.id;
  },
  ready(){admin();if(!site)throw new InvitationError('Configure NEXT_PUBLIC_SITE_URL and allow its /accept-invitation URL in Supabase Auth before sending invitations.',503);try{const parsed=new URL(site);if(parsed.username||parsed.password||!['http:','https:'].includes(parsed.protocol)||(parsed.protocol==='http:'&&!['localhost','127.0.0.1'].includes(parsed.hostname)))throw Error()}catch{throw new InvitationError('NEXT_PUBLIC_SITE_URL must be an HTTPS app URL (or localhost for development).',503)}},
  async findUser(email){
   for(let page=1;page<=100;page++){
    const {data,error}=await admin().auth.admin.listUsers({page,perPage:1000});if(error)throw new InvitationError('Could not check existing accounts. No invitation was sent.',503);
    const user=data.users.find(u=>u.email?.toLowerCase()===email);if(user)return {id:user.id};if(data.users.length<1000)return null;
   }
   throw new InvitationError('Account directory is too large for this lookup. Ask the platform operator to provision the account.',503);
  },
  async assign(actor,input,userId,validateOnly){
   const {error}=await admin().rpc('assign_tenant_administrator',{p_actor:actor,p_tenant:input.tenantId,p_user:userId,p_name:input.name,p_validate_only:validateOnly});
   if(error){if(error.code==='PGRST202'||error.code==='42883')throw new InvitationError('Tenant invitation database setup is missing. Apply supabase/setup/tenant-administrator-invitations.sql before sending invitations.',503);if(['23505','P0001','42501'].includes(error.code))throw new InvitationError(error.message,409);throw new InvitationError('Tenant assignment could not be confirmed. Refresh the tenant and retry.',503)}
  },
  async invite(email,name){
   const {data,error}=await admin().auth.admin.inviteUserByEmail(email,{data:{full_name:name},redirectTo:new URL('/accept-invitation',site).toString()});
   if(error||!data.user){if(error?.status===429)throw new InvitationError('The email provider is rate limited. Wait before retrying.',429);throw new InvitationError('The email provider did not confirm an invitation. Check Supabase Auth email/SMTP settings and whether this email already has an account before retrying.',502)}
   return {id:data.user.id};
  },
 };
}
export async function POST(request:Request){try{return Response.json(await processInvitation(request,services()),{headers:{'Cache-Control':'no-store'}})}catch(error){const known=error instanceof InvitationError;return Response.json({error:known?error.message:'Invitation could not be confirmed. Please try again.',code:known?error.code:'unexpected_error'},{status:known?error.status:500,headers:{'Cache-Control':'no-store'}})}}
