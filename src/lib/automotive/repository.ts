import {backend} from '@/lib/backend';
import type {AutoState,AutoCommand,Service} from './domain';
export async function automotiveRequest(businessId:string,command?:AutoCommand):Promise<{state:AutoState;services:Service[]}>{
 if(!backend)throw Error('Authentication is not connected.');
 const {data,error}=await backend.auth.getSession();if(error||!data.session)throw Error('Sign in again.');
 const response=await fetch(`/api/automotive?business=${encodeURIComponent(businessId)}`,{method:command?'POST':'GET',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},...(command?{body:JSON.stringify(command)}:{})});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Automotive request failed.');return result;
}
