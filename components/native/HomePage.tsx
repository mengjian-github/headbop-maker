'use client';
import { Faq, Section } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import HeadbopTool from './HeadbopTool';
import CopyText from './CopyText';

const internalPaths = ['/headbop-templates/', '/headbop-maker-with-music/', '/how-to-make-a-headbop-animation/'];

/** The copy agent wrote bare internal paths; render them as the links they name. */
function renderCopy(value: string) {
  const text = String(value ?? '');
  const chunks = text.split(/(\/headbop-templates\/|\/headbop-maker-with-music\/|\/how-to-make-a-headbop-animation\/)/g);
  return chunks.map((chunk, index) => {
    if (internalPaths.includes(chunk)) {
      const label = chunk === '/headbop-templates/' ? 'the animated templates' : chunk === '/headbop-maker-with-music/' ? 'the with-music guide' : 'the four-head tutorial';
      return <a key={index} href={chunk}>{label}</a>;
    }
    return <CopyText key={`c${index}`}>{chunk}</CopyText>;
  });
}

export default function HomePage({ content, config }: { content: any; config: any }) {
  const strings = uiStringsFor(config.language);
  const cta = content.ctas?.[0];
  return <>
    <a className="hb-skip" href="#main">{strings.skip}</a>
    <SiteHeader config={config} currentPath="/" />
    <main id="main" className="ss-main hb-home">
      <section id="headbop" className="hb-tool-hero ss-full" aria-labelledby="home-title">
        <div className="ss-container">
          <h1 id="home-title">{content.h1}</h1>
          <HeadbopTool t={strings} title={content.h1} />
          <p className="hb-hero-intro"><CopyText>{content.heroText}</CopyText></p>
          {cta ? <p className="hb-hero-cta"><a href={cta.href}>{cta.label}</a></p> : null}
        </div>
      </section>
      <div className="hb-home-sections">
        {content.sections.map((section: any) => {
          if (section.id === 'editor') return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
          </Section>;
          if (section.id === 'framing-and-beat') return <Section key={section.id} id={section.id} title={section.title} aside={<img className="hb-figure" src="/framing-guide.svg" alt={strings.framingFigure} />}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
            <dl className="hb-legend">
              {Array.isArray(section.items) && section.items.map((item: any) => <div key={typeof item === 'string' ? item : item.title}><dt>{typeof item === 'string' ? item : item.title}</dt><dd>{typeof item === 'string' ? item : renderCopy(item.body)}</dd></div>)}
            </dl>
          </Section>;
          if (section.id === 'why-free') return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
            {Array.isArray(section.items) && <ul className="hb-claim-list">{section.items.map((item: any) => {
              if (typeof item === 'string') return <li key={item}>{renderCopy(item)}</li>;
              return <li key={item.title}><strong>{item.title}</strong>{' '}{renderCopy(item.body)}</li>;
            })}</ul>}
          </Section>;
          return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
          </Section>;
        })}
        <Section id="faq" title={strings.faq}><Faq items={content.faq} /></Section>
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
