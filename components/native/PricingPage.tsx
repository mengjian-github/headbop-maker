// /pricing/ — the owner's approved Monetization Contract (monetization/1.3):
// two plans only, Free ($0) and HD Export (one-time $1.99). No monthly or
// annual price, no credit balance, no subscription words, no third plan and no
// billing toggle. Every word comes from content/pricing.json, the contract's
// own copy; PlanCard/Plans/Faq are the site's shared layout kit.
import type { PageContent } from "../../lib/content";
import { Faq, PlanCard, Plans, ssContainer, ssEyebrow, ssHead, ssHero, ssLead, ssSection } from "../Layout";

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

export function PricingPage({ content }: { content: PageContent }) {
  const hero = (content as { hero?: { title?: string; lead?: string } }).hero ?? {};
  const tiers = ((content as { tiers?: Tier[] }).tiers ?? []).filter((tier) => typeof tier.price === "string");
  const comparison = (content as { comparison?: { title?: string; head?: string[]; rows?: string[][] } }).comparison;
  const faqs = (content as { faqs?: { q: string; a: string }[] }).faqs ?? [];
  const legal = (content as { legal?: { refundHref?: string; refundLabel?: string } }).legal ?? {};

  return (
    <>
      <section className={`${ssHero} hb-stage`}>
        <div className={`${ssContainer} ss-stage-inner`}>
          <p className={ssEyebrow}>Pricing</p>
          <h1 className={ssHead}>{hero.title ?? "Pricing"}</h1>
          {hero.lead ? <p className={ssLead}>{hero.lead}</p> : null}
        </div>
      </section>

      <section className={`${ssSection} ${ssContainer}`}>
        <Plans>
            {tiers.map((tier) => {
              const paid = tier.id !== "free";
              const tierId = paid ? tier.id : "free";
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
                    paid && tier.checkout ? (
                      <a
                        className="ss-btn ss-btn-primary ss-btn-lg"
                        href={`/api/pay/checkout?plan=${tierId}`}
                        data-shipsite-checkout
                        data-product={tierId}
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
      </section>

      {comparison?.rows?.length ? (
        <section className={`${ssSection} ${ssContainer}`}>
          <div className={ssHead}>{comparison.title ?? "What each plan gives you"}</div>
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
        </section>
      ) : null}

      {faqs.length ? (
        <section className={`${ssSection} ${ssContainer}`}>
          <Faq heading="Pricing questions" items={faqs} />
        </section>
      ) : null}

      {legal.refundHref ? (
        <p className={`${ssLead} ${ssContainer}`} style={{ marginTop: 0 }}>
          Refunds are covered by the <a href={legal.refundHref}>{legal.refundLabel ?? "refund policy"}</a> — 14 days, full refund of the $1.99.
        </p>
      ) : null}
    </>
  );
}
