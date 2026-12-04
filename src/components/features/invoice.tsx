"use client";

import {useState} from "react";
import {Printer} from "@phosphor-icons/react";
import {Entry, Business, money, displayDate} from "@/lib/model";
import {Button} from "@/components/ui/button";
import {PrintPortal} from "./print-portal";
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription} from "@/components/ui/dialog";

export const invoiceLabel = (n?: number | null) => n ? `INV-${String(n).padStart(4, "0")}` : "";

const paymentStatus = (sale: Entry) =>
  sale.status === "refunded" ? "Refunded"
  : sale.amount_paid >= sale.total_amount ? "Paid in full"
  : sale.amount_paid > 0 ? "Part paid"
  : "Unpaid";

function InvoiceSheet({sale, business}: {sale: Entry; business?: Business}) {
  const amount = (n: number) => money(n, business?.currency);
  return <article className="invoice-sheet">
    <header className="invoice-head">
      <div>
        <h2>{business?.name}</h2>
        {business?.address && <p className="invoice-address">{business.address}</p>}
        {business?.phone && <p>Tel: {business.phone}</p>}
      </div>
      <div className="invoice-meta">
        <p className="invoice-title">Invoice</p>
        <p><strong>{invoiceLabel(sale.invoice_number) || "Draft: number pending"}</strong></p>
        <p>{displayDate(sale.date)}</p>
      </div>
    </header>
    <section className="invoice-parties">
      <div>
        <h3>Billed to</h3>
        <p><strong>{sale.customer_name}</strong></p>
        <p>{sale.phone}</p>
      </div>
      {sale.vehicle && <div>
        <h3>Vehicle</h3>
        <p><strong>{sale.vehicle.registration}</strong></p>
        <p>{sale.vehicle.make} {sale.vehicle.model}</p>
      </div>}
    </section>
    <table className="invoice-lines">
      <thead><tr><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
      <tbody><tr><td>{sale.product_or_service}</td><td>{amount(sale.total_amount)}</td></tr></tbody>
    </table>
    <dl className="invoice-totals">
      <div><dt>Total</dt><dd>{amount(sale.total_amount)}</dd></div>
      <div><dt>Amount paid{sale.amount_paid > 0 && sale.payment_method ? ` (${sale.payment_method})` : ""}</dt><dd>{amount(sale.amount_paid)}</dd></div>
      <div className="invoice-balance"><dt>Balance due</dt><dd>{amount(sale.status === "refunded" ? 0 : sale.total_amount - sale.amount_paid)}</dd></div>
    </dl>
    <p className="invoice-status">Status: <strong>{paymentStatus(sale)}</strong></p>
    <footer className="invoice-foot">Thank you for your business.</footer>
  </article>;
}

export function InvoiceDialog({sale, business, onClose}: {sale: Entry; business?: Business; onClose: () => void}) {
  const [printing, setPrinting] = useState(false);
  const number = invoiceLabel(sale.invoice_number);

  return <>
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{number ? `Invoice ${number}` : "Draft invoice"}</DialogTitle>
          <DialogDescription>To save a PDF, choose “Save as PDF” as the printer.</DialogDescription>
        </DialogHeader>
        {!number && <p role="status" className="muted">{sale.sync === "device"
          ? "This sale has not uploaded yet. It gets its invoice number when it does; until then it prints as a draft."
          : "This sale has no invoice number yet. If this stays, ask your platform owner to turn on invoice numbering."}</p>}
        {!(business?.phone && business?.address) && <p className="muted">Add the business phone and address in Business settings to show them on invoices.</p>}
        <div className="invoice-preview"><InvoiceSheet sale={sale} business={business}/></div>
        <div className="actions">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <Button type="button" disabled={printing} onClick={() => setPrinting(true)}><Printer/>Print / save as PDF</Button>
        </div>
      </DialogContent>
    </Dialog>
    {printing && <PrintPortal title={`${number || "Draft invoice"} ${sale.customer_name}`} onDone={() => setPrinting(false)}><InvoiceSheet sale={sale} business={business}/></PrintPortal>}
  </>;
}
