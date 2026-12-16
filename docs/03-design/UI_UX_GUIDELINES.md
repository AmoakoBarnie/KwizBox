# UI_UX_GUIDELINES.md

Part of `docs/03-design/`. The design language of KwizBox, extracted from the live implementation (`frontend/src/styles.css` and the components) so new work stays consistent.

## Identity

- **Audience:** Ghanaian learners about 9 to 18 years old on low-end Android devices, often on 3G.
- **Feel:** playful, celebratory, and proudly Ghanaian, but fast and legible.
- **Mobile-first:** everything is designed for the phone. Desktop is a stretched phone, not a separate layout.

## Color system

| Token | Value | Use |
|---|---|---|
| Ghana green | `#00B36B` | primary actions, success |
| Ghana gold | `#FFD23F` | accents, highlights, streaks |
| Ghana red | `#CE1126` | wrong answers, destructive actions |
| Night-sky navy gradient | `#050a18` to `#0f1f35` | dark theme background |
| Glass cards | translucent plus `backdrop-filter: blur` | panels and sections |

Dark theme is the default. A light theme toggle (sun/moon, top right) switches to light. The night-sky layer, with stars, planets, and a shooting star, renders only in dark theme.

## Components and patterns

- Glassmorphism cards for all content panels.
- Kente-pattern frames (`KenteFrame.jsx`) for decorative titles and borders.
- Inline expandable sections for quiz selection, with no popup overlays.
- A mascot system in 3D using React Three Fiber. State drives the clips: thinking maps to `idle`, correct to `celebrate`, wrong to `encourage`, and walking to `walk`. Characters come from class level and gender (`shs_male`, `youth_male`, `shs_female`, and `youth_female`). Clip names are a load-bearing contract; see `models/README.md`.
- Feedback rituals: confetti on results, sound effects for correct, wrong, streak, combo, and click with a persistent toggle, and a flame animation for streaks.
- Page transitions use framer-motion springs throughout.

## Accessibility rules (non-negotiable)

1. Focus-visible rings on every interactive element.
2. A skip-navigation link is present.
3. `prefers-reduced-motion` is respected, including JavaScript-driven motion. The CSS `no-motion` class alone is not enough, so components need their own guards. `verify-reduced-motion.mjs` verifies this.
4. Text contrast holds in both themes.
5. Touch targets are sized for small screens.

## Performance rules (design-level)

- Low data: no large images. Use SVG diagrams only where they teach something.
- 3D assets are meshopt-compressed GLBs. Keep the decoder wired.
- The PWA shell is cached for offline startup, but quiz content is online only for now. Saved-pack practice works through IndexedDB while the app stays open; a full offline quiz pack is out of scope.

## When adding new UI

- Reuse the design tokens and the glass-card language. Do not introduce a second visual system.
- New animated elements must ship with a reduced-motion path.
- New pages get routes in `App.jsx` with framer-motion transitions that match the existing ones.
- Anything user-facing that collects data must be reflected in the policy pages. `policy-check.mjs` will flag drift.