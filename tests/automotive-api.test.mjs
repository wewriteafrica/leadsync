import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import * as domain from '../src/lib/automotive/domain.ts';
const require=createRequire(import.meta.url),ts=require('typescript');
const filename=fileURLToPath(new URL('../src/app/api/automotive/route.ts',import.meta.url));
const code=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const actor=randomUUID(),tenant=randomUUID(),leadId=randomUUID();
function fixture(options={}){
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test-public';process.env.SUPABASE_SECRET_KEY='test-secret';
 const calls=[],state=domain.emptyAuto();let saved;
 const db={from(table){const query={table,filters:{},operation:'select'};calls.push(query);const builder={select(){return builder},eq(key,value){query.filters[key]=value;return builder},update(value){query.operation='update';query.value=value;return builder},async single(){return resolve()},async maybeSingle(){return resolve()},then(yes,no){return Promise.resolve(resolve()).then(yes,no)}};
 function resolve(){
 if(table==='business_members')return {data:options.member===false?null:{role:options.role??'client_admin'},error:null};
 if(table==='businesses')return {data:{module:options.module??'automotive'},error:null};
 if(table==='automotive_workspaces'){if(query.operation==='update'){saved=query.value;return {data:options.conflict?null:{revision:1},error:null}}return {data:{state,revision:0},error:null}}
 if(table==='tenant_services')return {data:[],error:null};
 if(table==='leads')return {data:options.missingLead?null:{id:leadId,customer_name:'Ama Mensah',phone:'0241234567'},error:options.missingLead?{message:'not found'}:null};
 throw Error('Unexpected table '+table);
 }
 return builder}};
 const clients={createClient(url,key){return key==='test-public'?{auth:{getUser:async token=>{calls.push({auth:token});return {data:{user:options.invalidToken?null:{id:actor}},error:null}}}}:db}};
 const compiled=new Module(filename);compiled.paths=require.resolve.paths('zod');compiled.require=name=>name==='@supabase/supabase-js'?clients:name==='@/lib/automotive/domain'?domain:require(name);compiled._compile(code,filename);
 return {route:compiled.exports,calls,get saved(){return saved}};
}
const request=(body,token=true)=>new Request(`https://app.test/api/automotive?business=${tenant}`,{method:body?'POST':'GET',headers:token?{authorization:'Bearer test-token'}:{},...(body?{body:JSON.stringify(body)}:{})});
test('missing token and invalid session cannot read tenant data',async()=>{for(const [token,options] of [[false,{}],[true,{invalidToken:true}]]){const f=fixture(options);assert.equal((await f.route.GET(request(undefined,token))).status,401);assert.equal(f.calls.filter(c=>c.table).length,0)}});
test('membership is checked against authenticated user and requested tenant',async()=>{const f=fixture({member:false});assert.equal((await f.route.GET(request())).status,403);assert.deepEqual(f.calls.find(c=>c.table==='business_members').filters,{user_id:actor,business_id:tenant});assert.equal(f.calls.some(c=>c.table==='automotive_workspaces'),false)});
test('non-automotive tenant cannot access automotive document',async()=>{const f=fixture({module:'leadsync'});assert.equal((await f.route.GET(request())).status,403);assert.equal(f.calls.some(c=>c.table==='automotive_workspaces'),false)});
test('workspace and catalogue reads are restricted to tenant',async()=>{const f=fixture();assert.equal((await f.route.GET(request())).status,200);for(const table of ['automotive_workspaces','tenant_services'])assert.equal(f.calls.find(c=>c.table===table).filters.business_id,tenant)});
test('writes use revision compare-and-swap and surface conflicts',async()=>{const f=fixture({conflict:true});const response=await f.route.POST(request({id:randomUUID(),type:'customer.save',data:{id:randomUUID(),name:'Ama Mensah',phone:'0241234567'}}));assert.equal(response.status,409);const write=f.calls.find(c=>c.operation==='update');assert.deepEqual(write.filters,{business_id:tenant,revision:0});assert.equal(f.saved.revision,1)});
test('receptionist conversion preserves created_by restriction',async()=>{const f=fixture({role:'receptionist',missingLead:true});const response=await f.route.POST(request({id:randomUUID(),type:'lead.convert',data:{leadId,customerId:randomUUID(),carId:randomUUID(),vehicle:{make:'Toyota',model:'Corolla',registration:'GR-1-24'}}}));assert.equal(response.status,400);assert.deepEqual(f.calls.find(c=>c.table==='leads').filters,{business_id:tenant,id:leadId,created_by:actor});assert.equal(f.saved,undefined)});
