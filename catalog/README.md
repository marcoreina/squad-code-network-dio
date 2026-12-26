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
- Roles (`ROLES` / `ROLES_PT`) use the same format in `catalog/roles/NN-<key>.md`: front matter `key` (the role id, must match `NN-<key>.md`), `name` (default codename), `label`, `short`, `icon`, `model`, `hex` (`{"q":<int>,"r":<int>}`), and optional `portrait`; translatable fields are `description` and `prompt` (both required and non-empty in `en` and `pt-BR`). Note: the UI renders role names from `role.<key>` in `src/app/locales/*.js` (`roleName()`), not from `label` here. File order is the `ROLES` key order. Roles `commander`, `architect`, `po`, and `custom` are required by the app and checked at build time.
- Souls and hellos (`AGENT_SOULS` / `AGENT_SOULS_PT`) use the same format in `catalog/souls/NN-<slug>.md`: front matter `name` (template codename or role default name); translatable fields are `soul` (string) and `hellos` (non-empty JSON array of non-empty strings), both required in `en` and `pt-BR`. `scripts/build.mjs` injects them into `src/souls.js` at `/*CATALOG_SOULS*/` and checks that every preset and role default codename has a soul (and that no orphan soul remains). When a soul or its greetings change, add the old text's fingerprint to `SOUL_PREV` / `SOUL_HELLOS_PREV` in `src/souls.js` so unedited existing agents migrate. (`GENERIC_SOUL` and `ROLE_AREA` also stay in `src/souls.js`.)
- Avatar mapping (`TEMPLATE_AVATARS`) still lives in code (follow-up T4-1d).
- `tests/fixtures/catalog-presets.json`, `catalog-roles.json`, and `catalog-souls.json` are the golden snapshots of the compiled catalog; update them only when a template, role, or soul intentionally changes.
