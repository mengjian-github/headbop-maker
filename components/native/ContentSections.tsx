import { Section, inline } from "@/components/Layout";

/**
 * One section of a page's approved copy, rendered from the shape content/*.json
 * gives it: a heading, its lead paragraph and its steps (numbered) or items.
 * Pages map over content.<key>.sections in the array's own order.
 */
type CopyBlock = { title?: string; body?: string; text?: string } | string;
export type CopyTable = {
  caption?: string;
  columns: string[];
  rows: { cells: string[] }[];
};
export type CopyLink = { label: string; href: string; primary?: boolean };
export type CopySection = {
  id: string;
  title?: string;
  body?: string;
  steps?: CopyBlock[];
  items?: CopyBlock[];
  table?: CopyTable;
  links?: CopyLink[];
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
      {section.table ? (
        <table>
          {section.table.caption ? <caption>{inline(section.table.caption)}</caption> : null}
          <thead>
            <tr>{section.table.columns.map((column) => <th key={column} scope="col">{inline(column)}</th>)}</tr>
          </thead>
          <tbody>
            {section.table.rows.map((row, r) => (
              <tr key={r}>{row.cells.map((cell, c) => <td key={c}>{inline(cell)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <Blocks section={section} />
      {section.links?.length ? (
        <p className="ss-cluster">
          {section.links.map((link) => (
            <a key={link.href + link.label} className={link.primary ? "ss-action" : undefined} href={link.href}>{inline(link.label)}</a>
          ))}
        </p>
      ) : null}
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
