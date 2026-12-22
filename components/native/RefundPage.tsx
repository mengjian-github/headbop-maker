import type { NativeRouteProps } from "./registry";
import ContentSections from "./ContentSections";

/**
 * /refund/: the refund and cancellation policy the export panel and the pricing
 * page link to. One page, the site's own words from content/refund.json.
 */
export default function RefundPage({ content }: NativeRouteProps) {
  const c = content as unknown as {
    sections?: Array<{ id: string; title?: string; body?: string; items?: string[]; steps?: Array<{ title?: string; text?: string }> }>;
  };
  const sections = c.sections ?? [];

  return (
    <>
      <ContentSections sections={sections} />
      <div className="ss-container">
        <p className="ss-note">
          Payment questions and refund requests go through the{" "}
          <a href="/contact/">contact form</a>. The offer itself is on the{" "}
          <a href="/pricing/">pricing page</a>.
        </p>
      </div>
    </>
  );
}
