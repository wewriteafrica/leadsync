import {backend} from '@/lib/backend';
import type {AutoState,AutoCommand,Service} from './domain';
export class AutomotiveRequestError extends Error{
 constructor(message:string,readonly status:number){super(message);this.name='AutomotiveRequestError'}
}
export async function automotiveRequest(businessId:string,command?:AutoCommand,expectedUserId?:string):Promise<{state:AutoState;services:Service[]}>{
 if(!backend)throw Error('Authentication is not connected.');
 const {data,error}=await backend.auth.getSession();if(error)throw error;if(!data.session)throw Error('Sign in again.');
 if(expectedUserId&&data.session.user.id!==expectedUserId)throw Error('The signed-in account changed. Refresh and retry the automotive sync.');
 const response=await fetch(`/api/automotive?business=${encodeURIComponent(businessId)}`,{method:command?'POST':'GET',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},...(command?{body:JSON.stringify(command)}:{})});
 const result=await response.json();if(!response.ok)throw new AutomotiveRequestError(result.error||'Automotive request failed.',response.status);return result;
}
