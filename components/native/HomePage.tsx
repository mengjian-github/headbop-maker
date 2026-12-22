import { Faq, Section, inline } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import HeadbopTool from "./HeadbopTool";
import CopyText from "./CopyText";
import { Blocks, type CopySection } from "./ContentSections";

/**
 * The home as the plan draws it: a charcoal stage that holds one compact title,
 * the working editor and the short line under it; then the light document, where
 * each section keeps one content edge with its heading and lead in a left rail
 * beside its answers. Sections render in the order content.home.sections lists
 * them, the questions come after them, and the last section closes on the editor.
 */
const SPANS: Record<string, number> = {
  "framing-and-beat": 5,
  "download-and-recovery": 7,
};

/** Sections in array order, grouped into rows of at most twelve columns. */
function rowsOf(sections: CopySection[]) {
  const rows: { section: CopySection; span: number }[][] = [];
  let row: { section: CopySection; span: number }[] = [];
  let used = 0;
  for (const section of sections) {
    const span = SPANS[section.id] ?? 12;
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

function HomeSection({
  section,
  span,
  closing,
  closingLabel,
}: {
  section: CopySection;
  span: number;
  closing?: boolean;
  closingLabel: string;
}) {
  const headingId = `${section.id}-title`;
  if (closing) {
    return (
      <section id={section.id} className="hb-col hb-closing" aria-labelledby={headingId}>
        <h2 id={headingId}>{section.title}</h2>
        {section.body ? <p className="hb-lead">{inline(section.body)}</p> : null}
        <a className="hb-closing-link" href="#headbop-editor">{closingLabel}</a>
      </section>
    );
  }
  return (
    <section id={section.id} className={`hb-col hb-col--${span}`} aria-labelledby={headingId}>
      <h2 id={headingId}>{section.title}</h2>
      {section.body ? <p className="hb-lead">{inline(section.body)}</p> : null}
      <Blocks section={section} variant={span === 5 ? "cards" : "rows"} />
    </section>
  );
}

export default function HomePage({ content, config }: { content: any; config: any }) {
  const strings = uiStringsFor(config.language);
  const cta = content.ctas?.[0];
  const sections: CopySection[] = content.sections;
  const last = sections[sections.length - 1];
  const rows = rowsOf(sections.slice(0, -1));
  return (
    <>
      <a className="hb-skip" href="#main">{strings.skip}</a>
      <SiteHeader config={config} currentPath="/" />
      <main id="main" className="hb-home" data-route="/">
        <section className="hb-stage" aria-labelledby="home-title">
          <div className="ss-container hb-stage-inner">
            <h1 className="hb-stage-title" id="home-title">{content.h1}</h1>
            <HeadbopTool t={strings} title={content.h1} />
          </div>
        </section>

        {/* The lead and the short link live under the editor, so the stage's first
            screen holds the title and the tool alone. One block on the page's own
            measure, so the right edge stays where the copy sections put it. */}
        <div className="ss-container hb-under-tool">
          <p className="hb-hero-intro"><CopyText>{content.heroText}</CopyText></p>
          {cta ? <p className="hb-hero-cta"><a href={cta.href}>{cta.label}</a></p> : null}
        </div>

        {rows.map((row, index) => (
          <div
            key={index}
            className={`ss-container hb-row ${row.length > 1 ? "hb-row--split" : "hb-row--full"}`}
          >
            {row.map(({ section, span }) => (
              <HomeSection key={section.id} section={section} span={span} closingLabel={strings.makeVideo} />
            ))}
          </div>
        ))}

        <Section id="faq" title={strings.faq} className="hb-faq" band>
          <Faq items={content.faq} />
        </Section>

        {last ? (
          <div className="ss-container hb-row hb-row--full">
            <HomeSection section={last} span={12} closing closingLabel={strings.makeVideo} />
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
