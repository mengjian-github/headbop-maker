import { Cards, Closing, Faq, Section } from "@/components/Layout";
import { ClosingAction, HomeFaqSection, HomeSection } from "@/components/HomeSection";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import HeadbopTool from "./HeadbopTool";
import CopyText from "./CopyText";

function NodDiagram({ label, caption }: { label: string; caption: string }) {
  return <figure className="hb-nod-figure">
    <svg viewBox="0 0 360 260" role="img" aria-label={label}>
      <path className="hb-nod-shoulders" d="M76 232c9-55 50-78 104-78s95 23 104 78" />
      <path className="hb-nod-neck" d="M155 164l-5 42h60l-5-42" />
      <g className="hb-nod-head">
        <ellipse cx="180" cy="91" rx="70" ry="79" />
        <path d="M154 93q26 22 52 0" fill="none" />
        <circle cx="155" cy="72" r="5" /><circle cx="205" cy="72" r="5" />
      </g>
      <circle className="hb-nod-pivot" cx="180" cy="174" r="7" />
      <path className="hb-nod-arrow" d="M267 55q33 54-4 107" fill="none" />
      <path className="hb-nod-arrow" d="M251 151l12 13 13-12" fill="none" />
    </svg>
    <figcaption>{caption}</figcaption>
  </figure>;
}

function sectionContent(section: any) {
  return <>
    <p className="hb-section-lead"><CopyText>{section.body}</CopyText></p>
    {section.steps ? <ol className="hb-steps">{section.steps.map((step: any, index: number) => <li key={step.title}>
      <span>{index + 1}</span><div><h3>{step.title}</h3><p><CopyText>{step.body}</CopyText></p></div>
    </li>)}</ol> : null}
    {section.items ? <Cards>{section.items.map((item: any) => <article className="hb-card" key={item.title}>
      <h3>{item.title}</h3><p><CopyText>{item.body}</CopyText></p>
    </article>)}</Cards> : null}
  </>;
}

const faqTopics = new Set(["editor", "framing-and-beat", "how-the-nod-works", "download-and-recovery", "what-you-can-make", "after-the-download", "browser-support"]);

// "What the plans are worth" states its fact once, in the page's own FAQ
// question ("What do the plans cost, and what do they include?"), which every
// other route's page content answers in its own words; llms-full.txt still
// carries this section's own wording, so no copy is dropped from the site.
export default function HomePage({ content, config }: { content: any; config: any }) {
  const strings = uiStringsFor(config.language);
  const topics = content.sections.filter((section: any) => faqTopics.has(section.id)).map((section: any) => ({
    key: section.id,
    question: <span id={section.id}>{section.title}</span>,
    answer: <>
      {sectionContent(section)}
      {section.id === "how-the-nod-works" && <NodDiagram label={strings.nodDiagram} caption={strings.nodCaption} />}
    </>,
  }));
  return <>
    <a className="hb-skip" href="#main">{strings.skip}</a>
    <SiteHeader config={config} currentPath="/" />
    <main id="main" className="ss-main hb-home">
      <section id="headbop" className="hb-tool-hero" aria-labelledby="home-title">
        <div className="ss-container">
          <h1 id="home-title">{content.h1}</h1>
          <HeadbopTool t={strings} title={content.h1} />
          <p className="hb-hero-intro"><CopyText>{content.heroText}</CopyText></p>
          <a href="/how-to-make-a-headbop-animation/">How to make a Headbop animation with four heads</a><p><a href="/headbop-maker-with-music/">Tap to find your song’s BPM</a></p>
        </div>
      </section>
      <div className="hb-home-sections">
        {content.sections.map((section: any) => {
          // plan-value renders as the FAQ row only — its paragraph, steps and
          // price line would otherwise say the same facts a second time.
          if (section.id === "plan-value") return null;
          if (faqTopics.has(section.id)) return null;
          if (section.id === "place-head") return <HomeSection key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
            <p>{section.preview}</p>
            <p><a href="/how-to-make-a-headbop-animation/">Headbop tutorial: compare three tempos on four heads</a></p>
          </HomeSection>;
          if (section.id === "wide-frame") return <HomeSection key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
            <Cards>{section.examples.map((example: {title: string; body: string; image: string; alt: string}) =>
              <figure key={example.image}>
                <img src={example.image} alt={example.alt} width="320" height="400" loading="lazy" />
                <figcaption><strong>{example.title}</strong><p>{example.body}</p></figcaption>
              </figure>
            )}</Cards>
            <p>{section.repeat} <a href="#headbop-editor">{section.link}</a></p>
          </HomeSection>;
          if (section.id === "start-now") return <div key={section.id}>
            <HomeFaqSection id="faq" title={strings.faq}><Faq items={[...topics, ...content.faq]} /></HomeFaqSection>
            <ClosingAction id={section.id} title={section.title} line={section.body} action={<a className="hb-primary" href="#headbop">{strings.makeVideo}</a>} />
          </div>;
          if (section.id === "free-tools-comparison") return <HomeSection key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead"><CopyText>{section.body}</CopyText></p>
            <div className="ss-scroll hb-comparison"><table>
              <caption>{section.table.caption} · {strings.checked} <time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt}</time></caption>
              <thead><tr>{section.table.columns.map((column: string) => <th key={column} scope="col">{column}</th>)}</tr></thead>
              <tbody>{section.table.rows.map((row: any) => <tr key={row.recordKey}>{row.cells.map((cell: string, index: number) => index === 0
                ? <th key={cell} scope="row"><a href={row.sourceUrl} target="_blank" rel="noreferrer">{cell}</a></th>
                : <td key={`${row.recordKey}-${index}`}>{cell}</td>)}</tr>)}</tbody>
            </table></div>
            {section.items?.map((item: any) => <p className="hb-table-note" key={item.title}><strong>{item.title}.</strong> <CopyText>{item.body}</CopyText></p>)}
          </HomeSection>;
          return <HomeSection key={section.id} id={section.id} title={section.title}>
            {sectionContent(section)}
          </HomeSection>;
        })}
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
