# Phase 2 — Visual Interface and Navigation: Completion Report

Status: awaiting approval. Phase 3 has not started.

## 1. Screens and components

Screens:

- **Home** — entrance to the three primary sections with a short hero and three
  balanced section cards. Each card has a visual, a short description and a
  direct link.
- **Own Design** — section introduction. Explains the planned design tools and
  the phase. Shows the unfolded net as a decorative example.
- **Puzzles** — section introduction. Explains the planned puzzle library and
  difficulty categories. Shows a sample face and static difficulty labels.
- **Random Scramble** — section introduction. Explains the planned scramble
  tools. Shows a sample face with a shuffle mark.
- **Admin** — administrator-only gate. States that the section needs an
  administrator account and that no administrative tools are active. It has one
  working control that opens an information dialog about planned capabilities.
- **Not found** — shown for unknown hashes, with a link back to Home.

There are no controls with undefined behaviour. Links go to real pages. The
only buttons are "Back to Home", links between sections, and the Admin
information dialog (open and close).

Reusable components (`src/renderer/src/components/`):

| Component | Purpose |
|---|---|
| `layout/AppShell` | Sidebar plus scrolling main area |
| `layout/Sidebar` | Brand, primary navigation, Administration group, status footer |
| `layout/NavItem` | One navigation link with active and restricted states |
| `layout/PageHeader` | Eyebrow, page title, description, optional actions |
| `layout/ComingSoonPanel`, `Showcase` | Section intro panel and framed visual |
| `ui/Button` | Primary, secondary and ghost button; anchor when `href` is given |
| `ui/Dialog` | Modal dialog on native `<dialog>`; Escape, close button, backdrop |
| `ui/SectionCard` | Home section card; the whole card is one link |
| `ui/NavItem`, `visuals/CubeVisuals`, `brand/CubeMark`, `icons/Icon` | Navigation, decorative sticker artwork, brand mark, inline icon set |

## 2. Colour palette

All values live in `src/renderer/src/styles/tokens.css` as CSS variables.

| Variable | HEX | Use |
|---|---|---|
| `--color-bg` | `#15171A` | Main background, card visual stage |
| `--color-bg-sidebar` | `#1A1D21` | Sidebar background |
| `--color-surface` | `#1F2328` | Cards, panels, dialogs |
| `--color-surface-raised` | `#242930` | Secondary buttons, hover surfaces, badges |
| `--color-surface-hover` | `#292F37` | Hover state |
| `--color-surface-active` | `#2D343D` | Active navigation item |
| `--color-border` | `#323840` | Default borders |
| `--color-border-strong` | `#454D58` | Emphasised borders, scrollbar thumb |
| `--color-text` | `#ECEEF1` | Primary text |
| `--color-text-secondary` | `#A8AFB9` | Body text, descriptions |
| `--color-text-muted` | `#7E8792` | Meta labels, captions |
| `--color-action` | `#C9AA4A` | Primary button, active indicator, card action |
| `--color-action-hover` | `#D8B957` | Primary button hover |
| `--color-action-text` | `#17181A` | Text on primary button |
| `--color-focus` | `#7FB0E0` | Focus outline |
| `--cube-white` | `#D7DBE0` | Cube colour |
| `--cube-yellow` | `#D6B54C` | Cube colour |
| `--cube-red` | `#C25A52` | Cube colour |
| `--cube-orange` | `#D18246` | Cube colour |
| `--cube-blue` | `#4A82BD` | Cube colour |
| `--cube-green` | `#55A071` | Cube colour |

The six cube colours are muted versions of the classic colours. They appear on
the decorative sticker artwork and as small accents. Surfaces use flat fills.
There are no glows, neon effects or decorative gradients. One mockup-only
colour, `--cube-empty` (`#252A30`), marks empty stickers on the example net.

These HEX values are a **Phase 2 proposal**. The final HEX values are an open
decision (Section 16) and need your approval.

## 3. Typography

