# Righteous Society design system

## The Journey

Use cinematic pacing, expressive type, human-centered documentary imagery and practical application interfaces. The eight homepage chapters move from orientation to community, programs, THE GUIDE, practical action and support. Preserve the tagline **Where fathers find their way.** Apple, Nike, Linear, and Charity: Water are references for craft only. Use original compositions and appropriately licensed assets.

## Brand foundations

| Color | Hex | Direction |
| --- | --- | --- |
| Midnight Navy | #14283F | About 35%. Trust and stability. Navigation, interface surfaces, Guide. |
| Deep Black | #0B0B0B | About 25%. Resilience and strength. Dark canvas and documentary scenes. |
| Warm Ivory | #F5F1E6 | About 25%. Restoration. Editorial surfaces and light mode. |
| Legacy Gold | #C6922A | About 10%. Purpose and legacy. Accents, strong actions, emphasis. |
| Horizon Blue | #829BB5 | About 5%. Clarity and hope. Way Forward, focus, and guidance accents. |

Ratios are visual guidelines. Use Montserrat bold for headlines, regular for readable body copy, and Light for short supporting lines where contrast remains strong. Use shared `design/tokens.css` for semantic surfaces, ink, accent, focus, spacing, edges, shadows, and motion. Palette values remain fixed while accessible semantic colors adapt by theme. Put gold call-to-action text on deep black or use deep black text on gold. Use the darker semantic accent for gold-toned text on light surfaces. Prefer generous spacing and restrained edge treatments.

## Components and motion

- Use semantic headings, landmark navigation, native details, and minimum 44px interaction targets. Provide visible focus, readable labels, and keyboard access with no forced scrolling. Use native progress elements and adjacent numeric values. Keep core content usable with JavaScript disabled.
- Use floating navigation only when it preserves reading space, with a solid fallback. Use bento grids to communicate hierarchy. Keep full-width scenes, ivory editorial breaks, and deep navy guide surfaces distinct.
- Use `prefers-reduced-motion` for all added animation. Default to short color and elevation responses and use longer entrances only for meaningful chapter changes. Avoid motion-dependent meaning, scroll locking, or artificial waits.
- Use the original organization and compass assets as shipped, with intrinsic proportions and clear space. Use only approved standalone variants for navy, gold, black or ivory; never recolor with filters or recreate the mark. The original standalone files are still pending. The existing asset slots support SVG and transparent PNG. The compass wrapper can reveal on entry and respond to directional navigation focus while preserving the artwork. Keep a static reduced-motion mode. A Guide loader belongs on a real pending request with a text status; 3D remains optional and requires approved original art.
- Use responsive WebP photos, accurate alternative text and lazy loading below the fold. The current fatherhood photographs are generated editorial placeholders; they depict no actual Righteous Society program participant. Replace them with approved and appropriately licensed photography when available.

## Program expressions

Fatherhood Files uses ivory editorial typography. Empty Chair uses dark documentary treatment and quiet photography. Playbook emphasizes planning and hands-on tools. Built Different uses forceful navy typography. Roundtable uses warm imagery and space for conversation. Way Forward pairs Horizon Blue and ivory with clear next steps. THE GUIDE uses a navy stage with gold accents and fictional examples. Member and staff interfaces use quieter motion, readable data and functional navigation.

## Baseline and active limits

The recoverable pre-design checkpoint is `checkpoint/the-journey-before-design`. The review branch integrates the independently developed public/member branches, the separate admin application, and the existing development Worker. No live Auth0, Access, D1, billing, member data, or AI configuration is changed by the design system. Auth0 callback troubleshooting is paused: once resumed, confirm the exchange event separately from the login event, then check configured identity, token validation and the D1 session write. Preserve the protected test hostname, audience validation, disabled alternate URLs and explicit Auth0 development flag.

Demo reports and sample metrics remain fictional. Live Guide loading and member-specific milestones depend on authenticated backend integrations. Official mark variations, 3D and approved photography stay deferred until their originals are supplied.
