import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),ts=require('typescript');
const filename=new URL('../src/lib/hms/domain.ts',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');
const compiled=new Module(filename);compiled.paths=require.resolve.paths('zod');compiled._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {applyCommand}=compiled.exports;
const admin={id:'admin',name:'Admin',role:'admin'},receptionist={id:'staff',name:'Staff',role:'receptionist'};
function state(){return {version:1,name:'Clinic',folderFee:0,patients:[{id:'patient'}],staff:[{id:'doctor',active:true,role:'doctor'}],appointments:[],visits:[],companies:[],insurers:[],charges:[],audit:[],services:[{id:'consult',name:'Consultation',active:true}]}}
const booking={id:'appointment',patientId:'patient',doctorId:'doctor',serviceId:'consult',reason:'Review symptoms',start:'2026-11-20T09:00:00Z',minutes:30};
const save=(data)=>({id:crypto.randomUUID(),type:'service.save',data});
test('only clinic administrators manage services',()=>{assert.throws(()=>applyCommand(state(),save({id:'new',name:'Lab',active:true}),receptionist),/role/)});
test('catalogue names are trimmed and unique ignoring case',()=>{const s=applyCommand(state(),save({id:'new',name:'  Lab  ',active:true}),admin);assert.equal(s.services[1].name,'Lab');assert.throws(()=>applyCommand(s,save({id:'other',name:'lab',active:true}),admin),/already exists/)});
test('service from another clinic cannot be booked',()=>{assert.throws(()=>applyCommand({...state(),services:[]},{id:'cmd',type:'appointment.save',data:booking},receptionist),/active service/)});
test('new booking rejects inactive service',()=>{const s=state();s.services[0].active=false;assert.throws(()=>applyCommand(s,{id:'cmd',type:'appointment.save',data:booking},receptionist),/active service/)});
test('booking stores service name independently of catalogue renaming',()=>{const booked=applyCommand(state(),{id:'book',type:'appointment.save',data:booking},receptionist);const renamed=applyCommand(booked,save({id:'consult',name:'General consultation',active:true}),admin);assert.equal(renamed.appointments[0].serviceName,'Consultation');assert.equal(renamed.appointments[0].reason,'Review symptoms')});
test('booked service remains valid at check-in after deactivation',()=>{let s=applyCommand(state(),{id:'book',type:'appointment.save',data:booking},receptionist);s=applyCommand(s,save({id:'consult',name:'Consultation',active:false}),admin);s=applyCommand(s,{id:'checkin',type:'visit.create',data:{id:'visit',patientId:'patient',doctorId:'doctor',appointmentId:'appointment',serviceId:'consult',reason:'Review symptoms',payer:{type:'self',providerId:'',memberNumber:'',expiry:''}}},receptionist,'2026-11-20T09:00:00Z');assert.equal(s.visits[0].serviceName,'Consultation');assert.equal(s.charges.length,0)});
test('old clinic documents can create their first catalogue',()=>{const s=state();delete s.services;assert.equal(applyCommand(s,save({id:'new',name:'Lab',active:true}),admin).services.length,1)});
