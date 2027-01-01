import Music from "./Music";
import MemeMaker from "./MemeMaker";
import PetMaker from "./PetMaker";
import Templates from "./Templates";
import Guide from "./Guide";
import TikTokGuide from "./TikTokGuide";
import HeadbopDrawingAnimation from "./HeadbopDrawingAnimation";
import GoogleHeadbop from "./GoogleHeadbop";
import HeadbopTrendExplained from "./HeadbopTrendExplained";
import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/how-to-make-a-headbop-animation/": Guide,
  "/headbop-for-tiktok/": TikTokGuide,
  "/headbop-templates/": Templates,
  "/headbop-maker-with-music/": Music,
  "/headbop-meme-maker/": MemeMaker,
  "/headbop-drawing-animation/": HeadbopDrawingAnimation,
  "/pet-headbop-maker/": PetMaker,
  "/google-headbop/": GoogleHeadbop,
  "/headbop-trend-explained-what-the/": HeadbopTrendExplained,

  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
};

