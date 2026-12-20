# Design and usability review (2026-12-20)

Review method: [Vercel Web Design Guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines), including visual inspection of the homepage and Q&A on desktop and source review of responsive layouts, controls, states, and form labels.

## Findings and changes

- Homepage: stale launch date and “coming soon” copy conflicted with the already-live library. Removed them, preserved the weekly schedule, added a prominent Q&A link and directions to the published address.
- The oversized headline and generous vertical spacing pushed actionable content down. Tightened the hierarchy while preserving the church's original burgundy, ivory, gold, serif typography and cross motif.
- Q&A: the tall introduction separated the search from results. Reduced top spacing and made question/answer text and topic counts easier to read. Increased touch targets and improved form labels, select contrast and the missing favicon.
- Flyer admin: improved form autocomplete hints and target sizes, preserving authentication, publishing and removal flows.
- Homepage flyer viewer: reserved image dimensions, gave navigation and links clear accessible names and preserved keyboard alternatives.
- Retain the original site identity; avoid gratuitous animations, unrelated imagery and changing sacred or source content.

The external fixture-dependent test is skipped when the source corpus is not available locally. This is not a full Lighthouse or WCAG conformance certification.

## Second pass: frontend design (2026-12-20)

Reviewed with [Anthropic's Frontend Design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design). The website is a church invitation and a readable reference library, not a generic landing page. The palette takes its cue from ivory paper, burgundy vestments, gilded ornament, warm charcoal and soft illuminated text. Retain the golden Coptic cross and serif identity, switch oversized headings to friendlier title case, simplify the noninteractive schedule panel and remove the repeated church footer. Keep the Q&A search hint useful rather than repeating its placeholder.

All three pages share theme tokens. Default is the system appearance; users can select Light, Dark, or System in the quiet footer control, persisted locally. Native controls and browser chrome follow the chosen scheme. Flyer artwork is not inverted. No new external fonts, dependencies or requests beyond the tiny local assets.
