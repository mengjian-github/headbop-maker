'use client';
import CopyText from './CopyText';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import { Section, Faq } from '@/components/Layout';
import ContentSections from './ContentSections';

const path = '/headbop-trend-explained-what-the/';

/** Explainer for the headbop trend: what the meme is, how to pick a layout and tempo, and how to make one. */
export default function HeadbopTrendExplained({ config, content }: { config: any; content: any }) {
  const t = uiStringsFor(config.language);
  const ctas = content.ctas || [];
  const primary = ctas.find((c: any) => c.primary) || ctas[0];
  const secondary = ctas.filter((c: any) => c !== primary);
  return (
    <>
      <a className="hb-skip" href="#main">{t.skip}</a>
      <SiteHeader config={config} currentPath={path} />
      <main id="main" className="ss-main hb-doc">
        <article>
          <div className="ss-container hb-doc-head">
            <div>
              <h1>{content.h1}</h1>
              <p><CopyText>{content.heroText}</CopyText></p>
              {primary ? (
                <p className="ss-cluster">
                  <a className="hb-primary" href={primary.href}>{primary.label}</a>
                  {secondary.map((c: any) => (
                    <a key={c.href + c.label} href={c.href}>{c.label}</a>
                  ))}
                </p>
              ) : null}
            </div>
          </div>
          <ContentSections sections={content.sections} />
          <Section id="faq" title={t.faq}>
            <Faq items={(content.faq || []).map((f: any) => ({ question: f.question, answer: <CopyText>{f.answer}</CopyText> }))} />
          </Section>
          {primary ? (
            <div className="ss-container hb-links">
              <a className="hb-primary" href={primary.href}>{primary.label}</a>
            </div>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} currentPath={path} />
    </>
  );
}
