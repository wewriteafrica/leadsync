"use client";

import { useEffect, useState } from "react";
import { Business, Store } from "@/lib/model";
import { backend } from "@/lib/backend";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Choice } from "./fields";
import { TenantServices } from "./services";
import { StaffManagement } from "./management";
import { requestWhatsApp } from "@/lib/whatsapp-client";
import type { WhatsAppConnection } from "@/lib/whatsapp-client";
import { toast } from "sonner";

export function BusinessSettings({
  business,
  store,
  commit,
  commitBusiness,
}: {
  business: Business;
  store: Store;
  commit: (s: Store) => Promise<void>;
  commitBusiness: (business: Business) => Promise<void>;
}) {
  const [draft, setDraft] = useState(business),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: draft.currency,
      });
      new Intl.DateTimeFormat(undefined, { timeZone: draft.timezone });
      if (backend) {
        const { error } = await backend.from("businesses").upsert(draft);
        if (error) throw error;
      }
      await commitBusiness(draft);
      toast.success("Business settings saved");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save business settings",
      );
    } finally {
      setSaving(false);
    }
  };
  const operations =
    draft.module === "hms"
      ? "Clinic operations, including folder fees and insurance directories, are managed in Clinic / HMS."
      : draft.module === "automotive"
        ? "Customer, car and visit records are managed in the Automotive workspace."
        : "Lead capture and sales recording are enabled for this business.";
  return (
    <Tabs defaultValue="general" className="gap-6">
      <TabsList
        className="w-full justify-start overflow-x-auto"
        aria-label="Business settings sections"
      >
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="services">Services</TabsTrigger>
        <TabsTrigger value="staff">Staff</TabsTrigger>
        <TabsTrigger value="operations">Operations</TabsTrigger>
        <TabsTrigger value="integrations">Integrations</TabsTrigger>
      </TabsList>
      <TabsContent value="general">
        <Card>
          <CardHeader>
            <CardTitle>General</CardTitle>
            <CardDescription>
              Business identity and the defaults used when creating records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="stack max-w-lg" onSubmit={saveGeneral}>
              <Label htmlFor={`business-name-${draft.id}`}>Business name</Label>
              <Input
                id={`business-name-${draft.id}`}
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
              <Label htmlFor={`business-phone-${draft.id}`}>Phone</Label>
              <Input
                id={`business-phone-${draft.id}`}
                type="tel"
                value={draft.phone ?? ""}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              />
              <Label htmlFor={`business-address-${draft.id}`}>Address</Label>
              <Input
                id={`business-address-${draft.id}`}
                value={draft.address ?? ""}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              />
              <Choice
                label="Currency"
                value={draft.currency}
                options={["GHS", "USD", "GBP", "EUR", "NGN", "INR", "AED"]}
                onChange={(currency) => setDraft({ ...draft, currency })}
              />
              <Choice
                label="Timezone"
                value={draft.timezone}
                options={[
                  "Africa/Accra",
                  "UTC",
                  "America/New_York",
                  "America/Chicago",
                  "Europe/London",
                  "Africa/Lagos",
                  "Asia/Dubai",
                  "Asia/Kolkata",
                ]}
                onChange={(timezone) => setDraft({ ...draft, timezone })}
              />
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save general settings"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="services">
        <TenantServices businessId={business.id} />
      </TabsContent>
      <TabsContent value="staff">
        <section className="stack">
          <Card>
            <CardHeader>
              <CardTitle>Staff access</CardTitle>
              <CardDescription>
                Invite people and set their role for {business.name}.
              </CardDescription>
            </CardHeader>
          </Card>
          <StaffManagement
            store={{ ...store, businesses: [business] }}
            commit={async (next) => commit({ ...store, staff: next.staff })}
          />
        </section>
      </TabsContent>
      <TabsContent value="operations">
        <Card>
          <CardHeader>
            <CardTitle>Operations</CardTitle>
            <CardDescription>{operations}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="muted">
              Workspace type:{" "}
              {draft.module === "hms"
                ? "Clinic / HMS"
                : draft.module === "automotive"
                  ? "Automotive"
                  : "LeadSync"}
            </p>
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="integrations">
        <Card>
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
            <CardDescription>
              Connect external services when they are configured for this
              business.
            </CardDescription>
          </CardHeader>
          <CardContent className="stack">
            <div>
              <strong>Google Sheets</strong>
              <p className="muted">
                Not connected. A secure server integration is required before
                records can be sent to Sheets.
              </p>
            </div>
          </CardContent>
        </Card>
        <WhatsAppSetup businessId={business.id} businessName={business.name} />
      </TabsContent>
    </Tabs>
  );
}

