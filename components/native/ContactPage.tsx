import { Section } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import CopyText from './CopyText';
import { ReportForm } from './ReportForm';

/**
 * Contact as the plan draws it: the message form is the page's main column and
 * the checklist of what to write sits beside it; anything the copy leaves as
 * plain prose follows as a reading column. Sections render in the order
 * content.contact.sections lists them.
 */
function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export default function ContactPage({ content, config }: { content: any; config: any }) {
  const t = uiStringsFor(config.language);
  const sections: any[] = content.sections ?? [];
  const aside = sections.filter((s) => s.steps?.length || s.items?.length);
  const prose = sections.filter((s) => !(s.steps?.length || s.items?.length));
  return <>
    <a className="hb-skip" href="#main">{t.skip}</a>
    <SiteHeader config={config} currentPath="/contact/" />
    <main id="main" className="ss-main hb-doc hb-contact">
      <article>
        <div className="ss-container hb-doc-head" id="contact-form">
          <div className="hb-contact-main">
            <h1>{content.h1}</h1>
            <p><CopyText>{content.heroText}</CopyText></p>
            <ReportForm t={t} />
          </div>
          {aside.length ? <aside className="hb-contact-aside">
            {aside.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <h2 id={`${s.id}-title`}>{s.title}</h2>
              {s.body ? <p><CopyText>{s.body}</CopyText></p> : null}
              {s.steps?.length ? <ol>{s.steps.map((step: any, i: number) => <li key={i}><CopyText>{text(typeof step === 'string' ? step : step.body ?? step.text)}</CopyText></li>)}</ol> : null}
              {s.items?.length ? <dl>{s.items.map((item: any, i: number) => typeof item === 'string'
                ? <div key={i}><dd><CopyText>{item}</CopyText></dd></div>
                : <div key={i}><dt>{item.title}</dt><dd><CopyText>{text(item.body ?? item.text)}</CopyText></dd></div>)}</dl> : null}
            </section>)}
          </aside> : null}
        </div>
        {prose.map((s) => <Section key={s.id} id={s.id} title={s.title}>
          <div className="hb-copy"><p><CopyText>{s.body}</CopyText></p></div>
        </Section>)}
        <div className="ss-container hb-links">{content.ctas?.map?.((a: any) => <a key={a.href} href={a.href}>{a.label}</a>)}</div>
      </article>
    </main>
    <SiteFooter config={config} currentPath="/contact/" />
  </>;
}
