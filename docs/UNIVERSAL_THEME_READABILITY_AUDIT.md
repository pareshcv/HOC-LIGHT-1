# Universal Theme Readability Follow-up Audit

## Baseline

- Repository: `pareshcv/HOC-LIGHT-1`
- Base branch: `main`
- Baseline commit: `93ed497897aadd3e0c96c0bc65ff0231c349b857`
- Existing theme library: 20 original presets plus the separately registered Black Gold Master preset (21 total).

## Static inventory

`npm run audit:theme-colors` scanned 173 TypeScript, TSX, JavaScript, JSX, CSS, and SCSS source files and reported 14,626 candidate color occurrences. Its heuristic marked 13,290 candidates as theme-controlled and 1,336 as semantic, brand, or export candidates. These are source matches, not unique UI defects; the classifier is heuristic and does not prove that any candidate has been visually reviewed. The generated detailed register is `docs/HARDCODED_COLOR_AUDIT_REGISTER.md` when the audit command runs.

## Root causes confirmed in shared styling

- Neutral white and gray utility surfaces had conflicting rules that assigned fixed foreground colors outside explicit surface-level markers.
- Several filter dropdowns use a transparent native select inside a bordered wrapper. Global select styling could paint a second background and border over the wrapper frame.
- Form controls had theme variables, but saved textarea values were not consistently protected from browser text-fill behavior and higher-specificity utility styles.
- Theme Manager controls and the floating role-theme picker retained fixed white styling.

## Changes in this follow-up

- Added theme-resolved dropdown background, text, border, hover, selected, and disabled tokens, derived from each active preset's existing colors.
- Mapped neutral white, slate, and gray utility surfaces to surface levels 2, 3, and 4, with matching foreground, heading, muted, link, and border tokens. Pale utility text now follows the nearest surface token; gray utility borders use theme border tokens. Business-status colors, brand artwork, and export-specific assets are not selected by these neutral utility rules.
- Preserved transparent-select wrappers as the single visual frame, with themed wrapper colors, focus border, and transparent child select styling. Native select behavior and arrow are retained.
- Applied input foreground, placeholder, caret, disabled/read-only, and WebKit text-fill tokens to inputs and textareas.
- Changed Theme Manager and floating role-theme picker controls to use active theme tokens.
- Added source-level regression assertions for dropdown tokens, selected native options, textarea text-fill, and deep surface mapping.
- Made the audit command create its output directory when absent.

## Verification and limitations

- Automated theme architecture checks enumerate all 21 currently registered presets, verify unique IDs and preservation of the 20 original IDs, and check configured contrast pairs.
- `npm run lint`, `npm run test` (61 passed), `npm run test:theme`, `npm run test:lighting-simulator`, `npm run audit:theme-colors`, and `npm run build` passed on the implementation snapshot.
- No authenticated browser session or working visual browser preview was available in this environment. Rendered computed contrast, all dashboard dropdown families, and desktop/tablet/mobile screenshot comparison remain unverified.
- The static color inventory still reports 13,290 heuristic theme-controlled candidates requiring manual classification and component-level review. These matches are not unique UI defects, and the inventory is not evidence that every theme-eligible color in the repository has been resolved. Review the per-occurrence register and verify pages in an authenticated browser before treating the broader acceptance criteria as complete.
