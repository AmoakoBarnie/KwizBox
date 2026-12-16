# UI and UX guidelines

Part of `docs/03-design/`. The design language of KwizBox, taken from the live
implementation (`frontend/src/styles.css` and the components) so new work stays
consistent.

## Identity

The audience is Ghanaian learners roughly 9 to 18 years old, mostly on low-end
Android phones and often on 3G. The feel should be playful and celebratory, proudly
Ghanaian, but still fast and legible.

Everything is designed for the phone. A desktop is the stretched phone, not a
separate layout.

## Color system

| Token | Value | Use |
|---|---|---|
| Ghana green | `#00B36B` | primary actions, success |
| Ghana gold | `#FFD23F` | accents, highlights, streaks |
| Ghana red | `#CE1126` | wrong answers, destructive |
| Night-sky navy gradient | `#050a18 → #0f1f35` | dark theme background |
| Glass cards | translucent + `backdrop-filter: blur` | panels/sections |

Dark theme is the default. A light theme is available through a toggle with a sun
and moon icon in the top right. The night-sky layer, with its stars, planets and
shooting star, renders only in dark theme.

## Components and patterns

- Glassmorphism cards hold all content panels.
- `KenteFrame.jsx` draws the Kente-pattern frames used on decorative titles and
  borders.
- Quiz selection uses inline expandable sections rather than popup overlays.
- The mascot system is 3D, built on React Three Fiber. It is state-driven: the
  clips run `thinking` to `idle`, `correct` to `celebrate`, `wrong` to `encourage`,
  and `walking` to `walk`. Characters are chosen by class level and gender:
  `shs_male`, `youth_male`, `shs_female` and `youth_female`. Clip names are a
  load-bearing contract, see `models/README.md`.
- Feedback rituals include confetti on results, sound effects for correct, wrong,
  streak, combo and click with a persistent toggle, and a flame animation for
  streaks.
- Page transitions use framer-motion springs throughout.

## Accessibility rules (non-negotiable)

1. Focus-visible rings on all interactive elements.
2. A skip-navigation link is present.
3. `prefers-reduced-motion` is respected, including JS-driven motion. A CSS
   `no-motion` class alone is not enough; components need their own guards. This
   is checked by `verify-reduced-motion.mjs`.
4. Text contrast holds in both themes.
5. Touch targets are sized for small screens.

## Performance rules (design level)

- Keep data low. There are no large images, and SVG diagrams appear only where they
  are pedagogically needed.
- 3D assets are meshopt-compressed GLBs, and the decoder stays wired.
- The PWA shell is cached for offline startup. Quiz content itself is online-only
  for now, because offline packs are out of the current scope.

## When adding new UI

Reuse the design tokens and the glass-card language. Do not introduce a second
visual system. Any new animated element ships with a reduced-motion path. New pages
get routes in `App.jsx` with framer-motion transitions to match. Anything
user-facing that collects data has to show up in the policy pages, because
`policy-check.mjs` will flag drift.