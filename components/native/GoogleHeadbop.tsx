import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import CopyText from './CopyText';
import ContentSections from './ContentSections';

/**
 * The Google headbop landing page: its approved copy (content/google-headbop.json)
 * rendered in full — lead, sections with their steps and links, FAQ — with the
 * site's own header and footer, same doc layout as the other guides.
 */
const path = '/google-headbop/';

export default function GoogleHeadbop({ content, config }: { content: any; config: any }) {
  const t = uiStringsFor(config.language);
  const faq = Array.isArray(content.faq) ? content.faq : [];
  return <>
    <a className="hb-skip" href="#main">{t.skip}</a>
    <SiteHeader config={config} currentPath={path} />
    <main id="main" className="ss-main hb-doc">
      <article>
        <div className="ss-container hb-doc-head">
          <div>
            <h1>{content.h1}</h1>
            <p><CopyText>{content.heroText}</CopyText></p>
          </div>
        </div>
        <ContentSections sections={content.sections ?? []} />
        {faq.length ? <section className="ss-container ss-faq" aria-label={content.title}>
          <h2>Frequently asked questions</h2>
          <dl>
            {faq.map((entry: any, index: number) => <div key={index}>
              <dt>{entry.question}</dt>
              <dd>{renderCopy(entry.answer)}</dd>
            </div>)}
          </dl>
        </section> : null}
        {content.ctas?.length ? <div className="ss-container hb-links">
          {content.ctas.map((cta: any) => <a key={cta.href} className={cta.primary ? 'ss-action' : undefined} href={cta.href}>{cta.label}</a>)}
        </div> : null}
      </article>
    </main>
    <SiteFooter config={config} currentPath={path} />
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