function WhatsAppSetup({
  businessId,
  businessName,
}: {
  businessId: string;
  businessName: string;
}) {
  const [phoneNumberId, setPhoneNumberId] = useState(""),
    [connection, setConnection] = useState<WhatsAppConnection | null>(null),
    [serverConfigured, setServerConfigured] = useState(false),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    void requestWhatsApp(businessId, "GET")
      .then((result) => {
        if (active) {
          setConnection(result.connection);
          setPhoneNumberId(result.connection?.phone_number_id ?? "");
          setServerConfigured(result.serverConfigured);
        }
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error
              ? e.message
              : "Could not load WhatsApp connection.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [businessId]);
  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await requestWhatsApp(
        businessId,
        "POST",
        phoneNumberId.trim(),
      );
      setConnection(result.connection);
      setServerConfigured(result.serverConfigured);
      setPhoneNumberId(result.connection?.phone_number_id ?? "");
      setNotice(
        `Verified and connected ${result.connection?.display_phone_number ?? "the WhatsApp number"}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect WhatsApp.");
    } finally {
      setSaving(false);
    }
  }
  async function disconnect() {
    if (!window.confirm("Remove the WhatsApp connection for this business?"))
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await requestWhatsApp(businessId, "DELETE");
      setConnection(result.connection);
      setPhoneNumberId("");
      setServerConfigured(result.serverConfigured);
      setNotice("WhatsApp connection removed.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not remove WhatsApp connection.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp Cloud API</CardTitle>
        <CardDescription>
          Verify a Meta business phone number for {businessName}.
        </CardDescription>
      </CardHeader>
      <CardContent className="stack">
        <p className="muted">
          Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_GRAPH_API_VERSION in the server
          environment. The access token stays on the server and must have
          permission to access this phone number. Find the ID in{" "}
          <a
            href="https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers"
            target="_blank"
            rel="noreferrer"
          >
            Meta’s phone number documentation
          </a>
          .
        </p>
        {loading ? (
          <p role="status" className="muted">
            Loading WhatsApp connection…
          </p>
        ) : (
          <p role="status">
            {connection?.status === "connected"
              ? `Connected · ${connection.display_phone_number ?? connection.phone_number_id}`
              : "Not connected"}
          </p>
        )}
        {!serverConfigured && (
          <p className="muted">
            Server credentials are not configured. Add the required variables to
            the deployment environment and restart the app.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <form className="stack max-w-lg" onSubmit={connect}>
          <Label htmlFor={`whatsapp-phone-id-${businessId}`}>
            Meta phone number ID
          </Label>
          <Input
            id={`whatsapp-phone-id-${businessId}`}
            value={phoneNumberId}
            onChange={(e) => setPhoneNumberId(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            required
          />
          <p className="caption-5">
            Find this ID in Meta WhatsApp Manager or the WhatsApp API Setup
            panel. Connecting verifies it with Meta before saving.
          </p>
          <Button
            type="submit"
            disabled={loading || saving || !serverConfigured}
          >
            {saving ? "Verifying…" : "Verify and connect"}
          </Button>
        </form>
        {connection && (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => void disconnect()}
          >
            Disconnect WhatsApp
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
