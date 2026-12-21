import type { ReactNode } from "react";

/**
 * The one copy renderer every page shares. Approved long copy carries a small
 * inline subset: [label](href) links, **bold** runs and bare internal paths
 * such as /headbop-templates/. Each becomes the element it stands for, so no
 * bracket, asterisk or raw path ever reaches the visitor.
 */
const TOKEN = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|(?<![("\w])\/(?:[a-z0-9-]+\/)+(?:#[a-z0-9-]+)?)/gi;

export function renderCopy(text: string): ReactNode[] {
  const parts = text.split(TOKEN).filter((part) => part !== "");
  return parts.map((part, index) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link;
      const external = /^https?:\/\//.test(href);
      return (
        <a key={index} href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
          {label}
        </a>
      );
    }
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    if (part.startsWith("/")) {
      return (
        <a key={index} href={part}>
          {part}
        </a>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

/** Kept for the components that already import this name. */
export function inlineCopy(text: string): ReactNode[] {
  return renderCopy(text);
}

export default function CopyText({ children }: { children: string }) {
  return <>{renderCopy(children)}</>;
}
