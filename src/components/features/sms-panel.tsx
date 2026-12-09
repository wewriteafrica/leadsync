"use client";

import {useCallback, useEffect, useMemo, useState} from "react";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {Choice} from "./fields";
import {SearchChoice} from "./search-choice";
import {requestSms, type AutoResult, type SmsStatus} from "@/lib/sms-client";
import {smsParts, smsPhone, SMS_MAX} from "@/lib/sms";

// The server refuses larger sends; split a bigger group with the date filters.
const MAX_RECIPIENTS = 1000;

/** Someone who agreed to receive messages, with what the bulk filters need. */
export type SmsContact = {name: string; phone: string; group: string; date: string};

const kindLabel = {single: "Message", bulk: "Campaign", confirmation: "Confirmation", reminder: "Reminder"};
// A send still "sending" after 5 minutes was interrupted; it is not resent, so show it as unconfirmed.
const shownStatus = (m: SmsStatus["history"][number]) => m.status === "sending" && Date.now() - new Date(m.created_at).getTime() > 300000 ? "unknown" : m.status;
const when = (iso: string) => new Intl.DateTimeFormat("en-GB", {dateStyle: "medium", timeStyle: "short"}).format(new Date(iso));

export function SmsPanel({businessId, businessName, contacts}: {businessId: string; businessName: string; contacts: SmsContact[]}) {
  const [status, setStatus] = useState<SmsStatus | null>(null), [loadError, setLoadError] = useState("");
  const load = useCallback(() => requestSms<SmsStatus>(businessId).then(s => { setStatus(s); setLoadError(""); }).catch(e => setLoadError(e instanceof Error ? e.message : "Could not load SMS.")), [businessId]);
  useEffect(() => { void load(); }, [load]);

  // One entry per phone; the server checks consent again before sending.
  const people = useMemo(() => {
    const byPhone = new Map<string, SmsContact>();
    for (const c of contacts) { const phone = smsPhone(c.phone); if (phone && !byPhone.has(phone)) byPhone.set(phone, {...c, phone}); }
    return [...byPhone.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts]);

  if (loadError) return <Card><CardHeader><CardTitle>SMS</CardTitle></CardHeader><CardContent><p role="alert" className="error">{loadError}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></CardContent></Card>;
  if (!status) return <Card><CardContent className="py-6"><p role="status" className="muted">Loading SMS…</p></CardContent></Card>;
  const ready = status.configured && !!status.sender;
  return <section className="stack">
    <Card>
      <CardHeader><CardTitle>SMS</CardTitle><CardDescription>Sent through mNotify to people who agreed to receive messages. {people.length} {people.length === 1 ? "person has" : "people have"} agreed.</CardDescription></CardHeader>
      <CardContent className="stack">
        {!status.configured && <p role="status" className="muted">SMS is not switched on for this server yet. The platform owner adds the mNotify API key.</p>}
        {status.configured && !status.sender && <p role="status" className="muted">{status.admin ? "Set the sender name below to start sending." : "An admin needs to set the sender name before messages can be sent."}</p>}
        {status.admin && <SmsSettings businessId={businessId} status={status} onSaved={load}/>}
        {!status.admin && status.sender && <p className="muted">Sender name: <strong>{status.sender}</strong> · Automatic confirmations and reminders are {status.autoMessages ? "on" : "off"}.</p>}
      </CardContent>
    </Card>
    {ready && <Composer businessId={businessId} businessName={businessName} people={people} bulk={status.admin} onSent={load}/>}
    <Card>
      <CardHeader><CardTitle>Sent messages</CardTitle><CardDescription>The latest 50. Credits are as reported by mNotify.</CardDescription></CardHeader>
      <CardContent>
        <Table><TableHeader><TableRow>{["Sent", "Type", "To", "Message", "Status"].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{status.history.map(m => <TableRow key={m.id}>
            <TableCell className="whitespace-nowrap">{when(m.created_at)}</TableCell>
            <TableCell>{kindLabel[m.kind]}</TableCell>
            <TableCell>{m.recipient_count === 1 ? <>{m.recipient?.name}<p className="muted">{m.recipient?.phone}</p></> : `${m.recipient_count} people`}</TableCell>
            <TableCell className="max-w-80 whitespace-normal"><span className="line-clamp-2">{m.body}</span></TableCell>
            <TableCell><Badge variant={shownStatus(m) === "failed" ? "destructive" : shownStatus(m) === "unknown" ? "outline" : "secondary"} className="status-badge">{shownStatus(m) === "unknown" ? "not confirmed" : shownStatus(m)}</Badge>{shownStatus(m) !== "sent" && (m.failure_reason || shownStatus(m) === "unknown") && <p className="caption-5 error">{m.failure_reason || "Interrupted before mNotify answered. Check the mNotify dashboard before sending again."}</p>}{m.credit_used != null && <p className="caption-5">{m.credit_used} credit{m.credit_used === 1 ? "" : "s"}</p>}</TableCell>
          </TableRow>)}</TableBody></Table>
        {!status.history.length && <div className="empty"><p className="muted">No SMS sent yet.</p></div>}
      </CardContent>
    </Card>
  </section>;
}

function SmsSettings({businessId, status, onSaved}: {businessId: string; status: SmsStatus; onSaved: () => void}) {
  const [sender, setSender] = useState(status.sender), [auto, setAuto] = useState(status.autoMessages);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const run = async (task: () => Promise<string>) => { setBusy(true); setError(""); setDone(""); try { setDone(await task()); onSaved(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); } };
  return <form className="stack max-w-xl" onSubmit={e => { e.preventDefault(); void run(async () => { await requestSms(businessId, {action: "settings", senderId: sender, autoMessages: auto}); return "SMS settings saved."; }); }}>
    <div className="field"><Label htmlFor={`sms-sender-${businessId}`}>Sender name</Label><Input id={`sms-sender-${businessId}`} maxLength={11} value={sender} onChange={e => setSender(e.target.value)} placeholder="Up to 11 characters"/><p className="caption-5">Shown instead of a number. It must be registered and approved in your mNotify account first.</p></div>
    <label className="check"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}/>Send appointment confirmations and next-day reminders automatically</label>
    <p className="caption-5">Checked whenever staff open the app. Each message is sent once; only people who agreed to messages get them. No clinical details are included.</p>
    {error && <p role="alert" className="error">{error}</p>}{done && <p role="status" className="muted">{done}</p>}
    <div className="actions wrap justify-start">
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
      <Button type="button" variant="outline" disabled={busy || !status.configured || !status.sender} onClick={() => void run(async () => {
        const r = await requestSms<AutoResult>(businessId, {action: "automatic", force: true});
        return `${r.sent} sent${r.skipped ? `, ${r.skipped} already sent before` : ""}${r.failed ? `, ${r.failed} failed (see below)` : ""}.`;
      })}>Send due confirmations and reminders now</Button>
    </div>
  </form>;
}

function Composer({businessId, businessName, people, bulk, onSent}: {businessId: string; businessName: string; people: SmsContact[]; bulk: boolean; onSent: () => void}) {
  const groups = useMemo(() => [...new Set(people.map(p => p.group))].sort(), [people]);
  const [mode, setMode] = useState("one"), [phone, setPhone] = useState(""), [group, setGroup] = useState("all"), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [message, setMessage] = useState(""), [confirm, setConfirm] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const chosen = mode === "one" ? people.filter(p => p.phone === phone)
    : people.filter(p => (group === "all" || p.group === group) && (!from || p.date >= from) && (!to || p.date <= to));
  const size = smsParts(message);
  const check = () => {
    setError(""); setDone("");
    if (!chosen.length) return setError(mode === "one" ? "Choose who to send to." : "No one matches these filters.");
    if (chosen.length > MAX_RECIPIENTS) return setError(`Send to at most ${MAX_RECIPIENTS} people at a time. Narrow the group with the dates.`);
    if (!message.trim()) return setError("Write the message.");
    setConfirm(true);
  };
  const sendNow = async () => {
    setBusy(true); setError("");
    try {
      const r = await requestSms<{sentTo: number; leftOut: number; rejected?: number}>(businessId, {action: "send", phones: chosen.map(p => p.phone), message});
      setDone(`Sent to ${r.sentTo} ${r.sentTo === 1 ? "person" : "people"}.${r.leftOut ? ` ${r.leftOut} left out: no longer agreed to messages or invalid number.` : ""}${r.rejected ? ` mNotify rejected ${r.rejected}.` : ""}`);
      setMessage(""); setConfirm(false); onSent();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send."); setConfirm(false); } finally { setBusy(false); }
  };
  return <Card>
    <CardHeader><CardTitle>Send an SMS</CardTitle><CardDescription>Messages come from {businessName}. People can only be chosen if they agreed to receive messages.</CardDescription></CardHeader>
    <CardContent className="stack">
      {bulk && <Choice label="Send to" value={mode} options={[{value: "one", label: "One person"}, {value: "many", label: "A group of people"}]} onChange={setMode}/>}
      {mode === "one" ? <SearchChoice label="Recipient" value={phone} options={people.map(p => ({value: p.phone, label: `${p.name} · ${p.phone}`}))} onChange={setPhone} placeholder="Search by name or phone…"/>
        : <div className="form-grid">
          <Choice label="Who" value={group} options={[{value: "all", label: "Everyone who agreed"}, ...groups.map(g => ({value: g, label: g}))]} onChange={setGroup}/>
          <div/>
          <div className="field"><Label htmlFor={`sms-from-${businessId}`}>Added from</Label><Input id={`sms-from-${businessId}`} type="date" value={from} onChange={e => setFrom(e.target.value)}/></div>
          <div className="field"><Label htmlFor={`sms-to-${businessId}`}>To</Label><Input id={`sms-to-${businessId}`} type="date" value={to} onChange={e => setTo(e.target.value)}/></div>
        </div>}
      {!people.length && <p className="muted">No one has agreed to receive messages yet. Record consent when adding or editing someone.</p>}
      <div className="field"><Label htmlFor={`sms-body-${businessId}`}>Message</Label><Textarea id={`sms-body-${businessId}`} rows={4} maxLength={SMS_MAX} value={message} onChange={e => { setMessage(e.target.value); setDone(""); }}/>
        <p className="caption-5">{size.length} characters · {size.parts} SMS per person{!size.standard && size.length > 0 ? " (special characters such as emoji make messages longer)" : ""}</p></div>
      {chosen.length > MAX_RECIPIENTS && <p className="caption-5 error">{chosen.length} people match. Send to at most {MAX_RECIPIENTS} at a time: narrow the group with the dates and send in parts.</p>}
      {error && <p role="alert" className="error">{error}</p>}{done && <p role="status" className="muted">{done}</p>}
      <div><Button onClick={check} disabled={busy || chosen.length > MAX_RECIPIENTS}>{mode === "one" ? "Send" : `Send to ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}</Button></div>
    </CardContent>
    {confirm && <Dialog open onOpenChange={o => !o && !busy && setConfirm(false)}><DialogContent>
      <DialogHeader><DialogTitle>Send this SMS?</DialogTitle><DialogDescription>To {chosen.length === 1 ? `${chosen[0].name} (${chosen[0].phone})` : `${chosen.length} people`}. About {chosen.length * size.parts} mNotify credit{chosen.length * size.parts === 1 ? "" : "s"}. Sent messages cannot be recalled.</DialogDescription></DialogHeader>
      <p className="rounded-lg border p-3 whitespace-pre-wrap">{message}</p>
      <div className="actions"><Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button><Button disabled={busy} onClick={() => void sendNow()}>{busy ? "Sending…" : "Send now"}</Button></div>
    </DialogContent></Dialog>}
  </Card>;
}
