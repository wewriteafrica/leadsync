import {z} from 'zod';

export const invitationSchema=z.object({tenantId:z.uuid(),name:z.string().trim().min(2).max(120),email:z.email().trim().toLowerCase(),grantExisting:z.boolean().default(false)});
export type InvitationInput=z.infer<typeof invitationSchema>;
export class InvitationError extends Error {constructor(message:string,public status=400,public code='invitation_error'){super(message)}}
export type InvitationServices={
 authorize:(token:string)=>Promise<string>;
 ready:()=>void;
 findUser:(email:string)=>Promise<{id:string}|null>;
 assign:(actorId:string,input:InvitationInput,userId:string|null,validateOnly:boolean)=>Promise<void>;
 invite:(email:string,name:string)=>Promise<{id:string}>;
};
export async function processInvitation(request:Request,services:InvitationServices){
 const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!token)throw new InvitationError('Sign in as a Platform Admin to continue.',401);
 const actor=await services.authorize(token);
 services.ready();
 const text=await request.text();if(text.length>4096)throw new InvitationError('Invitation request is too large.',413);
 let parsed:unknown;try{parsed=JSON.parse(text)}catch{throw new InvitationError('Invalid invitation request.')}
 const result=invitationSchema.safeParse(parsed);if(!result.success)throw new InvitationError('Enter a valid tenant, full name and email address.');
 const input=result.data;
 const existing=await services.findUser(input.email);
 if(existing&&!input.grantExisting)throw new InvitationError('This email already has an account. Select “Grant access to an existing account” to assign this tenant without changing their password or sending another invitation.',409,'existing_account');
 if(!existing&&input.grantExisting)throw new InvitationError('No account exists for that email. Clear the existing-account option to send an invitation.',409);
 // Check migration, ownership and conflicts BEFORE sending an email.
 await services.assign(actor,input,existing?.id??null,true);
 const user=existing??await services.invite(input.email,input.name);
 try{await services.assign(actor,input,user.id,false)}catch(error){
  if(!existing)throw new InvitationError('The invitation email was requested, but tenant access could not be assigned. No successful assignment is confirmed. Fix the setup error, then retry with “Grant access to an existing account”. Do not send another invitation.',503,'assignment_pending');
  throw error;
 }
 return {status:existing?'access_granted':'invitation_sent',message:existing?'Administrator access granted. They can sign in with their existing credentials; no email or password change was made.':'Invitation email requested and administrator access assigned. The recipient can use the email link to set their password. Check Supabase email logs if it does not arrive.'};
}
