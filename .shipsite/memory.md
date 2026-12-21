# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-20 · Keep the existing visual style and upload as the main action, and add a quiet Change template link in the loaded template editor that returns to the original gallery card without losing a modified photo without warning;  — owner's words: "Keep existing visual style and the upload as the main action. ... Add a quiet Change template link inside the loaded template editor near the current drawing that returns to the original gallery card; preserve Back and avoid losing a user's modified photo without warning. Keep the ten preset IDs, BPM and layouts, preview toggles, export audio, login, and all existing music page links and logic." — examples, not rules: /headbop-templates/; the ten preset IDs, BPM and layouts; music page links — why: The operator wants the gallery and editor improved without changing this site's established actions or existing functionality. (from owner)
- 2026-12-20 · Add an independent tap-tempo tool to Headbop Maker that measures taps, supports tempo adjustment and beat playback, and carries a valid tempo into the editor, with practical sync guidance and links to the relevant site p — owner's words: "Implement a functional music timing tool integrated with the Headbop editor at /headbop-maker-with-music/ in English. This is an engineering change. Deliver a real independent tap-tempo calculator, not another copy of the home uploader. Let visitors tap or press Space in time with their song, display measured BPM from the intervals, allow reset, half/double tempo, manual correction and a play/stop" — examples, not rules: /headbop-maker-with-music/; 500 ms intervals = 120 BPM; all ten working gallery presets — why: The operator requests a functional music-timing workflow integrated with this site's existing editor. (from owner)
- 2026-12-20 · Add a functional Headbop templates gallery with ten selectable animated presets, preserve the existing tool and its capabilities, and verify the full gallery-to-editor workflow and exports. — owner's words: "Deliver the actual Headbop templates feature and one useful English page at /headbop-templates/ in this change. Work from the latest site, preserve login, music, existing pages and anonymous local video export. Reuse the current editor, design tokens and beat engine. This is a product build with functional presets, not just a guide. Implement five distinct original local vector drawings (cat with " — examples, not rules: /headbop-templates/; cat with headphones; robot; owl — why: The operator requests this specific product build for Headbop Maker and says to preserve existing pages and behavior; these are site-specific implementation decisions, not general rules for every owner's site. (from owner)
- 2026-12-18 · 本项目长期增长与转化验收：外链最新目标每日30条，取代旧10条目标口径，不自动调整执行配额；依实际分配及回执分列提交、存活、有效引荐。优先手机单张自有宠物照多头像跟拍导出；模板用量非搜索量；首页、教程分工，宠物专页须真实独立样例和可运行预设。每日按原排程核验上线、索引、查询目标页和真人制作导出，分开样例与自动化，按下述规则排障。仅现有权限预算，本地免费免登录。 — owner's words: "Headbop 增长优先级补充，作为后续增长与转化的长期验收依据。请只把以下内容记入本项目现有做站原则或原计划备注，沿用当前教程和多头像模板队列，不新开规划、开发、投放或定时任务，不中断在途版本。1. 站主最新目标为每日外链30条，按实际分配和回执计，分别看提交、存活、有效引荐。2. 重点验证用户能否只用一张自有宠物照在手机上做出多头像跟拍并导出。CapCut 的 HEADBOP TREND 和 headbop cat 2 模板分别需要7、8段素材，使用量证明玩法有人用，不能当作搜索量。首页服务 headbop maker，已有教程负责 how to，宠物同款有真实独立样例和可运行预设后再做专页。3. 每日优先核验上线地址、可索引状态、GSC查询和目标页、真人开始制作与成功导出，样例体验和自动化分开。缺数据先查采集；有曝光无点击优化标题和预览；有访问无导出先修手机体验；避免为凑页数重复建页" (from dijiang:turn_46a64b39543e439bbd71)
- 2026-12-18 · 2026年12月18日至24日沿用每日增长排程，优先收录和新词，独立评估宠物与多人需求，仅免费相关创作者渠道，外链每日总限10，不重复排程。orq_r1vpg2xo4m — owner's words: "未来7天增长优先检查收录和新出词，分别评估宠物头像玩法、多人合拍模板等有独立价值的需求，复用当前排程和已有外链日限10，优先相关创作者渠道。" (from dijiang:turn_9698733fa57c4771a157)

## Never do
_(none yet)_

## Product decisions
- 2026-12-21 · Headbop Maker uses the Beat-Frame Studio design system: deep charcoal-slate stage (#1D2129), pure white two-bay workbench (#FFFFFF), signal crimson (#C81E3C), warm beat amber (#F5B700), Outfit + Plus Jakarta Sans, and a  — why: Validated via check_design (0 findings) and self_check_draft (0 source defects) for headbop-maker.net to give casual mobile creators an unmistakable, fast, privacy-first vertical headbop editor without colliding with generic software-blue or terracotta templat (from run_8a26378f-971-design)

## Open issues
- 2026-12-19 · QA keeps finding: commerce:google-sign-in: the Google sign-in control is on the page but never visible to a visitor — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_a5633cf8-8fc-infra-qa)

## Lessons
- 2026-12-19 · Keep AccountArea directly inside Header actions and show callback messages below Header. — why: At 320px, sharing the actions row with the error message squeezed login to 29px wide; separating it restored 100px. (from run_1b1836eb-707)
- 2026-12-17 · Keep writing contact path/payload and event props/occurred_at alongside legacy fields from the original D1 schema. — why: Legacy columns alone stored submissions and events but did not feed the inbox or funnel readers. (from run_97dd5a7a-a5c)
