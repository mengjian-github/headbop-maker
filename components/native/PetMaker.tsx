'use client';
import { Cards, Closing, Faq, Section } from '@/components/Layout';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { uiStringsFor } from '@/lib/ui-strings';
import HeadbopTool from './HeadbopTool';
import { Blocks } from './ContentSections';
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

export default function PetMaker({ content, config }: { content: any; config: any }) {
  const strings = uiStringsFor(config.language);
  const cta = content.ctas?.[0];
  return <>
    <a className="hb-skip" href="#main">{strings.skip}</a>
    <SiteHeader config={config} currentPath="/pet-headbop-maker/" />
    <main id="main" className="ss-main hb-home">
      <section id="headbop" className="hb-tool-hero" aria-labelledby="pet-title">
        <div className="ss-container">
          <h1 id="pet-title">{content.h1}</h1>
          <HeadbopTool t={strings} title={content.h1} />
          <p className="hb-hero-intro"><CopyText>{content.heroText}</CopyText></p>
          {cta ? <p><a href={cta.href}>{cta.label}</a></p> : null}
        </div>
      </section>
      <div className="hb-home-sections">
        {content.sections.map((section: any) => {
          if (section.id === 'editor') return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
          </Section>;
          if (section.id === 'learn-with-the-sample') return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead"><CopyText>{section.body}</CopyText></p>
            <Cards>{section.items.map((item: any) => <article className="hb-card" key={item.title}>
              <h3>{item.title}</h3><p><CopyText>{item.body}</CopyText></p>
            </article>)}</Cards>
          </Section>;
          return <Section key={section.id} id={section.id} title={section.title}>
            <p className="hb-section-lead">{renderCopy(section.body)}</p>
            <Blocks section={section} variant={section.steps?.length ? 'rows' : 'cards'} />
          </Section>;
        })}
        <Section id="faq" title={strings.faq}><Faq items={content.faq} /></Section>
        <Closing title={cta?.label ?? 'Browse beat presets'} line="Pick a preset, frame a head, and the pet headbop is one export away."
          action={<a className="hb-primary" href={cta?.href ?? '/headbop-templates/'}>{cta?.label ?? 'Browse beat presets'}</a>} />
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
