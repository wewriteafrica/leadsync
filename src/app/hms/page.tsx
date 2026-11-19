import type {Metadata} from 'next';
import {HmsApplication} from '@/components/hms/application';
export const metadata:Metadata={title:'LeadSync HMS | Clinic workspace',description:'Patient registration, appointments and outpatient queues.',robots:{index:false,follow:false}};
export default function HmsPage(){return <HmsApplication/>}