| Role | Stack | Use |
|---|---|---|
| Display | `Bahnschrift`, `Segoe UI Variable Display`, `Segoe UI`, system-ui | Titles, card headings, brand name |
| UI text | `Segoe UI Variable Text`, `Segoe UI`, system-ui, Noto Sans | Body, navigation, buttons |
| Mono | `Cascadia Mono`, `Consolas`, SFMono-Regular | Eyebrows, meta labels, badges, version |

Reasoning:

- All fonts are local system fonts. The app works offline and adds no font
  dependency or download.
- Bahnschrift is a condensed technical face that ships with Windows. It gives
  titles a workshop feel and keeps them distinct from body text.
- Mono labels give the interface its technical-workspace tone without extra
  decoration.
- Linux uses the fallback fonts in each stack. Linux rendering was not tested.

Typography is a **Phase 2 proposal**. Final typography is an open decision
(Section 16) and needs your approval.

## 4. Navigation structure

```
Home                #/          everyone
Own Design          #/design     everyone (feature planned for Phase 5)
Puzzles             #/puzzles    everyone (feature planned for Phase 6)
Random Scramble     #/scramble   everyone (feature planned for Phase 6)
Administration
  Admin             #/admin      administrator only (gate; Phase 7)
```

- The sidebar is persistent. It stays visible on every route, and the main area
  scrolls on its own.
- The active route has a filled background plus an amber bar on the left, and
  `aria-current="page"`.
- Routing uses the URL hash, so links use normal `href` values and work in the
  packaged app and in the dev server. No router dependency was added.
- Route metadata in `navigation/routes.ts` includes a group and an access rule
  (`everyone` or `administrator`). `navigation/access.ts` checks it.
- The Admin entry sits in a separate Administration group. It shows a lock and
  a "Restricted" badge. It is visible on purpose, so users can see that the
  section exists; it opens the access gate page.
- **No temporary permission switch exists.** The session access level is fixed
  to `guest` (`navigation/accountAccess.ts`). Phase 7 must supply the real
  access level from the desktop process and enforce permissions there. The
  interface check is not a security boundary.

## 5. Files created or modified

Created:

- `src/renderer/src/styles/`: `tokens.css`, `base.css`, `shell.css`,
  `components.css`, `pages.css`
- `src/renderer/src/navigation/`: `routes.ts`, `access.ts`, `accountAccess.ts`
- `src/renderer/src/hooks/`: `useHashRoute.ts`, `useAppStatus.ts`
- `src/renderer/src/components/layout/`: `AppShell.tsx`, `Sidebar.tsx`,
  `NavItem.tsx`, `PageHeader.tsx`, `ComingSoonPanel.tsx`
- `src/renderer/src/components/ui/`: `Button.tsx`, `Dialog.tsx`, `SectionCard.tsx`
- `src/renderer/src/components/visuals/CubeVisuals.tsx`
- `src/renderer/src/components/brand/CubeMark.tsx`
- `src/renderer/src/components/icons/Icon.tsx`
- `src/renderer/src/pages/`: `HomePage.tsx`, `DesignPage.tsx`, `PuzzlesPage.tsx`,
  `ScramblePage.tsx`, `AdminPage.tsx`, `NotFoundPage.tsx`
- `tests/navigation.test.ts`, `tests/ui.test.tsx`
- `docs/screenshots/` (8 PNG files)
- `docs/phase-2-report.md`

Modified:

- `src/renderer/src/App.tsx` — shell, route switch, app status
- `src/renderer/src/app.css` — imports the theme files (old Phase 1 view styles removed)
- `src/main/window.ts` — window background colour matches the new base (`#15171a`)
- `vitest.config.mts` — also includes `.tsx` tests
- `package.json`, `package-lock.json` — dev dependencies `jsdom` and
  `@testing-library/react` for component tests. No production dependencies added.
- `README.md`, `docs/architecture.md`, `docs/decisions.md`,
  `docs/development.md`, `src/renderer/src/components/README.md`

