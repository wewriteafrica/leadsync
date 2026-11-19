import {test} from "node:test";
import assert from "node:assert/strict";
import {entrySchema,blankEntry,money,today} from "../src/lib/model.ts";
const sale=()=>({...blankEntry("business","sale"),customer_name:"Amina Yusuf",phone:"+1 202 555 0101",product_or_service:"Consultation",date:"2026-11-09",total_amount:125,amount_paid:50});
test("partial payments are accepted without equating value and collected revenue",()=>{const r=entrySchema.parse(sale());assert.equal(r.total_amount,125);assert.equal(r.amount_paid,50)});
test("overpayments and negative amounts are rejected",()=>{assert.equal(entrySchema.safeParse({...sale(),amount_paid:126}).success,false);assert.equal(entrySchema.safeParse({...sale(),total_amount:-1}).success,false)});
test("invalid calendar dates and missing service are rejected",()=>{assert.equal(entrySchema.safeParse({...sale(),date:"2026-02-30"}).success,false);assert.equal(entrySchema.safeParse({...sale(),product_or_service:""}).success,false)});
test("retry identity is stable and independent records get unique IDs",()=>{const a=sale();assert.equal(JSON.parse(JSON.stringify(a)).id,a.id);assert.notEqual(a.id,sale().id)});
test("currency formatting and business dates remain explicit",()=>{assert.match(money(123.45,"USD"),/123\.45/);assert.match(today("Pacific/Auckland"),/^\d{4}-\d{2}-\d{2}$/)});
