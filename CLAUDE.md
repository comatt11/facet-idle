# Facet (facet-idle)

Read README.md first: it lists the package boundaries, the type contract files and the work packages.
Design doc: docs/design.md (offline copy) and https://claude.ai/artifact/HLJmXBkBFzhUrLq5GzVqHY.

Rules:

- Mobile-first, portrait only. Reference viewport 390x844. Touch targets >= 44 px.
- Do not weaken the ESLint import zones. content <- engine <- persistence <- ui.
- engine and content are pure (no DOM, timers, storage).
- A change to a contract file (see README "The contract") must be called out in the PR title.
- `npm run check` must pass before a PR is opened. CI runs the same plus Playwright.
- Plain CSS with custom properties. No Tailwind, no CSS-in-JS.
- Numbers are plain doubles. Use formatNumber from @facet/engine for display.
- Native: Capacitor wraps dist/. Import @capacitor/* only inside src/ui/platform/. Web fallback required.
- Player-facing names follow docs/glossary.md: one name per thing. src/content/names.test.ts enforces it.
