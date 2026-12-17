import { Section } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import CopyText from './CopyText';
import { ReportForm } from './ReportForm';
export default function ContactPage({content,config}:{content:any;config:any}) {
 const t=uiStringsFor(config.language);
 return <>
  <a className="hb-skip" href="#main">{t.skip}</a>
  <SiteHeader config={config} currentPath="/contact/" />
  <main id="main" className="ss-main hb-doc hb-contact">
   <article><div className="ss-container hb-doc-head">
    <div><h1>{content.h1}</h1><p><CopyText>{content.heroText}</CopyText></p><small>Last updated: <time itemProp="dateModified" dateTime="2026-12-17">December 17, 2026</time></small></div>
    <ReportForm t={t} />
   </div>
   {content.sections.map((s:any,i:number)=><Section key={s.id} id={s.id} title={s.title} className={i===0?"hb-pair":"hb-split"}>
    <div className="hb-copy">
     <p><CopyText>{s.body}</CopyText></p>
     {s.items && <dl>{s.items.map((item:any)=><div key={item.title}><dt>{item.title}</dt><dd><CopyText>{item.body}</CopyText></dd></div>)}</dl>}
    </div>
   </Section>)}
   <div className="ss-container hb-links">{content.ctas?.map?.((a:any)=><a key={a.href} href={a.href}>{a.label}</a>)}</div>
   </article>
  </main>
  <SiteFooter config={config} currentPath="/contact/" />
 </>;
}
