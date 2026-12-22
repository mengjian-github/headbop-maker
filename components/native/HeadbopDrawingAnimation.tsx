'use client';
import CopyText from './CopyText';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import { Section, Faq } from '@/components/Layout';
import ContentSections from './ContentSections';

const path = '/headbop-drawing-animation/';

/** The drawing guide: the copy agent's words, in the same doc family as the four-head tutorial. */
export default function HeadbopDrawingAnimation({ config, content }: { config: any; content: any }) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas?.[0];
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
            </div>
          </div>
          <ContentSections sections={content.sections} />
          <Section id="faq" title={t.faq}>
            <Faq items={(content.faq || []).map((f: any) => ({ question: f.question, answer: <CopyText>{f.answer}</CopyText> }))} />
          </Section>
          {cta ? <div className="ss-container hb-links"><a href={cta.href}>{cta.label}</a></div> : null}
        </article>
      </main>
      <SiteFooter config={config} currentPath={path} />
    </>
  );
}
