# Agent template catalog

One Markdown file per agent template in `catalog/agents/`, compiled into the app by `scripts/build.mjs` (parser: `scripts/catalog.mjs`).

```
catalog/agents/commander/NN-slug.md     AGENT_PRESETS.commander
catalog/agents/adr/NN-slug.md           AGENT_PRESETS.adr
catalog/agents/prd/NN-slug.md           AGENT_PRESETS.prd
catalog/agents/op/<category>/NN-slug.md operator templates of OP_CATEGORIES[<category>].presets
```

Files are ordered by name; the first template of an op category is its generalist.

```md
---
name: LEDGER
role: architect
icon: database
conv: {"template":"adr-tyree","subsets":["data-quality","lgpd"]}
---

## en
specialty: Data architecture
description: ...
style: ...

## pt-BR
specialty: Arquitetura de dados
description: ...
style: ...
```

- Front matter: language-neutral fields (`name`, `role`, `icon`, optional `model`, `effort`, `conv`). Values starting with `{`, `[` or `"`, numbers and booleans are JSON; everything else is a string.
- `## en` is the base text and `## pt-BR` pairs with it by `name`. Allowed fields: `specialty`, `description`, `style`, one per line. Both sections must define the same fields (a section may be empty).
- `name` must be unique across the catalog. The build fails with the file name on any error.
- Changing a template's prompt text (`description`/`style`) follows the catalog migration rules in `CLAUDE.md` (`PROMPT_PREV`).
- Roles (`ROLES`), souls/hellos and the avatar mapping (`TEMPLATE_AVATARS`) still live in code (follow-ups T4-1b/c/d).
- `tests/fixtures/catalog-presets.json` is the golden snapshot of the compiled catalog; update it only when a template intentionally changes.
