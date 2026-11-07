# UI handoff — Security Camera Simulator

Contents of the UI handoff, already unpacked at the repository root:

```text
docs/ui/UI_SPEC.md                      spec for the agent (look, layout, copy, interactions)
docs/ui/mockups/*.png                   visual targets, 1440 px @2x
docs/ui/mockups/*.html                  static mockup source with exact values
apps/web/src/shared/ui/tokens.css       design tokens (CSS custom properties)
apps/web/src/shared/ui/theme.ts         tokens for TS and three.js, status → tone maps
apps/web/src/shared/ui/icons.tsx        icon components used in the mockups
```

Add this to `AGENTS.md`, section 13 (Frontend), under "Rules":

```markdown
- Look, layout, copy and interactions are defined in `docs/ui/UI_SPEC.md`, with visual targets in
  `docs/ui/mockups/`. Use the tokens in `shared/ui/tokens.css`; never hardcode colors.
- Styling uses Tailwind CSS v4 with the tokens declared as its `@theme`. No other CSS framework.
```

Suggested first message for the agent:

```text
Read AGENTS.md and docs/ui/UI_SPEC.md fully. Start Phase 0 of the UI build order in UI_SPEC.md
section 9: wire tokens.css and the three fonts into apps/web, then build the shared primitives
of section 3 with tests. Before anything that touches the open questions in section 10, ask me.
```
