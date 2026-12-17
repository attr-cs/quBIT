# Design

<!-- impeccable:design-schema 1 -->

## Direction

A dark room cut by one diagonal. The hero is a single seam running corner to corner: a warm bone plane above it, the near-black room below, and a condensed headline that crosses the line and inverts its fill where it does. Code fragments sit inside both planes, so the seam slices them. Nothing sits in a card.

Below the seam the page settles into normal flow, because a diagonal on every section would trade legibility for novelty.

## The seam

`src/components/landing/seam-hero.tsx`. Two planes are clipped by mirrored polygons so the cut edge is exact: the bone plane keeps `(0 0, 100% 0, 0 100%)`, the room keeps `(0 100%, 100% 0, 100% 100%)`. On phones the bone cut stops at `38%` because a true 45° line erases the lower half of a narrow screen.

The headline is rendered twice, once per plane, each clipped by the same polygon as the plane behind it. That produces the inverted fill without duplicating the words twice in a way a screen reader would announce. The real `<h1>` is visually hidden.

Content on the room side is padded to clear the diagonal, computed from the line's own geometry: at the headline's height the dark region begins at `x ≈ W × (1 − y/H)`. Padding that ignores this leaves text half-swallowed by the bone plane, which is the failure mode to check first on any viewport change.

## Texture

`Grain` is a 32px hairline lattice at 5.5% opacity in the local text colour, used behind both planes. No gradient meshes, no noise overlays, no dot grids.

## Motion

`rise-in` for first paint (700ms, `cubic-bezier(0.22, 1, 0.36, 1)`). The live editor plays one 18.6s take on `requestAnimationFrame`; under `prefers-reduced-motion` it holds a single readable frame.

## Tokens

| Token | Value | Role |
| --- | --- | --- |
| `paper` | `#0c0f0d` | Page ground |
| `paper-deep` | `#121613` | Alternating band, input wells |
| `bone` | `#e8e4d9` | Seam plane above the diagonal |
| `bone-ink` | `#16150f` | Type on bone |
| `bone-muted` | `#4a4539` | Secondary type on bone |
| `ink` | `#eceee8` | Primary text |
| `ink-soft` | `#c6cbc2` | Body copy |
| `muted` | `#9aa096` | Labels, captions |
| `line` | `#262b26` | Hairline rules |
| `line-strong` | `#3a413a` | Hover and focus borders |
| `acid` | `#ccf54e` | Actions, owner caret |
| `cobalt` | `#7f9cff` | Peer caret only |
| `night` | `#0a0d0b` | Editor surface |

Fonts are self-hosted: Bricolage Grotesque (`--font-display`), Familjen Grotesk (`--font-sans`), JetBrains Mono (`--font-mono`, code and measured labels only). No web-font request leaves the origin.

## Type scale

- Seam headline: `clamp(2.6rem, 8.6vw, 8.4rem)` desktop, `clamp(1.5rem, 6.2vw, ...)` on phones, tracking `-0.05em`, leading `0.82`.
- Section headings: `clamp(1.9rem, 3.2vw, 2.8rem)`, tracking `-0.04em`.
- Body: 14.5-15.5px / 1.6-1.65.
- Labels: mono, 11px, uppercase, tracked `0.12-0.16em`. Never below 11px.

## The live editor

Scripted beats decide, for any timestamp: which file is open, how many characters are typed, and where both carets sit. Carets are placed by character offset at a fixed monospace advance, so a caret lands on the glyph it follows. Maya is the seat the visitor occupies; Dev is the peer.
