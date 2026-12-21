import { Section, inline } from "@/components/Layout";

/**
 * One section of a page's approved copy, rendered from the shape content/*.json
 * gives it: a heading, its lead paragraph and its steps (numbered) or items.
 * Pages map over content.<key>.sections in the array's own order.
 */
type CopyBlock = { title?: string; body?: string; text?: string } | string;
export type CopySection = {
  id: string;
  title?: string;
  body?: string;
  steps?: CopyBlock[];
  items?: CopyBlock[];
};

function Block({ block, index, numbered }: { block: CopyBlock; index: number; numbered: boolean }) {
  if (typeof block === "string") {
    return (
      <li className="hb-block">
        {numbered ? <span className="hb-block-n" aria-hidden="true">{index + 1}</span> : null}
        <div className="hb-block-text">
          <p>{inline(block)}</p>
        </div>
      </li>
    );
  }
  const body = block.body ?? block.text;
  return (
    <li className="hb-block">
      {numbered ? <span className="hb-block-n" aria-hidden="true">{index + 1}</span> : null}
      <div className="hb-block-text">
        {block.title ? <h3>{inline(block.title)}</h3> : null}
        {body ? <p>{inline(body)}</p> : null}
      </div>
    </li>
  );
}

/** The steps or items of a section as a list; steps are a real sequence and carry their number. */
export function Blocks({ section, variant }: { section: CopySection; variant?: "cards" | "rows" }) {
  const list = section.steps?.length ? section.steps : section.items;
  const numbered = Boolean(section.steps?.length);
  const List = numbered ? "ol" : "ul";
  if (!list?.length) return null;
  return (
    <List className={variant ? `hb-blocks hb-blocks--${variant}` : "hb-blocks"}>
      {list.map((block, index) => <Block key={index} block={block} index={index} numbered={numbered} />)}
    </List>
  );
}

export function ContentSection({ section, band }: { section: CopySection; band?: boolean }) {
  return (
    <Section id={section.id} title={section.title} lead={section.body} band={band}>
      <Blocks section={section} />
    </Section>
  );
}

/** Every section of a page, in the order the content file lists them. */
export default function ContentSections({ sections, bandIds = [] }: { sections: CopySection[]; bandIds?: string[] }) {
  return (
    <>
      {sections.map((section) => (
        <ContentSection key={section.id} section={section} band={bandIds.includes(section.id)} />
      ))}
    </>
  );
}
