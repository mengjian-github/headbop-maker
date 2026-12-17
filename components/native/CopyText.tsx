import type { ReactNode } from "react";

/** Render the small inline-link subset used by approved long copy. */
export function inlineCopy(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return parts.map((part, index) => {
    const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!match) return <span key={index}>{part}</span>;
    const [, label, href] = match;
    const external = /^https?:\/\//.test(href);
    return (
      <a key={index} href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {label}
      </a>
    );
  });
}

export default function CopyText({ children }: { children: string }) {
  return <>{inlineCopy(children)}</>;
}
