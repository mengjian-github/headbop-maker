import { Section, Plans, PlanCard, Faq } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import CopyText from './CopyText';

export default function PricingPage({ content, config }: { content: any; config: any }) {
  const t = uiStringsFor(config.language);
  const intro = content.sections?.find((s: any) => s.id === 'pricing-intro');
  const hdSection = content.sections?.find((s: any) => s.id === 'hd-export-value');
  return <>
    <a className="hb-skip" href="#main">{t.skip}</a>
    <SiteHeader config={config} currentPath="/pricing/" />
    <main id="main" className="ss-main hb-doc hb-pricing">
      <article>
        <div className="ss-container hb-doc-head">
          <h1>{content.h1}</h1>
          {content.heroText && <p><CopyText>{content.heroText}</CopyText></p>}
        </div>
        {intro && <Section id={intro.id} title={intro.title} className="hb-article">
          <div className="hb-copy"><p><CopyText>{intro.body}</CopyText></p></div>
        </Section>}
        <Section id="plans" title={content.plansTitle} className="hb-tone">
          <Plans>
            <PlanCard
              name={content.free.name}
              price={content.free.price}
              terms={content.free.terms}
              features={content.free.features.map((f: string) => <CopyText key={f}>{f}</CopyText>)}
              action={<a href="/" className="ss-plan-cta"><CopyText>{content.free.cta}</CopyText></a>}
            />
            <PlanCard
              name={content.hd.name}
              price={content.hd.price}
              period={content.hd.period}
              terms={content.hd.terms}
              featured
              features={content.hd.features.map((f: string) => <CopyText key={f}>{f}</CopyText>)}
              action={<a href="/api/pay/checkout?plan=hd-export" data-shipsite-checkout data-product="hd-export" rel="nofollow"><CopyText>{t.offerButton}</CopyText></a>}
            />
          </Plans>
          <p className="hb-copy ss-plan-note"><CopyText>{content.hd.note}</CopyText></p>
        </Section>
        {hdSection && <Section id={hdSection.id} title={hdSection.title} className="hb-article">
          <div className="hb-copy"><p><CopyText>{hdSection.body}</CopyText></p></div>
        </Section>}
        <Section id="pricing-faq" title={content.faqTitle} className="hb-article">
          <Faq items={content.faq.map((f: any) => ({ question: f.question, answer: <CopyText>{f.answer}</CopyText> }))} />
        </Section>
        <div className="ss-container hb-links">{content.ctas?.map?.((a: any) => <a key={a.href} href={a.href}><CopyText>{a.label}</CopyText></a>)}</div>
      </article>
    </main>
    <SiteFooter config={config} currentPath="/pricing/" />
  </>;
}
