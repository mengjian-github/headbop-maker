import { Section } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import CopyText from './CopyText';
export default function CookiesPage({content,config}:{content:any;config:any}) {
 const t=uiStringsFor(config.language);
 return <>
  <a className="hb-skip" href="#main">{t.skip}</a>
  <SiteHeader config={config} currentPath="/cookies/" />
  <main id="main" className="ss-main hb-doc hb-cookies">
   <article><div className="ss-container hb-doc-head">
    <div><h1>{content.h1}</h1><p><CopyText>{content.heroText}</CopyText></p><small>Last updated: <time itemProp="dateModified" dateTime="2026-12-17">December 17, 2026</time></small></div>
    
   </div>
   {content.sections.map((s:any,i:number)=><Section key={s.id} id={s.id} title={s.title} className={i===0?"hb-tone hb-pair":"hb-article"}>
    <div className="hb-copy">
     <p><CopyText>{s.body}</CopyText></p>
     {s.items && <dl>{s.items.map((item:any)=><div key={item.title}><dt>{item.title}</dt><dd><CopyText>{item.body}</CopyText></dd></div>)}</dl>}
    </div>
   </Section>)}
   <div className="ss-container hb-links">{content.ctas?.map?.((a:any)=><a key={a.href} href={a.href}>{a.label}</a>)}</div>
   </article>
  </main>
  <SiteFooter config={config} currentPath="/cookies/" />
 </>;
}
