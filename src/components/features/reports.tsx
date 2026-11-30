"use client";
import {type Entry,type Business,money} from "@/lib/model";
import {Badge} from "@/components/ui/badge";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "@/components/ui/card";
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from "@/components/ui/table";

const phoneKey=(v:string)=>v.replace(/[^0-9]/g,"");

export function Reports({entries,businesses}:{entries:Entry[];businesses:Business[]}){
 const leads=entries.filter(e=>e.kind==="lead"),sales=entries.filter(e=>e.kind==="sale");
 const biz=(id:string)=>businesses.find(b=>b.id===id);
 const currencies=[...new Set(businesses.map(b=>b.currency))];
 const totalV=(a:Entry[])=>currencies.map(c=>money(a.filter(e=>biz(e.business_id)?.currency===c).reduce((n,e)=>n+e.total_amount,0),c)).join(" · ")||"—";
 const totalP=(a:Entry[])=>currencies.map(c=>money(a.filter(e=>biz(e.business_id)?.currency===c).reduce((n,e)=>n+e.amount_paid,0),c)).join(" · ")||"—";
 // New / returning clients: distinct business+phone among sales of each type.
 const clients=(type:string)=>new Set(sales.filter(e=>e.customer_type===type).map(e=>e.business_id+"|"+e.phone)).size;
 // Leads per source.
 const srcCounts=[...new Set(leads.map(e=>e.source))].map(src=>({src,count:leads.filter(e=>e.source===src).length})).sort((a,b)=>b.count-a.count);
 // Attribute each sale's revenue to the customer's original lead source (best
 // effort by phone within the business), else Direct / Unattributed.
 const srcOf:{[k:string]:string}={};
 for(const e of [...leads].sort((a,b)=>a.date.localeCompare(b.date))){const k=e.business_id+"|"+phoneKey(e.phone);if(!(k in srcOf))srcOf[k]=e.source;}
 const rev:Record<string,{count:number;value:number;paid:number;currency:string}>={};
 for(const e of sales){const cur=biz(e.business_id)?.currency||"USD";const src=srcOf[e.business_id+"|"+phoneKey(e.phone)]||"Direct / Unattributed";const k=src+"|"+cur;const r=rev[k]??{count:0,value:0,paid:0,currency:cur};r.count++;r.value+=e.total_amount;r.paid+=e.amount_paid;rev[k]=r;}
 const revRows=Object.entries(rev).map(([k,r])=>({src:k.split("|")[0],...r})).sort((a,b)=>b.value-a.value);
 return <div className="stack">
  <section className="metrics metrics-3" aria-label="Report summary">
   {[["New customers",String(clients("new")),"Unique buyers this period"],["Returning customers",String(clients("recurring")),"Unique buyers this period"],["Total leads",String(leads.length),"Leads in the period"],["Total sales",String(sales.length),"Sales in the period"],["Sale value",totalV(sales),"Full value, including unpaid"],["Revenue collected",totalP(sales),"Payments received"]].map(([label,value,help])=><Card key={label}><CardContent><p className="muted">{label}</p><p className="metric-value">{value}</p><p className="caption-5">{help}</p></CardContent></Card>)}
  </section>
  <div className="grid gap-4 md:grid-cols-2">
   <Card><CardHeader><CardTitle>Leads per source</CardTitle><CardDescription>{leads.length} leads in the selected period</CardDescription></CardHeader><CardContent className="stack">
    {srcCounts.length?<Table><TableHeader><TableRow>{["Source","Leads","Share"].map(h=><TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{srcCounts.map(s=><TableRow key={s.src}><TableCell><Badge variant="secondary">{s.src||"—"}</Badge></TableCell><TableCell>{s.count}</TableCell><TableCell>{Math.round(s.count/leads.length*100)}%</TableCell></TableRow>)}</TableBody></Table>:<p className="muted">No leads in this period.</p>}
   </CardContent></Card>
   <Card><CardHeader><CardTitle>Revenue per source</CardTitle><CardDescription>Revenue credited to the customer&rsquo;s original lead source</CardDescription></CardHeader><CardContent className="stack">
    {revRows.length?<Table><TableHeader><TableRow>{["Source","Sales","Value","Collected"].map(h=><TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{revRows.map(r=><TableRow key={r.src+"|"+r.currency}><TableCell><Badge variant="secondary">{r.src}</Badge></TableCell><TableCell>{r.count}</TableCell><TableCell>{money(r.value,r.currency)}</TableCell><TableCell>{money(r.paid,r.currency)}</TableCell></TableRow>)}</TableBody></Table>:<p className="muted">No sales in this period.</p>}
   </CardContent></Card>
  </div>
 </div>;
}