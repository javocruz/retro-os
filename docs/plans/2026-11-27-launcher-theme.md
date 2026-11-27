# Launcher theme: "TestOS 1" (Platinum-inspired)

Status: planned (2026-11-27), waiting on the owner's OK. Lands before PR #10 merges and the repo goes public.

## Goal

The launcher looks like a late-90s desktop OS of its own, "TestOS 1", in the spirit of the grey Platinum era,
drawn entirely in our own CSS/SVG. No Apple assets, fonts, icons or names in our chrome (AGENTS.md, LEGAL.md).

## Design

- **Palette:** light grey desktop (#dddddd) with a subtle dither pattern, window bodies #eeeeee, 1px #000
  outlines, bevels as inset box-shadows (white top-left, #888 bottom-right). Accent: one muted blue for focus
  and the selected card. Mac/PC lane colours kept, darkened for contrast on grey.
- **Menu bar:** a 20px strip across the top: our own TestOS glyph (a simple SVG, not a fruit), "TestOS",
  then About and Legal as menu items, a clock on the right.
- **Hero = a window:** the system panel becomes a window titled with the system's name, pinstriped title bar
  (`repeating-linear-gradient`), a CSS close box, and a bevelled default button (thick ring) for Power on.
- **Timeline = a second window** docked at the bottom, cards as bevelled tiles, the selected one inverted.
- **Dialogs:** About/Legal as movable-looking modal windows (not actually draggable; scope).
- **Fonts:** a freely licensed (SIL OFL) pixel font, self-hosted as woff2 under public/fonts (the CSP blocks
  font CDNs), for titles and menus only; body text stays system sans for readability. Candidates: Pixelify
  Sans or Silkscreen. Credited in docs/THIRD_PARTY.md.
- **Running a system:** the stage stays dark and full-bleed while an OS runs, so the emulated screen
  isn't framed twice; the control bar gets the grey bevel style.
- **Dark mode:** none in v1 of the theme (the era had none). Respect `prefers-reduced-motion` as today.

## Scope

Files: `src/styles.css` (tokens rewritten, most rules restyled), `src/launcher/Launcher.tsx` (menu bar
markup), `SystemPanel.tsx` / `Dialogs.tsx` / `Timeline.tsx` (title-bar wrappers), new `public/fonts/`,
new `src/launcher/logo.svg`, docs/THIRD_PARTY.md, README screenshots. No behaviour changes.

Lane: `src/**` belongs to the website agent. Do this on its own branch `feat/launcher-theme` from `main`,
tell the website lane before starting, merge it first, then rebase PR #10.

## Done when

- `make check`, `make budgets` (the font must fit the CSS budget) and `make smoke` pass, including the axe
  a11y checks (contrast on grey).
- Screenshots at 1440 and 390 wide look right and are refreshed in docs/screenshots and the README.
- grep finds no Apple-derived asset, font or name in our chrome.
