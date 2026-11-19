import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const filename=fileURLToPath(new URL('../src/lib/server/tenant-invitations.ts',import.meta.url));
const compiled=new Module(filename);compiled.paths=modulePaths();
function modulePaths(){return require.resolve.paths('zod')}
compiled._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {processInvitation,InvitationError}=compiled.exports;
const input={tenantId:'12345678-1234-4234-8234-123456789abc',name:'Test Admin',email:'admin@example.com'};
function request(body=input,token=true){return new Request('https://example.com/api',{method:'POST',headers:token?{authorization:'Bearer session'}:{},body:JSON.stringify(body)})}
function fixture(overrides={}){const calls=[];return {calls,services:{authorize:async()=>{calls.push('authorize');return 'actor'},ready:()=>{},findUser:async()=>null,assign:async(actor,data,id,validate)=>{assert.equal(actor,'actor');assert.equal(data.tenantId,input.tenantId);calls.push(validate?'validate':'assign')},invite:async()=>{calls.push('email');return {id:'recipient'}},...overrides}}}
test('unauthenticated request cannot send email',async()=>{const f=fixture();await assert.rejects(processInvitation(request(input,false),f.services),{status:401});assert.deepEqual(f.calls,[])});
test('non-platform caller cannot send email',async()=>{const f=fixture({authorize:async()=>{throw new InvitationError('Forbidden',403)}});await assert.rejects(processInvitation(request(),f.services),{status:403});assert.deepEqual(f.calls,[])});
test('invalid input cannot send email',async()=>{const f=fixture();await assert.rejects(processInvitation(request({...input,email:'invalid'}),f.services));assert.deepEqual(f.calls,['authorize'])});
test('existing account requires explicit consent',async()=>{const f=fixture({findUser:async()=>({id:'existing'})});await assert.rejects(processInvitation(request(),f.services),{code:'existing_account'});assert.deepEqual(f.calls,['authorize'])});
test('existing account gets access without email',async()=>{const f=fixture({findUser:async()=>({id:'existing'})});const result=await processInvitation(request({...input,grantExisting:true}),f.services);assert.equal(result.status,'access_granted');assert.deepEqual(f.calls,['authorize','validate','assign'])});
test('preflight failure prevents email',async()=>{const f=fixture({assign:async()=>{throw new InvitationError('Setup missing',503)}});await assert.rejects(processInvitation(request(),f.services),{status:503});assert.deepEqual(f.calls,['authorize'])});
test('provider failure prevents assignment',async()=>{const f=fixture({invite:async()=>{throw new InvitationError('Provider unavailable',502)}});await assert.rejects(processInvitation(request(),f.services),{status:502});assert.deepEqual(f.calls,['authorize','validate'])});
test('post-email assignment failure reports partial outcome',async()=>{const f=fixture({assign:async(a,b,c,validate)=>{if(!validate)throw Error('database offline')}});await assert.rejects(processInvitation(request(),f.services),{code:'assignment_pending'});assert.deepEqual(f.calls,['authorize','email'])});
test('new invitation validates before email and assigns afterwards',async()=>{const f=fixture();assert.equal((await processInvitation(request(),f.services)).status,'invitation_sent');assert.deepEqual(f.calls,['authorize','validate','email','assign'])});
