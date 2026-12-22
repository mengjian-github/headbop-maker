import type { NativeRouteProps } from "./registry";
import { Section } from "../Layout";

/**
 * /refund/: the refund and cancellation policy the export panel and the pricing
 * page link to. One page, the site's own words from content/refund.json.
 */
export default function RefundPage({ content }: NativeRouteProps) {
  const c = content as unknown as {
    intro?: string;
    policies: Array<{ id: string; title: string; body: string }>;
  };

  return (
    <Section id="refund-policy" title="Refund and cancellation" lead={c.intro}>
      {c.policies.map((policy) => (
        <section key={policy.id} aria-labelledby={`${policy.id}-title`} className="ss-block">
          <h2 id={`${policy.id}-title`}>{policy.title}</h2>
          <p>{policy.body}</p>
        </section>
      ))}
      <p className="ss-note">
        Payment questions and refund requests go through the{" "}
        <a href="/contact/">contact form</a>. The offer itself is on the{" "}
        <a href="/pricing/">pricing page</a>.
      </p>
    </Section>
  );
}
