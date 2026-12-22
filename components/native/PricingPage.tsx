// /pricing/ — the owner's approved Monetization Contract (monetization/1.3):
// two plans only, Free ($0) and HD Export (one-time $1.99). No monthly or
// annual price, no credit balance, no subscription words, no third plan and no
// billing toggle. Every word comes from content/pricing.json, the contract's
// own copy; PlanCard/Plans/Faq are the site's shared layout kit.
import type { PageContent } from "../../lib/content";
import { Faq, PlanCard, Plans, Section } from "../Layout";

/** The stage band the site's head pages open with (hb-stage), same as the home's first screen. */
function StageHero({ title, lead }: { title: string; lead?: string }) {
  return (
    <section className="hb-stage">
      <div className="ss-container hb-stage-inner">
        <p className="ss-eyebrow">Pricing</p>
        <h1 className="hb-stage-title">{title}</h1>
        {lead ? <p className="hb-lead">{lead}</p> : null}
      </div>
    </section>
  );
}

type Tier = {
  id: string;
  name: string;
  eyebrow: string;
  price: string;
  priceNote: string;
  summary: string;
  highlights: string[];
  checkout?: boolean;
  cta?: string | null;
  popular?: boolean;
};

export default function PricingPage({ content }: { content: PageContent }) {
  const hero = (content as { hero?: { title?: string; lead?: string } }).hero ?? {};
  const tiers = ((content as { tiers?: Tier[] }).tiers ?? []).filter((tier) => typeof tier.price === "string");
  const comparison = (content as { comparison?: { title?: string; head?: string[]; rows?: string[][] } }).comparison;
  const faqEntries = (content as { faqs?: { q: string; a: string }[] }).faqs ?? [];
  const faqs = faqEntries.map((entry) => ({ question: entry.q, answer: entry.a }));
  const legal = (content as { legal?: { refundHref?: string; refundLabel?: string } }).legal ?? {};

  return (
    <>
      <StageHero title={hero.title ?? "Pricing"} lead={hero.lead} />

      <Section id="plans" title="Plans" className="hb-plans">
        <Plans>
            {tiers.map((tier) => {
              const paid = tier.id !== "free";
              // The Worker validates the plan against its TIER ids, which use
              // underscores (backend/pay.mjs: TIER = "hd_export"), so the paid
              // tier id is derived from the content id in that same form.
              const planId = tier.id.replace(/-/g, "_");
              return (
                <PlanCard
                  key={tier.id}
                  name={tier.name}
                  price={tier.price}
                  period={tier.priceNote ?? undefined}
                  terms={tier.eyebrow || undefined}
                  features={tier.highlights}
                  featured={tier.popular === true}
                  action={
                    paid ? (
                      <a
                        className="ss-btn ss-btn-primary ss-btn-lg"
                        href={`/api/pay/checkout?plan=${planId}`}
                        data-shipsite-checkout
                        data-product={planId}
                      >
                        {tier.cta || "Get the plan"}
                      </a>
                    ) : null
                  }
                >
                  {tier.summary ? <p className="ss-plan-summary">{tier.summary}</p> : null}
                </PlanCard>
              );
            })}
          </Plans>
      </Section>

      {comparison?.rows?.length ? (
        <Section id="comparison" title={comparison.title ?? "What each plan gives you"}>
          <div className="ss-scroll">
            <table className="ss-table">
              <thead>
                <tr>
                  {(comparison.head ?? ["", "Free", "HD Export"]).map((cell, i) =>
                    i === 0 ? (
                      <th key={`h${i}`} scope="col">
                        {cell}
                      </th>
                    ) : (
                      <th key={`h${i}`} scope="col">
                        {cell}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((row) => (
                  <tr key={row.join("|")}>
                    <th scope="row">{row[0]}</th>
                    <td>{row[1]}</td>
                    <td>{row[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {faqs.length ? (
        <Section id="faq" title="Pricing questions">
          <Faq items={faqs} />
        </Section>
      ) : null}

      {legal.refundHref ? (
        <div className="ss-container">
          <p className="ss-note" style={{ marginTop: 0 }}>
            Refunds are covered by the <a href={legal.refundHref}>{legal.refundLabel ?? "refund policy"}</a> — 14 days, full refund of the $1.99.
          </p>
        </div>
      ) : null}
    </>
  );
}
