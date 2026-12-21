import type { ReactNode } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { Faq, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "./CopyText";
import { Blocks, type CopySection } from "./ContentSections";

/**
 * The document system every page shares: the dark stage that holds a compact
 * title and the page's working tool, then light rows that keep one content
 * edge. Each page composes its own rows, figures and order from these parts.
 */

type Config = SiteConfig;

export function PageShell({
  config,
  path,
  children,
}: {
  config: Config;
  path: string;
  children: ReactNode;
}) {
  const strings = uiStringsFor(config.language);
  return (
    <>
      <a className="hb-skip" href="#main">{strings.skip}</a>
      <SiteHeader config={config} currentPath={path} />
      <main id="main" className="ss-main hb-home" data-route={path}>{children}</main>
      <SiteFooter config={config} />
    </>
  );
}

export function ToolStage({
  titleId,
  title,
  children,
  intro,
  cta,
}: {
  titleId: string;
  title: string;
  children: ReactNode;
  intro?: string;
  cta?: { href: string; label: string } | null;
}) {
  return (
    <section className="hb-stage" aria-labelledby={titleId}>
      <div className="ss-container hb-stage-inner">
        <h1 className="hb-stage-title" id={titleId}>{title}</h1>
        {children}
        {intro ? <p className="hb-hero-intro">{renderCopy(intro)}</p> : null}
        {cta ? <p className="hb-hero-cta"><a href={cta.href}>{cta.label}</a></p> : null}
      </div>
    </section>
  );
}

export function DocRow({ split, children }: { split?: boolean; children: ReactNode }) {
  return (
    <div className={`ss-container hb-row ${split ? "hb-row--split" : "hb-row--full"}`}>{children}</div>
  );
}

export function DocSection({
  section,
  span = 12,
  variant,
}: {
  section: CopySection;
  span?: number;
  variant?: "cards" | "rows";
}) {
  const headingId = `${section.id}-title`;
  return (
    <section id={section.id} className={`hb-col hb-col--${span}`} aria-labelledby={headingId}>
      <h2 id={headingId}>{section.title}</h2>
      {section.body ? <p className="hb-lead">{renderCopy(section.body)}</p> : null}
      <Blocks section={section} variant={variant ?? (span <= 5 ? "cards" : "rows")} />
    </section>
  );
}

export function FaqSection({ title, items }: { title: string; items: { question: string; answer: string }[] }) {
  return (
    <Section id="faq" title={title} className="hb-faq" band>
      <Faq items={items} />
    </Section>
  );
}

export function ClosingSection({
  section,
  href,
  label,
}: {
  section: CopySection;
  href: string;
  label: string;
}) {
  const headingId = `${section.id}-title`;
  return (
    <section id={section.id} className="hb-col hb-col--12 hb-closing" aria-labelledby={headingId}>
      <h2 id={headingId}>{section.title}</h2>
      {section.body ? <p className="hb-lead">{renderCopy(section.body)}</p> : null}
      <a className="hb-closing-link" href={href}>{label}</a>
    </section>
  );
}

/** Sections in array order, grouped into rows of at most twelve columns. */
export function rowsOf(sections: CopySection[], spans: Record<string, number> = {}) {
  const rows: { section: CopySection; span: number }[][] = [];
  let row: { section: CopySection; span: number }[] = [];
  let used = 0;
  for (const section of sections) {
    const span = spans[section.id] ?? 12;
    if (used + span > 12) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push({ section, span });
    used += span;
  }
  if (row.length) rows.push(row);
  return rows;
}
