"use client";

import { useEffect } from "react";

// Starts the site's own checkout on a payment control (the same-origin
// /api/pay/checkout route, which answers HTML to this navigation), so every
// element marked data-shipsite-checkout is a real payment entry point. The
// Worker disables it before keys are bound and keeps the free path after
// hydration too, so this only ever moves the visitor to the checkout URL.
export default function ShipsiteCheckout() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? (event.target.closest<HTMLElement>("[data-shipsite-checkout]")) : null;
      if (!target) return;
      const href = target.getAttribute("href");
      if (!href) return; // a control that marks itself without a route is left alone
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      window.location.assign(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
