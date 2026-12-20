"use client";

// The home's section headings look like expandable accordions (Clarity
// recording, 2026-12-19: visitors click "Questions before you bop…" and
// "What moves when the frame is too wide?" and leave). These wrappers make
// them genuinely expandable — the heading is the summary, the section's
// answer (lead + body) opens inline under it — keeping the kit's own
// ss-head / ss-body markup, class names and type scale untouched. The kit's
// Section and Closing cannot be edited (Layout.tsx is the platform's), so the
// markup is composed here, from the kit's own parts.

import { useId, useState, type ReactNode, type SyntheticEvent } from "react";

type Body = { lead?: ReactNode; children?: ReactNode };

function useDisclosure(): [boolean, (event: SyntheticEvent<HTMLDetailsElement>) => void] {
  const [open, setOpen] = useState(true);
  return [open, (event) => setOpen(event.currentTarget.open)];
}

/** The section's head and body in the kit's markup, with the head as a disclosure summary. */
function Disclosure({ title, titleId, lead, children }: Body & { title: ReactNode; titleId: string }) {
  const [open, onToggle] = useDisclosure();
  return (
    <div className="ss-head">
      <details className="hb-section-details" open={open} onToggle={onToggle}>
        <summary id={titleId}>{title}</summary>
        {lead ? <p className="ss-lead lead">{lead}</p> : null}
        {children ? <div className="ss-body">{children}</div> : null}
      </details>
    </div>
  );
}

/**
 * A section of the home whose heading opens and closes its answer. The
 * structure mirrors the kit's Section (ss-section > ss-container > ss-head >
 * heading + lead / ss-body), so the site's spacing, measure and type scale
 * apply unchanged; the heading itself becomes the summary of a native
 * <details>.
 */
export function HomeSection({ id, title, lead, children }: Body & { id?: string; title: ReactNode }) {
  const reactId = useId();
  const titleId = id ? `${id}-title` : reactId;
  return (
    <section id={id} aria-labelledby={titleId} className="ss-section ss-lines" data-reading="">
      <div className="ss-container">
        <Disclosure title={title} titleId={titleId} lead={lead}>{children}</Disclosure>
      </div>
    </section>
  );
}

/**
 * The FAQ section: the heading ("Questions before you bop") shares one
 * disclosure with the question rows inside it, so a click on the heading
 * opens the whole block.
 */
export function HomeFaqSection({ id, title, children }: Body & { id?: string; title: ReactNode }) {
  return <HomeSection id={id} title={title}>{children}</HomeSection>;
}

/**
 * The page's closing action: its heading opens and closes its one line and
 * one action, the same way as a section heading.
 */
export function ClosingAction({ id, title, line, action }: { id?: string; title: ReactNode; line?: ReactNode; action: ReactNode }) {
  const reactId = useId();
  const titleId = id ? `${id}-title` : reactId;
  return (
    <section id={id} aria-labelledby={titleId} className="ss-section ss-lines ss-closing ss-band">
      <div className="ss-container">
        <Disclosure title={title} titleId={titleId} lead={line} />
        <div className="ss-closing-action">{action}</div>
      </div>
    </section>
  );
}
