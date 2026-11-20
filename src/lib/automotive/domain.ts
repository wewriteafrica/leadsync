import {z} from 'zod';
const id=z.uuid(),name=z.string().trim().min(1).max(120);
export const vehicleSchema=z.object({make:name,model:name,registration:z.string().trim().min(2).max(40).transform(v=>v.toUpperCase()),carId:z.uuid().optional(),customerId:z.uuid().optional()});
export type Vehicle=z.infer<typeof vehicleSchema>;
export type Customer={id:string;name:string;phone:string};
export type Car=Vehicle&{id:string;customerId:string};
export type Visit={id:string;carId:string;customerId:string;customerName:string;registration:string;make:string;model:string;serviceId:string;serviceName:string;inAt:string;outAt:string;createdBy:string;closedBy:string};
export type AutoState={customers:Customer[];cars:Car[];visits:Visit[];commands:string[];convertedLeads:string[]};
export type Service={id:string;name:string;active:boolean};
export const emptyAuto=():AutoState=>({customers:[],cars:[],visits:[],commands:[],convertedLeads:[]});
const customer=z.object({id,name:name.min(2),phone:z.string().trim().regex(/^\+?[\d ()-]{7,30}$/,'Enter a valid phone number')});
export const commandSchema=z.discriminatedUnion('type',[
 z.object({id,type:z.literal('customer.save'),data:customer}),
 z.object({id,type:z.literal('car.save'),data:vehicleSchema.extend({id,customerId:id})}),
 z.object({id,type:z.literal('lead.convert'),data:z.object({leadId:id,customerId:id,carId:id,vehicle:vehicleSchema})}),
 z.object({id,type:z.literal('visit.in'),data:z.object({id,carId:id,serviceId:id,inAt:z.iso.datetime()})}),
 z.object({id,type:z.literal('visit.out'),data:z.object({id})})
]);
export type AutoCommand=z.infer<typeof commandSchema>;
export const registrationKey=(value:string)=>value.toUpperCase().replace(/[\s-]/g,'');
const phoneKey=(value:string)=>value.replace(/[^0-9]/g,'');
export function applyAuto(state:AutoState,raw:unknown,actor:{id:string;role:string},services:Service[],lead?:{id:string;customer_name:string;phone:string},now=new Date().toISOString()):AutoState{
 if(!['client_admin','receptionist'].includes(actor.role))throw Error('Your role cannot change automotive records.');
 const c=commandSchema.parse(raw);if(state.commands.includes(c.id))return state;
 const s=structuredClone(state);
 function putCar(car:Car){
  if(!registrationKey(car.registration))throw Error('Enter a registration number.');
  if(!s.customers.some(v=>v.id===car.customerId))throw Error('Select a customer in this business.');
  const old=s.cars.find(v=>v.id===car.id);if(old&&old.customerId!==car.customerId)throw Error('A car cannot be moved to another customer.');
  if(s.cars.some(v=>v.id!==car.id&&registrationKey(v.registration)===registrationKey(car.registration)))throw Error('This registration number already belongs to a car. Select the existing car.');
  s.cars=[...s.cars.filter(v=>v.id!==car.id),car];
 }
 switch(c.type){
 case 'customer.save':
  if(s.customers.some(v=>v.id!==c.data.id&&phoneKey(v.phone)===phoneKey(c.data.phone)))throw Error('A customer with this phone already exists. Add another car to that customer.');
  s.customers=[...s.customers.filter(v=>v.id!==c.data.id),c.data];break;
 case 'car.save':putCar(c.data);break;
 case 'lead.convert':{
  if(!lead||lead.id!==c.data.leadId)throw Error('The lead must be synced and belong to this business.');
  if(s.convertedLeads.includes(lead.id))throw Error('This lead is already converted.');
  const existing=s.customers.find(v=>phoneKey(v.phone)===phoneKey(lead.phone));
  const target=existing?.id??c.data.customerId;
  if(!existing){if(s.customers.some(v=>v.id===target))throw Error('Customer ID already exists.');s.customers.push(customer.parse({id:target,name:lead.customer_name,phone:lead.phone}))}
  const sameCar=s.cars.find(v=>registrationKey(v.registration)===registrationKey(c.data.vehicle.registration));
  if(sameCar){if(sameCar.customerId!==target)throw Error('This car belongs to another customer.');}
  else {if(s.cars.some(v=>v.id===c.data.carId))throw Error('Car ID already exists.');putCar({...c.data.vehicle,id:c.data.carId,customerId:target})}
  s.convertedLeads.push(lead.id);break;
 }
 case 'visit.in':{
  if(s.visits.some(v=>v.id===c.data.id))throw Error('This visit already exists.');
  const car=s.cars.find(v=>v.id===c.data.carId);if(!car)throw Error('Select a car in this business.');
  if(s.visits.some(v=>v.carId===car.id&&!v.outAt))throw Error('This car is already checked in. Mark its current visit Out first.');
  const service=services.find(v=>v.id===c.data.serviceId&&v.active);if(!service)throw Error('Select an active service from this business.');
  if(Date.parse(c.data.inAt)>Date.parse(now))throw Error('Arrival cannot be in the future.');
  if(s.visits.some(v=>v.carId===car.id&&v.outAt&&Date.parse(v.outAt)>Date.parse(c.data.inAt)))throw Error('Arrival overlaps a previous visit.');
  s.visits.push({...c.data,customerId:car.customerId,customerName:s.customers.find(v=>v.id===car.customerId)!.name,registration:car.registration,make:car.make,model:car.model,serviceName:service.name,outAt:'',createdBy:actor.id,closedBy:''});break;
 }
 case 'visit.out':{
  const v=s.visits.find(v=>v.id===c.data.id);if(!v)throw Error('Visit not found.');
  if(!v.outAt){if(Date.parse(now)<Date.parse(v.inAt))throw Error('Departure cannot be before arrival.');v.outAt=now;v.closedBy=actor.id}break;
 }
 }
 s.commands.push(c.id);return s;
}
