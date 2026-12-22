"use client";

// The pricing page's buy control, readiness-gated the way the site's own
// controls are: it offers the checkout link only while the backend says the
// sale can complete (GET /api/pay/status → ready). Until then — and whenever
// the readiness cannot be read — the card says the sale is coming soon instead
// of linking an address that would answer the visitor with a raw error. The
// link keeps its data-shipsite-checkout hook, so the page's own checkout
// address stays the product's checkout.
import { useEffect, useState, type ReactNode } from "react";

export type CheckoutLinkProps = {
  /** The checkout address, e.g. "/api/pay/checkout?plan=hd_export". */
  href: string;
  /** The plan id the control buys. */
  planId: string;
  /** The plan's own call-to-action words, from content/pricing.json. */
  children: ReactNode;
};

export default function CheckoutLink({ href, planId, children }: CheckoutLinkProps) {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    // readiness the Worker itself reports: a tier's planReady is exactly the
    // condition under which GET /api/pay/checkout answers 200 with a session
    // (backend/pay.mjs paymentSetup + plan_ready). Falls back to the whole
    // status ready/keysBound for older answers.
    fetch("/api/pay/status", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!alive) return;
        const status = body && typeof body === "object" ? body as Record<string, unknown> : null;
        const tiers = status?.tiers && typeof status.tiers === "object" ? status.tiers as Record<string, unknown> : null;
        const tier = tiers?.[planId] && typeof tiers[planId] === "object" ? tiers[planId] as Record<string, unknown> : null;
        const ready = typeof tier?.planReady === "boolean"
          ? tier.planReady
          : status?.ready === true && status?.keysBound === true;
        setReady(ready);
      })
      .catch(() => { if (alive) setReady(false); });
    return () => { alive = false; };
  }, [planId]);

  if (ready === true) {
    return (
      <a
        className="ss-btn ss-btn-primary ss-btn-lg"
        href={href}
        data-shipsite-checkout
        data-product={planId}
      >
        {children}
      </a>
    );
  }
  // Not ready: the control stays visible with the checkout hook, but it is not
  // a link — a visitor never clicks through to a raw error. The worker's own
  // navigation guard is the second line of defence for any address reached
  // without JavaScript (it answers a page, not JSON).
  return (
    <span
      data-shipsite-checkout=""
      data-product={planId}
      aria-disabled="true"
      className="ss-btn ss-btn-ghost ss-btn-lg ss-plan-soon"
    >
      {ready === null ? "Checking availability…" : `${children} — coming soon`}
    </span>
  );
}
