# SIDECRAFT Motion Rules

The shared motion system lives in /css/motion-system.css and /js/motion-engine.js. Pages middleware injects both assets on every HTML response, including nested routes and future pages. Do not duplicate the system in individual pages.

## Required hooks

| Hook | Purpose | Usage |
|---|---|---|
| sc-segmented | Animated tab or mode selector with a moving pill | Add to a container whose direct children are tabs or buttons. |
| data-magnetic | Small cursor-following pull on desktop | Add to a primary CTA, not dense navigation. |
| data-hold-confirm | Requires a 750 ms hold before Clear, Reset, or Delete activates | Use only for destructive or irreversible controls. |
| data-progress-btn | Inline progress affordance for action buttons | Dispatch sc:done on the button after successful completion. |
| sc-skeleton | Dark/light-aware shimmer placeholder | Apply while async content loads; remove when real content is rendered. |
| sc-like-btn | Spring-pop for Like, Favorite, or Upvote | Add to an actionable control; data-like and data-upvote auto-bind. |

## Optional hooks and completion events

- data-sc-reveal opts an element into scroll reveal. Common cards are auto-bound.
- aria-busy=true on a container marks remote work; add sc-ai-surface for a subtle animated border.
- The engine observes future DOM additions with MutationObserver, so dynamically inserted cards and controls are enhanced too.
- After a successful action, dispatch a bubbling sc:done event from its progress button.
- After successful copy or share, dispatch sc:copied or sc:shared from the relevant control. The engine never claims success by itself.

## Performance and accessibility

- Prefer transform, translate, and opacity. Blur and other filters are limited to image reveal.
- prefers-reduced-motion: reduce disables motion and keeps revealed content visible.
- Magnetic motion is desktop-pointer only; touch interaction is unaffected.
- Keep mobile tap targets at least 44 × 44 px.
- Spring timing tokens are centralized: --ease-spring, --ease-snappy, and --ease-smooth.

ARCHITECTURE.md is not present on the production branch at the time this rule file was added. Reference this document from its frontend standards section if an architecture guide is introduced later.