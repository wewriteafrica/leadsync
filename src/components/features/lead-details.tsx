"use client";

import {Entry, Business, displayDate} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription} from "@/components/ui/dialog";

export function LeadDetails({entry, business, showBusiness, onClose, onConvert}: {
  entry: Entry;
  business?: Business;
  showBusiness: boolean;
  onClose: () => void;
  onConvert?: () => void;
}) {
  const fields = [
    ["Customer name", entry.customer_name],
    ["Phone number", entry.phone],
    ...(showBusiness ? [["Business", business?.name]] : []),
    ["Lead date", displayDate(entry.date)],
    ["Lead source", entry.source],
    ["Status", entry.status],
    ...(entry.vehicle ? [
      ["Car make", entry.vehicle.make],
      ["Car model", entry.vehicle.model],
      ["Registration number", entry.vehicle.registration],
    ] : []),
    ["Storage", entry.sync === "device" ? "Saved on this device" : entry.sync === "server" ? "Saved to server" : "Synced to Sheets"],
  ];
  return <Dialog open onOpenChange={open => !open && onClose()}>
    <DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Lead details</DialogTitle>
        <DialogDescription>Full details saved for this lead.</DialogDescription>
      </DialogHeader>
      <dl className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="caption-5 muted">{label}</dt>
          <dd className="body-3 break-words">{value || "Not provided"}</dd>
        </div>)}
        <div className="min-w-0 sm:col-span-2">
          <dt className="caption-5 muted">Notes</dt>
          <dd className="body-3 whitespace-pre-wrap break-words">{entry.notes || "No notes added."}</dd>
        </div>
      </dl>
      <div className="actions wrap">{onConvert&&<Button type="button" onClick={onConvert}>Convert to customer</Button>}<Button type="button" variant="outline" onClick={onClose}>Close</Button></div>
    </DialogContent>
  </Dialog>;
}