## 6. Tests performed and results

Commands (Windows 11, Node 24.21, npm 11.19):

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm test` | 4 files, 40 tests passed (Phase 1: 19, new: 21) |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run build` | Pass (main, preload, renderer) |
| Built app launch (`electron .`) | Window opened; Home rendered; sidebar showed "v0.1.0 · Local storage ready" |
| Phase 1 security re-check | `window.require` and `window.process` are `undefined` |
| Window resize | Real window resize to 800×600 (viewport 786×538): sidebar shrank to 72 px; no horizontal overflow on the page or sidebar |

Automated coverage:

- `tests/navigation.test.ts` (12 tests): unique route ids and paths, primary
  section list, Admin group and access rule, hash building and parsing
  (including edge cases), access checks and the fixed Phase 2 guest access.
- `tests/ui.test.tsx` (9 tests, jsdom): Home renders three section cards; sidebar
  status with and without the desktop bridge; active states and navigation
  through all primary sections; navigation from a home card; cross-links
  between section pages; Admin restricted label and gate; Admin dialog open and
  close; unknown route and back to Home.
- Existing `tests/database.test.ts` (14) and `tests/system-service.test.ts` (5)
  still pass.

Manual visual check: the running application was opened through the Chromium
remote debugging port. Screenshots of each screen and of the Admin dialog were
taken and reviewed. The window was resized for the compact views and reviewed.

## 7. Known issues and limitations

- Own Design, Puzzles and Random Scramble are introductory pages only. Editing,
  generating, saving, the cube engine and the solver are not implemented (later
  phases, as required).
- Admin access is always restricted in this build. Real permission enforcement
  arrives in Phase 7. Hiding or locking navigation items alone is not security.
- At the 800×600 window size, the sidebar shows icons only. Labels remain
  available to screen readers and as tooltips. The Puzzles and Random Scramble
  pages need a small scroll at the 1086×617 viewport used for screenshots; all
  content is reachable.
- Fonts fall back on systems without Bahnschrift/Segoe UI (for example Linux).
  Linux was not tested in Phase 2.
- The production console shows a harmless Phase 1 warning: the
  `frame-ancestors` CSP directive is ignored in a `<meta>` tag.
- Three.js is still installed but unused (Phase 3).
- The Admin dashboard layout, final colours and typography remain open
  decisions. This report recommends values for your approval.

## 8. Screenshots

Default window size (viewport 1086×617):

![Home](screenshots/home.png)

![Own Design](screenshots/design.png)

![Puzzles](screenshots/puzzles.png)

![Random Scramble](screenshots/scramble.png)

![Admin gate](screenshots/admin.png)

![Admin dialog](screenshots/admin-dialog.png)

Resized to the minimum window size 800×600 (viewport 786×538):

![Home, compact](screenshots/home-compact.png)

![Own Design, compact](screenshots/design-compact.png)

## 9. Deviations from the Master Specification

None from confirmed requirements.

Implementation choices made in Phase 2:

- **Hash router without a library.** Small, typed route table in
  `navigation/routes.ts`. Avoids a new runtime dependency.
- **Admin entry is visible and marked Restricted.** The specification says the
  Admin section is available only to authorised administrators. Because no
  accounts exist yet, the entry opens an honest access gate instead of being
  hidden or showing fake data. It can be hidden later when Phase 7 connects the
  real access level.
- **Colour HEX values and typography are proposed, not final.** They are
  defined centrally in CSS variables and await your approval as Section 16 open
  decisions.
- **Decorative sticker artwork** on cards and intro pages is static SVG/CSS.
  It is not a cube engine and holds no cube state.
- **Test-only dependencies:** `jsdom` and `@testing-library/react` were added
  to test component rendering and navigation.

## Before Phase 3 starts

1. Approve the palette and typography proposals (or give changes).
2. Approve the Admin entry design.
3. Give explicit approval to start Phase 3.
