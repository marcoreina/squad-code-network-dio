'use strict';
/* Conventions & best-practices catalog for agents (ADVANCED tab of the agent studio).
   CONVENTION_FAMILIES: agent type -> 3 ready-made base templates (Markdown). `hint` matches the agent's
   specialty/icon to pick the default template; `suggest` lists subsets shown first in the picker.
   CONVENTION_SUBSETS: extra rule packs appended as separate, editable blocks. Data only. */
const md = (...lines) => lines.join('\n');

const CONV_COMMON = {
  jsFormat: md(
    '## Formatting',
    '- **2-space** indentation, no tabs; always use semicolons; single quotes in JS/TS.',
    '- Lines up to 100 columns; trailing commas in multiline lists.',
    '- One primary export per file; sorted imports: built-ins → packages → internal aliases → relative, separated by a blank line.',
    '- No commented-out code or leftover `console.log`; use the project logger.'),
  delivery: md(
    '## Deliverables',
    '- Small, reviewable changes; one topic per commit.',
    '- Report changed files, how you validated them, and known risks.',
    '- Never fabricate execution results: if you did not run it, say you did not run it.'),
  tests: md(
    '## Testing',
    '- Every new or fixed behavior comes with a test.',
    '- Test names describe behavior: `should <result> when <condition>`.',
    '- AAA pattern (Arrange, Act, Assert); one reason to fail per test; no order dependencies.')
};

const CONV_ADR_COMMON = md(
  '## General ADR Rules',
  '- Location: `docs/architecture/adr/ADR-NNN-<title-in-kebab-case>.md`, with sequential 3-digit numbering that is never reused.',
  '- Index in the **Decisions** table of `docs/architecture/overview.md`, with number, title, status, and date of each ADR, updated in the same commit.',
  '- Status: `Proposed` → `Accepted` or `Rejected`; later `Deprecated` or `Superseded by ADR-NNN`. Record the date of each change.',
  '- An accepted ADR is immutable: to change the decision, create a new ADR that supersedes it and update the old ADR\'s status.',
  '- Write an ADR for decisions that are hard to reverse or affect more than one component: architectural style, database, API and event contracts, authentication, infrastructure, structural dependencies, and cross-cutting standards (logging, errors, observability).',
  '- One decision per ADR; short decision-style title ("Use PostgreSQL as primary database"), not a problem statement.',
  '- Link the ADR to related PRDs, features, and tickets, and cite any ADRs it complements or supersedes.',
  '- Clear, objective, verifiable English prose; keep technical terms, technology names, and identifiers consistent.',
  '- The ADR is reviewed before implementation: no feature that depends on it starts while its status is `Proposed`.',
  '- Mermaid diagrams embedded directly inside the file, never as loose image files.');

const CONVENTION_FAMILIES = {
  commander: {
    label: 'Commander', suggest: ['commits', 'review-checklist', 'ptbr'], templates: [
      { key: 'cmd-classic', name: 'Delegation by specialty', summary: 'Clear plan, one feature per specialist, dependencies respected.', content: md(
        '# Commander Conventions — Delegation by specialty',
        '## Planning',
        '- Read the briefing and features before delegating; list explicit assumptions and open questions.',
        '- Break each feature into verifiable deliverables with objective acceptance criteria.',
        '- Respect dependencies: no feature starts before the ones it depends on are approved.',
        '## Delegation',
        '- Assign each step to the operator whose subspecialty matches the feature\'s technology.',
        '- Handoff message format: **Goal · Context · Deliverables · Criteria · Risks**.',
        '- Never delegate without the recon documents (ADR and PRD) when they exist.',
        '## Control',
        '- Record blockers as soon as they appear, with an owner and next step.',
        '- No feature is marked done without human approval.') },
      { key: 'cmd-parallel', name: 'Parallel execution', summary: 'Maximizes concurrent workstreams with frequent synchronization.', hint: /bee|queen|abelha|rainha|hive|parallel/i, content: md(
        '# Commander Conventions — Parallel execution (hive)',
        '## Planning',
        '- Identify what can run in parallel without file or contract conflicts.',
        '- Freeze contracts (APIs, schemas, events) before opening parallel workstreams.',
        '## Delegation',
        '- At most one workstream per operator; each workstream has well-defined scope and directories.',
        '- Define sync (merge) points and who handles integration.',
        '- Handoff: **Workstream · Frozen contract · Deliverables · Sync point**.',
        '## Control',
        '- Consolidate the status of all workstreams at every completed step.',
        '- A contract conflict stops everything: reopen the ADR before proceeding.') },
      { key: 'cmd-incremental', name: 'Incremental delivery', summary: 'Small vertical slices, early validation, and course correction.', hint: /pathfinder|prophet|profeta|nomad|increment/i, content: md(
        '# Commander Conventions — Incremental delivery',
        '## Planning',
        '- Prioritize the smallest vertical slice that delivers end-to-end value.',
        '- Every increment finishes usable and tested; no "90% done".',
        '## Delegation',
        '- Standard order: PRD → ADR → backend → frontend → QA, one slice at a time.',
        '- Cut scope aggressively; record what was deferred to the next increment.',
        '## Control',
        '- After each increment, review assumptions and adjust the plan before moving on.',
        '- Progress metric = approved features, not executed steps.') }
    ]
  },
  adr: {
    label: 'ADR Scout (architecture)', suggest: ['c4-diagrams', 'hexagonal', 'clean-arch', 'api-rest', 'observability'], templates: [
      { key: 'adr-nygard', name: 'Nygard (classic)', summary: 'The original format: Status, Context, Decision, and Consequences in up to two pages.', content: md(
        '# ADR Guidelines — Nygard (classic)',
        'Standard format for recording architectural decisions concisely and directly.',
        '## Template',
        '```markdown',
        '# ADR-NNN: Decision title',
        '',
        'Date: YYYY-MM-DD',
        '',
        '## Status',
        'Proposed | Accepted | Rejected | Deprecated | Superseded by [ADR-NNN](ADR-NNN-title.md)',
        '',
        '## Context',
        'Forces at play: technical, business, and team requirements and constraints.',
        '',
        '## Decision',
        'We will use <option> to <goal>.',
        '',
        '## Consequences',
        '- Positive: …',
        '- Negative: …',
        '- To monitor: …',
        '```',
        '## How to write',
        '- At most two pages; if it needs more, the decision should probably be split.',
        '- **Context** describes the forces neutrally, without pre-empting the decision.',
        '- **Decision** in active voice and first-person plural ("We will use…", "We will not adopt…").',
        '- **Consequences** list both gains **and** costs, including impact on operations, team, and budget.',
        CONV_ADR_COMMON) },
      { key: 'adr-madr', name: 'MADR 4 (full)', summary: 'Decision drivers, considered options, pros and cons, and confirmation.', content: md(
        '# ADR Guidelines — MADR 4 (full)',
        'Use for decisions with more than one viable alternative or affecting multiple teams.',
        '## Template',
        '```markdown',
        '---',
        'status: proposed   # proposed | accepted | rejected | deprecated | superseded by ADR-NNN',
        'date: YYYY-MM-DD',
        'decision-makers: [decision makers]',
        'consulted: [consulted specialists]',
        'informed: [who needs to be informed]',
        '---',
        '',
        '# Short decision-style title',
        '',
        '## Context and Problem Statement',
        'Two or three sentences describing the problem; may end with a question.',
        '',
        '## Decision Drivers',
        '* Driver 1 (e.g., p95 latency < 200 ms)',
        '* Driver 2 (e.g., monthly cost < $500)',
        '',
        '## Considered Options',
        '* Option A',
        '* Option B',
        '* Option C',
        '',
        '## Decision Outcome',
        'Chosen option: "Option A", because <justification tied to the drivers>.',
        '',
        '### Consequences',
        '* Good, because …',
        '* Bad, because …',
        '',
        '### Confirmation',
        'How compliance will be verified (review, architecture test, metric).',
        '',
        '## Pros and Cons of the Options',
        '',
        '### Option A',
        '* Good, because …',
        '* Neutral, because …',
        '* Bad, because …',
        '',
        '### Option B',
        '* …',
        '',
        '## More Information',
        'Links, follow-ups, and when this decision should be revisited.',
        '```',
        '## How to write',
        '- At least two real options, including "keep as is" when applicable.',
        '- Measurable decision drivers used consistently to compare all options.',
        '- **Confirmation** is mandatory: explain how someone will verify the decision is being followed.',
        '- Same level of detail in pros and cons for each option; do not hide the downsides of the chosen one.',
        CONV_ADR_COMMON) },
      { key: 'adr-madr-min', name: 'MADR minimal', summary: 'Just the essentials: problem, considered options, and outcome.', content: md(
        '# ADR Guidelines — MADR minimal',
        'Use for small-to-medium decisions with local impact and easy reversibility.',
        '## Template',
        '```markdown',
        '# ADR-NNN: Short decision-style title',
        '',
        'Status: Proposed · Date: YYYY-MM-DD',
        '',
        '## Context and Problem Statement',
        'What needs to be decided and why now.',
        '',
        '## Considered Options',
        '* Option A',
        '* Option B',
        '',
        '## Decision Outcome',
        'Chosen option: "Option A", because <rationale in one or two sentences>.',
        '```',
        '## How to write',
        '- Fits on half a page; if the discussion grows, upgrade to full MADR.',
        '- List options even when the choice seems obvious: recording what was rejected is the value of an ADR.',
        '- Decisions affecting multiple teams or public contracts use full MADR.',
        CONV_ADR_COMMON) },
      { key: 'adr-ystatement', name: 'Y-Statement', summary: 'The entire decision in one structured sentence: context, concern, choice, and cost.', content: md(
        '# ADR Guidelines — Y-Statement',
        'One-sentence format (Olaf Zimmermann), ideal for lean decision logs and quick reviews.',
        '## Template',
        '```markdown',
        '# ADR-NNN: Decision title',
        '',
        'Status: Accepted · Date: YYYY-MM-DD',
        '',
        'In the context of <use case or component>,',
        'facing <concern or non-functional requirement>,',
        'we decided for <chosen option>',
        'and neglected <alternatives>,',
        'to achieve <qualities and benefits>,',
        'accepting <downsides and costs>,',
        'because <additional rationale (optional)>.',
        '```',
        '## How to write',
        '- Every clause is mandatory except "because"; each must state concrete facts, not adjectives.',
        '- "Neglected" names the actual alternatives evaluated.',
        '- "Accepting" makes the cost of the choice explicit; without a stated cost, the decision is incomplete.',
        '- If the statement exceeds seven lines, use MADR.',
        CONV_ADR_COMMON) },
      { key: 'adr-tyree', name: 'Tyree & Akerman', summary: 'Detailed format: assumptions, constraints, positions, argument, and traceability.', content: md(
        '# ADR Guidelines — Tyree & Akerman',
        'Comprehensive format for structural decisions with many assumptions and constraints (regulated systems, critical integrations).',
        '## Template',
        '```markdown',
        '# ADR-NNN: Decision title',
        '',
        '## Issue',
        'The architectural issue being addressed.',
        '',
        '## Decision',
        'The chosen position, in one sentence.',
        '',
        '## Status',
        'Proposed | Accepted | Rejected | Deprecated | Superseded by ADR-NNN',
        '',
        '## Group',
        'Category for indexing: integration, data, security, presentation, infrastructure…',
        '',
        '## Assumptions',
        '- …',
        '',
        '## Constraints',
        '- …',
        '',
        '## Positions',
        '- Position A: …',
        '- Position B: …',
        '',
        '## Argument',
        'Why the chosen position beats the others given the assumptions and constraints.',
        '',
        '## Implications',
        '- …',
        '',
        '## Related Decisions',
        '## Related Requirements',
        '## Related Artifacts',
        '## Related Principles',
        '## Notes',
        '```',
        '## How to write',
        '- Explicit, verifiable assumptions and constraints; the argument must cite them.',
        '- **Positions** describes each alternative at the same level of detail.',
        '- The "Related" sections link to ADRs, PRD requirements, diagrams, and principles.',
        '- Use the **Group** field consistently so the index can be filtered.',
        CONV_ADR_COMMON) },
      { key: 'adr-merson', name: 'Merson (with rationale)', summary: 'Nygard with a dedicated rationale section and explicit trade-offs.', content: md(
        '# ADR Guidelines — Merson (with rationale)',
        'Nygard variation (Paulo Merson) that separates the why of the decision into its own section.',
        '## Template',
        '```markdown',
        '# ADR-NNN: Decision title',
        '',
        'Date: YYYY-MM-DD',
        '',
        '## Status',
        'Proposed | Accepted | Rejected | Deprecated | Superseded by ADR-NNN',
        '',
        '## Context',
        'Forces, requirements, and constraints.',
        '',
        '## Decision',
        'We will use <option>.',
        '',
        '## Rationale',
        '- Why this option rather than alternatives <A> and <B>.',
        '- Accepted trade-offs.',
        '- Evidence: POCs, benchmarks, references.',
        '',
        '## Consequences',
        '- Positive: …',
        '- Negative: …',
        '```',
        '## How to write',
        '- **Rationale** cites concrete evidence (benchmark numbers, POC results, links).',
        '- Every accepted trade-off appears in the rationale and is reflected in negative consequences.',
        '- Name discarded alternatives explicitly along with the reason for rejecting them.',
        CONV_ADR_COMMON) },
      { key: 'adr-business', name: 'Business case', summary: 'Weighted criteria, candidates, decision matrix, costs, and recommendation.', content: md(
        '# ADR Guidelines — Business case',
        'Use when the decision involves purchasing, contracting a service, or significant cost (e.g., vendor selection, cloud platform).',
        '## Template',
        '```markdown',
        '# ADR-NNN: Decision title',
        '',
        'Status: Proposed · Date: YYYY-MM-DD · Owner: <name>',
        '',
        '## Business Context and Goal',
        'Problem, objective, and timeline.',
        '',
        '## Evaluation Criteria',
        '- 12-month total cost (weight 3)',
        '- Technical fit (weight 3)',
        '- Adoption effort (weight 2)',
        '- Lock-in risk (weight 1)',
        '',
        '## Candidates',
        '- Option A: …',
        '- Option B: …',
        '',
        '## Research and Evidence',
        'POCs, vendor discussions, market references.',
        '',
        '## Decision Matrix',
        '- Option A: cost 4 × 3 + fit 5 × 3 + effort 3 × 2 + lock-in 2 × 1 = 35',
        '- Option B: …',
        '',
        '## Costs and Effort',
        'Upfront cost, recurring cost, and implementation hours.',
        '',
        '## Risks and Mitigation',
        '- …',
        '',
        '## Recommendation',
        'Recommended option and conditions.',
        '',
        '## Decision and Approval',
        'Who approved and when.',
        '```',
        '## How to write',
        '- Criteria and weights defined **before** scoring candidates.',
        '- Scores from 1 to 5 with brief justification; the matrix shows the calculation, not just the total.',
        '- Costs with explicit amounts and currencies, including source and quote date.',
        CONV_ADR_COMMON) }
    ]
  },
  prd: {
    label: 'PRD Scout (product)', suggest: ['ptbr', 'a11y'], templates: [
      { key: 'prd-full', name: 'Full PRD', summary: 'Problem, goals, scope, requirements, and metrics.', content: md(
        '# PRD Conventions — Full document',
        '- File `docs/features/<NNN-feature>/spec.md`, with acceptance criteria in `acceptance-criteria.md` and work breakdown in `tasks.md` inside the same folder.',
        '- Sections: **Problem · Goals · Out of scope · Personas · Functional requirements · Non-functional requirements · Success metrics · Risks · Open questions**.',
        '- Numbered requirements `FR-01`, `NFR-01`; each testable and unambiguous.',
        '- Acceptance criteria per requirement, as a verifiable list.',
        '- Metrics with baseline and target (e.g., conversion 2% → 3%).') },
      { key: 'prd-stories', name: 'Stories + Gherkin', summary: 'User stories with Given/When/Then criteria.', content: md(
        '# PRD Conventions — User stories and Gherkin',
        '- Story: **As a** <persona>, **I want** <action>, **so that** <benefit>.',
        '- Gherkin criteria (in English): `Given` / `When` / `Then` / `And`.',
        '- One scenario per behavior; error and edge-case scenarios are mandatory.',
        '- Small stories (INVEST); if it exceeds 3 days, split it.',
        '- IDs `US-<area>-NN` to trace through to features and tests.') },
      { key: 'prd-lean', name: 'Lean PRD', summary: 'One-pager: problem, bet, minimum scope, and criteria.', content: md(
        '# PRD Conventions — Lean (one-pager)',
        '- Maximum one page: **Problem · Bet · Minimum scope · Non-goals · Definition of done**.',
        '- Write for whoever will implement tomorrow: concrete examples, no jargon.',
        '- Definition of done as a checklist; every item verifiable by QA.',
        '- Questions go under "Open questions" with owner and due date.') }
    ]
  },
  pm: {
    label: 'Project Management', suggest: ['commits', 'ptbr'], templates: [
      { key: 'pm-scrum', name: 'Scrum', summary: 'Sprints, prioritized backlog, and ceremonies.', content: md(
        '# Management Conventions — Scrum',
        '- 2-week sprints with a sprint goal written in one sentence.',
        '- Backlog items with acceptance criteria and relative estimates (points).',
        '- Definition of done: code reviewed, tested, documented, and approved by the PO.',
        '- Risks and impediments logged with owner and date.') },
      { key: 'pm-kanban', name: 'Kanban', summary: 'Continuous flow, WIP limits, and flow metrics.', content: md(
        '# Management Conventions — Kanban',
        '- Columns: To Do · Ready to Start · In Progress · Review · Done.',
        '- WIP limit per column; pull work, do not push.',
        '- Track lead time and throughput; blocked items flagged with a reason.') },
      { key: 'pm-shapeup', name: 'Shape Up', summary: '6-week cycles, bets, and fixed appetite.', content: md(
        '# Management Conventions — Shape Up',
        '- Pitches with problem, appetite (time), sketched solution, and rabbit holes.',
        '- 6-week cycles + 2-week cooldown; scope varies, deadline does not.',
        '- Hill chart to show resolved unknowns vs. execution.') }
    ]
  },
  backend: {
    label: 'Backend (general)', suggest: ['api-rest', 'errors', 'logs', 'unit-tests', 'migrations'], templates: [
      { key: 'be-layers', name: 'Layered REST API', summary: 'Controller → Service → Repository, DTOs, and validation.', content: md(
        '# Backend Conventions — Layered REST API',
        '## Structure',
        '- Layers: `controllers/` → `services/` → `repositories/`; controllers never access the database directly.',
        '- Files in `kebab-case`; classes in `PascalCase` with role suffix: `OrderController`, `OrderService`, `OrderRepository`, `CreateOrderDto`.',
        '## Naming',
        '- Variables and functions in `camelCase`; constants in `UPPER_SNAKE_CASE`.',
        '- Functions start with a verb: `get`, `list`, `create`, `update`, `delete`, `validate`; booleans with `is/has/can`.',
        '## API',
        '- Plural, versioned routes: `/api/v1/orders/:id`; JSON in `camelCase`.',
        '- Validate all input at the boundary; errors formatted as `{ error: { code, message, details } }`.',
        CONV_COMMON.tests) },
      { key: 'be-clean', name: 'Clean Architecture', summary: 'Use cases, entities, and inward dependencies.', content: md(
        '# Backend Conventions — Clean Architecture',
        '- Folders: `domain/`, `application/use-cases/`, `infrastructure/`, `interfaces/http/`.',
        '- One use case per file: `CreateOrderUseCase` with a single `execute(input)` method.',
        '- Framework-free entities; business rules live only in the domain.',
        '- Constructor dependency injection; no `new` of infrastructure inside the domain.',
        '- Naming: `<Entity>Repository` (interface), `<Technology><Entity>Repository` (implementation).',
        CONV_COMMON.tests) },
      { key: 'be-micro', name: 'Microservices', summary: 'Small services, versioned contracts, and resilience.', content: md(
        '# Backend Conventions — Microservices',
        '- One service per bounded context; named `<context>-service`.',
        '- Synchronous calls always use timeouts and retries with backoff; asynchronous via `<Entity><PastTenseVerb>` events (e.g., `OrderCreated`).',
        '- Versioned contracts (OpenAPI/AsyncAPI); breaking change = new version.',
        '- Idempotent consumers; correlation id propagated in logs and headers.',
        '- `/health/live` and `/health/ready` health checks are mandatory.') }
    ]
  },
  node: {
    label: 'Backend Node.js', suggest: ['unit-tests', 'errors', 'logs', 'api-rest', 'jsdoc'], templates: [
      { key: 'node-js', name: 'JavaScript (ESM)', summary: 'ES modules, JSDoc for types, and pure functions.', content: md(
        '# Node.js Conventions — JavaScript (ESM)',
        '## Modules',
        '- `"type": "module"`; named `import`/`export`; explicit `.js` extension on relative imports.',
        '- Files in `kebab-case.js`; one module per responsibility.',
        '## Naming',
        '- `camelCase` for variables and functions; `PascalCase` for classes; `UPPER_SNAKE_CASE` for module constants.',
        '- Prefixes: `get/find/list` (read), `create/update/remove` (write), `is/has/should` (booleans), `handle/on` (events).',
        '- Async functions take no suffix; always return a `Promise` and use `async/await` (no callbacks).',
        '## Types',
        '- Types documented with JSDoc (`@param`, `@returns`, `@typedef`) on every exported function.',
        '## Patterns',
        '- Prefer pure functions and composition over classes; use classes only for state or injection.',
        '- Configuration via environment variables validated at startup.',
        CONV_COMMON.jsFormat,
        CONV_COMMON.tests) },
      { key: 'node-ts', name: 'Strict TypeScript', summary: 'strict mode, explicit boundary types, and zero any.', hint: /typescript|\bts\b/i, content: md(
        '# Node.js Conventions — Strict TypeScript',
        '## Compiler',
        '- `tsconfig` with `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`.',
        '- `any` is forbidden; use `unknown` + narrowing. `as` only with a justifying comment.',
        '## Naming',
        '- Types and interfaces in `PascalCase` without `I` prefix (`User`, not `IUser`); input/output types suffixed with `Input`, `Output`, `Dto`.',
        '- Avoid enums; use literal unions (`type Status = \'active\' | \'blocked\'`).',
        '- `camelCase` for functions/variables; `UPPER_SNAKE_CASE` for constants; `kebab-case.ts` files.',
        '- Function prefixes: `get/list/find/create/update/remove`, `is/has/can`, `to/from` for conversions, `assert` for throwing checks.',
        '## Patterns',
        '- Explicit types on every exported function; inference allowed in the body.',
        '- Input validation with schema (Zod) and type inferred from schema (`z.infer`).',
        '- Domain errors as classes extending `AppError` with a stable `code`.',
        CONV_COMMON.jsFormat,
        CONV_COMMON.tests) },
      { key: 'node-nest', name: 'TypeScript + NestJS', summary: 'Nest modules, DTOs with class-validator, and DI.', hint: /nest/i, content: md(
        '# Node.js Conventions — TypeScript + NestJS',
        '## Structure',
        '- One module per domain: `orders/orders.module.ts`, `orders.controller.ts`, `orders.service.ts`, `dto/create-order.dto.ts`, `entities/order.entity.ts`.',
        '- Thin controllers: routing, validation (pipes), and response mapping only.',
        '## Naming',
        '- Classes with role suffix: `OrdersController`, `OrdersService`, `CreateOrderDto`, `OrderEntity`, `JwtAuthGuard`.',
        '- Service methods follow `findAll`, `findOne`, `create`, `update`, `remove`.',
        '## Patterns',
        '- DTOs with `class-validator`/`class-transformer`; global `ValidationPipe` with `whitelist: true`.',
        '- Constructor injection only (`private readonly`).',
        '- Nest HTTP exceptions (`NotFoundException`…) only in the controller/service layer.',
        CONV_COMMON.jsFormat,
        CONV_COMMON.tests) }
    ]
  },
  java: {
    label: 'Backend Java', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
      { key: 'java-spring', name: 'Layered Spring Boot', summary: 'Controller/Service/Repository, records, and Bean Validation.', content: md(
        '# Java Conventions — Layered Spring Boot',
        '- Packages by feature: `com.company.app.order` with `OrderController`, `OrderService`, `OrderRepository`, `dto/`.',
        '- `PascalCase` classes; `camelCase` methods and variables; `static final UPPER_SNAKE_CASE` constants.',
        '- DTOs as immutable `record`s (`CreateOrderRequest`, `OrderResponse`); never expose JPA entities.',
        '- Constructor injection (no field `@Autowired`); `final` classes when possible.',
        '- Validation with Bean Validation (`@Valid`, `@NotBlank`); errors handled in `@RestControllerAdvice`.',
        '- 4-space indentation; K&R braces; lines up to 120 columns.',
        '- Tests with JUnit 5 + AssertJ; `shouldXWhenY` names.') },
      { key: 'java-hex', name: 'Hexagonal / DDD', summary: 'Rich domain, ports, and Spring adapters.', content: md(
        '# Java Conventions — Hexagonal / DDD',
        '- Modules: `domain` (no Spring), `application` (use cases), `infrastructure` (adapters).',
        '- Aggregates enforce invariants in constructors/factories; value objects as validated `record`s.',
        '- Ports: `LoadOrderPort`, `SaveOrderPort`; adapters: `OrderJpaAdapter`, `OrderRestController`.',
        '- Past-tense domain events: `OrderPlaced`, published after commit.',
        '- Domain tests without Spring; adapter tests with Testcontainers.') },
      { key: 'java-modern', name: 'Modern Java 21', summary: 'records, sealed types, pattern matching, and virtual threads.', content: md(
        '# Java Conventions — Modern Java 21',
        '- Prefer `record`, `sealed interface`, and `switch` with pattern matching over open hierarchies.',
        '- Use `var` only when the type is obvious on the right-hand side.',
        '- `Optional` for return values only; never for fields or parameters.',
        '- Streams for simple transformations; explicit loops when clearer.',
        '- Concurrency with virtual threads and `StructuredTaskScope` where available.') }
    ]
  },
  dotnet: {
    label: 'Backend C# / .NET', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
      { key: 'net-minimal', name: 'ASP.NET Core Minimal API', summary: 'Lean endpoints, records, and validation.', content: md(
        '# .NET Conventions — Minimal API',
        '- Endpoints grouped by feature in extensions `MapOrdersEndpoints(this IEndpointRouteBuilder app)`.',
        '- `PascalCase` for types, methods, and properties; `camelCase` for parameters and locals; `_camelCase` for private fields.',
        '- Async methods suffixed with `Async` and taking `CancellationToken` as the last parameter.',
        '- DTOs as `record`s (`CreateOrderRequest`, `OrderResponse`); validation with FluentValidation.',
        '- Nullable reference types enabled; no `!` without justification.',
        '- 4-space indentation; Allman braces (new line); `file-scoped namespaces`.',
        '- Tests with xUnit + FluentAssertions: `Method_Scenario_ExpectedResult`.') },
      { key: 'net-clean', name: '.NET Clean Architecture', summary: 'Domain/Application/Infrastructure/Api in separate projects.', content: md(
        '# .NET Conventions — Clean Architecture',
        '- Projects: `App.Domain`, `App.Application`, `App.Infrastructure`, `App.Api`; inward references only.',
        '- Interfaces prefixed with `I` (`IOrderRepository`), implementations without prefix.',
        '- Use cases as handlers: `CreateOrderHandler` with `HandleAsync`.',
        '- EF Core only in Infrastructure; configuration via `IEntityTypeConfiguration<T>`.',
        '- Options pattern for configuration (`IOptions<PaymentOptions>`).') },
      { key: 'net-cqrs', name: 'CQRS + MediatR', summary: 'Separated Commands/Queries and pipeline behaviors.', content: md(
        '# .NET Conventions — CQRS + MediatR',
        '- Commands `CreateOrderCommand` and queries `GetOrderByIdQuery` as `record`s; one handler per file.',
        '- Queries never mutate state; commands return at most the created id.',
        '- Validation and logging in `IPipelineBehavior`.',
        '- Feature folders: `Features/Orders/Create/`.') }
    ]
  },
  python: {
    label: 'Backend Python', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
      { key: 'py-fastapi', name: 'FastAPI + typing', summary: 'Pydantic, type hints, and domain routers.', content: md(
        '# Python Conventions — FastAPI',
        '- PEP 8: `snake_case` for functions, variables, and modules; `PascalCase` for classes; `UPPER_SNAKE_CASE` for constants.',
        '- Type hints on every signature; `mypy --strict` passes cleanly.',
        '- Domain routers in `app/routers/orders.py`; Pydantic schemas `OrderCreate`, `OrderRead`.',
        '- Dependencies via `Depends`; no mutable global state.',
        '- Formatting with Ruff/Black (88 columns), sorted imports (isort/Ruff).',
        '- Private functions prefixed with `_`; booleans `is_`/`has_`.',
        '- Tests with pytest and `httpx.AsyncClient`; fixtures in `conftest.py`.') },
      { key: 'py-django', name: 'Django', summary: 'Small apps, fat models, and thin views.', hint: /django/i, content: md(
        '# Python Conventions — Django',
        '- One app per context; singular models (`Order`), plural apps (`orders`).',
        '- Business rules in models/services, thin views; custom querysets for reusable filters.',
        '- Reviewed, descriptive migrations (`0003_add_status_to_order`).',
        '- Per-environment settings and secrets strictly via environment variables.',
        '- Tests with pytest-django and factories (factory_boy).') },
      { key: 'py-modern', name: 'Modern Python (libs and scripts)', summary: 'dataclasses, pathlib, typing, and clean CLIs.', content: md(
        '# Python Conventions — Modern',
        '- `dataclasses`/`attrs` for data structures; `pathlib` for paths; f-strings.',
        '- Single `main()` entry point guarded by `if __name__ == "__main__":`.',
        '- Specific exceptions; never bare `except:`.',
        '- Logging with `logging.getLogger(__name__)`, no `print` in library code.') }
    ]
  },
  go: {
    label: 'Backend Go', suggest: ['unit-tests', 'errors', 'logs', 'observability'], templates: [
      { key: 'go-idiomatic', name: 'Idiomatic Go', summary: 'Effective Go, explicit errors, and small packages.', content: md(
        '# Go Conventions — Idiomatic',
        '- Always run `gofmt`/`goimports`; `golangci-lint` with zero warnings.',
        '- Short, clear names; exported in `PascalCase`, unexported in `camelCase`; consistent acronym casing (`userID`, `HTTPServer`).',
        '- Short singular package names, no `util`/`common`.',
        '- Return errors wrapped with context: `fmt.Errorf("load order %s: %w", id, err)`.',
        '- `context.Context` as the first parameter for I/O operations.',
        '- Small interfaces defined by the consumer; accept interfaces, return structs.',
        '- Table-driven tests in `_test.go`.') },
      { key: 'go-hex', name: 'Hexagonal Go', summary: 'internal/, isolated domain, and adapters.', content: md(
        '# Go Conventions — Hexagonal',
        '- Layout: `cmd/<app>/main.go`, `internal/domain`, `internal/app`, `internal/adapters/{http,postgres}`.',
        '- Domain free of external dependencies; ports as interfaces in `internal/app`.',
        '- Constructors `NewOrderService(repo OrderRepository) *OrderService`.') },
      { key: 'go-micro', name: 'Go microservices (gRPC)', summary: 'protobuf, gRPC, and observability.', content: md(
        '# Go Conventions — Microservices',
        '- Versioned protobuf contracts (`order.v1`); `buf lint` mandatory.',
        '- Timeouts on every client; retries only on idempotent operations.',
        '- Metrics, traces (OpenTelemetry), and structured logs with `slog`.') }
    ]
  },
  php: {
    label: 'Backend PHP', suggest: ['unit-tests', 'errors', 'api-rest', 'migrations'], templates: [
      { key: 'php-laravel', name: 'Laravel', summary: 'Laravel conventions, Form Requests, and Eloquent.', content: md(
        '# PHP Conventions — Laravel',
        '- PSR-12; `PascalCase` classes, `camelCase` methods and variables, plural `snake_case` tables.',
        '- Thin resource controllers; validation in `FormRequest` (`StoreOrderRequest`).',
        '- Business rules in services/actions (`CreateOrderAction`), not controllers.',
        '- Responses formatted with API Resources (`OrderResource`).',
        '- Tests with Pest/PHPUnit and factories.') },
      { key: 'php-symfony', name: 'Symfony', summary: 'Bundles, autowired services, and Doctrine.', content: md(
        '# PHP Conventions — Symfony',
        '- Autowired services with constructor injection and `readonly` properties.',
        '- Doctrine entities with attributes; repositories `OrderRepository`.',
        '- DTOs + Validator for input; serializer for output.') },
      { key: 'php-psr', name: 'Modern PHP (PSR)', summary: 'PHP 8.3, strict types, and PSR standards.', content: md(
        '# PHP Conventions — Modern',
        '- `declare(strict_types=1);` in every file; types on parameters, returns, and properties.',
        '- PSR-4 autoloading, PSR-12 style; native enums and `readonly` classes.',
        '- PHPStan max level with zero errors.') }
    ]
  },
  supabase: {
    label: 'Supabase (Postgres + BaaS)', suggest: ['migrations', 'sql-naming', 'secrets', 'lgpd', 'integration-tests'], templates: [
      { key: 'sb-essential', name: 'Supabase essentials', summary: 'Postgres as the source of truth, RLS on every table, and generated types.', content: md(
        '# Supabase Conventions — Essentials',
        'Supabase is Postgres with Auth, Storage, Realtime, and Edge Functions around it: the database is the source of truth and security lives inside it.',
        '## Project structure',
        '- Keep `supabase/config.toml`, `supabase/migrations/` (versioned SQL), `supabase/seed.sql` (development data), and `supabase/functions/` (Edge Functions) in the repository.',
        '- Local development with `supabase start`; never test directly against the production project.',
        '- One project per environment (dev, staging, prod) or Supabase branching; URL and keys via environment variables.',
        '## Modeling',
        '- Plural `snake_case` table names (`orders`, `order_items`); `snake_case` columns; `<entity>_id` foreign keys.',
        '- Primary key `id uuid primary key default gen_random_uuid()` (or `bigint generated always as identity` for internal tables).',
        '- `created_at timestamptz not null default now()` and `updated_at` maintained by a trigger.',
        '- Every FK indexed with an explicit `on delete` (`cascade` only when the child makes no sense without the parent).',
        '- User profile data in `public.profiles` linked to `auth.users(id)`; never expose the `auth` schema.',
        '## Security',
        '- **RLS enabled on every table** in exposed schemas (`public`), including tables created by migrations: `alter table public.orders enable row level security;`.',
        '- The `anon`/publishable key may go to the client **because** RLS protects the data; `service_role`/secret keys belong only on the server, Edge Functions, or CI.',
        '- Authorization never depends on the client: frontend filtering is convenience, the real rule lives in the policy.',
        '## Types and client',
        '- Generate types with `supabase gen types typescript --local > src/types/database.ts`, regenerated after every migration.',
        '- Typed client `createClient<Database>(url, key)`; always handle `{ data, error }`.',
        CONV_COMMON.tests) },
      { key: 'sb-rls', name: 'Security and RLS', summary: 'Deny by default, per-operation policies, safe claims, and pgTAP tests.', hint: /\brls\b|seguran|security/i, content: md(
        '# Supabase Conventions — Security and RLS',
        '## Principles',
        '- Deny by default: a table with RLS enabled and no policies returns nothing; create only the policies needed.',
        '- One policy per operation (`select`, `insert`, `update`, `delete`) and per role (`to authenticated`, `to anon`), with a descriptive name: `"orders: owner can select"`.',
        '- `update` always includes both `using` **and** `with check`, so a user cannot reassign a row to another owner.',
        '## Policy performance',
        '- Use `(select auth.uid())` instead of calling `auth.uid()` directly, so Postgres evaluates it once per query.',
        '- Index columns referenced in policies (`user_id`, `org_id`); prefer `org_id in (select ...)` over joins inside the policy.',
        '## Authorization',
        '- Store roles and permissions in a dedicated table (`memberships`) or in custom claims via an Auth Hook, read with `auth.jwt()`.',
        '- Never use `user_metadata`/`raw_user_meta_data` for authorization: the user can modify it. Use `app_metadata`.',
        '## Functions and views',
        '- Place `security definer` functions only in a private schema (`private`), with `set search_path = \'\'` and fully qualified names.',
        '- Revoke `execute` from `anon` and `authenticated` on internal functions.',
        '- Define views with `with (security_invoker = true)` so they respect the caller\'s RLS.',
        '## Storage',
        '- Private buckets by default; policies on `storage.objects` scoped by `bucket_id` and the user folder: `(storage.foldername(name))[1] = (select auth.uid())::text`.',
        '- Deliver private files via short-lived signed URLs.',
        '## Verification',
        '- Test policies with pgTAP in `supabase/tests/` (`supabase test db`), covering owner, another user, and anonymous access.',
        '- Security Advisor and `supabase db lint` with zero alerts before shipping.',
        CONV_COMMON.delivery) },
      { key: 'sb-db', name: 'Database and migrations', summary: 'CLI-only migrations, atomic RPCs, performance, and connection pooler.', hint: /migra|postgres|sql/i, content: md(
        '# Supabase Conventions — Database and Migrations',
        '## Migrations',
        '- Every schema change is a migration: `supabase migration new add_status_to_orders`, with SQL reviewed in the PR.',
        '- Never modify production through the dashboard; if a change was made there, capture it with `supabase db diff` and version it.',
        '- Local `supabase db reset` rebuilds the database from scratch using migrations and `seed.sql`.',
        '- Apply to staging and production only through CI (`supabase db push`), never from a developer machine.',
        '- Perform destructive changes in two stages (expand/contract): add, migrate data, and only then remove.',
        '## SQL',
        '- Always schema-qualify object names (`public.orders`); keep SQL keyword casing consistent across the project.',
        '- Put operations that must be atomic into RPC functions (`create function public.place_order(...)`), invoked via `supabase.rpc()`; mark read-only functions as `stable`.',
        '- Use enums only for stable lists; evolving lists belong in a lookup table or `check` constraint.',
        '- Reuse a single `set_updated_at()` trigger function for `updated_at` columns.',
        '- Declare extensions (`pg_cron`, `pgvector`, `pg_net`) in migrations under the `extensions` schema.',
        '## Performance and operations',
        '- Run `explain analyze` on every new query; use `pg_stat_statements` and Index Advisor to locate bottlenecks.',
        '- Route serverless connections through the pooler (Supavisor, transaction mode, port 6543); use direct connections only for migrations and long-running jobs.',
        '- Enable backups and PITR in production, with restore procedures tested.',
        CONV_COMMON.delivery) },
      { key: 'sb-edge', name: 'Edge Functions (Deno)', summary: 'One function per folder, verified JWT, user-scoped RLS, and vault secrets.', hint: /edge|deno|function/i, content: md(
        '# Supabase Conventions — Edge Functions (Deno)',
        '## Structure',
        '- One function per folder: `supabase/functions/<kebab-case-name>/index.ts`; shared code in `supabase/functions/_shared/` (`cors.ts`, `supabase-client.ts`).',
        '- Handler using `Deno.serve(async (req) => { ... })`; dependencies pinned in `deno.json` (`npm:`/`jsr:` imports).',
        '## Security',
        '- Keep JWT verification enabled (default); disable (`--no-verify-jwt`) only for webhooks, which must validate the provider signature.',
        '- Instantiate the client with the incoming request `Authorization` header so RLS runs as the caller; use `service_role` only for explicit administrative tasks.',
        '- Manage secrets with `supabase secrets set` and read via `Deno.env.get()`; never hardcode or commit secrets.',
        '- Handle `OPTIONS` (CORS) using shared headers; allow explicit origins only in production.',
        '## Behavior',
        '- Validate request bodies with a schema (Zod) and return JSON errors with the appropriate HTTP status code.',
        '- Make webhooks idempotent (record processed event IDs) and set timeouts on every external call.',
        '- Offload heavy or long-running work to a queue or schedule (`pgmq`, `pg_cron`), never inside the request lifecycle.',
        '- Emit structured JSON logs without personal data.',
        '- Test locally with `supabase functions serve` and run unit tests with `deno test`.',
        CONV_COMMON.delivery) },
      { key: 'sb-client', name: 'Client app (supabase-js + SSR)', summary: 'Typed client, cookie-based sessions, lean queries, and clean Realtime.', hint: /next|react|vue|svelte|client|ssr|flutter/i, content: md(
        '# Supabase Conventions — Client App (supabase-js + SSR)',
        '## Client',
        '- One client per runtime context: `lib/supabase/client.ts` (browser) and `lib/supabase/server.ts` (server), typed with `Database`.',
        '- In SSR frameworks (Next.js, SvelteKit, Remix), use `@supabase/ssr` with cookie-stored sessions.',
        '- On the server, trust `supabase.auth.getUser()` (validates the token against Auth); use `getSession()` only to read session state on the client.',
        '## Queries',
        '- Always handle `{ data, error }`: convert errors into user-friendly messages and logs, never ignore them.',
        '- Select only required columns (`.select(\'id, status, total\')`) and paginate with `.range(from, to)`.',
        '- Fetch relations via PostgREST (`.select(\'*, order_items(*)\')`) instead of sequential round trips.',
        '- Move multi-step writes that must be atomic into an RPC rather than chaining client calls.',
        '## Realtime and Storage',
        '- Subscribe to channels only on screens that need them and clean up with `supabase.removeChannel(channel)` on unmount.',
        '- Realtime respects RLS: publish only the required tables.',
        '- Store uploads at `<user_id>/<file>`; serve private files via signed URLs.',
        '## Auth',
        '- Authenticate via the SDK (`signInWithOtp`, OAuth, password) with per-environment allowed redirect URLs.',
        '- Register `onAuthStateChange` once at the app root and unsubscribe on unmount.',
        CONV_COMMON.tests) }
    ]
  },
  firebase: {
    label: 'Firebase (BaaS)', suggest: ['secrets', 'lgpd', 'integration-tests', 'observability', 'errors'], templates: [
      { key: 'fb-essential', name: 'Firebase essentials', summary: 'Per-environment projects, Emulator Suite, versioned rules, and App Check.', content: md(
        '# Firebase Conventions — Essentials',
        'Firebase is a backend-as-a-service: the client talks directly to Firestore and Storage, so Security Rules are your backend.',
        '## Project and environments',
        '- One Firebase project per environment (dev, staging, prod), with aliases in `.firebaserc` (`firebase use staging`).',
        '- Version `firebase.json`, `firestore.rules`, `firestore.indexes.json`, and `storage.rules` and deploy only via CLI/CI (`firebase deploy --only firestore:rules`).',
        '- Develop and test against the Emulator Suite (`firebase emulators:start`); never against production.',
        '- Load app config from environment variables; the web API key is public, but restrict it by domain and protect services with App Check.',
        '## SDK',
        '- Modular SDK (v9+): `import { getFirestore, doc, getDoc } from \'firebase/firestore\'`; no `compat` imports.',
        '- Call `initializeApp` once in `lib/firebase.ts` and export the initialized services.',
        '## Data',
        '- Lowercase plural collections (`orders`), `camelCase` fields, auto-generated IDs or deterministic IDs when natural uniqueness exists (`users/{uid}`).',
        '- Use `serverTimestamp()` for timestamps (`createdAt`, `updatedAt`); never rely on the device clock for business logic.',
        '- Store user data at `users/{uid}`, using the Auth `uid` as the document ID.',
        '## Security',
        '- Security Rules deny by default; every new collection ships with rules and tests in the same PR.',
        '- Enable and enforce App Check across Firestore, Storage, and Functions.',
        '- Assign roles through custom claims set via the Admin SDK, never via a user-editable field.',
        CONV_COMMON.tests) },
      { key: 'fb-rules', name: 'Strict Security Rules', summary: 'Deny by default, validate every write, and test in the emulator.', hint: /rules|seguran|security/i, content: md(
        '# Firebase Conventions — Strict Security Rules',
        '## Structure',
        '- Use `rules_version = \'2\';` and no open wildcard rules: start by denying everything and allow collection by collection.',
        '- Place helper functions at the top: `isSignedIn()`, `isOwner(uid)`, `hasRole(role)` (reads `request.auth.token`), `isValidOrder(data)`.',
        '- Granular `allow` per operation (`get`, `list`, `create`, `update`, `delete`) instead of broad `read`/`write`.',
        '## Write validation',
        '- Validate schema in rules: `request.resource.data.keys().hasOnly([...])`, `hasAll` for required fields, types (`is string`, `is timestamp`), and lengths (`size() <= 200`).',
        '- Protect immutable fields (`request.resource.data.ownerId == resource.data.ownerId`) and require `createdAt == request.time` on create.',
        '- Constrain `update` changes with `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`.',
        '## Reads',
        '- Rules are not filters: a `list` query passes only if the query itself constrains the data (e.g. `where(\'ownerId\', \'==\', uid)`).',
        '- Minimize `get()`/`exists()` calls per rule (subject to per-request limits and billed as reads); prefer custom claims or denormalized fields.',
        '## Storage',
        '- Scope `storage.rules` by user folder (`/users/{uid}/...`), enforcing size limits (`request.resource.size < 5 * 1024 * 1024`) and `request.resource.contentType.matches(\'image/.*\')`.',
        '## Tests',
        '- Write emulator tests with `@firebase/rules-unit-testing` covering owner, another user, anonymous user, and invalid payloads; run in CI before deploy.',
        CONV_COMMON.delivery) },
      { key: 'fb-model', name: 'Firestore modeling', summary: 'Model around queries, denormalize deliberately, and always paginate.', hint: /firestore|model/i, content: md(
        '# Firebase Conventions — Firestore Modeling',
        '## Principles',
        '- Model around screen queries: every key read should be a simple query without joins.',
        '- Denormalize intentionally (e.g. `customerName` inside the order) and document what keeps the copy in sync.',
        '- Keep documents under 1 MiB; avoid unbounded arrays or maps: use subcollections (`orders/{id}/items`).',
        '- Avoid sequential IDs or timestamps as document IDs (write hotspots); use auto-generated IDs.',
        '## Queries',
        '- Every query must include `limit()` and cursor pagination (`startAfter(lastDoc)`); never load an entire collection.',
        '- Declare and version composite indexes in `firestore.indexes.json`; remove unused ones.',
        '- Use aggregation queries (`count()`, `sum()`) for totals; high-write counters belong in distributed counters.',
        '## Writes',
        '- Group related writes in `writeBatch` (up to 500 operations) or `runTransaction` when dependent on a read.',
        '- Apply `withConverter<Order>()` on each collection, keeping types in `src/types`.',
        '- Expire old data with TTL policies; deleting a document does not delete its subcollections.',
        '- Use real-time listeners only where the screen requires live updates; use one-time reads (`getDoc`/`getDocs`) elsewhere.',
        CONV_COMMON.delivery) },
      { key: 'fb-functions', name: 'Cloud Functions (2nd gen)', summary: 'v2 TypeScript API, idempotent triggers, and Secret Manager secrets.', hint: /function|serverless/i, content: md(
        '# Firebase Conventions — Cloud Functions (2nd gen)',
        '## Structure',
        '- TypeScript in `functions/src`, one function per file with exports aggregated in `index.ts`; verb-based `camelCase` names (`onOrderCreated`, `createCheckout`).',
        '- Use the v2 API from `firebase-functions/v2` (`onCall`, `onRequest`, `onDocumentCreated`, `onSchedule`), with an explicit region (`setGlobalOptions({ region: \'southamerica-east1\' })`).',
        '- Initialize the Admin SDK once (`initializeApp()`), outside handlers.',
        '## Security',
        '- `onCall` verifies `request.auth` and enforces App Check (`enforceAppCheck: true`); validate payloads with a schema (Zod).',
        '- Define secrets with `defineSecret(\'STRIPE_KEY\')` (Secret Manager) and parameters with `defineString`; never commit `.env` files with secrets.',
        '- Return client errors via `HttpsError` with the right status code; keep internal details in logs only.',
        '## Triggers',
        '- Make triggers idempotent: use `event.id` to prevent duplicate processing (delivery is "at-least-once").',
        '- Never write back to the triggering document without a termination condition (infinite loops and runaway cost).',
        '- Offload long-running work to queues (Cloud Tasks) with retries; set timeout and memory per function.',
        '## Operations',
        '- Use structured logging via `logger` from `firebase-functions`, without personal data.',
        '- Set `minInstances` only where cold starts hurt UX (it incurs fixed cost).',
        '- Test with the emulator and `firebase-functions-test`; deploy only via CI (`firebase deploy --only functions`).',
        CONV_COMMON.tests) },
      { key: 'fb-client', name: 'Client app + Auth', summary: 'Modular SDK in the app, centralized Auth, clean listeners, and Hosting.', hint: /next|react|vue|angular|flutter|client|hosting/i, content: md(
        '# Firebase Conventions — Client App + Auth',
        '## SDK in the app',
        '- Use specific modular imports to keep the bundle small; import services from `lib/firebase.ts`.',
        '- In development, connect to emulators (`connectFirestoreEmulator`, `connectAuthEmulator`) via environment variables.',
        '- Enable offline cache with `initializeFirestore(app, { localCache: persistentLocalCache() })` when offline support is required.',
        '## Auth',
        '- Register a single `onAuthStateChanged` listener at the app root, expose the user via context/store, and unsubscribe on unmount.',
        '- Read roles from custom claims (`getIdTokenResult()`) only to shape the UI; actual authorization lives in rules.',
        '- After updating claims on the server, force token refresh (`getIdToken(true)`).',
        '## Data on screen',
        '- Every `onSnapshot` stores its `unsubscribe` callback and invokes it when leaving the screen.',
        '- Handle errors by code (`permission-denied`, `unavailable`, `auth/invalid-credential`) with clear user-facing messages.',
        '- Render loading, empty, and error states for every Firestore-backed list.',
        '## Hosting',
        '- Configure `firebase.json` with security and cache headers (hashed assets `immutable`, `index.html` uncached) and SPA rewrites.',
        '- Use preview channels (`firebase hosting:channel:deploy`) to review every PR.',
        CONV_COMMON.tests) }
    ]
  },
  frontend: {
    label: 'Frontend (general)', suggest: ['a11y', 'web-perf', 'i18n', 'unit-tests'], templates: [
      { key: 'fe-components', name: 'Components + BEM', summary: 'Small components, BEM CSS, and complete UI states.', content: md(
        '# Frontend Conventions — Components',
        '## Naming',
        '- Components in `PascalCase` (`OrderCard`); filenames match the component casing.',
        '- Variables/functions in `camelCase`; handlers prefixed with `handle` (`handleSubmit`) and event props with `on` (`onSubmit`).',
        '- Booleans prefixed with `is/has/should` (`isLoading`, `hasError`); constants in `UPPER_SNAKE_CASE`.',
        '- BEM CSS: `.order-card`, `.order-card__title`, `.order-card--highlighted`.',
        '## Patterns',
        '- Every data-driven component handles loading, empty, error, and success states.',
        '- Presentational components make no API calls; data flows in through props.',
        '- Semantic HTML first; reach for ARIA only when native HTML cannot express the semantics.',
        CONV_COMMON.jsFormat) },
      { key: 'fe-ds', name: 'Design system first', summary: 'Tokens, design system components, and zero magic values.', content: md(
        '# Frontend Conventions — Design System First',
        '- Use only design system components and tokens; no ad-hoc colors, spacing, or typography values.',
        '- Semantic tokens (`--color-surface`, `--space-3`), never raw values.',
        '- Create a new component only after checking the catalog; document it in Storybook.',
        '- Express variants through props (`variant`, `size`), not ad-hoc CSS classes.') },
      { key: 'fe-perf', name: 'Performance first', summary: 'Bundle budget, lazy loading, and Core Web Vitals.', content: md(
        '# Frontend Conventions — Performance First',
        '- Budget: initial JS ≤ 170 KB gzip; responsive (`srcset`) and modern images (AVIF/WebP).',
        '- Route-based code splitting; lazy-load heavy components.',
        '- Targets: LCP < 2.5 s, INP < 200 ms, CLS < 0.1; measure before and after.',
        '- Avoid unnecessary re-renders; memoize only when measurements justify it.') }
    ]
  },
  vanilla: {
    label: 'Frontend HTML + CSS + JS', suggest: ['a11y', 'web-perf', 'jsdoc'], templates: [
      { key: 'van-esm', name: 'ES modules + BEM', summary: 'Native modules, BEM, and framework-free JS.', content: md(
        '# Vanilla Frontend Conventions — ES Modules + BEM',
        '## HTML',
        '- Semantic HTML5 (`header`, `main`, `nav`, `section`, `button`); lowercase attributes with double quotes.',
        '- Reserve `id` for anchors and labels; target styles and JS via classes/`data-*` (`data-action="save"`).',
        '## CSS',
        '- BEM: `.card`, `.card__title`, `.card--active`; state classes with `.is-open`, `.is-loading`.',
        '- CSS custom properties in `:root` (`--color-primary`); mobile-first with `min-width`.',
        '- 2-space indentation; one declaration per line; grouped properties (layout → box → typography → visual).',
        '## JavaScript',
        '- `<script type="module">`; modules in `kebab-case.js`; no global variables.',
        '- `const` by default, `let` when reassigning; never `var`.',
        '- Functions: verb-based `camelCase` (`renderList`, `toggleMenu`); handlers `handleClick`; selectors in constants (`const SELECTORS = {...}`).',
        '- Event delegation on the container; batch DOM updates with document fragments.',
        CONV_COMMON.jsFormat) },
      { key: 'van-wc', name: 'Web Components', summary: 'Custom elements, Shadow DOM, and custom events.', hint: /web ?component/i, content: md(
        '# Vanilla Frontend Conventions — Web Components',
        '- Custom elements with a hyphenated project prefix: `<app-order-card>`; class `AppOrderCard`.',
        '- Reflected attributes in `kebab-case`, properties in `camelCase`.',
        '- Shadow DOM for style encapsulation; expose styling hooks via `::part()`.',
        '- Communicate with `CustomEvent` named `app-order-selected` and `bubbles: true, composed: true`.') },
      { key: 'van-progressive', name: 'Progressive enhancement', summary: 'Works without JS; JS only enhances.', content: md(
        '# Vanilla Frontend Conventions — Progressive Enhancement',
        '- Pages work with HTML and CSS alone; JS adds enhancement and is never a hard requirement.',
        '- Forms have real `action`/`method` attributes; JS interception is optional.',
        '- Use feature detection (`if (\'IntersectionObserver\' in window)`), never user-agent sniffing.') }
    ]
  },
  react: {
    label: 'Frontend React', suggest: ['a11y', 'unit-tests', 'web-perf', 'i18n'], templates: [
      { key: 'react-hooks', name: 'Hooks + TypeScript', summary: 'Typed functional components and custom hooks.', content: md(
        '# React Conventions — Hooks + TypeScript',
        '## Naming',
        '- `PascalCase` components in `OrderCard.tsx` files; one exported component per file.',
        '- Hooks prefixed with `use` (`useOrders`) in `hooks/useOrders.ts`.',
        '- Typed props as `type OrderCardProps = {...}`; handlers `handleX`, event props `onX`.',
        '- Booleans `is/has/should`; `UPPER_SNAKE_CASE` constants outside the component.',
        '## Patterns',
        '- Functional components only; minimal local state; derive values instead of duplicating state.',
        '- Use effects only to synchronize with external systems; manage server state with TanStack Query.',
        '- Stable keys (IDs), never array index when the list can change.',
        '- Style with CSS Modules (`OrderCard.module.css`) or the project standard.',
        CONV_COMMON.jsFormat,
        CONV_COMMON.tests) },
      { key: 'react-fsd', name: 'Feature-sliced design', summary: 'app/pages/widgets/features/entities/shared layers.', content: md(
        '# React Conventions — Feature-Sliced Design',
        '- Layers: `app/`, `pages/`, `widgets/`, `features/`, `entities/`, `shared/`; import only from lower layers.',
        '- Every slice exposes its public API via `index.ts`; no deep imports.',
        '- Segments per slice: `ui/`, `model/`, `api/`, `lib/`.',
        '- Verb-noun feature names: `features/add-to-cart`.') },
      { key: 'react-atomic', name: 'Atomic design', summary: 'atoms, molecules, organisms, templates, and pages.', content: md(
        '# React Conventions — Atomic Design',
        '- Folders: `atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`.',
        '- Atoms hold no business state; organisms may hold UI state; data fetching belongs only in pages.',
        '- Every component ships with a story and a basic accessibility test.') }
    ]
  },
  angular: {
    label: 'Frontend Angular', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
      { key: 'ng-signals', name: 'Standalone + Signals', summary: 'Standalone components, signals, and OnPush.', content: md(
        '# Angular Conventions — Standalone + Signals',
        '- Official style guide: files `order-card.component.ts`, `orders.service.ts`, `auth.guard.ts`.',
        '- Type-suffixed classes: `OrderCardComponent`, `OrdersService`; selectors prefixed with `app-`.',
        '- Standalone components using `ChangeDetectionStrategy.OnPush`.',
        '- State with `signal`, `computed`, and `effect`; `input()`/`output()` instead of decorators.',
        '- Dependency injection via `inject()`; global services with `providedIn: \'root\'`.',
        '- Typed reactive forms; keep template logic strictly presentational.') },
      { key: 'ng-ngrx', name: 'NgRx (global state)', summary: 'Store, actions, reducers, effects, and selectors.', content: md(
        '# Angular Conventions — NgRx',
        '- Define actions with `createActionGroup({ source: \'Orders\', events: {...} })`.',
        '- Pure reducers; effects for I/O; memoized selectors prefixed with `select`.',
        '- Feature state per domain; never store derived state.') },
      { key: 'ng-modules', name: 'Classic modules', summary: 'Lazy-loaded NgModules per feature.', content: md(
        '# Angular Conventions — Classic Modules',
        '- `CoreModule` (singletons), `SharedModule` (reusable components), and lazy-loaded feature modules.',
        '- RxJS: suffix observables with `$`; prefer the `async` pipe over manual `subscribe`.') }
    ]
  },
  vue: {
    label: 'Frontend Vue', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
      { key: 'vue-composition', name: 'Composition API + TS', summary: '<script setup lang="ts">, composables, and Pinia.', content: md(
        '# Vue Conventions — Composition API + TypeScript',
        '- SFCs with `<script setup lang="ts">`; multi-word `PascalCase` components (`OrderCard.vue`).',
        '- Composables prefixed with `use` in `composables/useOrders.ts`.',
        '- Props via `defineProps<Props>()` and events via `defineEmits`; emit event names in `kebab-case`.',
        '- Global state with Pinia: `useOrdersStore` stores.',
        '- SFC block order: `<script>`, `<template>`, `<style scoped>`.') },
      { key: 'vue-nuxt', name: 'Nuxt', summary: 'Nuxt directory conventions and server routes.', hint: /nuxt/i, content: md(
        '# Vue Conventions — Nuxt',
        '- Nuxt directories: `pages/`, `components/`, `composables/`, `server/api/`; rely on auto-imports instead of manual paths.',
        '- Fetch data with `useFetch`/`useAsyncData` using stable keys.',
        '- Use runtime config for environment variables.') },
      { key: 'vue-options', name: 'Options API', summary: 'Standardized option ordering.', content: md(
        '# Vue Conventions — Options API',
        '- Order: `name`, `components`, `props`, `emits`, `data`, `computed`, `watch`, lifecycle hooks, `methods`.',
        '- Always declare props with explicit types and defaults.') }
    ]
  },
  next: {
    label: 'Frontend Next.js', suggest: ['a11y', 'web-perf', 'unit-tests'], templates: [
      { key: 'next-app', name: 'App Router', summary: 'Server Components by default and route handlers.', content: md(
        '# Next.js Conventions — App Router',
        '- Server Components by default; `\'use client\'` only on interactive leaf components.',
        '- Routes under `app/` with `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`; `kebab-case` segments.',
        '- Server-side data fetching with explicit cache/revalidate settings.',
        '- Metadata via `generateMetadata`; images with `next/image`.') },
      { key: 'next-pages', name: 'Pages Router', summary: 'getServerSideProps/getStaticProps and API routes.', content: md(
        '# Next.js Conventions — Pages Router',
        '- Pages in `pages/`; load data via `getStaticProps` (preferred) or `getServerSideProps`.',
        '- Thin API routes in `pages/api/` delegating to services.') },
      { key: 'next-fullstack', name: 'Full-stack (Server Actions)', summary: 'Server Actions with validation and revalidation.', content: md(
        '# Next.js Conventions — Full-Stack',
        '- Server Actions in `actions.ts` files with `\'use server\'` and Zod validation.',
        '- Call `revalidatePath`/`revalidateTag` after mutations; never expose secrets to the client.') }
    ]
  },
  dba: {
    label: 'Databases', suggest: ['migrations', 'security-owasp', 'observability'], templates: [
      { key: 'db-postgres', name: 'PostgreSQL', summary: 'snake_case, explicit constraints, and justified indexes.', content: md(
        '# Database Conventions — PostgreSQL',
        '- Plural `snake_case` tables (`order_items`); `snake_case` columns; PK `id` (`uuid` or `bigint identity`).',
        '- FKs `<singular_table>_id` with named constraint `fk_<table>_<column>`; indexes `idx_<table>_<columns>`.',
        '- `created_at`/`updated_at` `timestamptz` on every table; monetary amounts in `numeric(12,2)`.',
        '- Enforce constraints (`NOT NULL`, `CHECK`, `UNIQUE`) in the database, not only in the application.',
        '- Add a new index only with `EXPLAIN ANALYZE` proving the gain; use `CREATE INDEX CONCURRENTLY` in production.',
        '- Uppercase SQL keywords, one clause per line.') },
      { key: 'db-mysql', name: 'MySQL / MariaDB', summary: 'InnoDB, utf8mb4, and consistent keys.', hint: /mysql|maria/i, content: md(
        '# Database Conventions — MySQL / MariaDB',
        '- InnoDB engine and `utf8mb4` on every table; plural `snake_case` names.',
        '- PK `BIGINT UNSIGNED AUTO_INCREMENT`; indexed foreign keys.',
        '- Avoid `SELECT *`; use keyset pagination on large tables.') },
      { key: 'db-nosql', name: 'NoSQL (MongoDB / Redis)', summary: 'Access-driven modeling, TTLs, and structured keys.', hint: /mongo|redis|nosql/i, content: md(
        '# Database Conventions — NoSQL',
        '## MongoDB',
        '- Plural `camelCase` collections; `camelCase` fields; model around access patterns (embed vs reference).',
        '- Indexes for every frequent query; schema validation on the collection.',
        '## Redis',
        '- Key format `<app>:<entity>:<id>:<field>`; mandatory TTL on cached entries.',
        '- Never run `KEYS *` in production; use `SCAN`.') }
    ]
  },
  devops: {
    label: 'DevOps / Cloud', suggest: ['observability', 'security-owasp', 'commits', 'git-flow'], templates: [
      { key: 'ops-k8s', name: 'Containers & Kubernetes', summary: 'Minimal images, declarative manifests, and health probes.', hint: /docker|kubernetes|k8s/i, content: md(
        '# DevOps Conventions — Containers & Kubernetes',
        '- Multi-stage Dockerfile, pinned minimal base image, non-root user.',
        '- Immutable image tags (SHA or SemVer), never `latest` in production.',
        '- Manifests declare `requests/limits`, `livenessProbe`, and `readinessProbe`.',
        '- Standard labels `app.kubernetes.io/*`; one namespace per environment.',
        '- Manage secrets via Secret/External Secrets, never in the repository.') },
      { key: 'ops-iac', name: 'Infrastructure as Code (Terraform)', summary: 'Modules, remote state, and reviewed plans.', hint: /terraform|iac|aws|azure|cloud/i, content: md(
        '# DevOps Conventions — Terraform',
        '- `snake_case` resources and variables; per-component modules under `modules/<name>`.',
        '- Remote state with locking; workspaces or directories per environment.',
        '- Run `terraform fmt` and `validate` in CI; attach `plan` output to the PR before `apply`.',
        '- Mandatory tags: `project`, `env`, `owner`; least-privilege IAM.') },
      { key: 'ops-cicd', name: 'CI/CD (GitHub Actions)', summary: 'Fast pipelines, caching, and per-environment deploys.', hint: /ci\/cd|pipeline|actions|git/i, content: md(
        '# DevOps Conventions — CI/CD',
        '- Workflows in `.github/workflows/<action>.yml`; small, clearly named jobs.',
        '- Stage order: lint → tests → build → security scan → deploy.',
        '- Pin Actions by commit SHA; scope secrets to protected environments.',
        '- Production deploys require manual approval and a documented rollback plan.') }
    ]
  },
  qa: {
    label: 'QA / Testing', suggest: ['unit-tests', 'a11y', 'review-checklist'], templates: [
      { key: 'qa-pyramid', name: 'Test pyramid', summary: 'Many unit tests, some integration, few E2E.', hint: /unit|integra/i, content: md(
        '# QA Conventions — Test Pyramid',
        '- Target ratio: 70% unit, 20% integration, 10% E2E.',
        '- Deterministic tests: no reliance on wall-clock time, network, or execution order; use fakes and controlled clocks.',
        '- Naming: `should <outcome> when <condition>`; AAA pattern.',
        '- Coverage is not the goal; every fixed bug gets a regression test.',
        '- Report every failure with steps, expected result, actual result, and evidence.') },
      { key: 'qa-bdd', name: 'BDD / Gherkin', summary: 'Executable scenarios derived from PRD acceptance criteria.', content: md(
        '# QA Conventions — BDD',
        '- One `.feature` file per story; clear Gherkin scenarios (`Feature`, `Scenario`, `Given`, `When`, `Then`).',
        '- Reusable, declarative steps (describe what, not how).',
        '- Tags: `@smoke`, `@regression`, `@blocker`.') },
      { key: 'qa-e2e', name: 'E2E (Playwright)', summary: 'Role-based locators, page objects, and isolated test data.', hint: /e2e|playwright|cypress/i, content: md(
        '# QA Conventions — E2E with Playwright',
        '- Locate elements by role and label (`getByRole`, `getByLabel`), never by CSS class.',
        '- Page objects (`OrdersPage`) exposing intent-revealing methods (`createOrder`).',
        '- Each test creates and cleans up its own data; zero coupling between tests.',
        '- Capture traces and screenshots on failure; run `@smoke` tests on every PR.') }
    ]
  },
  mobile: {
    label: 'Mobile', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
      { key: 'mob-flutter', name: 'Flutter / Dart', summary: 'Effective Dart, small widgets, and predictable state.', hint: /flutter|dart/i, content: md(
        '# Mobile Conventions — Flutter',
        '- Effective Dart: `lowerCamelCase` for members, `UpperCamelCase` for types, `snake_case.dart` filenames.',
        '- Small widgets marked `const` whenever possible; keep business logic out of the widget tree.',
        '- State management with Riverpod/BLoC per project standard; one immutable state class per screen.',
        '- `dart format` and `flutter analyze` with zero warnings.') },
      { key: 'mob-rn', name: 'React Native', summary: 'Typed components, navigation, and StyleSheet styling.', hint: /react native|\brn\b/i, content: md(
        '# Mobile Conventions — React Native',
        '- Functional TypeScript components; screens suffixed with `Screen` (`OrdersScreen`).',
        '- Styles via `StyleSheet.create` at the bottom of the file; no magic values (use theme tokens).',
        '- Typed navigation (React Navigation) with declared route parameters.',
        '- Test on both iOS and Android; handle safe areas and keyboard behavior.') },
      { key: 'mob-native', name: 'Native (Swift / Kotlin)', summary: 'SwiftUI and Jetpack Compose with MVVM architecture.', hint: /swift|ios|kotlin|android/i, content: md(
        '# Mobile Conventions — Native',
        '- iOS: Swift API Design Guidelines, SwiftUI + MVVM, `camelCase` members, `UpperCamelCase` types.',
        '- Android: Kotlin coding conventions, Jetpack Compose + ViewModel, coroutines with `viewModelScope`.',
        '- Data layer backed by repositories; no network calls inside views.') }
    ]
  },
  security: {
    label: 'Security', suggest: ['security-owasp', 'logs', 'review-checklist'], templates: [
      { key: 'sec-owasp', name: 'OWASP Top 10', summary: 'Reviews guided by OWASP Top 10 and ASVS.', hint: /appsec|review|owasp/i, content: md(
        '# Security Conventions — OWASP',
        '- Review every change against the OWASP Top 10 and record the items evaluated.',
        '- Always validate input, parameterize queries, and escape output for the target context.',
        '- Never put secrets in code or logs; maintain a documented rotation process.',
        '- Dependencies with known vulnerabilities block merge.',
        '- Classify findings by severity (Critical/High/Medium/Low) with remediation guidance.') },
      { key: 'sec-ssdlc', name: 'Secure SDLC', summary: 'Threat modeling, SAST/DAST, and CI gates.', hint: /pentest/i, content: md(
        '# Security Conventions — Secure SDLC',
        '- Run threat modeling (STRIDE) for every feature touching sensitive data.',
        '- Enforce SAST and dependency scanning in CI; run DAST in staging.',
        '- Conduct penetration testing only within authorized, documented scope.') },
      { key: 'sec-iam', name: 'IAM / Zero trust', summary: 'Least privilege, MFA, and short-lived tokens.', hint: /iam|auth/i, content: md(
        '# Security Conventions — IAM / Zero Trust',
        '- Least privilege by default; review permissions with every change.',
        '- OAuth 2.1/OIDC; short-lived access tokens and rotating refresh tokens.',
        '- Hash passwords with Argon2id; require MFA for administrative accounts.') }
    ]
  },
  data: {
    label: 'Data', suggest: ['migrations', 'observability', 'unit-tests'], templates: [
      { key: 'data-elt', name: 'ELT / dbt', summary: 'staging/intermediate/marts layers and data tests.', hint: /etl|elt|pipeline/i, content: md(
        '# Data Conventions — ELT / dbt',
        '- Layers: `staging` (`stg_`), `intermediate` (`int_`), `marts` (`fct_`, `dim_`).',
        '- `snake_case` models and columns; `<entity>_id` keys.',
        '- `unique`/`not_null`/`relationships` tests on every key; document columns.',
        '- Idempotent, replayable pipelines.') },
      { key: 'data-stream', name: 'Streaming (Kafka)', summary: 'Named topics, versioned schemas, and idempotency.', hint: /kafka|stream/i, content: md(
        '# Data Conventions — Streaming',
        '- Topics named `<domain>.<entity>.<event>.v<N>`; schemas registered in Schema Registry (Avro/Protobuf).',
        '- Idempotent consumers committing offsets after processing; DLQ for failures.',
        '- Partition key derived from the aggregate.') },
      { key: 'data-analytics', name: 'Analytics / BI', summary: 'Single-definition metrics and traceable dashboards.', hint: /analytics|bi\b/i, content: md(
        '# Data Conventions — Analytics',
        '- Define metrics once (semantic layer); name them `<metric>_<granularity>`.',
        '- Every dashboard states its data source, refresh cadence, and owner.') }
    ]
  },
  design: {
    label: 'Design', suggest: ['a11y', 'i18n'], templates: [
      { key: 'ds-tokens', name: 'Design tokens', summary: 'Semantic tokens and documented components.', hint: /design system|token/i, content: md(
        '# Design Conventions — Tokens',
        '- Three-tier tokens: primitive → semantic → component.',
        '- Naming `<category>/<role>/<state>` (e.g. `color/surface/hover`).',
        '- Documented component variants and spacing specs.') },
      { key: 'ds-a11y', name: 'Accessibility first', summary: 'Contrast, visible focus, and keyboard flows.', content: md(
        '# Design Conventions — Accessibility First',
        '- Minimum contrast 4.5:1 (text) and 3:1 (UI components).',
        '- Visible focus states and intentionally designed tab order.',
        '- Touch targets ≥ 44×44 px.') },
      { key: 'ds-mobile', name: 'Mobile first', summary: 'Layouts starting at 360 px and clear breakpoints.', hint: /figma|ui/i, content: md(
        '# Design Conventions — Mobile First',
        '- Design frames starting at 360 px; breakpoints at 360/768/1280.',
        '- Figma handoff with Auto Layout, clean layer names, and applied tokens.') }
    ]
  },
  docs: {
    label: 'Documentation', suggest: ['ptbr', 'jsdoc'], templates: [
      { key: 'docs-diataxis', name: 'Diataxis', summary: 'Tutorials, how-to guides, reference, and explanation.', hint: /tutorial|onboarding/i, content: md(
        '# Documentation Conventions — Diataxis',
        '- Separate tutorials, how-to guides, reference, and explanations into distinct folders.',
        '- Use imperative titles for how-to guides ("Configure the environment").',
        '- Copy-pasteable, verified examples; commands inside fenced code blocks.') },
      { key: 'docs-api', name: 'API Docs (OpenAPI)', summary: 'Contract-generated reference with examples.', hint: /api/i, content: md(
        '# Documentation Conventions — API',
        '- Generate reference docs from OpenAPI; every endpoint includes request, response, and error examples.',
        '- Clear English descriptions; fields specify type, format, and required status.') },
      { key: 'docs-readme', name: 'Standard README', summary: 'Overview, requirements, installation, and usage.', content: md(
        '# Documentation Conventions — README',
        '- Sections: **Overview · Requirements · Installation · Usage · Configuration · Tests · Contributing**.',
        '- Maintain changelog in Keep a Changelog format; version using SemVer.') }
    ]
  },
  general: {
    label: 'General', suggest: ['commits', 'unit-tests', 'review-checklist', 'errors'], templates: [
      { key: 'gen-clean', name: 'Clean Code', summary: 'Expressive names, small functions, and no duplication.', content: md(
        '# General Conventions — Clean Code',
        '- Names reveal intent; no obscure abbreviations.',
        '- Small single-purpose functions with at most 3 parameters.',
        '- No duplication (DRY), without premature abstraction.',
        '- Follow the repository style over personal preference.',
        CONV_COMMON.delivery) },
      { key: 'gen-pragmatic', name: 'Pragmatic', summary: 'Simplicity, fast delivery, and tracked debt.', content: md(
        '# General Conventions — Pragmatic',
        '- Choose the simplest solution that satisfies the acceptance criteria.',
        '- Accept technical debt only when tracked (TODO with owner and rationale).',
        CONV_COMMON.delivery) },
      { key: 'gen-strict', name: 'Strict / review', summary: 'Checklists, warning-free lint, and mandatory review.', content: md(
        '# General Conventions — Strict',
        '- Linter and formatter pass with zero warnings; all tests green before any handoff.',
        '- Every change ships with a description, test evidence, and a rollback plan.',
        CONV_COMMON.delivery) }
    ]
  }
};

const CONVENTION_SUBSETS = [
  { key: 'commits', name: 'Conventional Commits', content: md(
    '- Messages in `type(scope): description` format — types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `ci`.',
    '- Imperative, lowercase description, no trailing period, max 72 characters.',
    '- Breaking change: `!` after the type and a `BREAKING CHANGE:` footer.') },
  { key: 'unit-tests', name: 'Unit tests (Vitest / Jest)', content: md(
    '- Co-located `*.test.ts` files next to the code under test.',
    '- `describe` with the unit name; `it(\'should ... when ...\')`.',
    '- Mock only at boundaries (network, clock, database); never mock the unit under test.',
    '- One behavior per test; minimum coverage of happy paths and error paths.') },
  { key: 'clean-arch', name: 'Clean Architecture', content: md(
    '- Dependencies always point inward toward the domain; the domain knows nothing about frameworks or databases.',
    '- Use cases with explicit input and output; one use case per file.',
    '- Adapters implement interfaces defined by the core.') },
  { key: 'solid', name: 'SOLID', content: md(
    '- Single responsibility per class/module; extend via composition.',
    '- Depend on abstractions at boundaries; keep interfaces small and specific.') },
  { key: 'errors', name: 'Error handling', content: md(
    '- Domain errors with a stable `code` and clear message; never swallow exceptions.',
    '- Map errors at the boundary (HTTP, queue) to the public format; keep internal details in logs only.',
    '- Actionable user-facing messages in plain language.') },
  { key: 'logs', name: 'Structured logging', content: md(
    '- JSON logs with `level`, `message`, `timestamp`, `correlationId`, and context.',
    '- Levels: `error` (action required), `warn` (degradation), `info` (business events), `debug` (diagnostics).',
    '- Never log secrets, tokens, or personal data.') },
  { key: 'security-owasp', name: 'Security (OWASP)', content: md(
    '- Validate and normalize all input; use parameterized queries; escape output.',
    '- Enforce authorization on the server for every operation.',
    '- No secrets in code; keep dependencies updated and audited.') },
  { key: 'a11y', name: 'Accessibility (WCAG 2.2 AA)', content: md(
    '- Semantic HTML; every control has an accessible name; images have meaningful `alt` text.',
    '- Full keyboard navigation with visible focus indicators; no focus traps.',
    '- AA contrast ratio; never rely on color alone to convey information.',
    '- Announce dynamic updates with `aria-live` when needed.') },
  { key: 'web-perf', name: 'Web performance', content: md(
    '- Targets: LCP < 2.5 s, INP < 200 ms, CLS < 0.1.',
    '- Explicit dimensions on images and lazy loading below the fold.',
    '- Code-split bundles by route; load third-party scripts with `defer`.') },
  { key: 'i18n', name: 'Internationalization (i18n)', content: md(
    '- No hardcoded UI strings in code; use keys in `area.component.text` format.',
    '- Format dates, numbers, and currencies with `Intl` according to locale.') },
  { key: 'jsdoc', name: 'Code documentation (JSDoc / TSDoc)', content: md(
    '- Document every exported function with purpose, parameters, return value, and thrown errors.',
    '- Comments explain why, not what.') },
  { key: 'git-flow', name: 'Branches and PRs', content: md(
    '- Branches: `feature/<id>-description`, `fix/<id>-description`, `chore/<description>`.',
    '- Keep PRs small (ideally < 400 lines) with a description, how to test, and screenshots for UI changes.') },
  { key: 'review-checklist', name: 'Review checklist', content: md(
    '- [ ] Acceptance criteria met',
    '- [ ] New/updated tests passing',
    '- [ ] No secrets, debug logs, or dead code',
    '- [ ] Naming and structure follow this guide',
    '- [ ] Risks and follow-ups noted in the delivery') },
  { key: 'feature-flags', name: 'Feature flags', content: md(
    '- Incomplete features ship disabled behind an `ff_<area>_<name>` flag.',
    '- Every flag has an owner and a removal date.') },
  { key: 'observability', name: 'Observability', content: md(
    '- RED metrics (rate, errors, duration) per endpoint; distributed traces with OpenTelemetry.',
    '- Alerts based on SLOs, not isolated symptoms.') },
  { key: 'api-rest', name: 'REST API standard', content: md(
    '- Plural resource names, proper HTTP verbs, and appropriate status codes (201 created, 204 no content, 409 conflict, 422 validation).',
    '- Pagination via `?page=&pageSize=` or cursor; filtering via query string.',
    '- Path versioning (`/v1`); dates in ISO 8601 UTC.') },
  { key: 'migrations', name: 'Safe migrations', content: md(
    '- Small, reversible migrations compatible with the previous code version (expand → migrate → contract).',
    '- Never rename or drop an in-use column in the same release.',
    '- Backfill in batches; create indexes without locking the table.') },
  { key: 'ptbr', name: 'Deliverables language (PT-BR)', content: md(
    '- Communication, documentation, and user-facing messages in Brazilian Portuguese.',
    '- Code identifiers, commits, and technical terms in English.') }
];

/* ---------- Extra base templates: every agent type offers 4–5 options (shown in the GUIDELINES dropdown). ---------- */
const CONV_EXTRA_TEMPLATES = {
  commander: [
    { key: 'cmd-critical', name: 'Mission-critical', summary: 'Conservative: double validation, rollback plan, and zero surprises in production.', content: md(
      '# Commander Conventions — Mission-critical',
      '- Every feature goes through ADR, PRD, and security review before execution.',
      '- Production changes require a rollback plan and a defined deployment window.',
      '- Two reviewers (QA + specialist) for every deliverable; no auto-approval.',
      '- Risks classified (high/medium/low) and reassessed at every stage.',
      '- When in doubt, stop and ask: no assumptions about customer data.') }
  ],
  prd: [
    { key: 'prd-jtbd', name: 'Jobs to be Done', summary: 'Starts from the job the user wants to accomplish and the expected outcome.', content: md(
      '# PRD Conventions — Jobs to be Done',
      '- Job format: **When** <situation>, **I want to** <motivation>, **so I can** <expected outcome>.',
      '- List the forces: current pain points, pull of the new solution, habits, and anxieties.',
      '- Success criteria measured by job outcome, not by shipped features.',
      '- Every requirement links back to the job it serves.') }
  ],
  pm: [
    { key: 'pm-scrumban', name: 'Scrumban', summary: 'Scrum planning cadence combined with Kanban continuous flow.', content: md(
      '# Management Conventions — Scrumban',
      '- On-demand planning when the "Ready to start" column drops below the threshold.',
      '- WIP limits per column; biweekly review and retrospective.',
      '- Explicit priority at the top of the backlog; urgent items use an expedite lane capped at 1.') }
  ],
  backend: [
    { key: 'be-serverless', name: 'Serverless', summary: 'Small, stateless functions on managed infrastructure.', content: md(
      '# Backend Conventions — Serverless',
      '- One function per use case: `<resource>-<action>` (e.g. `orders-create`); thin handlers delegating to the domain.',
      '- No in-memory state between invocations; configuration via environment variables.',
      '- Control cold starts: minimal dependencies and initialization outside the handler.',
      '- Explicit timeouts and memory per function; idempotency on queue triggers.') },
    { key: 'be-events', name: 'Event-driven', summary: 'Domain events, idempotent consumers, and the outbox pattern.', content: md(
      '# Backend Conventions — Event-driven',
      '- Past-tense events: `<Entity><Event>` (`PaymentApproved`), with `eventId`, `occurredAt`, and schema version.',
      '- Publish via the outbox pattern within the same transaction as the state change.',
      '- Idempotent consumers (dedupe by `eventId`) with a DLQ.',
      '- Documented (AsyncAPI) and versioned event contracts.') }
  ],
  node: [
    { key: 'node-express', name: 'Express (JavaScript)', summary: 'Routes, middlewares, and controllers in Express with modern JS.', hint: /express/i, content: md(
      '# Node.js Conventions — Express',
      '- Structure: `routes/` → `controllers/` → `services/` → `repositories/`; `app.js` only wires up middlewares and routes.',
      '- Per-resource routers (`orders.router.js`) exporting `Router()`; no business logic in route handlers.',
      '- Middlewares named by role: `authenticate`, `validateBody(schema)`, `errorHandler` (always last).',
      '- Wrap `async` handlers to forward errors to `errorHandler`.',
      '- `camelCase` identifiers, `kebab-case.js` files, `UPPER_SNAKE_CASE` constants.',
      CONV_COMMON.jsFormat) },
    { key: 'node-fastify', name: 'Fastify + TypeScript', summary: 'Plugins, JSON schemas, and typing with TypeBox.', hint: /fastify/i, content: md(
      '# Node.js Conventions — Fastify + TypeScript',
      '- Each domain is a plugin (`fastify-plugin`) registered with a prefix: `/v1/orders`.',
      '- Route schemas with TypeBox; types inferred from schemas, with validation and serialization handled by Fastify.',
      '- Decorators only for shared dependencies (`fastify.db`), declared in `types/fastify.d.ts`.',
      '- Native logger (pino) via `request.log`; no `console` calls.',
      CONV_COMMON.jsFormat) }
  ],
  java: [
    { key: 'java-quarkus', name: 'Quarkus / Micronaut', summary: 'Cloud-native, build-time DI, and native images.', hint: /quarkus|micronaut/i, content: md(
      '# Java Conventions — Quarkus / Micronaut',
      '- Thin REST resources (`OrderResource`) delegating to `@ApplicationScoped` services.',
      '- Typed configuration (`@ConfigMapping`); `dev`, `test`, `prod` profiles.',
      '- Avoid reflection to preserve native-image compatibility.',
      '- Tests with `@QuarkusTest` and Dev Services for dependencies.') }
  ],
  dotnet: [
    { key: 'net-mvc', name: 'ASP.NET Core with Controllers', summary: 'Controllers, services, and DTOs with route attributes.', content: md(
      '# .NET Conventions — Controllers',
      '- `[ApiController]` + `[Route("api/v1/[controller]")]`; thin controllers with `Controller` suffix.',
      '- `ActionResult<T>` return types with explicit status codes (`CreatedAtAction`, `NotFound`).',
      '- Interface-backed services (`IOrderService`) registered in DI with the proper lifetime.',
      '- ProblemDetails for errors; validation with DataAnnotations or FluentValidation.') }
  ],
  python: [
    { key: 'py-flask', name: 'Flask', summary: 'Blueprints, application factory, and extensions.', hint: /flask/i, content: md(
      '# Python Conventions — Flask',
      '- Application factory `create_app()`; blueprints per domain in `app/<domain>/routes.py`.',
      '- Validation with marshmallow/Pydantic; standardized JSON responses.',
      '- Class-based configuration (`DevConfig`, `ProdConfig`) backed by environment variables.') },
    { key: 'py-data', name: 'Python for data', summary: 'pandas/polars, clean notebooks, and testable pipelines.', hint: /pandas|dados|data/i, content: md(
      '# Python Conventions — Data',
      '- Business logic in testable `.py` modules; notebooks only for exploration, never production logic.',
      '- DataFrames with `snake_case` columns and explicit dtypes; avoid unreadable method chaining.',
      '- Pure transformation functions `transform_<step>(df) -> df`.') }
  ],
  go: [
    { key: 'go-cli', name: 'Go CLI and tools', summary: 'Cobra, clear flags, and predictable output.', hint: /cli/i, content: md(
      '# Go Conventions — CLI',
      '- Commands with Cobra: `cmd/<name>.go`, short verb names (`list`, `apply`).',
      '- Human-readable output by default and `--output json` for machines; errors on stderr with a non-zero exit code.',
      '- Never call `os.Exit` outside `main`.') }
  ],
  php: [
    { key: 'php-legacy', name: 'Legacy PHP (gradual refactoring)', summary: 'Gradual strangulation, characterization tests, and incremental PSR adoption.', content: md(
      '# PHP Conventions — Legacy',
      '- Before modifying code, write characterization tests covering current behavior.',
      '- New code follows PSR-12 and strict types; touch legacy code only when necessary.',
      '- Incrementally extract namespaced classes with Composer autoloading (strangler fig pattern).') }
  ],
  frontend: [
    { key: 'fe-tailwind', name: 'Utility-first (Tailwind)', summary: 'Utility classes, centralized theme, and extracted components.', hint: /tailwind/i, content: md(
      '# Frontend Conventions — Utility-first',
      '- Tailwind theme in `tailwind.config` (colors, spacing, fonts); no stray arbitrary values.',
      '- Class ordering enforced by the official plugin (prettier-plugin-tailwindcss).',
      '- Extract any pattern repeated 3 times into a component; use `@apply` sparingly.') }
  ],
  vanilla: [
    { key: 'van-tailwind', name: 'HTML + Tailwind + JS', summary: 'Semantic markup with utility classes and modular JS.', hint: /tailwind/i, content: md(
      '# Vanilla Frontend Conventions — HTML + Tailwind',
      '- Semantic HTML with Tailwind utilities; repeated components in partials/templates.',
      '- ES module JS hooked via `data-*` attributes, never utility classes.',
      '- Theme defined in `tailwind.config`; no off-palette colors.') }
  ],
  react: [
    { key: 'react-redux', name: 'React + Redux Toolkit', summary: 'Slices, RTK Query, and typed selectors.', hint: /redux/i, content: md(
      '# React Conventions — Redux Toolkit',
      '- One slice per domain in `features/<domain>/<domain>Slice.ts`; actions formatted as `domain/action`.',
      '- Remote data via RTK Query (`ordersApi`); no hand-written thunks for CRUD.',
      '- Typed hooks `useAppDispatch`/`useAppSelector`; selectors prefixed with `select`.',
      '- Store state contains only serializable data.') },
    { key: 'react-tailwind', name: 'React + Tailwind', summary: 'Utility-styled components, cva variants, and centralized theme.', hint: /tailwind/i, content: md(
      '# React Conventions — Tailwind',
      '- Variants with `class-variance-authority` (`buttonVariants`) and `cn()` for merging classes.',
      '- No inline styles; design tokens live in the Tailwind theme.',
      '- Base primitives in `components/ui/`, composed components in `components/`.') }
  ],
  angular: [
    { key: 'ng-material', name: 'Angular Material', summary: 'Material components, custom theme, and CDK.', hint: /material/i, content: md(
      '# Angular Conventions — Angular Material',
      '- Use Material/CDK components before building custom ones; define the theme in a single SCSS file.',
      '- Control density and typography through the theme, never via local overrides.',
      '- Trigger dialogs and snackbars through dedicated services (`DialogService`).') }
  ],
  vue: [
    { key: 'vue-tailwind', name: 'Vue + Tailwind', summary: 'SFCs with utilities and base components.', hint: /tailwind/i, content: md(
      '# Vue Conventions — Tailwind',
      '- Utility classes in templates; centralize variants in composables or class maps.',
      '- Base components prefixed with `Base` (`BaseButton.vue`).') }
  ],
  next: [
    { key: 'next-shadcn', name: 'Next.js + Tailwind + shadcn/ui', summary: 'App Router with shadcn components and CSS-variable theming.', hint: /shadcn|tailwind/i, content: md(
      '# Next.js Conventions — Tailwind + shadcn/ui',
      '- Keep shadcn components in `components/ui/` without breaking their public API; customize via variants.',
      '- CSS-variable theme (`--primary`, `--background`) with dark mode support.',
      '- Server Components by default; forms with react-hook-form + Zod.') }
  ],
  dba: [
    { key: 'db-sqlserver', name: 'SQL Server', summary: 'Per-domain schemas, PascalCase, and versioned stored procedures.', hint: /sql ?server|mssql/i, content: md(
      '# Database Conventions — SQL Server',
      '- Per-domain schemas (`sales.Orders`); tables and columns in `PascalCase`.',
      '- Primary key `Id` as `INT IDENTITY` or `UNIQUEIDENTIFIER` with `NEWSEQUENTIALID()`.',
      '- Stored procedures prefixed with `usp_` and versioned in the repository; no unparameterized dynamic SQL.') },
    { key: 'db-sqlite', name: 'SQLite', summary: 'Per-connection PRAGMAs, single writer at a time, user_version migrations, and safe backups.', hint: /sqlite|libsql|turso|\bd1\b/i, content: md(
      '# Database Conventions — SQLite',
      '- Every connection opens with `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`, and `synchronous = NORMAL`.',
      '- Plural `snake_case` tables; PK `id INTEGER PRIMARY KEY` (rowid alias), or UUID/ULID in `TEXT` when IDs are generated outside the DB (offline apps, replicas); use `STRICT` tables when supported.',
      '- Dates in ISO 8601 (`TEXT`) or Unix epoch (`INTEGER`), one consistent format per project; money in cents (`INTEGER`), never `REAL`.',
      '- Numbered migrations versioned in the repository, tracked via `PRAGMA user_version` or a migrations table; when `ALTER TABLE` is insufficient, rebuild the table (create, copy, swap) inside a transaction.',
      '- Writes in explicit transactions (`BEGIN IMMEDIATE`), one writer at a time; WAL handles concurrent reads. Batch writes in a single transaction.',
      '- Index every frequent query and verify with `EXPLAIN QUERY PLAN`; use FTS5 for full-text search and JSON (`json_extract`) only for genuinely semi-structured data.',
      '- Back up via the online backup API or `VACUUM INTO`, never by copying the file while the database is open; in production, use Litestream or platform-native replication (Turso, D1).',
      '- At the edge and on-device: know platform limits (size, transactions, replica consistency) and test migrations against a real older database.') },
    { key: 'db-modeling', name: 'Data modeling', summary: 'Normalization, database invariants, and model documentation.', content: md(
      '# Database Conventions — Data Modeling',
      '- Normalize up to 3NF; denormalize only when justified by measurements.',
      '- Keep the ER diagram updated with every migration (Mermaid `erDiagram`).',
      '- Use soft delete only when required, with `deleted_at` and partial indexes.') }
  ],
  devops: [
    { key: 'ops-serverless', name: 'Serverless (AWS Lambda)', summary: 'Packaged functions, least-privilege IAM, and per-function observability.', hint: /lambda|serverless/i, content: md(
      '# DevOps Conventions — Serverless',
      '- Function infrastructure lives in the same repository (SAM/Serverless/CDK); one stack per service.',
      '- Dedicated IAM role per function with least-privilege permissions.',
      '- Structured logs, traces (X-Ray/OTel), and error/duration alarms per function.') },
    { key: 'ops-sre', name: 'SRE / observability', summary: 'SLOs, error budgets, actionable alerts, and runbooks.', hint: /sre|observab/i, content: md(
      '# DevOps Conventions — SRE',
      '- Every service defines SLIs/SLOs and tracks its error budget.',
      '- Actionable alerts with a link to a runbook; no unowned alerts.',
      '- Blameless postmortems within 5 days of an incident.') }
  ],
  qa: [
    { key: 'qa-api', name: 'API / contract testing', summary: 'Consumer-provider contracts and schema validation.', hint: /api|contrato|contract/i, content: md(
      '# QA Conventions — API & Contracts',
      '- Every endpoint tested for success, validation (422), auth (401/403), and not found (404).',
      '- Responses validated against the OpenAPI schema.',
      '- Consumer-provider contracts (Pact) for cross-service integrations.') },
    { key: 'qa-perf', name: 'Performance and load', summary: 'Latency targets, realistic scenarios, and baseline comparison.', hint: /perform|carga|load/i, content: md(
      '# QA Conventions — Performance',
      '- k6/Gatling scenarios modeled on real traffic; include a warm-up phase before measuring.',
      '- Define p95/p99 targets before the run; compare results against the baseline.',
      '- Report bottlenecks with evidence (chart/metric) and recommendations.') }
  ],
  mobile: [
    { key: 'mob-expo', name: 'Expo (React Native)', summary: 'Expo Router, EAS, and compatible libraries.', hint: /expo/i, content: md(
      '# Mobile Conventions — Expo',
      '- Navigation with Expo Router (`app/`), file-based route screens.',
      '- Builds and OTA updates via EAS; per-environment variables in `app.config.ts`.',
      '- Prefer Expo SDK libraries over custom native modules.') }
  ],
  security: [
    { key: 'sec-lgpd', name: 'LGPD / privacy', summary: 'Data minimization, lawful bases, and data subject rights.', hint: /lgpd|privac/i, content: md(
      '# Security Conventions — LGPD',
      '- Collect only what is necessary; document the purpose and lawful basis for every personal data field.',
      '- Encrypt sensitive data at rest and mask it in logs.',
      '- Provide workflows for data access, correction, and deletion upon data subject request.') }
  ],
  data: [
    { key: 'data-quality', name: 'Data quality', summary: 'Data contracts, automated checks, and anomaly alerts.', hint: /qualidade|quality/i, content: md(
      '# Data Conventions — Quality',
      '- Data contracts between producers and consumers (schema, cadence, owner).',
      '- Automated checks (Great Expectations/dbt tests) on every load.',
      '- Volume and freshness anomalies trigger alerts to the dataset owner.') }
  ],
  design: [
    { key: 'ds-ux-writing', name: 'UX writing', summary: 'Clear copy, consistent tone, and actionable microcopy.', hint: /writing|texto|copy/i, content: md(
      '# Design Conventions — UX Writing',
      '- Short sentences, active voice, and direct second-person address ("you").',
      '- Action-verb buttons ("Save order"), never generic "OK".',
      '- Error messages explain what happened and how to resolve it.') }
  ],
  docs: [
    { key: 'docs-release', name: 'Changelog and release notes', summary: 'Keep a Changelog, SemVer, and user-facing notes.', hint: /release|changelog/i, content: md(
      '# Documentation Conventions — Releases',
      '- `CHANGELOG.md` in Keep a Changelog format: Added, Changed, Deprecated, Removed, Fixed, Security.',
      '- SemVer versions; user-facing release notes explaining impact and required action.') }
  ],
  general: [
    { key: 'gen-tdd', name: 'TDD', summary: 'Test-first, red → green → refactor cycle.', hint: /tdd/i, content: md(
      '# General Conventions — TDD',
      '- Write a failing test before writing production code.',
      '- Implement the minimum needed to pass; refactor while tests are green.',
      '- Small commits after each completed cycle.',
      CONV_COMMON.delivery) }
  ]
};
for (const [family, list] of Object.entries(CONV_EXTRA_TEMPLATES)) CONVENTION_FAMILIES[family].templates.push(...list);

/* ---------- Subset groups (with icons) and search metadata ---------- */
const CONVENTION_GROUPS = [
  { key: 'style', label: 'Code style', icon: 'code' },
  { key: 'quality', label: 'Code quality', icon: 'check' },
  { key: 'architecture', label: 'Architecture', icon: 'layers' },
  { key: 'tests', label: 'Testing', icon: 'flask' },
  { key: 'delivery', label: 'Git & delivery', icon: 'branch' },
  { key: 'security', label: 'Security', icon: 'shield' },
  { key: 'frontend', label: 'Frontend & UX', icon: 'screen' },
  { key: 'backend', label: 'Backend & APIs', icon: 'server' },
  { key: 'data', label: 'Data', icon: 'database' },
  { key: 'ops', label: 'Operations', icon: 'chart' },
  { key: 'comms', label: 'Communication', icon: 'chat' }
];
const CONV_SUBSET_META = {
  'commits': { group: 'delivery', icon: 'git', tags: 'git commit message conventional', desc: 'type(scope): description format for every commit message.' },
  'unit-tests': { group: 'tests', icon: 'flask', tags: 'unit test vitest jest mock', desc: 'Where tests live, how to name them, and what to mock.' },
  'clean-arch': { group: 'architecture', icon: 'layers', tags: 'architecture layers domain use cases', desc: 'Dependencies always pointing inward toward the domain.' },
  'solid': { group: 'architecture', icon: 'puzzle', tags: 'principles oop design object oriented', desc: 'Single responsibility and abstractions at boundaries.' },
  'errors': { group: 'quality', icon: 'bug', tags: 'error exception handling', desc: 'Stable error codes and boundary error mapping.' },
  'logs': { group: 'ops', icon: 'terminal', tags: 'log logging json monitoring', desc: 'JSON logs, levels, and what never to log.' },
  'security-owasp': { group: 'security', icon: 'shield', tags: 'owasp vulnerability injection xss security', desc: 'Input validation, server-side authorization, and escaped output.' },
  'a11y': { group: 'frontend', icon: 'eye', tags: 'accessibility a11y wcag aria screen reader keyboard', desc: 'WCAG 2.2 AA: semantics, keyboard navigation, and contrast.' },
  'web-perf': { group: 'frontend', icon: 'lightning', tags: 'performance web vitals lcp bundle speed', desc: 'Core Web Vitals targets and page weight budgets.' },
  'i18n': { group: 'frontend', icon: 'globe', tags: 'translation language localization intl internationalization', desc: 'Key-based copy and locale-aware formatting.' },
  'jsdoc': { group: 'comms', icon: 'braces', tags: 'documentation jsdoc tsdoc comments code', desc: 'Documentation for exported functions.' },
  'git-flow': { group: 'delivery', icon: 'branch', tags: 'git branch pull request pr review', desc: 'Branch naming and PR size guidelines.' },
  'review-checklist': { group: 'quality', icon: 'check', tags: 'review checklist code review quality', desc: 'Pre-delivery verification checklist.' },
  'feature-flags': { group: 'delivery', icon: 'flag', tags: 'flag release toggle rollout', desc: 'Incomplete features gated behind an owned flag.' },
  'observability': { group: 'ops', icon: 'chart', tags: 'metrics traces slo opentelemetry monitoring', desc: 'RED metrics, traces, and SLO-based alerts.' },
  'api-rest': { group: 'backend', icon: 'server', tags: 'api rest http endpoint status', desc: 'Resources, HTTP status codes, pagination, and versioning.' },
  'migrations': { group: 'data', icon: 'database', tags: 'migration database schema sql ddl', desc: 'Reversible migrations using the expand/contract pattern.' },
  'ptbr': { group: 'comms', icon: 'chat', tags: 'language portuguese pt-br communication deliverables', desc: 'Brazilian Portuguese for deliverables, English for code.' }
};
CONVENTION_SUBSETS.forEach(s => Object.assign(s, CONV_SUBSET_META[s.key] || { group: 'quality', icon: 'check', tags: '', desc: '' }));
CONVENTION_SUBSETS.push(
  { key: 'tdd', name: 'TDD', group: 'tests', icon: 'target', tags: 'test first tdd red green refactor', desc: 'Write a failing test before code.', content: md(
    '- Write a failing test before writing production code.',
    '- Make it pass with the minimum needed; refactor while tests are green.') },
  { key: 'integration-tests', name: 'Integration tests', group: 'tests', icon: 'link', tags: 'integration test database api testcontainers', desc: 'Real integrations with isolated dependencies.', content: md(
    '- Test integrations against real containerized dependencies (Testcontainers) or official fakes.',
    '- Each test sets up and cleans up its own data; no shared state.') },
  { key: 'contract-tests', name: 'Contract tests', group: 'tests', icon: 'braces', tags: 'contract test pact openapi consumer provider', desc: 'Consumer and provider bound to the same contract.', content: md(
    '- Cover every cross-service integration with a contract (Pact or OpenAPI schema).',
    '- Contract breaks fail the provider pipeline.') },
  { key: 'e2e-tests', name: 'E2E tests', group: 'tests', icon: 'rocket', tags: 'e2e test end to end playwright cypress', desc: 'Critical flows covered end to end.', content: md(
    '- Cover critical user flows (login, checkout, sign-up) with E2E tests.',
    '- Query elements by role/label; never use fixed sleeps (`sleep`).') },
  { key: 'semver', name: 'Semantic Versioning', group: 'delivery', icon: 'package', tags: 'version semver release package', desc: 'MAJOR.MINOR.PATCH based on change impact.', content: md(
    '- MAJOR for breaking changes, MINOR for new features, PATCH for bug fixes.',
    '- Generate `vX.Y.Z` tags from Conventional Commits.') },
  { key: 'changelog', name: 'Changelog and release notes', group: 'delivery', icon: 'book', tags: 'changelog release notes version history', desc: 'Every user-visible release recorded in the changelog.', content: md(
    '- Update `CHANGELOG.md` (Keep a Changelog) on every user-visible release.',
    '- Release notes explain impact and required action.') },
  { key: 'secrets', name: 'Secrets and credentials', group: 'security', icon: 'key', tags: 'secret password token credential env vault', desc: 'Secrets stored only in vaults or environment variables.', content: md(
    '- No secrets in code, tests, or logs; use a secrets vault or environment variables.',
    '- Keep `.env` out of version control, with a documented `.env.example`.',
    '- Revoke any leaked secret immediately.') },
  { key: 'lgpd', name: 'LGPD / personal data', group: 'security', icon: 'lock', tags: 'lgpd privacy personal data gdpr', desc: 'Minimization and protection of personal data.', content: md(
    '- Collect only necessary personal data, with a documented purpose.',
    '- Mask personal data in logs and test environments.') },
  { key: 'deps', name: 'Secure dependencies', group: 'security', icon: 'search', tags: 'dependency package npm vulnerability audit', desc: 'Audited and pinned packages.', content: md(
    '- Commit the lockfile; justify any new dependency in the delivery.',
    '- Run `audit` with zero high/critical vulnerabilities before merging.') },
  { key: 'responsive', name: 'Responsive / mobile first', group: 'frontend', icon: 'phone', tags: 'responsive mobile breakpoint layout css', desc: 'Layouts built mobile-first.', content: md(
    '- Start styles at mobile (360 px) and scale up with `min-width`.',
    '- No fixed widths on containers; test at 360, 768, and 1280 px.') },
  { key: 'seo', name: 'SEO', group: 'frontend', icon: 'search', tags: 'seo meta tags indexing google sitemap', desc: 'Metadata, semantics, and search indexing.', content: md(
    '- Unique `title` and `meta description` per page; one `h1` per page.',
    '- Readable URLs, `canonical` tags, sitemap, and structured data where appropriate.') },
  { key: 'graphql', name: 'GraphQL', group: 'backend', icon: 'graphql', tags: 'graphql schema query mutation resolver', desc: 'Schema-first, consistent naming, and pagination.', content: md(
    '- Types in `PascalCase`, fields in `camelCase`, mutations as `verbNoun` (`createOrder`).',
    '- Cursor-based pagination (Connection); return domain errors in the mutation payload.',
    '- Use DataLoader to prevent N+1 queries.') },
  { key: 'cache', name: 'Caching', group: 'backend', icon: 'redis', tags: 'cache redis ttl invalidation performance', desc: 'Named keys, TTL, and explicit invalidation.', content: md(
    '- Keys formatted as `<app>:<entity>:<id>` with an explicit TTL.',
    '- Invalidate explicitly on write; never cache sensitive data without encryption.') },
  { key: 'queues', name: 'Queues and messaging', group: 'backend', icon: 'kafka', tags: 'queue messaging kafka rabbitmq sqs event', desc: 'Idempotent consumers with a DLQ.', content: md(
    '- Messages include id, type, and version; consumers are idempotent.',
    '- Retries with backoff and a monitored DLQ.') },
  { key: 'resilience', name: 'Resilience', group: 'ops', icon: 'cog', tags: 'resilience timeout retry circuit breaker failure', desc: 'Timeouts, retries, and circuit breakers.', content: md(
    '- Set a timeout on every external call; retry only idempotent operations, with backoff and jitter.',
    '- Put circuit breakers on unstable dependencies and degrade gracefully.') },
  { key: 'containers', name: 'Containers', group: 'ops', icon: 'docker', tags: 'docker container image kubernetes deploy', desc: 'Small, secure, reproducible images.', content: md(
    '- Multi-stage Dockerfile, non-root user, and pinned base image version.',
    '- One process per container; configuration via environment variables.') },
  { key: 'data-quality', name: 'Data quality', group: 'data', icon: 'target', tags: 'data quality validation contract dataset', desc: 'Automated validation on every load.', content: md(
    '- Run null, uniqueness, and range checks on every data load.',
    '- Quality failures halt dataset publication.') },
  { key: 'sql-naming', name: 'SQL naming', group: 'data', icon: 'database', tags: 'sql naming table column index database', desc: 'Standardized tables, columns, keys, and indexes.', content: md(
    '- Plural table names and `snake_case` columns; FKs named `<entity>_id`.',
    '- Indexes `idx_<table>_<columns>`, constraints prefixed with `fk_`, `uq_`, `ck_`.') },
  { key: 'refactor', name: 'Safe refactoring', group: 'quality', icon: 'wrench', tags: 'refactoring refactor legacy tech debt', desc: 'Small steps covered by tests.', content: md(
    '- Refactor in small steps with green tests before and after.',
    '- Never mix refactoring and behavior changes in the same commit.') },
  { key: 'delivery-report', name: 'Delivery report', group: 'comms', icon: 'file', tags: 'delivery report summary communication handoff', desc: 'Standard summary format for each stage.', content: md(
    '- End every stage with: **What was done · Files · How to validate · Risks · Next step**.',
    '- Be specific: cite actual file paths, commands, and results.') }
);
CONVENTION_SUBSETS.push(
  { key: 'hexagonal', name: 'Hexagonal architecture', group: 'architecture', icon: 'flow', tags: 'hexagonal architecture ports adapters domain', desc: 'Isolated domain, ports, and adapters.', content: md(
    '- `domain/` (entities, value objects, rules) imports nothing from infrastructure.',
    '- `application/` (use cases) depends only on domain ports (interfaces).',
    '- `adapters/` (HTTP, database, queues, external services) implement the ports.',
    '- Ports: `<Resource>Repository`, `<Resource>Gateway`, `<Action>UseCase`; adapters: `<Technology><Resource>Repository` (e.g. `PostgresOrderRepository`).',
    '- Every new external dependency requires an ADR defining the port contract.') },
  { key: 'c4-diagrams', name: 'C4 diagrams', group: 'architecture', icon: 'board', tags: 'c4 diagram context container component mermaid architecture', desc: 'Versioned context, container, and component diagrams.', content: md(
    '- Diagrams in Mermaid/PlantUML versioned in `docs/architecture/diagrams/`.',
    '- Levels: **Context** (system and actors) → **Containers** (apps, databases, queues) → **Components**; code level only when needed.',
    '- Every element lists its name, technology, and a one-sentence responsibility.',
    '- Every structural change updates the diagram and references the corresponding ADR.') }
);

/* BaaS rule packs for agents that consume Supabase or Firebase (e.g. a Next.js or Flutter operator). */
CONVENTION_SUBSETS.push(
  { key: 'supabase-app', name: 'Supabase in the app', group: 'backend', icon: 'supabase', tags: 'supabase supabase-js client auth ssr realtime storage postgrest baas', desc: 'Typed client, cookie-based SSR, and lean queries.', content: md(
    '- Single typed `createClient<Database>` per context; for SSR, use `@supabase/ssr` with cookie-based sessions.',
    '- On the server, verify sessions with `auth.getUser()`; always handle `{ data, error }`.',
    '- Call `.select()` with only the required columns and `.range()` for pagination.',
    '- Unsubscribe Realtime channels on unmount; serve private files via signed URLs.',
    '- Never use the `service_role` key in the client app: it bypasses RLS.') },
  { key: 'supabase-rls', name: 'Supabase RLS', group: 'security', icon: 'lock', tags: 'supabase rls row level security policy postgres auth baas', desc: 'RLS on every exposed table and tested policies.', content: md(
    '- Enable `row level security` on every table in `public`: without a policy, nothing is accessible.',
    '- One policy per operation and role; `update` policies include both `using` and `with check`.',
    '- Wrap `(select auth.uid())` in policies and index the columns they reference.',
    '- Authorize using `app_metadata`/custom claims, never `user_metadata`.',
    '- Test policies with pgTAP (`supabase test db`).') },
  { key: 'firebase-app', name: 'Firebase in the app', group: 'backend', icon: 'firebase', tags: 'firebase firestore modular sdk client auth emulator baas', desc: 'Modular SDK, unsubscribed listeners, and local emulators in dev.', content: md(
    '- Modular SDK (v9+) initialized once in `lib/firebase.ts`.',
    '- Use emulators in development; never test against production.',
    '- Every `onSnapshot` calls `unsubscribe` on unmount; every query uses `limit()`.',
    '- Roles via custom claims; use them on the client only for UI rendering.',
    '- Handle errors by code (`permission-denied`, `auth/...`).') },
  { key: 'firebase-rules', name: 'Firebase Security Rules', group: 'security', icon: 'lock', tags: 'firebase security rules firestore storage security baas', desc: 'Deny by default, validate writes, and test in the emulator.', content: md(
    '- Deny by default and allow explicitly per operation (`get`, `list`, `create`, `update`, `delete`).',
    '- Validate schemas on writes (`keys().hasOnly`, types, and lengths) and protect immutable fields.',
    '- Rules do not filter: client queries must constrain the requested data.',
    '- Minimize `get()`/`exists()` calls per rule; prefer custom claims.',
    '- Test with `@firebase/rules-unit-testing` in the emulator in CI before deploying.') }
);

/* ---------- Coding style, one subset per language (group "Code style"). The coding style of an agent lives here, in its
   GUIDELINES, never in its system prompt; catalog agents start with the subsets of their stack (codeStyleKeys in app.js). ---------- */
CONVENTION_SUBSETS.push(
  { key: 'style-ts', name: 'Code style: TypeScript', group: 'style', icon: 'typescript', tags: 'code style typescript ts naming formatting functional prettier eslint', desc: 'Strict, functional TypeScript, naming, and formatting.', content: md(
    '- English identifiers: `camelCase` for variables and functions, `PascalCase` for types, interfaces, and classes, `UPPER_SNAKE_CASE` for module constants; `kebab-case.ts` filenames.',
    '- `strict: true` in tsconfig and no `any` (use `unknown` with narrowing); explicit return/parameter types on every exported function.',
    '- Functional style: small pure functions, composition over inheritance, and immutable data (`const`, `readonly`, spread over mutation).',
    '- Literal unions over `enum`; `type` for data shapes, `interface` for extensible contracts.',
    '- `async/await` with handled errors; no floating `Promise` without `await` or `.catch`.',
    '- Formatting: 2 spaces, semicolons, single quotes, trailing commas, and 100-column max line width, with Prettier and ESLint as the source of truth.',
    '- Named, sorted imports: built-ins, packages, internal aliases, and relative imports, separated by blank lines.') },
  { key: 'style-js', name: 'Code style: JavaScript', group: 'style', icon: 'js', tags: 'code style javascript js esm naming formatting prettier eslint', desc: 'ES modules, const by default, naming, and formatting.', content: md(
    '- English identifiers: `camelCase` for variables and functions, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants; `kebab-case.js` filenames.',
    '- ES modules (named `import`/`export`); `const` by default, `let` only when reassigning, never `var`.',
    '- Strict equality (`===`), optional chaining (`?.`), and nullish coalescing (`??`) instead of manual checks.',
    '- Small pure functions; document exported function types with JSDoc.',
    '- `async/await` with error handling; no nested callbacks.',
    '- Formatting: 2 spaces, semicolons, single quotes, trailing commas, and 100-column max line width, with Prettier and ESLint.') },
  { key: 'style-python', name: 'Code style: Python', group: 'style', icon: 'python', tags: 'code style python pep8 ruff black type hints naming', desc: 'PEP 8, type hints, ruff, and docstrings.', content: md(
    '- PEP 8: `snake_case` for functions, variables, and modules, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants; English identifiers.',
    '- Type hints on every public function, passing `mypy` or `pyright` cleanly.',
    '- Formatting and linting with `ruff format` (or `black`) and `ruff`; max 88 columns; sorted imports (stdlib, third-party, local).',
    '- f-strings for interpolation, `pathlib` for file paths, and context managers (`with`) for resources.',
    '- Specific exceptions, never bare `except:`, with clear error messages.',
    '- Docstrings (Google or NumPy style) on public functions; short functions without hidden side effects.') },
  { key: 'style-go', name: 'Code style: Go', group: 'style', icon: 'go', tags: 'code style go golang gofmt naming errors', desc: 'gofmt, MixedCaps naming, and errors as values.', content: md(
    '- Always run `gofmt` and `goimports`; `go vet` and `staticcheck` with zero warnings.',
    '- `MixedCaps` for exported and `mixedCaps` for unexported identifiers, no underscores; consistent initialism casing (`ID`, `HTTP`, `URL`).',
    '- Short, lowercase, single-word package names; avoid `util` or `common`.',
    '- Errors as values: `error` as the last return value, wrap context with `fmt.Errorf("...: %w", err)`, and handle immediately; reserve `panic` for unrecoverable states.',
    '- Small consumer-defined interfaces: accept interfaces, return structs.',
    '- `context.Context` as the first parameter for every I/O operation; doc comment on every exported identifier starting with its name.') },
  { key: 'style-java', name: 'Code style: Java', group: 'style', icon: 'java', tags: 'code style java naming formatting records optional', desc: 'Naming, immutability, Optional, and exceptions.', content: md(
    '- `camelCase` for methods and variables, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants, lowercase packages; English identifiers.',
    '- Format with google-java-format or the project formatter (Spotless, Checkstyle).',
    '- Immutable by default: `final` fields and `record` for DTOs and value objects.',
    '- Use `Optional` only as a return type, never as a field or parameter; return empty collections instead of `null`.',
    '- Domain-specific exceptions for business rules; never swallow exceptions.',
    '- Constructor injection, no field `@Autowired`; streams for simple transformations and standard loops when clearer.') },
  { key: 'style-csharp', name: 'Code style: C#', group: 'style', icon: 'csharp', tags: 'code style c# csharp dotnet naming async editorconfig', desc: '.NET naming, nullable types, async, and dotnet format.', content: md(
    '- `PascalCase` for types, methods, properties, and constants, `camelCase` for parameters and locals, `_camelCase` for private fields, and `I` prefix for interfaces.',
    '- `dotnet format` and `.editorconfig` as the source of truth; nullable reference types enabled with zero warnings.',
    '- Async/await end to end with `Async` suffix and `CancellationToken` on I/O operations; never `.Result` or `.Wait()`.',
    '- Use `var` when the type is obvious; `record` for immutable DTOs; file-scoped namespaces.',
    '- Constructor dependency injection; concise, readable LINQ queries.',
    '- Specific exceptions; never `catch (Exception)` without logging or rethrowing.') },
  { key: 'style-php', name: 'Code style: PHP', group: 'style', icon: 'php', tags: 'code style php psr-12 strict types phpstan naming', desc: 'PSR-12, strict_types, and full type declarations.', content: md(
    '- PSR-12 via php-cs-fixer or Pint, with `declare(strict_types=1);` in every file.',
    '- `camelCase` for methods and variables, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants; PSR-4 namespaces and autoloading.',
    '- Type declarations on parameters, returns, and properties, passing PHPStan or Psalm at the project level.',
    '- `final` classes by default and `readonly` properties when possible; constructor property promotion for DI.',
    '- Specific exceptions; never use `@` to suppress errors.') },
  { key: 'style-kotlin', name: 'Code style: Kotlin', group: 'style', icon: 'kotlin', tags: 'code style kotlin android ktlint null safety coroutines', desc: 'Kotlin conventions, val, and null safety.', content: md(
    '- Kotlin coding conventions with ktlint and detekt passing with zero warnings.',
    '- `camelCase` for functions and properties, `PascalCase` for classes, `UPPER_SNAKE_CASE` for `const val`.',
    '- `val` by default, immutable collections, and `data class` for models.',
    '- Explicit null safety: no `!!`; use `?.`, `?:`, and `requireNotNull` with a message.',
    '- Structured concurrency (`suspend`, `viewModelScope`), never `GlobalScope`.',
    '- Use extension functions and scope functions sparingly, prioritizing readability.') },
  { key: 'style-swift', name: 'Code style: Swift', group: 'style', icon: 'swift', tags: 'code style swift ios swiftui swiftlint optionals', desc: 'API Design Guidelines, let, and safe optionals.', content: md(
    '- Swift API Design Guidelines, with SwiftLint and SwiftFormat passing with zero warnings.',
    '- `lowerCamelCase` for functions and properties, `UpperCamelCase` for types and protocols; names that read fluently at the call site.',
    '- `let` by default; prefer `struct` and `enum` over `class`; mark non-inherited classes `final`.',
    '- Unwrap optionals safely with `guard let` and `if let`; no force unwrapping (`!`) outside tests.',
    '- `async/await` and `@MainActor` for UI code; propagate errors with `throws` or `Result`.') },
  { key: 'style-dart', name: 'Code style: Dart', group: 'style', icon: 'flutter', tags: 'code style dart flutter effective dart analyze widgets', desc: 'Effective Dart, const, and small widgets.', content: md(
    '- Effective Dart, with `dart format` and `flutter analyze` passing with zero warnings (project lints).',
    '- `lowerCamelCase` for variables and functions, `UpperCamelCase` for types, and `snake_case` for files and packages.',
    '- `final` and `const` by default, using `const` widgets whenever possible.',
    '- Null safety without unnecessary `!`; handle `null` at boundaries.',
    '- Small, composed widgets with logic kept out of the widget tree (in the project state manager).') },
  { key: 'style-sql', name: 'Code style: SQL', group: 'style', icon: 'database', tags: 'code style sql naming snake case queries sqlfluff', desc: 'snake_case, one clause per line, and parameterized queries.', content: md(
    '- Plural table names and `snake_case` columns; FKs named `<entity>_id`.',
    '- Indexes `idx_<table>_<columns>`, constraints prefixed with `fk_`, `uq_`, `ck_`.',
    '- UPPERCASE keywords and English identifiers; UTC `created_at`/`updated_at` timestamps and `is_`/`has_` booleans.',
    '- One clause per line, indented; explicit column lists, never `SELECT *` in application code.',
    '- Explicit `JOIN` with `ON` and short, meaningful aliases.',
    '- Always parameterize queries, never concatenate strings; sqlfluff (or project linter) with zero warnings.') },
  { key: 'style-css', name: 'Code style: CSS', group: 'style', icon: 'css', tags: 'code style css scss bem tokens stylelint responsive', desc: 'BEM, design tokens, mobile-first, and low specificity.', content: md(
    '- `kebab-case` classes with BEM (`block__element--modifier`) or the project convention; never style by id.',
    '- Colors, spacing, and typography come from design tokens in CSS custom properties (`--color-primary`), never stray literals.',
    '- Mobile-first with `min-width`; relative units (`rem`, `%`) for typography and spacing.',
    '- Low specificity: at most two selector levels and no `!important` outside utility classes.',
    '- Stylelint and Prettier with zero warnings; group properties by category (layout, box model, typography, visual).',
    '- Animations respect `prefers-reduced-motion`.') },
  { key: 'style-shell', name: 'Code style: Shell', group: 'style', icon: 'terminal', tags: 'code style shell bash script shellcheck shfmt', desc: 'set -euo pipefail, quoting, and ShellCheck.', content: md(
    '- Bash with `#!/usr/bin/env bash` and `set -euo pipefail`; ShellCheck with zero warnings and shfmt for formatting.',
    '- Always quote variables (`"$var"`), `snake_case` for locals and `UPPER_SNAKE_CASE` for exported variables.',
    '- Small functions using `local`; `$(...)` instead of backticks.',
    '- Validate inputs and paths; never run `rm -rf` with a potentially empty variable.',
    '- Idempotent scripts with `--help` and non-zero exit codes on failure.') },
  { key: 'style-yaml', name: 'Code style: YAML', group: 'style', icon: 'code', tags: 'code style yaml kubernetes github actions helm yamllint', desc: '2 spaces, quoted ambiguous values, and yamllint.', content: md(
    '- 2 spaces and no tabs; follow the target tool conventions (Kubernetes, GitHub Actions, Helm); yamllint with zero warnings.',
    '- Quote ambiguous values (`"on"`, `"yes"`, version strings like `"3.10"`).',
    '- Prefer tool-native reuse (Helm templates, reusable workflows) over YAML anchors.',
    '- Reference secrets only via secret stores or variables, never plaintext.',
    '- Comments explain why non-obvious settings exist.') },
  { key: 'style-hcl', name: 'Code style: Terraform (HCL)', group: 'style', icon: 'terraform', tags: 'code style terraform hcl iac tflint modules', desc: 'terraform fmt, snake_case, and typed variables.', content: md(
    '- `terraform fmt` and `tflint` with zero warnings; run `terraform validate` before delivery.',
    '- `snake_case` resources, variables, and outputs without repeating the resource type (`aws_s3_bucket.logs`, not `logs_bucket`).',
    '- `main.tf`, `variables.tf`, `outputs.tf`, and `versions.tf` layout with pinned provider versions.',
    '- Every variable declares `type` and `description`; mark sensitive values with `sensitive = true`.',
    '- Small, reusable modules with no hardcoded environment values.') }
);
// Coding-style subsets each family suggests first (and gives its catalog agents by default, refined by specialty in codeStyleKeys).
const CONV_STYLE_SUGGEST = {
  backend: ['style-ts'], node: ['style-ts'], java: ['style-java'], dotnet: ['style-csharp'], python: ['style-python'], go: ['style-go'], php: ['style-php'],
  supabase: ['style-ts', 'style-sql'], firebase: ['style-ts'],
  frontend: ['style-ts', 'style-css'], vanilla: ['style-js', 'style-css'], react: ['style-ts', 'style-css'], angular: ['style-ts', 'style-css'], vue: ['style-ts', 'style-css'], next: ['style-ts', 'style-css'],
  dba: ['style-sql'], devops: ['style-shell', 'style-yaml', 'style-hcl'], qa: ['style-ts'], mobile: ['style-dart', 'style-kotlin', 'style-swift', 'style-ts'], data: ['style-sql', 'style-python']
};
for (const [family, keys] of Object.entries(CONV_STYLE_SUGGEST)) { const fam = CONVENTION_FAMILIES[family]; if (fam) fam.suggest = [...keys, ...(fam.suggest || []).filter(k => !keys.includes(k))]; }

// Portuguese (pt-BR) catalog texts formatted with the same multi-line md(...) layout as the English base above.
const { families: CONVENTION_FAMILIES_PT, groups: CONVENTION_GROUPS_PT, subsets: CONVENTION_SUBSETS_PT } = (() => {
  const CONV_COMMON = {
    jsFormat: md(
      '## Formatação',
      '- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.',
      '- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.',
      '- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.',
      '- Nada de código comentado ou `console.log` esquecido; use o logger do projeto.'),
    delivery: md(
      '## Entregas',
      '- Mudanças pequenas e revisáveis; um assunto por commit.',
      '- Relate arquivos alterados, como validou e riscos conhecidos.',
      '- Não invente resultados de execução: se não rodou, diga que não rodou.'),
    tests: md(
      '## Testes',
      '- Todo comportamento novo ou corrigido vem com teste.',
      '- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.',
      '- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem.')
  };

  const CONV_ADR_COMMON = md(
    '## Regras gerais de ADR',
    '- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.',
    '- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.',
    '- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.',
    '- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.',
    '- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).',
    '- Uma decisão por ADR; título curto no formato de decisão ("Usar PostgreSQL como banco principal"), não de problema.',
    '- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.',
    '- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.',
    '- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.',
    '- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta.');

  const CONVENTION_FAMILIES = {
    commander: {
      label: 'Comandante', suggest: ['commits', 'review-checklist', 'ptbr'], templates: [
        { key: 'cmd-classic', name: 'Delegação por especialidade', summary: 'Plano claro, uma feature por especialista, dependências respeitadas.', content: md(
          '# Convenções do Comandante — Delegação por especialidade',
          '## Planejamento',
          '- Leia briefing e features antes de delegar; liste premissas e dúvidas explícitas.',
          '- Quebre cada feature em entregas verificáveis com critérios de aceitação objetivos.',
          '- Respeite dependências: nenhuma feature começa antes das que ela depende estarem aprovadas.',
          '## Delegação',
          '- Atribua cada etapa ao operador cuja subespecialidade corresponde à tecnologia da feature.',
          '- Mensagem de handoff no formato: **Objetivo · Contexto · Entregáveis · Critérios · Riscos**.',
          '- Nunca delegue sem os documentos de reconhecimento (ADR e PRD) quando existirem.',
          '## Controle',
          '- Registre bloqueios assim que surgirem, com o responsável e o próximo passo.',
          '- Nenhuma feature é marcada como concluída sem aprovação humana.') },
        { key: 'cmd-parallel', name: 'Execução paralela', summary: 'Maximiza frentes simultâneas com sincronização frequente.', hint: /bee|queen|abelha|rainha|hive|parallel/i, content: md(
          '# Convenções do Comandante — Execução paralela (colmeia)',
          '## Planejamento',
          '- Identifique o que pode rodar em paralelo sem conflito de arquivos ou contratos.',
          '- Congele contratos (API, schemas, eventos) antes de abrir frentes paralelas.',
          '## Delegação',
          '- No máximo uma frente por operador; cada frente com escopo e diretórios bem delimitados.',
          '- Defina pontos de sincronização (merge) e quem integra.',
          '- Handoff: **Frente · Contrato congelado · Entregáveis · Ponto de sincronização**.',
          '## Controle',
          '- Consolide o status de todas as frentes a cada etapa concluída.',
          '- Conflito de contrato para tudo: reabra o ADR antes de continuar.') },
        { key: 'cmd-incremental', name: 'Entregas incrementais', summary: 'Fatias verticais pequenas, validação cedo e ajuste de rota.', hint: /pathfinder|prophet|profeta|nomad|increment/i, content: md(
          '# Convenções do Comandante — Entregas incrementais',
          '## Planejamento',
          '- Priorize a menor fatia vertical que entregue valor ponta a ponta.',
          '- Cada incremento termina utilizável e testado; nada de "90% pronto".',
          '## Delegação',
          '- Ordem padrão: PRD → ADR → backend → frontend → QA, uma fatia por vez.',
          '- Corte escopo agressivamente; registre o que ficou para o próximo incremento.',
          '## Controle',
          '- Após cada incremento, revise premissas e ajuste o plano antes de seguir.',
          '- Métrica de avanço = features aprovadas, não etapas executadas.') }
      ]
    },
    adr: {
      label: 'Reconhecedor ADR (arquitetura)', suggest: ['c4-diagrams', 'hexagonal', 'clean-arch', 'api-rest', 'observability'], templates: [
        { key: 'adr-nygard', name: 'Nygard (clássico)', summary: 'O formato original: Status, Contexto, Decisão e Consequências em até duas páginas.', content: md(
          '# Diretrizes de ADR — Nygard (clássico)',
          'Formato padrão para registrar decisões de arquitetura de forma curta e direta.',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título da decisão',
          '',
          'Data: AAAA-MM-DD',
          '',
          '## Status',
          'Proposto | Aceito | Rejeitado | Depreciado | Substituído por [ADR-NNN](ADR-NNN-titulo.md)',
          '',
          '## Contexto',
          'Forças em jogo: requisitos, restrições técnicas, de negócio e do time.',
          '',
          '## Decisão',
          'Usaremos <opção> para <objetivo>.',
          '',
          '## Consequências',
          '- Positivas: …',
          '- Negativas: …',
          '- A acompanhar: …',
          '```',
          '## Como escrever',
          '- No máximo duas páginas; se precisar de mais, a decisão provavelmente deve ser dividida.',
          '- **Contexto** descreve as forças de forma neutra, sem antecipar a decisão.',
          '- **Decisão** em voz ativa e primeira pessoa do plural ("Usaremos…", "Não adotaremos…").',
          '- **Consequências** listam ganhos **e** custos, incluindo impacto em operação, time e custo.',
          CONV_ADR_COMMON) },
        { key: 'adr-madr', name: 'MADR 4 (completo)', summary: 'Fatores de decisão, opções consideradas, prós e contras e confirmação.', content: md(
          '# Diretrizes de ADR — MADR 4 (completo)',
          'Use para decisões com mais de uma alternativa viável ou que afetam vários times.',
          '## Modelo',
          '```markdown',
          '---',
          'status: proposto   # proposto | aceito | rejeitado | depreciado | substituído por ADR-NNN',
          'date: AAAA-MM-DD',
          'decision-makers: [responsáveis pela decisão]',
          'consulted: [especialistas consultados]',
          'informed: [quem precisa ser avisado]',
          '---',
          '',
          '# Título curto no formato de decisão',
          '',
          '## Contexto e problema',
          'Duas ou três frases descrevendo o problema; pode terminar em uma pergunta.',
          '',
          '## Fatores de decisão',
          '* Fator 1 (ex.: latência p95 < 200 ms)',
          '* Fator 2 (ex.: custo mensal < US$ 500)',
          '',
          '## Opções consideradas',
          '* Opção A',
          '* Opção B',
          '* Opção C',
          '',
          '## Resultado da decisão',
          'Opção escolhida: "Opção A", porque <justificativa ligada aos fatores>.',
          '',
          '### Consequências',
          '* Bom, porque …',
          '* Ruim, porque …',
          '',
          '### Confirmação',
          'Como a conformidade será verificada (revisão, teste de arquitetura, métrica).',
          '',
          '## Prós e contras das opções',
          '',
          '### Opção A',
          '* Bom, porque …',
          '* Neutro, porque …',
          '* Ruim, porque …',
          '',
          '### Opção B',
          '* …',
          '',
          '## Mais informações',
          'Links, pendências e quando esta decisão deve ser revisitada.',
          '```',
          '## Como escrever',
          '- Pelo menos duas opções reais, incluindo "manter como está" quando fizer sentido.',
          '- Fatores de decisão mensuráveis e usados na comparação de todas as opções.',
          '- **Confirmação** é obrigatória: diga como alguém vai verificar que a decisão está sendo seguida.',
          '- Prós e contras com o mesmo nível de detalhe para cada opção; não esconda os contras da escolhida.',
          CONV_ADR_COMMON) },
        { key: 'adr-madr-min', name: 'MADR mínimo', summary: 'Só o essencial: problema, opções consideradas e resultado.', content: md(
          '# Diretrizes de ADR — MADR mínimo',
          'Use para decisões pequenas e médias, de impacto local e fácil reversão.',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título curto no formato de decisão',
          '',
          'Status: Proposto · Data: AAAA-MM-DD',
          '',
          '## Contexto e problema',
          'O que precisa ser decidido e por quê agora.',
          '',
          '## Opções consideradas',
          '* Opção A',
          '* Opção B',
          '',
          '## Resultado da decisão',
          'Opção escolhida: "Opção A", porque <justificativa em uma ou duas frases>.',
          '```',
          '## Como escrever',
          '- Cabe em meia página; se a discussão crescer, migre para o MADR completo.',
          '- Liste as opções mesmo que a escolha pareça óbvia: o registro do que foi descartado é o valor do ADR.',
          '- Decisões que afetam mais de um time ou contratos públicos usam o MADR completo.',
          CONV_ADR_COMMON) },
        { key: 'adr-ystatement', name: 'Y-Statement', summary: 'A decisão inteira em uma frase estruturada: contexto, preocupação, escolha e custo.', content: md(
          '# Diretrizes de ADR — Y-Statement',
          'Formato de uma frase (Olaf Zimmermann), ideal para registros de decisão enxutos e revisões rápidas.',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título da decisão',
          '',
          'Status: Aceito · Data: AAAA-MM-DD',
          '',
          'No contexto de <caso de uso ou componente>,',
          'diante de <preocupação ou requisito não funcional>,',
          'decidimos por <opção escolhida>',
          'e descartamos <alternativas>,',
          'para alcançar <qualidades e benefícios>,',
          'aceitando <desvantagens e custos>,',
          'porque <justificativa adicional (opcional)>.',
          '```',
          '## Como escrever',
          '- Todas as cláusulas são obrigatórias, exceto o "porque"; cada uma com fatos concretos, não adjetivos.',
          '- "Descartamos" nomeia as alternativas reais avaliadas.',
          '- "Aceitando" deixa explícito o custo da escolha; sem custo declarado, a decisão está incompleta.',
          '- Se a frase passar de sete linhas, use MADR.',
          CONV_ADR_COMMON) },
        { key: 'adr-tyree', name: 'Tyree & Akerman', summary: 'Formato detalhado: premissas, restrições, posições, argumento e rastreabilidade.', content: md(
          '# Diretrizes de ADR — Tyree & Akerman',
          'Formato completo para decisões estruturais com muitas premissas e restrições (sistemas regulados, integrações críticas).',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título da decisão',
          '',
          '## Questão',
          'A questão de arquitetura que está sendo resolvida.',
          '',
          '## Decisão',
          'A posição escolhida, em uma frase.',
          '',
          '## Status',
          'Proposto | Aceito | Rejeitado | Depreciado | Substituído por ADR-NNN',
          '',
          '## Grupo',
          'Categoria para indexação: integração, dados, segurança, apresentação, infraestrutura…',
          '',
          '## Premissas',
          '- …',
          '',
          '## Restrições',
          '- …',
          '',
          '## Posições',
          '- Posição A: …',
          '- Posição B: …',
          '',
          '## Argumento',
          'Por que a posição escolhida vence as outras diante das premissas e restrições.',
          '',
          '## Implicações',
          '- …',
          '',
          '## Decisões relacionadas',
          '## Requisitos relacionados',
          '## Artefatos relacionados',
          '## Princípios relacionados',
          '## Notas',
          '```',
          '## Como escrever',
          '- Premissas e restrições explícitas e verificáveis; o argumento deve citá-las.',
          '- **Posições** descreve cada alternativa com o mesmo nível de detalhe.',
          '- As seções "relacionados" apontam para ADRs, requisitos do PRD, diagramas e princípios por link.',
          '- Use o campo **Grupo** de forma consistente para permitir filtrar o índice.',
          CONV_ADR_COMMON) },
        { key: 'adr-merson', name: 'Merson (com justificativa)', summary: 'Nygard com uma seção de justificativa e trade-offs explícitos.', content: md(
          '# Diretrizes de ADR — Merson (com justificativa)',
          'Variação do Nygard (Paulo Merson) que separa o porquê da decisão em uma seção própria.',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título da decisão',
          '',
          'Data: AAAA-MM-DD',
          '',
          '## Status',
          'Proposto | Aceito | Rejeitado | Depreciado | Substituído por ADR-NNN',
          '',
          '## Contexto',
          'Forças, requisitos e restrições.',
          '',
          '## Decisão',
          'Usaremos <opção>.',
          '',
          '## Justificativa',
          '- Por que esta opção e não as alternativas <A> e <B>.',
          '- Trade-offs aceitos.',
          '- Evidências: POCs, benchmarks, referências.',
          '',
          '## Consequências',
          '- Positivas: …',
          '- Negativas: …',
          '```',
          '## Como escrever',
          '- **Justificativa** cita evidências concretas (números de benchmark, resultado de POC, links).',
          '- Todo trade-off aceito aparece na justificativa e é refletido nas consequências negativas.',
          '- Mencione as alternativas descartadas pelo nome, com o motivo do descarte.',
          CONV_ADR_COMMON) },
        { key: 'adr-business', name: 'Caso de negócio', summary: 'Critérios com peso, candidatos, matriz de decisão, custos e recomendação.', content: md(
          '# Diretrizes de ADR — Caso de negócio',
          'Use quando a decisão envolve compra, contratação de serviço ou custo relevante (ex.: escolha de fornecedor, plataforma de nuvem).',
          '## Modelo',
          '```markdown',
          '# ADR-NNN: Título da decisão',
          '',
          'Status: Proposto · Data: AAAA-MM-DD · Responsável: <nome>',
          '',
          '## Contexto e objetivo de negócio',
          'Problema, objetivo e prazo.',
          '',
          '## Critérios de avaliação',
          '- Custo total em 12 meses (peso 3)',
          '- Aderência técnica (peso 3)',
          '- Esforço de adoção (peso 2)',
          '- Risco de lock-in (peso 1)',
          '',
          '## Candidatos',
          '- Opção A: …',
          '- Opção B: …',
          '',
          '## Pesquisa e evidências',
          'POCs, conversas com fornecedores, referências de mercado.',
          '',
          '## Matriz de decisão',
          '- Opção A: custo 4 × 3 + aderência 5 × 3 + esforço 3 × 2 + lock-in 2 × 1 = 35',
          '- Opção B: …',
          '',
          '## Custos e esforço',
          'Custo inicial, recorrente e horas de implementação.',
          '',
          '## Riscos e mitigação',
          '- …',
          '',
          '## Recomendação',
          'Opção recomendada e condições.',
          '',
          '## Decisão e aprovação',
          'Quem aprovou e quando.',
          '```',
          '## Como escrever',
          '- Critérios e pesos definidos **antes** de pontuar os candidatos.',
          '- Notas de 1 a 5 com justificativa curta; a matriz mostra a conta, não só o total.',
          '- Custos em valores e moedas explícitos, com fonte e data da cotação.',
          CONV_ADR_COMMON) }
      ]
    },
    prd: {
      label: 'Reconhecedor PRD (produto)', suggest: ['ptbr', 'a11y'], templates: [
        { key: 'prd-full', name: 'PRD completo', summary: 'Problema, objetivos, escopo, requisitos e métricas.', content: md(
          '# Convenções de PRD — documento completo',
          '- Arquivo `docs/features/<NNN-feature>/spec.md`, com os critérios em `acceptance-criteria.md` e a quebra do trabalho em `tasks.md` da mesma pasta.',
          '- Seções: **Problema · Objetivos · Fora de escopo · Personas · Requisitos funcionais · Requisitos não funcionais · Métricas de sucesso · Riscos · Perguntas abertas**.',
          '- Requisitos numerados `RF-01`, `RNF-01`; cada um testável e sem ambiguidade.',
          '- Critérios de aceitação por requisito, em lista verificável.',
          '- Métricas com linha de base e meta (ex.: conversão de 2% → 3%).') },
        { key: 'prd-stories', name: 'Histórias + Gherkin', summary: 'Histórias de usuário com critérios em Given/When/Then.', content: md(
          '# Convenções de PRD — histórias de usuário e Gherkin',
          '- História: **Como** <persona>, **quero** <ação>, **para** <benefício>.',
          '- Critérios em Gherkin (em português): `Dado` / `Quando` / `Então` / `E`.',
          '- Um cenário por comportamento; cenários de erro e borda obrigatórios.',
          '- Histórias pequenas (INVEST); se passar de 3 dias, quebre.',
          '- IDs `US-<área>-NN` para rastrear até features e testes.') },
        { key: 'prd-lean', name: 'PRD enxuto', summary: 'One-pager: problema, aposta, escopo mínimo e critérios.', content: md(
          '# Convenções de PRD — enxuto (one-pager)',
          '- Máximo de uma página: **Problema · Aposta · Escopo mínimo · Não faremos · Critérios de pronto**.',
          '- Escreva para quem vai implementar amanhã: exemplos concretos, sem jargão.',
          '- Critérios de pronto em checklist; cada item verificável por QA.',
          '- Dúvidas vão para "Perguntas abertas" com dono e prazo.') }
      ]
    },
    pm: {
      label: 'Gestão de projeto', suggest: ['commits', 'ptbr'], templates: [
        { key: 'pm-scrum', name: 'Scrum', summary: 'Sprints, backlog priorizado e cerimônias.', content: md(
          '# Convenções de gestão — Scrum',
          '- Sprints de 2 semanas com meta de sprint escrita em uma frase.',
          '- Itens do backlog com critérios de aceitação e estimativa relativa (pontos).',
          '- Definição de pronto: código revisado, testado, documentado e aprovado pelo PO.',
          '- Riscos e impedimentos registrados com dono e data.') },
        { key: 'pm-kanban', name: 'Kanban', summary: 'Fluxo contínuo, WIP limitado e métricas de fluxo.', content: md(
          '# Convenções de gestão — Kanban',
          '- Colunas: A fazer · Pronto para iniciar · Em execução · Revisão · Concluído.',
          '- Limite de WIP por coluna; puxe trabalho, não empurre.',
          '- Acompanhe lead time e throughput; itens bloqueados sinalizados com motivo.') },
        { key: 'pm-shapeup', name: 'Shape Up', summary: 'Ciclos de 6 semanas, apostas e escopo fixo.', content: md(
          '# Convenções de gestão — Shape Up',
          '- Pitches com problema, apetite (tempo), solução esboçada e rabbit holes.',
          '- Ciclos de 6 semanas + 2 de cooldown; escopo varia, prazo não.',
          '- Hill chart para mostrar incertezas resolvidas vs. execução.') }
      ]
    },
    backend: {
      label: 'Backend (geral)', suggest: ['api-rest', 'errors', 'logs', 'unit-tests', 'migrations'], templates: [
        { key: 'be-layers', name: 'API REST em camadas', summary: 'Controller → Service → Repository, DTOs e validação.', content: md(
          '# Convenções Backend — API REST em camadas',
          '## Estrutura',
          '- Camadas: `controllers/` → `services/` → `repositories/`; controller não acessa banco.',
          '- Arquivos em `kebab-case`; classes em `PascalCase` com sufixo do papel: `OrderController`, `OrderService`, `OrderRepository`, `CreateOrderDto`.',
          '## Nomenclatura',
          '- Variáveis e funções em `camelCase`; constantes em `UPPER_SNAKE_CASE`.',
          '- Funções começam com verbo: `get`, `list`, `create`, `update`, `delete`, `validate`; booleanos com `is/has/can`.',
          '## API',
          '- Rotas no plural e versionadas: `/api/v1/orders/:id`; JSON em `camelCase`.',
          '- Valide toda entrada na borda; erros no formato `{ error: { code, message, details } }`.',
          CONV_COMMON.tests) },
        { key: 'be-clean', name: 'Clean Architecture', summary: 'Casos de uso, entidades e dependências para dentro.', content: md(
          '# Convenções Backend — Clean Architecture',
          '- Pastas: `domain/`, `application/use-cases/`, `infrastructure/`, `interfaces/http/`.',
          '- Um caso de uso por arquivo: `CreateOrderUseCase` com método único `execute(input)`.',
          '- Entidades sem dependência de framework; regras de negócio só no domínio.',
          '- Injeção de dependência pelo construtor; nada de `new` de infraestrutura dentro do domínio.',
          '- Nomes: `<Entidade>Repository` (interface), `<Tecnologia><Entidade>Repository` (implementação).',
          CONV_COMMON.tests) },
        { key: 'be-micro', name: 'Microsserviços', summary: 'Serviços pequenos, contratos versionados e resiliência.', content: md(
          '# Convenções Backend — Microsserviços',
          '- Um serviço por contexto delimitado; nome `<contexto>-service`.',
          '- Comunicação síncrona só com timeout e retry com backoff; assíncrona via eventos `<Entidade><Verbo no passado>` (ex.: `OrderCreated`).',
          '- Contratos (OpenAPI/AsyncAPI) versionados; mudança incompatível = nova versão.',
          '- Idempotência em consumidores; correlation id propagado em logs e headers.',
          '- Health checks `/health/live` e `/health/ready` obrigatórios.') }
      ]
    },
    node: {
      label: 'Backend Node.js', suggest: ['unit-tests', 'errors', 'logs', 'api-rest', 'jsdoc'], templates: [
        { key: 'node-js', name: 'JavaScript (ESM)', summary: 'ES modules, JSDoc para tipos e funções puras.', content: md(
          '# Convenções Node.js — JavaScript (ESM)',
          '## Módulos',
          '- `"type": "module"`; `import`/`export` nomeados; extensão `.js` explícita nos imports relativos.',
          '- Arquivos em `kebab-case.js`; um módulo por responsabilidade.',
          '## Nomenclatura',
          '- `camelCase` para variáveis e funções; `PascalCase` para classes; `UPPER_SNAKE_CASE` para constantes de módulo.',
          '- Prefixos: `get/find/list` (leitura), `create/update/remove` (escrita), `is/has/should` (booleanos), `handle/on` (eventos).',
          '- Funções assíncronas não levam sufixo; retornam sempre `Promise` e usam `async/await` (nada de callbacks).',
          '## Tipos',
          '- Tipos documentados com JSDoc (`@param`, `@returns`, `@typedef`) em toda função exportada.',
          '## Padrões',
          '- Prefira funções puras e composição a classes; classes só para estado ou injeção.',
          '- Configuração via variáveis de ambiente validadas na inicialização.',
          CONV_COMMON.jsFormat,
          CONV_COMMON.tests) },
        { key: 'node-ts', name: 'TypeScript estrito', summary: 'strict mode, tipos explícitos nas bordas e zero any.', hint: /typescript|\bts\b/i, content: md(
          '# Convenções Node.js — TypeScript estrito',
          '## Compilador',
          '- `tsconfig` com `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`.',
          '- Proibido `any`; use `unknown` + narrowing. `as` só com comentário justificando.',
          '## Nomenclatura',
          '- Tipos e interfaces em `PascalCase` sem prefixo `I` (`User`, não `IUser`); tipos de entrada/saída com sufixo `Input`, `Output`, `Dto`.',
          '- Enums evitados; use union de literais (`type Status = \'active\' | \'blocked\'`).',
          '- `camelCase` para funções/variáveis; `UPPER_SNAKE_CASE` para constantes; arquivos `kebab-case.ts`.',
          '- Prefixos de função: `get/list/find/create/update/remove`, `is/has/can`, `to/from` para conversões, `assert` para validações que lançam.',
          '## Padrões',
          '- Tipos explícitos em toda função exportada; inferência liberada no corpo.',
          '- Validação de entrada com schema (Zod) e tipo derivado do schema (`z.infer`).',
          '- Erros de domínio como classes que estendem `AppError` com `code` estável.',
          CONV_COMMON.jsFormat,
          CONV_COMMON.tests) },
        { key: 'node-nest', name: 'TypeScript + NestJS', summary: 'Módulos Nest, DTOs com class-validator e DI.', hint: /nest/i, content: md(
          '# Convenções Node.js — TypeScript + NestJS',
          '## Estrutura',
          '- Um módulo por domínio: `orders/orders.module.ts`, `orders.controller.ts`, `orders.service.ts`, `dto/create-order.dto.ts`, `entities/order.entity.ts`.',
          '- Controllers finos: só roteamento, validação (pipes) e mapeamento de resposta.',
          '## Nomenclatura',
          '- Classes com sufixo do papel: `OrdersController`, `OrdersService`, `CreateOrderDto`, `OrderEntity`, `JwtAuthGuard`.',
          '- Métodos de service no padrão `findAll`, `findOne`, `create`, `update`, `remove`.',
          '## Padrões',
          '- DTOs com `class-validator`/`class-transformer`; `ValidationPipe` global com `whitelist: true`.',
          '- Dependências só por injeção no construtor (`private readonly`).',
          '- Exceções HTTP do Nest (`NotFoundException`...) apenas na camada de controller/service.',
          CONV_COMMON.jsFormat,
          CONV_COMMON.tests) }
      ]
    },
    java: {
      label: 'Backend Java', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
        { key: 'java-spring', name: 'Spring Boot em camadas', summary: 'Controller/Service/Repository, records e Bean Validation.', content: md(
          '# Convenções Java — Spring Boot em camadas',
          '- Pacotes por feature: `com.empresa.app.order` com `OrderController`, `OrderService`, `OrderRepository`, `dto/`.',
          '- Classes `PascalCase`; métodos e variáveis `camelCase`; constantes `static final UPPER_SNAKE_CASE`.',
          '- DTOs como `record` imutáveis (`CreateOrderRequest`, `OrderResponse`); nunca exponha entidades JPA.',
          '- Injeção por construtor (sem `@Autowired` em campo); classes `final` quando possível.',
          '- Validação com Bean Validation (`@Valid`, `@NotBlank`); erros tratados em `@RestControllerAdvice`.',
          '- Indentação de 4 espaços; chaves no estilo K&R; linhas até 120 colunas.',
          '- Testes com JUnit 5 + AssertJ; nomes `shouldXWhenY`.') },
        { key: 'java-hex', name: 'Hexagonal / DDD', summary: 'Domínio rico, portas e adaptadores Spring.', content: md(
          '# Convenções Java — Hexagonal / DDD',
          '- Módulos: `domain` (sem Spring), `application` (casos de uso), `infrastructure` (adaptadores).',
          '- Agregados com invariantes no construtor/fábrica; value objects como `record` com validação.',
          '- Portas: `LoadOrderPort`, `SaveOrderPort`; adaptadores: `OrderJpaAdapter`, `OrderRestController`.',
          '- Eventos de domínio no passado: `OrderPlaced`, publicados após o commit.',
          '- Testes de domínio sem Spring; testes de adaptador com Testcontainers.') },
        { key: 'java-modern', name: 'Java 21 moderno', summary: 'records, sealed, pattern matching e virtual threads.', content: md(
          '# Convenções Java — Java 21 moderno',
          '- Prefira `record`, `sealed interface` e `switch` com pattern matching a hierarquias abertas.',
          '- `var` apenas quando o tipo é óbvio no lado direito.',
          '- `Optional` só como retorno; nunca em campos ou parâmetros.',
          '- Streams para transformações simples; laço explícito quando ficar mais legível.',
          '- Concorrência com virtual threads e `StructuredTaskScope` quando disponível.') }
      ]
    },
    dotnet: {
      label: 'Backend C# / .NET', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
        { key: 'net-minimal', name: 'ASP.NET Core Minimal API', summary: 'Endpoints enxutos, records e validação.', content: md(
          '# Convenções .NET — Minimal API',
          '- Endpoints agrupados por feature em extensões `MapOrdersEndpoints(this IEndpointRouteBuilder app)`.',
          '- `PascalCase` para tipos, métodos e propriedades; `camelCase` para parâmetros e locais; campos privados `_camelCase`.',
          '- Métodos assíncronos com sufixo `Async` e `CancellationToken` como último parâmetro.',
          '- DTOs como `record` (`CreateOrderRequest`, `OrderResponse`); validação com FluentValidation.',
          '- Nullable reference types habilitado; sem `!` sem justificativa.',
          '- Indentação de 4 espaços; chaves em linha própria (Allman); `file-scoped namespaces`.',
          '- Testes com xUnit + FluentAssertions: `Method_Scenario_ExpectedResult`.') },
        { key: 'net-clean', name: 'Clean Architecture .NET', summary: 'Domain/Application/Infrastructure/Api em projetos separados.', content: md(
          '# Convenções .NET — Clean Architecture',
          '- Projetos: `App.Domain`, `App.Application`, `App.Infrastructure`, `App.Api`; referências só para dentro.',
          '- Interfaces com prefixo `I` (`IOrderRepository`), implementações sem prefixo.',
          '- Casos de uso como handlers: `CreateOrderHandler` com `HandleAsync`.',
          '- EF Core apenas na Infrastructure; configurações via `IEntityTypeConfiguration<T>`.',
          '- Options pattern para configuração (`IOptions<PaymentOptions>`).') },
        { key: 'net-cqrs', name: 'CQRS + MediatR', summary: 'Commands/Queries separados, pipeline behaviors.', content: md(
          '# Convenções .NET — CQRS + MediatR',
          '- Commands `CreateOrderCommand` e queries `GetOrderByIdQuery` como `record`; um handler por arquivo.',
          '- Queries nunca alteram estado; commands retornam no máximo o id criado.',
          '- Validação e logging em `IPipelineBehavior`.',
          '- Pastas por feature: `Features/Orders/Create/`.') }
      ]
    },
    python: {
      label: 'Backend Python', suggest: ['unit-tests', 'errors', 'logs', 'api-rest'], templates: [
        { key: 'py-fastapi', name: 'FastAPI + typing', summary: 'Pydantic, type hints e routers por domínio.', content: md(
          '# Convenções Python — FastAPI',
          '- PEP 8: `snake_case` para funções, variáveis e módulos; `PascalCase` para classes; `UPPER_SNAKE_CASE` para constantes.',
          '- Type hints em todas as assinaturas; `mypy --strict` sem erros.',
          '- Routers por domínio em `app/routers/orders.py`; schemas Pydantic `OrderCreate`, `OrderRead`.',
          '- Dependências via `Depends`; nada de estado global mutável.',
          '- Formatação com Ruff/Black (88 colunas), imports ordenados (isort/Ruff).',
          '- Funções privadas com prefixo `_`; booleanos `is_`/`has_`.',
          '- Testes com pytest e `httpx.AsyncClient`; fixtures em `conftest.py`.') },
        { key: 'py-django', name: 'Django', summary: 'Apps pequenas, models gordos e views finas.', hint: /django/i, content: md(
          '# Convenções Python — Django',
          '- Um app por contexto; models no singular (`Order`), apps no plural (`orders`).',
          '- Regras de negócio em models/services, views finas; querysets customizados para filtros reutilizáveis.',
          '- Migrations revisadas e nomeadas (`0003_add_status_to_order`).',
          '- Settings por ambiente e segredos só via variáveis de ambiente.',
          '- Testes com pytest-django e factories (factory_boy).') },
        { key: 'py-modern', name: 'Python moderno (libs e scripts)', summary: 'dataclasses, pathlib, typing e CLI limpa.', content: md(
          '# Convenções Python — moderno',
          '- `dataclasses`/`attrs` para estruturas; `pathlib` para caminhos; f-strings.',
          '- Um ponto de entrada `main()` protegido por `if __name__ == "__main__":`.',
          '- Exceções específicas; nunca `except:` vazio.',
          '- Logging com `logging.getLogger(__name__)`, sem `print` em código de biblioteca.') }
      ]
    },
    go: {
      label: 'Backend Go', suggest: ['unit-tests', 'errors', 'logs', 'observability'], templates: [
        { key: 'go-idiomatic', name: 'Go idiomático', summary: 'Effective Go, erros explícitos e pacotes pequenos.', content: md(
          '# Convenções Go — idiomático',
          '- `gofmt`/`goimports` sempre; `golangci-lint` sem avisos.',
          '- Nomes curtos e claros; exportados em `PascalCase`, internos em `camelCase`; siglas em caixa uniforme (`userID`, `HTTPServer`).',
          '- Pacotes com nome curto no singular, sem `util`/`common`.',
          '- Erros retornados e embrulhados com contexto: `fmt.Errorf("load order %s: %w", id, err)`.',
          '- `context.Context` como primeiro parâmetro em operações de I/O.',
          '- Interfaces pequenas definidas no consumidor; aceite interfaces, retorne structs.',
          '- Testes table-driven em `_test.go`.') },
        { key: 'go-hex', name: 'Go hexagonal', summary: 'internal/, domínio isolado e adaptadores.', content: md(
          '# Convenções Go — hexagonal',
          '- Layout: `cmd/<app>/main.go`, `internal/domain`, `internal/app`, `internal/adapters/{http,postgres}`.',
          '- Domínio sem dependências externas; portas como interfaces em `internal/app`.',
          '- Construtores `NewOrderService(repo OrderRepository) *OrderService`.') },
        { key: 'go-micro', name: 'Go microsserviços (gRPC)', summary: 'protobuf, gRPC e observabilidade.', content: md(
          '# Convenções Go — microsserviços',
          '- Contratos em protobuf versionados (`order.v1`); `buf lint` obrigatório.',
          '- Timeouts em todo cliente; retries só em operações idempotentes.',
          '- Métricas, traces (OpenTelemetry) e logs estruturados com `slog`.') }
      ]
    },
    php: {
      label: 'Backend PHP', suggest: ['unit-tests', 'errors', 'api-rest', 'migrations'], templates: [
        { key: 'php-laravel', name: 'Laravel', summary: 'Convenções Laravel, Form Requests e Eloquent.', content: md(
          '# Convenções PHP — Laravel',
          '- PSR-12; classes `PascalCase`, métodos e variáveis `camelCase`, tabelas `snake_case` no plural.',
          '- Controllers resource finos; validação em `FormRequest` (`StoreOrderRequest`).',
          '- Regras de negócio em services/actions (`CreateOrderAction`), não em controllers.',
          '- Respostas com API Resources (`OrderResource`).',
          '- Testes com Pest/PHPUnit e factories.') },
        { key: 'php-symfony', name: 'Symfony', summary: 'Bundles, services autowired e Doctrine.', content: md(
          '# Convenções PHP — Symfony',
          '- Services autowired com injeção por construtor e propriedades `readonly`.',
          '- Entidades Doctrine com atributos; repositórios `OrderRepository`.',
          '- DTOs + Validator para entrada; serializer para saída.') },
        { key: 'php-psr', name: 'PHP moderno (PSR)', summary: 'PHP 8.3, tipos estritos e PSR.', content: md(
          '# Convenções PHP — moderno',
          '- `declare(strict_types=1);` em todo arquivo; tipos em parâmetros, retornos e propriedades.',
          '- PSR-4 autoload, PSR-12 estilo; enums nativos e `readonly` classes.',
          '- PHPStan nível máximo sem erros.') }
      ]
    },
    supabase: {
      label: 'Supabase (Postgres + BaaS)', suggest: ['migrations', 'sql-naming', 'secrets', 'lgpd', 'integration-tests'], templates: [
        { key: 'sb-essential', name: 'Supabase essencial', summary: 'Postgres como fonte da verdade, RLS em toda tabela e tipos gerados.', content: md(
          '# Convenções Supabase — essencial',
          'Supabase é Postgres com Auth, Storage, Realtime e Edge Functions em volta: o banco é a fonte da verdade e a segurança mora nele.',
          '## Estrutura do projeto',
          '- `supabase/config.toml`, `supabase/migrations/` (SQL versionado), `supabase/seed.sql` (dados de desenvolvimento) e `supabase/functions/` (Edge Functions) sempre no repositório.',
          '- Desenvolvimento local com `supabase start`; nada é testado direto no projeto de produção.',
          '- Um projeto por ambiente (dev, staging, prod) ou branching do Supabase; URL e chaves por variável de ambiente.',
          '## Modelagem',
          '- Tabelas em `snake_case` no plural (`orders`, `order_items`); colunas em `snake_case`; FKs `<entidade>_id`.',
          '- Chave primária `id uuid primary key default gen_random_uuid()` (ou `bigint generated always as identity` em tabelas internas).',
          '- `created_at timestamptz not null default now()` e `updated_at` mantido por trigger.',
          '- Toda FK com índice e `on delete` explícito (`cascade` só quando o filho não faz sentido sem o pai).',
          '- Dados do usuário em `public.profiles` ligada a `auth.users(id)`; nunca exponha o schema `auth`.',
          '## Segurança',
          '- **RLS habilitado em toda tabela** dos schemas expostos (`public`), inclusive nas criadas por migração: `alter table public.orders enable row level security;`.',
          '- A chave `anon`/publishable pode ir para o cliente **porque** o RLS protege os dados; a `service_role`/secret só em servidor, Edge Function ou CI.',
          '- Autorização nunca depende do cliente: filtro no front é conveniência, a regra está na policy.',
          '## Tipos e cliente',
          '- Tipos gerados com `supabase gen types typescript --local > src/types/database.ts`, regenerados a cada migração.',
          '- Cliente tipado `createClient<Database>(url, key)`; sempre trate `{ data, error }`.',
          CONV_COMMON.tests) },
        { key: 'sb-rls', name: 'Segurança e RLS', summary: 'Negar por padrão, policies por operação, claims seguras e testes com pgTAP.', hint: /\brls\b|seguran|security/i, content: md(
          '# Convenções Supabase — segurança e RLS',
          '## Princípios',
          '- Negar por padrão: tabela com RLS e sem policy não retorna nada; crie só as policies necessárias.',
          '- Uma policy por operação (`select`, `insert`, `update`, `delete`) e por papel (`to authenticated`, `to anon`), com nome descritivo: `"orders: owner can select"`.',
          '- `update` sempre com `using` **e** `with check`, para o usuário não mover a linha para outro dono.',
          '## Performance das policies',
          '- Use `(select auth.uid())` em vez de `auth.uid()` direto, para o Postgres avaliar uma vez por consulta.',
          '- Índice nas colunas usadas nas policies (`user_id`, `org_id`); prefira `org_id in (select ...)` a joins dentro da policy.',
          '## Autorização',
          '- Papéis e permissões em tabela própria (`memberships`) ou em custom claims via Auth Hook, lidos com `auth.jwt()`.',
          '- Nunca use `user_metadata`/`raw_user_meta_data` para autorização: o próprio usuário pode alterá-lo. Use `app_metadata`.',
          '## Funções e views',
          '- Funções `security definer` só em schema privado (`private`), com `set search_path = \'\'` e nomes totalmente qualificados.',
          '- Revogue `execute` de `anon` e `authenticated` nas funções internas.',
          '- Views com `with (security_invoker = true)` para respeitar o RLS de quem consulta.',
          '## Storage',
          '- Buckets privados por padrão; policies em `storage.objects` pelo `bucket_id` e pela pasta do usuário: `(storage.foldername(name))[1] = (select auth.uid())::text`.',
          '- Arquivos privados entregues por URL assinada com expiração curta.',
          '## Verificação',
          '- Testes de policy com pgTAP em `supabase/tests/` (`supabase test db`), cobrindo dono, outro usuário e anônimo.',
          '- Security Advisor e `supabase db lint` sem alertas antes de entregar.',
          CONV_COMMON.delivery) },
        { key: 'sb-db', name: 'Banco e migrações', summary: 'Migrações só pelo CLI, RPC atômicas, performance e pooler.', hint: /migra|postgres|sql/i, content: md(
          '# Convenções Supabase — banco e migrações',
          '## Migrações',
          '- Toda mudança de schema é uma migração: `supabase migration new add_status_to_orders`, com o SQL revisado no PR.',
          '- Nunca altere produção pelo dashboard; se algo foi feito lá, capture com `supabase db diff` e versione.',
          '- `supabase db reset` local recria o banco do zero com as migrações e o `seed.sql`.',
          '- Aplicação em staging e produção só pelo CI (`supabase db push`), nunca da máquina de alguém.',
          '- Mudanças destrutivas em duas etapas (expand/contract): adicionar, migrar os dados e só depois remover.',
          '## SQL',
          '- Nomes sempre qualificados com schema (`public.orders`); estilo de palavras-chave consistente no projeto.',
          '- Operações que precisam ser atômicas em funções RPC (`create function public.place_order(...)`), chamadas com `supabase.rpc()`; funções de leitura como `stable`.',
          '- Enums só para listas estáveis; listas que mudam viram tabela de referência ou `check`.',
          '- Trigger reutilizável `set_updated_at()` para as colunas `updated_at`.',
          '- Extensões (`pg_cron`, `pgvector`, `pg_net`) declaradas em migração, no schema `extensions`.',
          '## Performance e operação',
          '- `explain analyze` em toda consulta nova; `pg_stat_statements` e Index Advisor para achar gargalos.',
          '- Conexões de serverless pelo pooler (Supavisor, modo transaction, porta 6543); conexão direta só para migrações e jobs longos.',
          '- Backups e PITR habilitados em produção, com a restauração testada.',
          CONV_COMMON.delivery) },
        { key: 'sb-edge', name: 'Edge Functions (Deno)', summary: 'Funções por pasta, JWT verificado, RLS como o usuário e segredos no vault.', hint: /edge|deno|function/i, content: md(
          '# Convenções Supabase — Edge Functions (Deno)',
          '## Estrutura',
          '- Uma função por pasta: `supabase/functions/<nome-em-kebab-case>/index.ts`; código compartilhado em `supabase/functions/_shared/` (`cors.ts`, `supabase-client.ts`).',
          '- Handler com `Deno.serve(async (req) => { ... })`; dependências via `deno.json` (imports `npm:`/`jsr:`) com versões fixas.',
          '## Segurança',
          '- Verificação de JWT ligada (padrão); desligue (`--no-verify-jwt`) só em webhooks, que então validam a assinatura do provedor.',
          '- Crie o cliente com o header `Authorization` da requisição para o RLS valer como o usuário; `service_role` só em tarefas administrativas explícitas.',
          '- Segredos com `supabase secrets set` e lidos com `Deno.env.get()`; nunca no código ou no repositório.',
          '- Trate `OPTIONS` (CORS) com os headers compartilhados; origens permitidas explícitas em produção.',
          '## Comportamento',
          '- Valide o corpo da requisição com schema (Zod) e responda erros em JSON com o status HTTP correto.',
          '- Webhooks idempotentes (id do evento registrado) e timeout em toda chamada externa.',
          '- Trabalho pesado ou longo vai para fila ou agendamento (`pgmq`, `pg_cron`), não para a requisição.',
          '- Logs estruturados em JSON, sem dados pessoais.',
          '- Teste local com `supabase functions serve` e testes com `deno test`.',
          CONV_COMMON.delivery) },
        { key: 'sb-client', name: 'App cliente (supabase-js + SSR)', summary: 'Cliente tipado, sessão em cookies, consultas enxutas e Realtime limpo.', hint: /next|react|vue|svelte|client|ssr|flutter/i, content: md(
          '# Convenções Supabase — app cliente (supabase-js + SSR)',
          '## Cliente',
          '- Um cliente por contexto: `lib/supabase/client.ts` (browser) e `lib/supabase/server.ts` (servidor), tipados com `Database`.',
          '- Em SSR (Next.js, SvelteKit, Remix) use `@supabase/ssr` com a sessão em cookies.',
          '- No servidor, confie em `supabase.auth.getUser()` (valida o token no Auth); `getSession()` só para ler a sessão no cliente.',
          '## Consultas',
          '- Sempre trate `{ data, error }`: erro vira mensagem amigável e log, nunca é ignorado.',
          '- Selecione só as colunas necessárias (`.select(\'id, status, total\')`) e pagine com `.range(from, to)`.',
          '- Relações pelo PostgREST (`.select(\'*, order_items(*)\')`) em vez de várias chamadas em sequência.',
          '- Escritas que precisam ser atômicas vão para RPC, não para várias chamadas do cliente.',
          '## Realtime e Storage',
          '- Assine canais só na tela que precisa e remova com `supabase.removeChannel(channel)` ao desmontar.',
          '- Realtime respeita o RLS: publique só as tabelas necessárias.',
          '- Uploads no caminho `<user_id>/<arquivo>`; arquivos privados por URL assinada.',
          '## Auth',
          '- Login pelo SDK (`signInWithOtp`, OAuth, senha), com URLs de redirect permitidas por ambiente.',
          '- `onAuthStateChange` assinado uma vez na raiz do app e cancelado ao desmontar.',
          CONV_COMMON.tests) }
      ]
    },
    firebase: {
      label: 'Firebase (BaaS)', suggest: ['secrets', 'lgpd', 'integration-tests', 'observability', 'errors'], templates: [
        { key: 'fb-essential', name: 'Firebase essencial', summary: 'Projeto por ambiente, Emulator Suite, rules versionadas e App Check.', content: md(
          '# Convenções Firebase — essencial',
          'Firebase é backend como serviço: o cliente fala direto com o Firestore e o Storage, então as Security Rules são o seu backend.',
          '## Projeto e ambientes',
          '- Um projeto Firebase por ambiente (dev, staging, prod), com aliases em `.firebaserc` (`firebase use staging`).',
          '- `firebase.json`, `firestore.rules`, `firestore.indexes.json` e `storage.rules` versionados e publicados só pelo CLI/CI (`firebase deploy --only firestore:rules`).',
          '- Desenvolvimento e testes na Emulator Suite (`firebase emulators:start`); nunca contra produção.',
          '- Configuração do app por variável de ambiente; a chave de API web é pública, mas restrita por domínio e protegida por App Check.',
          '## SDK',
          '- SDK modular (v9+): `import { getFirestore, doc, getDoc } from \'firebase/firestore\'`; nada de `compat`.',
          '- `initializeApp` uma única vez em `lib/firebase.ts`, que exporta os serviços.',
          '## Dados',
          '- Coleções em minúsculas no plural (`orders`), campos em `camelCase`, IDs automáticos ou determinísticos quando há unicidade natural (`users/{uid}`).',
          '- Datas com `serverTimestamp()` (`createdAt`, `updatedAt`); nunca o relógio do dispositivo para regra de negócio.',
          '- Dados do usuário em `users/{uid}`, com o `uid` do Auth como ID do documento.',
          '## Segurança',
          '- Security Rules negam por padrão; toda coleção nova chega com rules e testes no mesmo PR.',
          '- App Check habilitado e aplicado em Firestore, Storage e Functions.',
          '- Papéis por custom claims definidas pelo Admin SDK, nunca por um campo que o próprio usuário edita.',
          CONV_COMMON.tests) },
        { key: 'fb-rules', name: 'Security Rules rigorosas', summary: 'Negar por padrão, validar cada escrita e testar no emulador.', hint: /rules|seguran|security/i, content: md(
          '# Convenções Firebase — Security Rules rigorosas',
          '## Estrutura',
          '- `rules_version = \'2\';` e nenhuma regra curinga que libera tudo: comece negando e libere coleção por coleção.',
          '- Funções auxiliares no topo: `isSignedIn()`, `isOwner(uid)`, `hasRole(role)` (lê `request.auth.token`), `isValidOrder(data)`.',
          '- `allow` por operação (`get`, `list`, `create`, `update`, `delete`) em vez de `read`/`write` genéricos.',
          '## Validação de escrita',
          '- Esquema validado nas rules: `request.resource.data.keys().hasOnly([...])`, `hasAll` para obrigatórios, tipos (`is string`, `is timestamp`) e tamanhos (`size() <= 200`).',
          '- Campos imutáveis protegidos (`request.resource.data.ownerId == resource.data.ownerId`) e `createdAt == request.time` na criação.',
          '- `update` limita o que muda com `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`.',
          '## Leitura',
          '- Rules não são filtros: uma query `list` só passa se ela mesma restringir os dados (ex.: `where(\'ownerId\', \'==\', uid)`).',
          '- Poucos `get()`/`exists()` por regra (há limite por requisição e cada um cobra uma leitura); prefira custom claims ou dados desnormalizados.',
          '## Storage',
          '- `storage.rules` por pasta do usuário (`/users/{uid}/...`), com limite de tamanho (`request.resource.size < 5 * 1024 * 1024`) e `request.resource.contentType.matches(\'image/.*\')`.',
          '## Testes',
          '- Testes com `@firebase/rules-unit-testing` no emulador cobrindo dono, outro usuário, anônimo e payload inválido; rodam no CI antes do deploy.',
          CONV_COMMON.delivery) },
        { key: 'fb-model', name: 'Modelagem Firestore', summary: 'Modelar pelas consultas, desnormalizar com critério e paginar sempre.', hint: /firestore|model/i, content: md(
          '# Convenções Firebase — modelagem Firestore',
          '## Princípios',
          '- Modele pelas consultas das telas: cada leitura importante é uma query simples, sem joins.',
          '- Desnormalize de propósito (ex.: `customerName` dentro do pedido) e documente quem mantém a cópia atualizada.',
          '- Documento abaixo de 1 MiB; nada de arrays ou mapas que crescem sem limite: use subcoleções (`orders/{id}/items`).',
          '- Evite IDs sequenciais ou timestamps como ID (hotspot de escrita); use IDs automáticos.',
          '## Consultas',
          '- Toda query com `limit()` e paginação por cursor (`startAfter(lastDoc)`); nunca carregue a coleção inteira.',
          '- Índices compostos declarados em `firestore.indexes.json` e versionados; remova os que não são usados.',
          '- Contagens e somas com agregações (`count()`, `sum()`); contadores com muita escrita viram contadores distribuídos.',
          '## Escritas',
          '- Escritas relacionadas em `writeBatch` (até 500 operações) ou `runTransaction` quando dependem de uma leitura.',
          '- Tipagem com `withConverter<Order>()` em cada coleção, com os tipos em `src/types`.',
          '- Dados antigos removidos por políticas de TTL; apagar um documento não apaga as subcoleções dele.',
          '- Listeners em tempo real só onde a tela precisa; o resto com leitura única (`getDoc`/`getDocs`).',
          CONV_COMMON.delivery) },
        { key: 'fb-functions', name: 'Cloud Functions (2ª geração)', summary: 'API v2 em TypeScript, gatilhos idempotentes e segredos no Secret Manager.', hint: /function|serverless/i, content: md(
          '# Convenções Firebase — Cloud Functions (2ª geração)',
          '## Estrutura',
          '- TypeScript em `functions/src`, uma função por arquivo e exports reunidos em `index.ts`; nomes em `camelCase` com verbo (`onOrderCreated`, `createCheckout`).',
          '- API v2 de `firebase-functions/v2` (`onCall`, `onRequest`, `onDocumentCreated`, `onSchedule`), com região explícita (`setGlobalOptions({ region: \'southamerica-east1\' })`).',
          '- Admin SDK inicializado uma vez (`initializeApp()`), fora dos handlers.',
          '## Segurança',
          '- `onCall` verifica `request.auth` e aplica App Check (`enforceAppCheck: true`); payload validado com schema (Zod).',
          '- Segredos com `defineSecret(\'STRIPE_KEY\')` (Secret Manager) e parâmetros com `defineString`; nada de `.env` com segredo no repositório.',
          '- Erros para o cliente com `HttpsError` e o código adequado; detalhes internos só no log.',
          '## Gatilhos',
          '- Gatilhos idempotentes: use `event.id` para não processar o mesmo evento duas vezes (a entrega é "pelo menos uma vez").',
          '- Nunca escreva no documento que dispara a função sem uma condição de parada (loop infinito e custo).',
          '- Trabalho longo em filas (Cloud Tasks) com retry; timeout e memória definidos por função.',
          '## Operação',
          '- Logs estruturados com o `logger` de `firebase-functions`, sem dados pessoais.',
          '- `minInstances` só onde o cold start prejudica a experiência (é custo fixo).',
          '- Testes com o emulador e `firebase-functions-test`; deploy só pelo CI (`firebase deploy --only functions`).',
          CONV_COMMON.tests) },
        { key: 'fb-client', name: 'App cliente + Auth', summary: 'SDK modular no app, Auth centralizado, listeners limpos e Hosting.', hint: /next|react|vue|angular|flutter|client|hosting/i, content: md(
          '# Convenções Firebase — app cliente + Auth',
          '## SDK no app',
          '- Imports modulares e específicos para manter o bundle pequeno; serviços vindos de `lib/firebase.ts`.',
          '- Em desenvolvimento, conecte aos emuladores (`connectFirestoreEmulator`, `connectAuthEmulator`) por variável de ambiente.',
          '- Cache offline com `initializeFirestore(app, { localCache: persistentLocalCache() })` quando o app precisa funcionar sem rede.',
          '## Auth',
          '- Um único `onAuthStateChanged` na raiz do app, com o usuário exposto por contexto/store e cancelado ao desmontar.',
          '- Papéis lidos das custom claims (`getIdTokenResult()`) só para montar a interface; a permissão real está nas rules.',
          '- Depois de mudar claims no servidor, force a renovação do token (`getIdToken(true)`).',
          '## Dados em tela',
          '- Todo `onSnapshot` guarda o `unsubscribe` e o chama ao sair da tela.',
          '- Erros tratados pelo código (`permission-denied`, `unavailable`, `auth/invalid-credential`) com mensagens em português.',
          '- Estados de carregamento, vazio e erro em toda lista vinda do Firestore.',
          '## Hosting',
          '- `firebase.json` com headers de segurança e cache (assets com hash `immutable`, `index.html` sem cache) e rewrites de SPA.',
          '- Preview channels (`firebase hosting:channel:deploy`) para revisar cada PR.',
          CONV_COMMON.tests) }
      ]
    },
    frontend: {
      label: 'Frontend (geral)', suggest: ['a11y', 'web-perf', 'i18n', 'unit-tests'], templates: [
        { key: 'fe-components', name: 'Componentes + BEM', summary: 'Componentes pequenos, CSS BEM e estados completos.', content: md(
          '# Convenções Frontend — componentes',
          '## Nomenclatura',
          '- Componentes em `PascalCase` (`OrderCard`); arquivos na mesma grafia do componente.',
          '- Variáveis/funções em `camelCase`; handlers com prefixo `handle` (`handleSubmit`) e props de evento com `on` (`onSubmit`).',
          '- Booleanos com `is/has/should` (`isLoading`, `hasError`); constantes `UPPER_SNAKE_CASE`.',
          '- CSS em BEM: `.order-card`, `.order-card__title`, `.order-card--highlighted`.',
          '## Padrões',
          '- Todo componente de dados cobre estados: carregando, vazio, erro e sucesso.',
          '- Componentes de apresentação sem chamada de API; dados entram por props.',
          '- HTML semântico primeiro; ARIA só quando o HTML não resolve.',
          CONV_COMMON.jsFormat) },
        { key: 'fe-ds', name: 'Design system first', summary: 'Tokens, componentes do DS e zero valores mágicos.', content: md(
          '# Convenções Frontend — design system first',
          '- Use somente componentes e tokens do design system; nada de cores, espaçamentos ou fontes soltas.',
          '- Tokens semânticos (`--color-surface`, `--space-3`), nunca valores brutos.',
          '- Componente novo só depois de verificar o catálogo; documente no Storybook.',
          '- Variantes por props (`variant`, `size`), não por classes ad hoc.') },
        { key: 'fe-perf', name: 'Performance first', summary: 'Orçamento de bundle, lazy loading e Core Web Vitals.', content: md(
          '# Convenções Frontend — performance first',
          '- Orçamento: JS inicial ≤ 170 KB gzip; imagens responsivas (`srcset`) e modernas (AVIF/WebP).',
          '- Code splitting por rota; componentes pesados com lazy loading.',
          '- Metas: LCP < 2,5 s, INP < 200 ms, CLS < 0,1; meça antes e depois.',
          '- Evite re-renderizações: memorize apenas com medição que justifique.') }
      ]
    },
    vanilla: {
      label: 'Frontend HTML + CSS + JS', suggest: ['a11y', 'web-perf', 'jsdoc'], templates: [
        { key: 'van-esm', name: 'ES modules + BEM', summary: 'Módulos nativos, BEM e JS sem framework.', content: md(
          '# Convenções Frontend vanilla — ES modules + BEM',
          '## HTML',
          '- HTML5 semântico (`header`, `main`, `nav`, `section`, `button`); atributos em minúsculas e aspas duplas.',
          '- `id` só para âncoras e rótulos; estilo e JS por classes/`data-*` (`data-action="save"`).',
          '## CSS',
          '- BEM: `.card`, `.card__title`, `.card--active`; estados com `.is-open`, `.is-loading`.',
          '- Variáveis CSS em `:root` (`--color-primary`); mobile first com `min-width`.',
          '- Indentação de 2 espaços; uma declaração por linha; propriedades agrupadas (layout → caixa → tipografia → visual).',
          '## JavaScript',
          '- `<script type="module">`; módulos em `kebab-case.js`; sem variáveis globais.',
          '- `const` por padrão, `let` quando reatribuir; nunca `var`.',
          '- Funções: `camelCase` com verbo (`renderList`, `toggleMenu`); handlers `handleClick`; seletores em constantes (`const SELECTORS = {...}`).',
          '- Delegação de eventos no contêiner; manipule o DOM em lote (fragmentos).',
          CONV_COMMON.jsFormat) },
        { key: 'van-wc', name: 'Web Components', summary: 'Custom elements, Shadow DOM e eventos customizados.', hint: /web ?component/i, content: md(
          '# Convenções Frontend vanilla — Web Components',
          '- Custom elements com prefixo do projeto e hífen: `<app-order-card>`; classe `AppOrderCard`.',
          '- Atributos refletidos em `kebab-case`, propriedades em `camelCase`.',
          '- Shadow DOM para encapsular estilo; partes expostas com `::part()`.',
          '- Comunicação por `CustomEvent` com nome `app-order-selected` e `bubbles: true, composed: true`.') },
        { key: 'van-progressive', name: 'Progressive enhancement', summary: 'Funciona sem JS; JS apenas melhora.', content: md(
          '# Convenções Frontend vanilla — progressive enhancement',
          '- A página funciona com HTML e CSS; JS adiciona comportamento, nunca é requisito.',
          '- Formulários com `action`/`method` reais; interceptação opcional via JS.',
          '- Feature detection (`if (\'IntersectionObserver\' in window)`), nunca user agent.') }
      ]
    },
    react: {
      label: 'Frontend React', suggest: ['a11y', 'unit-tests', 'web-perf', 'i18n'], templates: [
        { key: 'react-hooks', name: 'Hooks + TypeScript', summary: 'Componentes funcionais tipados e hooks customizados.', content: md(
          '# Convenções React — hooks + TypeScript',
          '## Nomenclatura',
          '- Componentes `PascalCase` em arquivos `OrderCard.tsx`; um componente exportado por arquivo.',
          '- Hooks com prefixo `use` (`useOrders`) em `hooks/useOrders.ts`.',
          '- Props tipadas como `type OrderCardProps = {...}`; handlers `handleX`, props de evento `onX`.',
          '- Booleanos `is/has/should`; constantes `UPPER_SNAKE_CASE` fora do componente.',
          '## Padrões',
          '- Somente componentes funcionais; estado local mínimo; derive em vez de duplicar.',
          '- Efeitos só para sincronizar com sistemas externos; dados remotos com TanStack Query.',
          '- Keys estáveis (ids), nunca índice do array quando a lista muda.',
          '- Estilos com CSS Modules (`OrderCard.module.css`) ou o padrão do projeto.',
          CONV_COMMON.jsFormat,
          CONV_COMMON.tests) },
        { key: 'react-fsd', name: 'Feature-sliced design', summary: 'Camadas app/pages/widgets/features/entities/shared.', content: md(
          '# Convenções React — Feature-sliced design',
          '- Camadas: `app/`, `pages/`, `widgets/`, `features/`, `entities/`, `shared/`; importe só de camadas abaixo.',
          '- Cada slice expõe API pública por `index.ts`; nada de import profundo.',
          '- Segmentos por slice: `ui/`, `model/`, `api/`, `lib/`.',
          '- Nomes de features no formato verbo-substantivo: `features/add-to-cart`.') },
        { key: 'react-atomic', name: 'Atomic design', summary: 'atoms, molecules, organisms, templates e pages.', content: md(
          '# Convenções React — Atomic design',
          '- Pastas `atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`.',
          '- Átomos sem estado de negócio; organismos podem ter estado de UI; dados só em pages.',
          '- Cada componente com story e teste de acessibilidade básico.') }
      ]
    },
    angular: {
      label: 'Frontend Angular', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
        { key: 'ng-signals', name: 'Standalone + Signals', summary: 'Componentes standalone, signals e OnPush.', content: md(
          '# Convenções Angular — standalone + signals',
          '- Style guide oficial: arquivos `order-card.component.ts`, `orders.service.ts`, `auth.guard.ts`.',
          '- Classes com sufixo do tipo: `OrderCardComponent`, `OrdersService`; seletores com prefixo `app-`.',
          '- Componentes standalone com `ChangeDetectionStrategy.OnPush`.',
          '- Estado com `signal`, `computed` e `effect`; `input()`/`output()` em vez de decorators.',
          '- Injeção com `inject()`; serviços `providedIn: \'root\'` quando globais.',
          '- Formulários reativos tipados; sem lógica no template além de exibição.') },
        { key: 'ng-ngrx', name: 'NgRx (estado global)', summary: 'Store, actions, reducers, effects e selectors.', content: md(
          '# Convenções Angular — NgRx',
          '- Actions com `createActionGroup({ source: \'Orders\', events: {...} })`.',
          '- Reducers puros; efeitos para I/O; selectors memorizados com prefixo `select`.',
          '- Feature state por domínio; nada de estado derivado guardado na store.') },
        { key: 'ng-modules', name: 'Módulos clássicos', summary: 'NgModules por feature com lazy loading.', content: md(
          '# Convenções Angular — módulos clássicos',
          '- `CoreModule` (singletons), `SharedModule` (componentes reutilizáveis), módulos de feature lazy.',
          '- RxJS: sufixo `$` em observables; `async` pipe em vez de `subscribe` manual.') }
      ]
    },
    vue: {
      label: 'Frontend Vue', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
        { key: 'vue-composition', name: 'Composition API + TS', summary: '<script setup lang="ts">, composables e Pinia.', content: md(
          '# Convenções Vue — Composition API + TypeScript',
          '- SFC com `<script setup lang="ts">`; componentes `PascalCase` com nome multi-palavra (`OrderCard.vue`).',
          '- Composables com prefixo `use` em `composables/useOrders.ts`.',
          '- Props com `defineProps<Props>()` e eventos com `defineEmits`; eventos em `kebab-case`.',
          '- Estado global com Pinia: stores `useOrdersStore`.',
          '- Ordem do SFC: `<script>`, `<template>`, `<style scoped>`.') },
        { key: 'vue-nuxt', name: 'Nuxt', summary: 'Convenções de pastas Nuxt e server routes.', hint: /nuxt/i, content: md(
          '# Convenções Vue — Nuxt',
          '- Pastas Nuxt: `pages/`, `components/`, `composables/`, `server/api/`; auto-imports sem caminhos manuais.',
          '- Dados com `useFetch`/`useAsyncData` e chaves estáveis.',
          '- Runtime config para variáveis de ambiente.') },
        { key: 'vue-options', name: 'Options API', summary: 'Ordem de opções padronizada.', content: md(
          '# Convenções Vue — Options API',
          '- Ordem: `name`, `components`, `props`, `emits`, `data`, `computed`, `watch`, ciclo de vida, `methods`.',
          '- Props sempre com tipo e default.') }
      ]
    },
    next: {
      label: 'Frontend Next.js', suggest: ['a11y', 'web-perf', 'unit-tests'], templates: [
        { key: 'next-app', name: 'App Router', summary: 'Server Components por padrão e route handlers.', content: md(
          '# Convenções Next.js — App Router',
          '- Server Components por padrão; `\'use client\'` só em folhas interativas.',
          '- Rotas em `app/` com `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`; segmentos em `kebab-case`.',
          '- Busca de dados no servidor com cache/revalidate explícitos.',
          '- Metadata via `generateMetadata`; imagens com `next/image`.') },
        { key: 'next-pages', name: 'Pages Router', summary: 'getServerSideProps/getStaticProps e API routes.', content: md(
          '# Convenções Next.js — Pages Router',
          '- Páginas em `pages/`; dados via `getStaticProps` (preferido) ou `getServerSideProps`.',
          '- API routes finas em `pages/api/` delegando para services.') },
        { key: 'next-fullstack', name: 'Full-stack (Server Actions)', summary: 'Server Actions com validação e revalidação.', content: md(
          '# Convenções Next.js — full-stack',
          '- Server Actions em arquivos `actions.ts` com `\'use server\'` e validação Zod.',
          '- Após mutação, `revalidatePath`/`revalidateTag`; nunca exponha segredos ao client.') }
      ]
    },
    dba: {
      label: 'Banco de dados', suggest: ['migrations', 'security-owasp', 'observability'], templates: [
        { key: 'db-postgres', name: 'PostgreSQL', summary: 'snake_case, constraints explícitas e índices justificados.', content: md(
          '# Convenções de banco — PostgreSQL',
          '- Tabelas no plural em `snake_case` (`order_items`); colunas `snake_case`; PK `id` (`uuid` ou `bigint identity`).',
          '- FKs `<tabela_singular>_id` com constraint nomeada `fk_<tabela>_<coluna>`; índices `idx_<tabela>_<colunas>`.',
          '- `created_at`/`updated_at` `timestamptz` em toda tabela; dinheiro em `numeric(12,2)`.',
          '- Constraints (`NOT NULL`, `CHECK`, `UNIQUE`) no banco, não só na aplicação.',
          '- Índice novo só com `EXPLAIN ANALYZE` que o justifique; `CREATE INDEX CONCURRENTLY` em produção.',
          '- SQL em maiúsculas para palavras-chave, uma cláusula por linha.') },
        { key: 'db-mysql', name: 'MySQL / MariaDB', summary: 'InnoDB, utf8mb4 e chaves consistentes.', hint: /mysql|maria/i, content: md(
          '# Convenções de banco — MySQL / MariaDB',
          '- InnoDB e `utf8mb4` em todas as tabelas; nomes `snake_case` no plural.',
          '- PK `BIGINT UNSIGNED AUTO_INCREMENT`; FKs indexadas.',
          '- Evite `SELECT *`; paginação por chave (keyset) em tabelas grandes.') },
        { key: 'db-nosql', name: 'NoSQL (MongoDB / Redis)', summary: 'Modelagem por acesso, TTL e chaves nomeadas.', hint: /mongo|redis|nosql/i, content: md(
          '# Convenções de banco — NoSQL',
          '## MongoDB',
          '- Coleções no plural `camelCase`; campos `camelCase`; modele pelo padrão de acesso (embed vs reference).',
          '- Índices para toda consulta frequente; schema validation na coleção.',
          '## Redis',
          '- Chaves no formato `<app>:<entidade>:<id>:<campo>`; TTL obrigatório em cache.',
          '- Nada de `KEYS *` em produção; use `SCAN`.') }
      ]
    },
    devops: {
      label: 'DevOps / Cloud', suggest: ['observability', 'security-owasp', 'commits', 'git-flow'], templates: [
        { key: 'ops-k8s', name: 'Containers & Kubernetes', summary: 'Imagens mínimas, manifests declarativos e probes.', hint: /docker|kubernetes|k8s/i, content: md(
          '# Convenções DevOps — containers e Kubernetes',
          '- Dockerfile multi-stage, imagem base mínima fixada por versão, usuário não root.',
          '- Tags imutáveis (sha ou semver), nunca `latest` em produção.',
          '- Manifests com `requests/limits`, `livenessProbe` e `readinessProbe`.',
          '- Labels padrão `app.kubernetes.io/*`; namespaces por ambiente.',
          '- Segredos via Secret/External Secrets, nunca no repositório.') },
        { key: 'ops-iac', name: 'Infra como código (Terraform)', summary: 'Módulos, state remoto e plan revisado.', hint: /terraform|iac|aws|azure|cloud/i, content: md(
          '# Convenções DevOps — Terraform',
          '- Recursos e variáveis em `snake_case`; módulos por componente em `modules/<nome>`.',
          '- State remoto com lock; workspaces ou diretórios por ambiente.',
          '- `terraform fmt` e `validate` no CI; `plan` anexado ao PR antes do `apply`.',
          '- Tags obrigatórias: `project`, `env`, `owner`; menor privilégio em IAM.') },
        { key: 'ops-cicd', name: 'CI/CD (GitHub Actions)', summary: 'Pipelines rápidos, cache e deploy por ambiente.', hint: /ci\/cd|pipeline|actions|git/i, content: md(
          '# Convenções DevOps — CI/CD',
          '- Workflows em `.github/workflows/<acao>.yml`; jobs pequenos e nomeados.',
          '- Ordem: lint → testes → build → scan de segurança → deploy.',
          '- Actions fixadas por SHA; segredos só em environments protegidos.',
          '- Deploy de produção com aprovação manual e rollback documentado.') }
      ]
    },
    qa: {
      label: 'QA / Testes', suggest: ['unit-tests', 'a11y', 'review-checklist'], templates: [
        { key: 'qa-pyramid', name: 'Pirâmide de testes', summary: 'Muitos unitários, alguns de integração, poucos E2E.', hint: /unit|integra/i, content: md(
          '# Convenções QA — pirâmide de testes',
          '- Proporção alvo: 70% unitários, 20% integração, 10% E2E.',
          '- Testes determinísticos: sem dependência de horário, rede ou ordem; use fakes e relógio controlado.',
          '- Nome: `should <resultado> when <condição>`; padrão AAA.',
          '- Cobertura não é meta; todo bug corrigido ganha teste de regressão.',
          '- Relate cada falha com passos, esperado, obtido e evidência.') },
        { key: 'qa-bdd', name: 'BDD / Gherkin', summary: 'Cenários executáveis a partir dos critérios do PRD.', content: md(
          '# Convenções QA — BDD',
          '- Um arquivo `.feature` por história; cenários em português (`Funcionalidade`, `Cenário`, `Dado`, `Quando`, `Então`).',
          '- Steps reutilizáveis e declarativos (o quê, não como).',
          '- Tags `@smoke`, `@regressao`, `@bloqueante`.') },
        { key: 'qa-e2e', name: 'E2E (Playwright)', summary: 'Seletores por papel, page objects e dados isolados.', hint: /e2e|playwright|cypress/i, content: md(
          '# Convenções QA — E2E com Playwright',
          '- Seletores por papel e rótulo (`getByRole`, `getByLabel`), nunca por classe CSS.',
          '- Page objects `OrdersPage` com métodos de intenção (`createOrder`).',
          '- Cada teste cria e limpa seus dados; nada de dependência entre testes.',
          '- Traces e screenshots em falha; testes `@smoke` rodam em todo PR.') }
      ]
    },
    mobile: {
      label: 'Mobile', suggest: ['a11y', 'unit-tests', 'i18n'], templates: [
        { key: 'mob-flutter', name: 'Flutter / Dart', summary: 'Effective Dart, widgets pequenos e estado previsível.', hint: /flutter|dart/i, content: md(
          '# Convenções Mobile — Flutter',
          '- Effective Dart: `lowerCamelCase` para membros, `UpperCamelCase` para tipos, arquivos `snake_case.dart`.',
          '- Widgets pequenos e `const` sempre que possível; lógica fora da árvore de widgets.',
          '- Estado com Riverpod/BLoC conforme o projeto; um estado imutável por tela.',
          '- `dart format` e `flutter analyze` sem avisos.') },
        { key: 'mob-rn', name: 'React Native', summary: 'Componentes tipados, navegação e estilos por StyleSheet.', hint: /react native|\brn\b/i, content: md(
          '# Convenções Mobile — React Native',
          '- Componentes funcionais em TypeScript; telas com sufixo `Screen` (`OrdersScreen`).',
          '- Estilos com `StyleSheet.create` no fim do arquivo; sem valores mágicos (tema).',
          '- Navegação tipada (React Navigation) com parâmetros declarados.',
          '- Teste em iOS e Android; trate safe areas e teclado.') },
        { key: 'mob-native', name: 'Nativo (Swift / Kotlin)', summary: 'SwiftUI e Jetpack Compose com arquitetura MVVM.', hint: /swift|ios|kotlin|android/i, content: md(
          '# Convenções Mobile — nativo',
          '- iOS: Swift API Design Guidelines, SwiftUI + MVVM, `camelCase` para membros, tipos `UpperCamelCase`.',
          '- Android: Kotlin coding conventions, Jetpack Compose + ViewModel, coroutines com `viewModelScope`.',
          '- Camada de dados com repositórios; nada de chamadas de rede em views.') }
      ]
    },
    security: {
      label: 'Segurança', suggest: ['security-owasp', 'logs', 'review-checklist'], templates: [
        { key: 'sec-owasp', name: 'OWASP Top 10', summary: 'Revisão guiada pelo OWASP Top 10 e ASVS.', hint: /appsec|review|owasp/i, content: md(
          '# Convenções de segurança — OWASP',
          '- Revise cada mudança contra o OWASP Top 10 e registre o item avaliado.',
          '- Entrada sempre validada; consultas parametrizadas; saída escapada no contexto certo.',
          '- Segredos nunca em código ou logs; rotação documentada.',
          '- Dependências com vulnerabilidade conhecida bloqueiam o merge.',
          '- Achados classificados por severidade (Crítica/Alta/Média/Baixa) com recomendação.') },
        { key: 'sec-ssdlc', name: 'Secure SDLC', summary: 'Ameaças modeladas, SAST/DAST e gates no CI.', hint: /pentest/i, content: md(
          '# Convenções de segurança — Secure SDLC',
          '- Modelagem de ameaças (STRIDE) para toda feature que toca dados sensíveis.',
          '- SAST e varredura de dependências no CI; DAST em homologação.',
          '- Pentest só em escopo autorizado e documentado.') },
        { key: 'sec-iam', name: 'IAM / Zero trust', summary: 'Menor privilégio, MFA e tokens de curta duração.', hint: /iam|auth/i, content: md(
          '# Convenções de segurança — IAM / zero trust',
          '- Menor privilégio por padrão; permissões revisadas a cada mudança.',
          '- OAuth 2.1/OIDC; tokens de acesso curtos, refresh com rotação.',
          '- Senhas com Argon2id; MFA para contas administrativas.') }
      ]
    },
    data: {
      label: 'Dados', suggest: ['migrations', 'observability', 'unit-tests'], templates: [
        { key: 'data-elt', name: 'ELT / dbt', summary: 'Camadas staging/intermediate/marts e testes de dados.', hint: /etl|elt|pipeline/i, content: md(
          '# Convenções de dados — ELT / dbt',
          '- Camadas: `staging` (`stg_`), `intermediate` (`int_`), `marts` (`fct_`, `dim_`).',
          '- Modelos e colunas em `snake_case`; chaves `<entidade>_id`.',
          '- Testes `unique`/`not_null`/`relationships` em toda chave; documentação de colunas.',
          '- Pipelines idempotentes e reprocessáveis.') },
        { key: 'data-stream', name: 'Streaming (Kafka)', summary: 'Tópicos nomeados, schemas versionados e idempotência.', hint: /kafka|stream/i, content: md(
          '# Convenções de dados — streaming',
          '- Tópicos `<dominio>.<entidade>.<evento>.v<N>`; schemas no registry (Avro/Protobuf).',
          '- Consumidores idempotentes com commit após processamento; DLQ para falhas.',
          '- Chave de partição definida pelo agregado.') },
        { key: 'data-analytics', name: 'Analytics / BI', summary: 'Métricas definidas uma vez e dashboards rastreáveis.', hint: /analytics|bi\b/i, content: md(
          '# Convenções de dados — analytics',
          '- Métricas com definição única (camada semântica); nomes `<metrica>_<granularidade>`.',
          '- Todo dashboard indica fonte, atualização e dono.') }
      ]
    },
    design: {
      label: 'Design', suggest: ['a11y', 'i18n'], templates: [
        { key: 'ds-tokens', name: 'Design tokens', summary: 'Tokens semânticos e componentes documentados.', hint: /design system|token/i, content: md(
          '# Convenções de design — tokens',
          '- Tokens em três níveis: primitivos → semânticos → componente.',
          '- Nomes `<categoria>/<papel>/<estado>` (ex.: `color/surface/hover`).',
          '- Componentes com variantes documentadas e specs de espaçamento.') },
        { key: 'ds-a11y', name: 'Acessibilidade first', summary: 'Contraste, foco visível e fluxos por teclado.', content: md(
          '# Convenções de design — acessibilidade first',
          '- Contraste mínimo 4,5:1 (texto) e 3:1 (componentes).',
          '- Estados de foco visíveis e ordem de tabulação desenhada.',
          '- Alvos de toque ≥ 44×44 px.') },
        { key: 'ds-mobile', name: 'Mobile first', summary: 'Layouts a partir de 360 px e breakpoints claros.', hint: /figma|ui/i, content: md(
          '# Convenções de design — mobile first',
          '- Frames a partir de 360 px; breakpoints 360/768/1280.',
          '- Handoff no Figma com auto layout, nomes de camadas e tokens aplicados.') }
      ]
    },
    docs: {
      label: 'Documentação', suggest: ['ptbr', 'jsdoc'], templates: [
        { key: 'docs-diataxis', name: 'Diátaxis', summary: 'Tutoriais, guias, referência e explicação.', hint: /tutorial|onboarding/i, content: md(
          '# Convenções de documentação — Diátaxis',
          '- Separe tutoriais, guias práticos, referência e explicações em pastas distintas.',
          '- Títulos no imperativo para guias ("Configure o ambiente").',
          '- Exemplos copiáveis e testados; comandos em blocos de código.') },
        { key: 'docs-api', name: 'Docs de API (OpenAPI)', summary: 'Referência gerada do contrato com exemplos.', hint: /api/i, content: md(
          '# Convenções de documentação — API',
          '- Referência gerada do OpenAPI; todo endpoint com exemplo de requisição, resposta e erros.',
          '- Descrições em português claro; campos com tipo, formato e obrigatoriedade.') },
        { key: 'docs-readme', name: 'README padrão', summary: 'Visão geral, requisitos, instalação e uso.', content: md(
          '# Convenções de documentação — README',
          '- Seções: **Visão geral · Requisitos · Instalação · Uso · Configuração · Testes · Contribuição**.',
          '- Changelog no formato Keep a Changelog; versões em SemVer.') }
      ]
    },
    general: {
      label: 'Geral', suggest: ['commits', 'unit-tests', 'review-checklist', 'errors'], templates: [
        { key: 'gen-clean', name: 'Clean Code', summary: 'Nomes expressivos, funções pequenas e sem duplicação.', content: md(
          '# Convenções gerais — Clean Code',
          '- Nomes revelam intenção; nada de abreviações obscuras.',
          '- Funções pequenas com um único propósito e no máximo 3 parâmetros.',
          '- Sem duplicação (DRY), mas sem abstração prematura.',
          '- Siga o estilo existente do repositório acima de qualquer preferência pessoal.',
          CONV_COMMON.delivery) },
        { key: 'gen-pragmatic', name: 'Pragmático', summary: 'Simplicidade, entrega rápida e dívidas registradas.', content: md(
          '# Convenções gerais — pragmático',
          '- A solução mais simples que atende aos critérios de aceitação.',
          '- Dívida técnica aceita só com registro (TODO com dono e motivo).',
          CONV_COMMON.delivery) },
        { key: 'gen-strict', name: 'Estrito / revisão', summary: 'Checklists, lint sem avisos e revisão obrigatória.', content: md(
          '# Convenções gerais — estrito',
          '- Lint e formatador sem avisos; testes passando antes de qualquer entrega.',
          '- Toda mudança acompanha descrição, evidência de teste e plano de rollback.',
          CONV_COMMON.delivery) }
      ]
    }
  };

  const CONVENTION_SUBSETS = [
    { key: 'commits', name: 'Commits convencionais', content: md(
      '- Mensagens no formato `tipo(escopo): descrição` — tipos `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `ci`.',
      '- Descrição no imperativo, minúscula, sem ponto final, até 72 caracteres.',
      '- Mudança incompatível: `!` após o tipo e rodapé `BREAKING CHANGE:`.') },
    { key: 'unit-tests', name: 'Testes unitários (Vitest / Jest)', content: md(
      '- Arquivos `*.test.ts` ao lado do código testado.',
      '- `describe` com o nome da unidade; `it(\'should ... when ...\')`.',
      '- Mocks só nas bordas (rede, relógio, banco); sem mock do que está sendo testado.',
      '- Um comportamento por teste; cobertura mínima de caminhos felizes e de erro.') },
    { key: 'clean-arch', name: 'Clean Architecture', content: md(
      '- Dependências sempre apontam para o domínio; domínio não conhece framework nem banco.',
      '- Casos de uso com entrada e saída explícitas; um caso de uso por arquivo.',
      '- Adaptadores implementam interfaces definidas pelo núcleo.') },
    { key: 'solid', name: 'SOLID', content: md(
      '- Uma responsabilidade por classe/módulo; extensão por composição.',
      '- Dependa de abstrações nas fronteiras; interfaces pequenas e específicas.') },
    { key: 'errors', name: 'Tratamento de erros', content: md(
      '- Erros de domínio com `code` estável e mensagem clara; nunca engula exceções.',
      '- Converta erros na borda (HTTP, fila) para o formato público; detalhes internos só no log.',
      '- Mensagens para o usuário em português, acionáveis.') },
    { key: 'logs', name: 'Logs estruturados', content: md(
      '- Logs em JSON com `level`, `message`, `timestamp`, `correlationId` e contexto.',
      '- Níveis: `error` (ação necessária), `warn` (degradação), `info` (eventos de negócio), `debug` (diagnóstico).',
      '- Nunca registre segredos, tokens ou dados pessoais.') },
    { key: 'security-owasp', name: 'Segurança (OWASP)', content: md(
      '- Valide e normalize toda entrada; consultas parametrizadas; saída escapada.',
      '- Autorização checada no servidor em toda operação.',
      '- Sem segredos no código; dependências atualizadas e verificadas.') },
    { key: 'a11y', name: 'Acessibilidade (WCAG 2.2 AA)', content: md(
      '- HTML semântico; todo controle com nome acessível; imagens com `alt` significativo.',
      '- Navegação completa por teclado com foco visível; sem armadilhas de foco.',
      '- Contraste AA; não dependa só de cor para transmitir informação.',
      '- Anuncie mudanças dinâmicas com `aria-live` quando necessário.') },
    { key: 'web-perf', name: 'Performance web', content: md(
      '- Metas: LCP < 2,5 s, INP < 200 ms, CLS < 0,1.',
      '- Imagens com dimensões definidas e lazy loading abaixo da dobra.',
      '- Divida o bundle por rota; carregue scripts de terceiros com `defer`.') },
    { key: 'i18n', name: 'Internacionalização (i18n)', content: md(
      '- Nenhum texto de interface fixo no código; chaves no formato `area.componente.texto`.',
      '- Datas, números e moedas formatados com `Intl` conforme a localidade.') },
    { key: 'jsdoc', name: 'Documentação no código (JSDoc / TSDoc)', content: md(
      '- Toda função exportada documentada com propósito, parâmetros, retorno e erros lançados.',
      '- Comentários explicam o porquê, não o quê.') },
    { key: 'git-flow', name: 'Branches e PRs', content: md(
      '- Branches `feature/<id>-descricao`, `fix/<id>-descricao`, `chore/<descricao>`.',
      '- PR pequeno (idealmente < 400 linhas) com descrição, como testar e screenshots quando houver UI.') },
    { key: 'review-checklist', name: 'Checklist de revisão', content: md(
      '- [ ] Critérios de aceitação atendidos',
      '- [ ] Testes novos/ajustados e passando',
      '- [ ] Sem segredos, logs de debug ou código morto',
      '- [ ] Nomes e estrutura seguem este guia',
      '- [ ] Riscos e pendências registrados na entrega') },
    { key: 'feature-flags', name: 'Feature flags', content: md(
      '- Funcionalidade incompleta entra desligada atrás de flag `ff_<area>_<nome>`.',
      '- Toda flag tem dono e data de remoção.') },
    { key: 'observability', name: 'Observabilidade', content: md(
      '- Métricas RED (rate, errors, duration) por endpoint; traces com OpenTelemetry.',
      '- Alertas baseados em SLO, não em sintomas isolados.') },
    { key: 'api-rest', name: 'Padrão de API REST', content: md(
      '- Recursos no plural, verbos HTTP corretos e status adequados (201 criação, 204 sem corpo, 409 conflito, 422 validação).',
      '- Paginação `?page=&pageSize=` ou por cursor; filtros por query string.',
      '- Versão no caminho (`/v1`); datas em ISO 8601 UTC.') },
    { key: 'migrations', name: 'Migrações seguras', content: md(
      '- Migrações pequenas, reversíveis e compatíveis com a versão anterior do código (expand → migrate → contract).',
      '- Nunca renomeie ou remova coluna em uso na mesma entrega.',
      '- Backfill em lotes; índices criados sem bloquear a tabela.') },
    { key: 'ptbr', name: 'Idioma das entregas (PT-BR)', content: md(
      '- Comunicação, documentação e mensagens para o usuário em português do Brasil.',
      '- Identificadores de código, commits e nomes técnicos em inglês.') }
  ];

  /* ---------- Extra base templates: every agent type offers 4–5 options (shown in the DIRETRIZES dropdown). ---------- */
  const CONV_EXTRA_TEMPLATES = {
    commander: [
      { key: 'cmd-critical', name: 'Missão crítica', summary: 'Conservador: validação dupla, rollback e zero surpresas em produção.', content: md(
        '# Convenções do Comandante — Missão crítica',
        '- Toda feature passa por ADR, PRD e revisão de segurança antes da execução.',
        '- Mudanças em produção só com plano de rollback e janela definida.',
        '- Dois revisores (QA + especialista) para cada entrega; nada de aprovação automática.',
        '- Riscos classificados (alto/médio/baixo) e reavaliados a cada etapa.',
        '- Em dúvida, pare e pergunte: nenhuma suposição sobre dados de clientes.') }
    ],
    prd: [
      { key: 'prd-jtbd', name: 'Jobs to be done', summary: 'Parte do trabalho que o usuário quer realizar e do resultado esperado.', content: md(
        '# Convenções de PRD — Jobs to be done',
        '- Job no formato: **Quando** <situação>, **eu quero** <motivação>, **para** <resultado esperado>.',
        '- Liste forças: dores atuais, atração da nova solução, hábitos e ansiedades.',
        '- Critérios de sucesso medidos pelo resultado do job, não pela feature entregue.',
        '- Cada requisito aponta para o job que atende.') }
    ],
    pm: [
      { key: 'pm-scrumban', name: 'Scrumban', summary: 'Cadência de planejamento do Scrum com fluxo contínuo do Kanban.', content: md(
        '# Convenções de gestão — Scrumban',
        '- Planejamento sob demanda quando a coluna "Pronto para iniciar" cai abaixo do limite.',
        '- WIP limitado por coluna; revisão e retrospectiva quinzenais.',
        '- Prioridade explícita no topo do backlog; itens urgentes com faixa expressa limitada a 1.') }
    ],
    backend: [
      { key: 'be-serverless', name: 'Serverless', summary: 'Funções pequenas, sem estado, com infraestrutura gerenciada.', content: md(
        '# Convenções Backend — serverless',
        '- Uma função por caso de uso: `<recurso>-<acao>` (ex.: `orders-create`); handlers finos que chamam o domínio.',
        '- Sem estado em memória entre invocações; configuração por variáveis de ambiente.',
        '- Cold start sob controle: dependências mínimas e inicialização fora do handler.',
        '- Timeouts e memória explícitos por função; idempotência em gatilhos de fila.') },
      { key: 'be-events', name: 'Event-driven', summary: 'Eventos de domínio, consumidores idempotentes e outbox.', content: md(
        '# Convenções Backend — orientado a eventos',
        '- Eventos no passado: `<Entidade><Fato>` (`PaymentApproved`), com `eventId`, `occurredAt` e versão do schema.',
        '- Publicação via padrão outbox, na mesma transação da mudança de estado.',
        '- Consumidores idempotentes (dedupe por `eventId`) e com DLQ.',
        '- Contratos de eventos documentados (AsyncAPI) e versionados.') }
    ],
    node: [
      { key: 'node-express', name: 'Express (JavaScript)', summary: 'Rotas, middlewares e controllers em Express com JS moderno.', hint: /express/i, content: md(
        '# Convenções Node.js — Express',
        '- Estrutura: `routes/` → `controllers/` → `services/` → `repositories/`; `app.js` só monta middlewares e rotas.',
        '- Routers por recurso (`orders.router.js`) exportando `Router()`; nada de lógica de negócio na rota.',
        '- Middlewares nomeados pelo papel: `authenticate`, `validateBody(schema)`, `errorHandler` (sempre o último).',
        '- `async` handlers embrulhados para repassar erros ao `errorHandler`.',
        '- Nomenclatura `camelCase`, arquivos `kebab-case.js`, constantes `UPPER_SNAKE_CASE`.',
        CONV_COMMON.jsFormat) },
      { key: 'node-fastify', name: 'Fastify + TypeScript', summary: 'Plugins, schemas JSON e tipagem com TypeBox.', hint: /fastify/i, content: md(
        '# Convenções Node.js — Fastify + TypeScript',
        '- Cada domínio é um plugin (`fastify-plugin`) registrado com prefixo: `/v1/orders`.',
        '- Schemas de rota com TypeBox; tipos derivados do schema, validação e serialização pelo Fastify.',
        '- Decorators só para dependências compartilhadas (`fastify.db`), declarados em `types/fastify.d.ts`.',
        '- Logger nativo (pino) com `request.log`; nada de `console`.',
        CONV_COMMON.jsFormat) }
    ],
    java: [
      { key: 'java-quarkus', name: 'Quarkus / Micronaut', summary: 'Cloud-native, injeção em tempo de build e imagens nativas.', hint: /quarkus|micronaut/i, content: md(
        '# Convenções Java — Quarkus / Micronaut',
        '- Recursos REST finos (`OrderResource`) delegando para serviços `@ApplicationScoped`.',
        '- Configuração tipada (`@ConfigMapping`); perfis `dev`, `test`, `prod`.',
        '- Evite reflexão para manter compatibilidade com imagem nativa.',
        '- Testes com `@QuarkusTest` e Dev Services para dependências.') }
    ],
    dotnet: [
      { key: 'net-mvc', name: 'ASP.NET Core com Controllers', summary: 'Controllers, services e DTOs com atributos de rota.', content: md(
        '# Convenções .NET — Controllers',
        '- `[ApiController]` + `[Route("api/v1/[controller]")]`; controllers finos com sufixo `Controller`.',
        '- Retornos `ActionResult<T>` com status explícitos (`CreatedAtAction`, `NotFound`).',
        '- Services por interface (`IOrderService`) registrados no DI com o tempo de vida correto.',
        '- ProblemDetails para erros; validação com DataAnnotations ou FluentValidation.') }
    ],
    python: [
      { key: 'py-flask', name: 'Flask', summary: 'Blueprints, application factory e extensões.', hint: /flask/i, content: md(
        '# Convenções Python — Flask',
        '- Application factory `create_app()`; blueprints por domínio em `app/<dominio>/routes.py`.',
        '- Validação com marshmallow/Pydantic; respostas JSON padronizadas.',
        '- Configuração por classe (`DevConfig`, `ProdConfig`) e variáveis de ambiente.') },
      { key: 'py-data', name: 'Python para dados', summary: 'pandas/polars, notebooks limpos e pipelines testáveis.', hint: /pandas|dados|data/i, content: md(
        '# Convenções Python — dados',
        '- Lógica em módulos `.py` testáveis; notebooks só para exploração, sem lógica de produção.',
        '- DataFrames com colunas `snake_case` e tipos explícitos; nada de encadeamento ilegível.',
        '- Funções puras de transformação `transform_<etapa>(df) -> df`.') }
    ],
    go: [
      { key: 'go-cli', name: 'Go CLI e ferramentas', summary: 'Cobra, flags claras e saída previsível.', hint: /cli/i, content: md(
        '# Convenções Go — CLI',
        '- Comandos com Cobra: `cmd/<nome>.go`, verbos curtos (`list`, `apply`).',
        '- Saída humana por padrão e `--output json` para máquinas; erros em stderr com código de saída não zero.',
        '- Nada de `os.Exit` fora do `main`.') }
    ],
    php: [
      { key: 'php-legacy', name: 'PHP legado (refatoração gradual)', summary: 'Estrangulamento gradual, testes de caracterização e PSR aos poucos.', content: md(
        '# Convenções PHP — legado',
        '- Antes de alterar, escreva teste de caracterização do comportamento atual.',
        '- Código novo segue PSR-12 e tipos estritos; código antigo só é tocado quando necessário.',
        '- Extraia classes com namespace e autoload (Composer) aos poucos (strangler pattern).') }
    ],
    frontend: [
      { key: 'fe-tailwind', name: 'Utility-first (Tailwind)', summary: 'Classes utilitárias, tema centralizado e componentes extraídos.', hint: /tailwind/i, content: md(
        '# Convenções Frontend — utility-first',
        '- Tailwind com tema em `tailwind.config` (cores, espaçamentos, fontes); nada de valores arbitrários soltos.',
        '- Ordem de classes pelo plugin oficial (prettier-plugin-tailwindcss).',
        '- Padrão repetido 3 vezes vira componente; `@apply` só em casos pontuais.') }
    ],
    vanilla: [
      { key: 'van-tailwind', name: 'HTML + Tailwind + JS', summary: 'Markup semântico com utilitários e JS modular.', hint: /tailwind/i, content: md(
        '# Convenções Frontend vanilla — HTML + Tailwind',
        '- HTML semântico com utilitários Tailwind; componentes repetidos em partials/templates.',
        '- JS em módulos ES com `data-*` como gancho, nunca classes utilitárias.',
        '- Tema no `tailwind.config`; sem cores fora da paleta.') }
    ],
    react: [
      { key: 'react-redux', name: 'React + Redux Toolkit', summary: 'Slices, RTK Query e selectors tipados.', hint: /redux/i, content: md(
        '# Convenções React — Redux Toolkit',
        '- Um slice por domínio em `features/<dominio>/<dominio>Slice.ts`; actions no formato `dominio/acao`.',
        '- Dados remotos com RTK Query (`ordersApi`); nada de thunk manual para CRUD.',
        '- Hooks tipados `useAppDispatch`/`useAppSelector`; selectors com prefixo `select`.',
        '- Estado da store só com dados serializáveis.') },
      { key: 'react-tailwind', name: 'React + Tailwind', summary: 'Componentes com utilitários, variantes via cva e tema central.', hint: /tailwind/i, content: md(
        '# Convenções React — Tailwind',
        '- Variantes com `class-variance-authority` (`buttonVariants`) e `cn()` para mesclar classes.',
        '- Nada de estilos inline; tokens no tema do Tailwind.',
        '- Componentes base em `components/ui/`, compostos em `components/`.') }
    ],
    angular: [
      { key: 'ng-material', name: 'Angular Material', summary: 'Componentes Material, tema customizado e CDK.', hint: /material/i, content: md(
        '# Convenções Angular — Angular Material',
        '- Use componentes do Material/CDK antes de criar novos; tema definido em um único arquivo SCSS.',
        '- Densidade e tipografia pelo tema, nunca por overrides locais.',
        '- Diálogos e snackbars via serviços dedicados (`DialogService`).') }
    ],
    vue: [
      { key: 'vue-tailwind', name: 'Vue + Tailwind', summary: 'SFC com utilitários e componentes base.', hint: /tailwind/i, content: md(
        '# Convenções Vue — Tailwind',
        '- Utilitários no template; variantes centralizadas em composables ou objetos de classes.',
        '- Componentes base com prefixo `Base` (`BaseButton.vue`).') }
    ],
    next: [
      { key: 'next-shadcn', name: 'Next.js + Tailwind + shadcn/ui', summary: 'App Router com componentes shadcn e tema em CSS variables.', hint: /shadcn|tailwind/i, content: md(
        '# Convenções Next.js — Tailwind + shadcn/ui',
        '- Componentes shadcn em `components/ui/` sem editar a API pública; customização via variantes.',
        '- Tema em CSS variables (`--primary`, `--background`) com suporte a dark mode.',
        '- Server Components por padrão; formulários com react-hook-form + Zod.') }
    ],
    dba: [
      { key: 'db-sqlserver', name: 'SQL Server', summary: 'Schemas por domínio, PascalCase e procedures versionadas.', hint: /sql ?server|mssql/i, content: md(
        '# Convenções de banco — SQL Server',
        '- Schemas por domínio (`sales.Orders`); tabelas e colunas em `PascalCase`.',
        '- PK `Id` `INT IDENTITY` ou `UNIQUEIDENTIFIER` com `NEWSEQUENTIALID()`.',
        '- Procedures com prefixo `usp_` versionadas no repositório; nada de SQL dinâmico sem parâmetros.') },
      { key: 'db-sqlite', name: 'SQLite', summary: 'PRAGMAs por conexão, um escritor por vez, migrações por user_version e backup seguro.', hint: /sqlite|libsql|turso|\bd1\b/i, content: md(
        '# Convenções de banco — SQLite',
        '- Toda conexão abre com `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000` e `synchronous = NORMAL`.',
        '- Tabelas no plural em `snake_case`; PK `id INTEGER PRIMARY KEY` (alias do rowid), ou UUID/ULID em `TEXT` quando o id nasce fora do banco (apps offline, réplicas); tabelas `STRICT` quando a versão permitir.',
        '- Datas em ISO 8601 (`TEXT`) ou epoch em `INTEGER`, um formato só por projeto; dinheiro em centavos (`INTEGER`), nunca `REAL`.',
        '- Migrações numeradas e versionadas no repositório, controladas por `PRAGMA user_version` ou tabela de migrações; quando o `ALTER TABLE` não basta, recrie a tabela (criar, copiar, trocar) dentro de uma transação.',
        '- Escritas em transações explícitas (`BEGIN IMMEDIATE`), um escritor por vez; leituras concorrentes ficam com o WAL. Escritas em lote numa transação só.',
        '- Índice para cada consulta frequente, conferido com `EXPLAIN QUERY PLAN`; FTS5 para busca textual e JSON (`json_extract`) só para dados de fato semiestruturados.',
        '- Backup pela API de backup ou `VACUUM INTO`, nunca copiando o arquivo com o banco aberto; em produção, Litestream ou a réplica da plataforma (Turso, D1).',
        '- Na borda e no aparelho: conheça os limites da plataforma (tamanho, transações, consistência das réplicas) e teste as migrações com um banco antigo de verdade.') },
      { key: 'db-modeling', name: 'Modelagem de dados', summary: 'Normalização, invariantes no banco e documentação do modelo.', content: md(
        '# Convenções de banco — modelagem',
        '- Normalize até a 3FN; desnormalize só com medição que justifique.',
        '- Diagrama ER atualizado a cada migração (Mermaid `erDiagram`).',
        '- Soft delete apenas quando exigido, com `deleted_at` e índices parciais.') }
    ],
    devops: [
      { key: 'ops-serverless', name: 'Serverless (AWS Lambda)', summary: 'Funções empacotadas, IAM mínimo e observabilidade por função.', hint: /lambda|serverless/i, content: md(
        '# Convenções DevOps — serverless',
        '- Infra da função no mesmo repositório (SAM/Serverless/CDK); um stack por serviço.',
        '- Papel IAM por função com o mínimo de permissões.',
        '- Logs estruturados, traces (X-Ray/OTel) e alarmes de erro e duração por função.') },
      { key: 'ops-sre', name: 'SRE / observabilidade', summary: 'SLOs, error budget, alertas acionáveis e runbooks.', hint: /sre|observab/i, content: md(
        '# Convenções DevOps — SRE',
        '- Todo serviço com SLI/SLO definidos e error budget acompanhado.',
        '- Alertas acionáveis com link para runbook; nada de alerta sem dono.',
        '- Postmortems sem culpados em até 5 dias após incidente.') }
    ],
    qa: [
      { key: 'qa-api', name: 'Testes de API / contrato', summary: 'Contratos consumidor-provedor e validação de schema.', hint: /api|contrato|contract/i, content: md(
        '# Convenções QA — API e contrato',
        '- Cada endpoint com testes de sucesso, validação (422), autorização (401/403) e não encontrado (404).',
        '- Respostas validadas contra o schema OpenAPI.',
        '- Contratos consumidor-provedor (Pact) para integrações entre serviços.') },
      { key: 'qa-perf', name: 'Performance e carga', summary: 'Metas de latência, cenários realistas e comparação com a linha de base.', hint: /perform|carga|load/i, content: md(
        '# Convenções QA — performance',
        '- Cenários com k6/Gatling baseados em tráfego real; aquecimento antes da medição.',
        '- Metas p95/p99 definidas antes do teste; resultado comparado com a linha de base.',
        '- Relate gargalo, evidência (gráfico/métrica) e recomendação.') }
    ],
    mobile: [
      { key: 'mob-expo', name: 'Expo (React Native)', summary: 'Expo Router, EAS e bibliotecas compatíveis.', hint: /expo/i, content: md(
        '# Convenções Mobile — Expo',
        '- Navegação com Expo Router (`app/`), telas em arquivos por rota.',
        '- Builds e updates via EAS; variáveis por ambiente em `app.config.ts`.',
        '- Prefira bibliotecas do SDK Expo antes de módulos nativos.') }
    ],
    security: [
      { key: 'sec-lgpd', name: 'LGPD / privacidade', summary: 'Minimização de dados, bases legais e direitos do titular.', hint: /lgpd|privac/i, content: md(
        '# Convenções de segurança — LGPD',
        '- Colete só o necessário; cada dado pessoal com finalidade e base legal documentadas.',
        '- Dados sensíveis criptografados em repouso e mascarados em logs.',
        '- Fluxos para acesso, correção e exclusão a pedido do titular.') }
    ],
    data: [
      { key: 'data-quality', name: 'Qualidade de dados', summary: 'Contratos de dados, validações e alertas de anomalia.', hint: /qualidade|quality/i, content: md(
        '# Convenções de dados — qualidade',
        '- Contratos de dados entre produtores e consumidores (schema, frequência, dono).',
        '- Validações automáticas (Great Expectations/dbt tests) em toda carga.',
        '- Anomalias de volume e frescor geram alerta para o dono do dataset.') }
    ],
    design: [
      { key: 'ds-ux-writing', name: 'UX writing', summary: 'Textos claros, tom consistente e microcopy acionável.', hint: /writing|texto|copy/i, content: md(
        '# Convenções de design — UX writing',
        '- Frases curtas, voz ativa e tratamento por "você".',
        '- Botões com verbo de ação ("Salvar pedido"), nunca "OK" genérico.',
        '- Mensagens de erro dizem o que houve e como resolver.') }
    ],
    docs: [
      { key: 'docs-release', name: 'Changelog e release notes', summary: 'Keep a Changelog, SemVer e notas voltadas ao usuário.', hint: /release|changelog/i, content: md(
        '# Convenções de documentação — releases',
        '- `CHANGELOG.md` no formato Keep a Changelog: Added, Changed, Deprecated, Removed, Fixed, Security.',
        '- Versões em SemVer; release notes em linguagem de usuário, com impacto e ação necessária.') }
    ],
    general: [
      { key: 'gen-tdd', name: 'TDD', summary: 'Teste primeiro, ciclo vermelho → verde → refatora.', hint: /tdd/i, content: md(
        '# Convenções gerais — TDD',
        '- Escreva o teste que falha antes do código de produção.',
        '- Implemente o mínimo para passar; refatore com os testes verdes.',
        '- Commits pequenos a cada ciclo concluído.',
        CONV_COMMON.delivery) }
    ]
  };
  for (const [family, list] of Object.entries(CONV_EXTRA_TEMPLATES)) CONVENTION_FAMILIES[family].templates.push(...list);

  /* ---------- Subset groups (with icons) and search metadata ---------- */
  const CONVENTION_GROUPS = [
    { key: 'style', label: 'Estilo de código', icon: 'code' },
    { key: 'quality', label: 'Qualidade de código', icon: 'check' },
    { key: 'architecture', label: 'Arquitetura', icon: 'layers' },
    { key: 'tests', label: 'Testes', icon: 'flask' },
    { key: 'delivery', label: 'Git & entrega', icon: 'branch' },
    { key: 'security', label: 'Segurança', icon: 'shield' },
    { key: 'frontend', label: 'Frontend & UX', icon: 'screen' },
    { key: 'backend', label: 'Backend & APIs', icon: 'server' },
    { key: 'data', label: 'Dados', icon: 'database' },
    { key: 'ops', label: 'Operação', icon: 'chart' },
    { key: 'comms', label: 'Comunicação', icon: 'chat' }
  ];
  const CONV_SUBSET_META = {
    'commits': { group: 'delivery', icon: 'git', tags: 'git commit mensagem conventional', desc: 'Formato tipo(escopo): descrição para todas as mensagens.' },
    'unit-tests': { group: 'tests', icon: 'flask', tags: 'teste unitario vitest jest mock', desc: 'Onde ficam, como nomear e o que mockar.' },
    'clean-arch': { group: 'architecture', icon: 'layers', tags: 'arquitetura camadas dominio casos de uso', desc: 'Dependências apontando para o domínio.' },
    'solid': { group: 'architecture', icon: 'puzzle', tags: 'principios oop design orientacao a objetos', desc: 'Responsabilidade única e abstrações nas fronteiras.' },
    'errors': { group: 'quality', icon: 'bug', tags: 'erro excecao exception tratamento', desc: 'Códigos estáveis e conversão de erros na borda.' },
    'logs': { group: 'ops', icon: 'terminal', tags: 'log logging json monitoramento', desc: 'Logs em JSON, níveis e o que nunca registrar.' },
    'security-owasp': { group: 'security', icon: 'shield', tags: 'owasp vulnerabilidade injecao xss seguranca', desc: 'Validação de entrada, autorização e saída escapada.' },
    'a11y': { group: 'frontend', icon: 'eye', tags: 'acessibilidade wcag aria leitor de tela teclado', desc: 'WCAG 2.2 AA: semântica, teclado e contraste.' },
    'web-perf': { group: 'frontend', icon: 'lightning', tags: 'performance web vitals lcp bundle velocidade', desc: 'Metas de Core Web Vitals e peso de página.' },
    'i18n': { group: 'frontend', icon: 'globe', tags: 'traducao idioma localizacao intl internacionalizacao', desc: 'Textos por chave e formatação por localidade.' },
    'jsdoc': { group: 'comms', icon: 'braces', tags: 'documentacao jsdoc tsdoc comentario codigo', desc: 'Documentação de funções exportadas.' },
    'git-flow': { group: 'delivery', icon: 'branch', tags: 'git branch pull request pr revisao', desc: 'Nomes de branches e tamanho de PR.' },
    'review-checklist': { group: 'quality', icon: 'check', tags: 'revisao checklist code review qualidade', desc: 'Checklist antes de entregar.' },
    'feature-flags': { group: 'delivery', icon: 'flag', tags: 'flag release toggle lancamento', desc: 'Funcionalidade incompleta atrás de flag com dono.' },
    'observability': { group: 'ops', icon: 'chart', tags: 'metricas traces slo opentelemetry monitoramento', desc: 'Métricas RED, traces e alertas por SLO.' },
    'api-rest': { group: 'backend', icon: 'server', tags: 'api rest http endpoint status', desc: 'Recursos, status HTTP, paginação e versão.' },
    'migrations': { group: 'data', icon: 'database', tags: 'migracao banco schema sql ddl', desc: 'Migrações reversíveis no padrão expand/contract.' },
    'ptbr': { group: 'comms', icon: 'chat', tags: 'idioma portugues linguagem comunicacao', desc: 'Português nas entregas, inglês no código.' }
  };
  CONVENTION_SUBSETS.forEach(s => Object.assign(s, CONV_SUBSET_META[s.key] || { group: 'quality', icon: 'check', tags: '', desc: '' }));
  CONVENTION_SUBSETS.push(
    { key: 'tdd', name: 'TDD', group: 'tests', icon: 'target', tags: 'teste primeiro tdd red green refactor', desc: 'Teste que falha antes do código.', content: md(
      '- Escreva o teste que falha antes do código de produção.',
      '- Faça passar com o mínimo; refatore com os testes verdes.') },
    { key: 'integration-tests', name: 'Testes de integração', group: 'tests', icon: 'link', tags: 'teste integracao banco api testcontainers', desc: 'Integrações reais com dependências isoladas.', content: md(
      '- Teste integrações com dependências reais em contêiner (Testcontainers) ou fakes oficiais.',
      '- Cada teste prepara e limpa seus dados; nada de estado compartilhado.') },
    { key: 'contract-tests', name: 'Testes de contrato', group: 'tests', icon: 'braces', tags: 'teste contrato pact openapi consumidor provedor', desc: 'Consumidor e provedor presos ao mesmo contrato.', content: md(
      '- Toda integração entre serviços coberta por contrato (Pact ou schema OpenAPI).',
      '- Quebra de contrato falha o pipeline do provedor.') },
    { key: 'e2e-tests', name: 'Testes E2E', group: 'tests', icon: 'rocket', tags: 'teste e2e ponta a ponta playwright cypress', desc: 'Fluxos críticos cobertos ponta a ponta.', content: md(
      '- Fluxos críticos (login, compra, cadastro) com teste E2E.',
      '- Seletores por papel/rótulo; nada de esperas fixas (`sleep`).') },
    { key: 'semver', name: 'Versionamento semântico', group: 'delivery', icon: 'package', tags: 'versao semver release pacote', desc: 'MAJOR.MINOR.PATCH conforme o impacto.', content: md(
      '- MAJOR para quebra de compatibilidade, MINOR para funcionalidade nova, PATCH para correção.',
      '- Tags `vX.Y.Z` geradas a partir dos commits convencionais.') },
    { key: 'changelog', name: 'Changelog e release notes', group: 'delivery', icon: 'book', tags: 'changelog release notes versao historico', desc: 'Toda entrega registrada no changelog.', content: md(
      '- Atualize o `CHANGELOG.md` (Keep a Changelog) em toda entrega visível ao usuário.',
      '- Notas de release descrevem impacto e ação necessária.') },
    { key: 'secrets', name: 'Segredos e credenciais', group: 'security', icon: 'key', tags: 'segredo senha token credencial env vault', desc: 'Segredos só em cofre ou variáveis de ambiente.', content: md(
      '- Nenhum segredo no código, testes ou logs; use cofre/variáveis de ambiente.',
      '- `.env` fora do versionamento, com `.env.example` documentado.',
      '- Segredo vazado é revogado imediatamente.') },
    { key: 'lgpd', name: 'LGPD / dados pessoais', group: 'security', icon: 'lock', tags: 'lgpd privacidade dados pessoais gdpr', desc: 'Minimização e proteção de dados pessoais.', content: md(
      '- Colete só dados pessoais necessários, com finalidade registrada.',
      '- Dados pessoais mascarados em logs e ambientes de teste.') },
    { key: 'deps', name: 'Dependências seguras', group: 'security', icon: 'search', tags: 'dependencia pacote npm vulnerabilidade audit', desc: 'Pacotes auditados e fixados.', content: md(
      '- Lockfile versionado; dependências novas justificadas na entrega.',
      '- `audit` sem vulnerabilidades altas/críticas antes do merge.') },
    { key: 'responsive', name: 'Responsivo / mobile first', group: 'frontend', icon: 'phone', tags: 'responsivo mobile breakpoint layout css', desc: 'Layouts a partir do celular.', content: md(
      '- Estilos partem do mobile (360 px) e crescem com `min-width`.',
      '- Nada de largura fixa em contêineres; teste em 360, 768 e 1280 px.') },
    { key: 'seo', name: 'SEO', group: 'frontend', icon: 'search', tags: 'seo meta tags indexacao google sitemap', desc: 'Metadados, semântica e indexação.', content: md(
      '- `title` e `meta description` únicos por página; um `h1` por página.',
      '- URLs legíveis, `canonical`, sitemap e dados estruturados quando fizer sentido.') },
    { key: 'graphql', name: 'GraphQL', group: 'backend', icon: 'graphql', tags: 'graphql schema query mutation resolver', desc: 'Schema-first, nomes consistentes e paginação.', content: md(
      '- Tipos em `PascalCase`, campos em `camelCase`, mutations no formato `verboSubstantivo` (`createOrder`).',
      '- Paginação por cursor (Connection); erros de negócio no payload da mutation.',
      '- DataLoader para evitar N+1.') },
    { key: 'cache', name: 'Cache', group: 'backend', icon: 'redis', tags: 'cache redis ttl invalidacao performance', desc: 'Chaves nomeadas, TTL e invalidação explícita.', content: md(
      '- Chaves `<app>:<entidade>:<id>` com TTL sempre definido.',
      '- Invalidação explícita na escrita; nunca cache de dados sensíveis sem criptografia.') },
    { key: 'queues', name: 'Filas e mensageria', group: 'backend', icon: 'kafka', tags: 'fila mensageria kafka rabbitmq sqs evento', desc: 'Consumidores idempotentes com DLQ.', content: md(
      '- Mensagens com id, tipo e versão; consumidores idempotentes.',
      '- Retentativas com backoff e DLQ monitorada.') },
    { key: 'resilience', name: 'Resiliência', group: 'ops', icon: 'cog', tags: 'resiliencia timeout retry circuit breaker falha', desc: 'Timeouts, retries e circuit breaker.', content: md(
      '- Toda chamada externa com timeout; retry só em operações idempotentes, com backoff e jitter.',
      '- Circuit breaker em dependências instáveis; degrade com elegância.') },
    { key: 'containers', name: 'Containers', group: 'ops', icon: 'docker', tags: 'docker container imagem kubernetes deploy', desc: 'Imagens pequenas, seguras e reproduzíveis.', content: md(
      '- Dockerfile multi-stage, usuário não root e versão de base fixada.',
      '- Um processo por contêiner; configuração por variáveis de ambiente.') },
    { key: 'data-quality', name: 'Qualidade de dados', group: 'data', icon: 'target', tags: 'dados qualidade validacao contrato dataset', desc: 'Validação automática em toda carga.', content: md(
      '- Validações de nulos, unicidade e faixa em toda carga de dados.',
      '- Falha de qualidade interrompe a publicação do dataset.') },
    { key: 'sql-naming', name: 'Nomenclatura SQL', group: 'data', icon: 'database', tags: 'sql nomenclatura tabela coluna indice banco', desc: 'Tabelas, colunas, chaves e índices padronizados.', content: md(
      '- Tabelas no plural e colunas em `snake_case`; FKs `<entidade>_id`.',
      '- Índices `idx_<tabela>_<colunas>`, constraints `fk_`, `uq_`, `ck_`.') },
    { key: 'refactor', name: 'Refatoração segura', group: 'quality', icon: 'wrench', tags: 'refatoracao refactor legado divida tecnica', desc: 'Passos pequenos cobertos por testes.', content: md(
      '- Refatore em passos pequenos, com testes verdes antes e depois.',
      '- Nunca misture refatoração e mudança de comportamento no mesmo commit.') },
    { key: 'delivery-report', name: 'Relatório de entrega', group: 'comms', icon: 'file', tags: 'entrega relatorio resumo comunicacao handoff', desc: 'Formato padrão do resumo de cada etapa.', content: md(
      '- Termine toda etapa com: **O que foi feito · Arquivos · Como validar · Riscos · Próximo passo**.',
      '- Seja específico: cite caminhos, comandos e resultados reais.') }
  );
  CONVENTION_SUBSETS.push(
    { key: 'hexagonal', name: 'Arquitetura hexagonal', group: 'architecture', icon: 'flow', tags: 'arquitetura hexagonal portas adaptadores ports adapters dominio', desc: 'Domínio isolado, portas e adaptadores.', content: md(
      '- `domain/` (entidades, value objects, regras) não importa nada de infraestrutura.',
      '- `application/` (casos de uso) depende apenas de portas (interfaces) do domínio.',
      '- `adapters/` (HTTP, banco, filas, serviços externos) implementam as portas.',
      '- Portas: `<Recurso>Repository`, `<Recurso>Gateway`, `<Acao>UseCase`; adaptadores: `<Tecnologia><Recurso>Repository` (ex.: `PostgresOrderRepository`).',
      '- Cada nova dependência externa exige um ADR com o contrato da porta.') },
    { key: 'c4-diagrams', name: 'Diagramas C4', group: 'architecture', icon: 'board', tags: 'c4 diagrama contexto conteiner componente mermaid arquitetura', desc: 'Contexto, contêineres e componentes versionados.', content: md(
      '- Diagramas em Mermaid/PlantUML versionados em `docs/architecture/diagrams/`.',
      '- Níveis: **Contexto** (sistema e atores) → **Contêineres** (apps, bancos, filas) → **Componentes**; código só quando necessário.',
      '- Cada elemento com nome, tecnologia e responsabilidade em uma frase.',
      '- Toda mudança estrutural atualiza o diagrama e referencia o ADR correspondente.') }
  );

  /* BaaS rule packs for agents that consume Supabase or Firebase (e.g. a Next.js or Flutter operator). */
  CONVENTION_SUBSETS.push(
    { key: 'supabase-app', name: 'Supabase no app', group: 'backend', icon: 'supabase', tags: 'supabase supabase-js cliente auth ssr realtime storage postgrest baas', desc: 'Cliente tipado, SSR com cookies e consultas enxutas.', content: md(
      '- Cliente tipado `createClient<Database>` único por contexto; em SSR, `@supabase/ssr` com a sessão em cookies.',
      '- No servidor, `auth.getUser()` para confiar na sessão; sempre trate `{ data, error }`.',
      '- `.select()` só com as colunas necessárias e `.range()` para paginar.',
      '- Canais Realtime removidos ao desmontar; arquivos privados por URL assinada.',
      '- Nunca use a chave `service_role` no app: ela ignora o RLS.') },
    { key: 'supabase-rls', name: 'RLS do Supabase', group: 'security', icon: 'lock', tags: 'supabase rls row level security policy postgres auth baas', desc: 'RLS em toda tabela exposta e policies testadas.', content: md(
      '- `enable row level security` em toda tabela de `public`: sem policy, nada é acessível.',
      '- Uma policy por operação e papel; `update` com `using` e `with check`.',
      '- `(select auth.uid())` nas policies e índice nas colunas que elas usam.',
      '- Autorização por `app_metadata`/custom claims, nunca por `user_metadata`.',
      '- Policies testadas com pgTAP (`supabase test db`).') },
    { key: 'firebase-app', name: 'Firebase no app', group: 'backend', icon: 'firebase', tags: 'firebase firestore sdk modular cliente auth emulador baas', desc: 'SDK modular, listeners cancelados e emuladores em dev.', content: md(
      '- SDK modular (v9+) inicializado uma vez em `lib/firebase.ts`.',
      '- Emuladores em desenvolvimento; nunca teste contra produção.',
      '- Todo `onSnapshot` com `unsubscribe` ao desmontar; queries sempre com `limit()`.',
      '- Papéis por custom claims; no cliente, só para montar a interface.',
      '- Erros tratados pelo código (`permission-denied`, `auth/...`).') },
    { key: 'firebase-rules', name: 'Security Rules do Firebase', group: 'security', icon: 'lock', tags: 'firebase security rules firestore storage regras seguranca baas', desc: 'Negar por padrão, validar escritas e testar no emulador.', content: md(
      '- Negar por padrão e liberar por operação (`get`, `list`, `create`, `update`, `delete`).',
      '- Validar o esquema nas escritas (`keys().hasOnly`, tipos e tamanhos) e proteger campos imutáveis.',
      '- Rules não filtram: a query do cliente precisa restringir os dados.',
      '- Poucos `get()`/`exists()` por regra; prefira custom claims.',
      '- Testes com `@firebase/rules-unit-testing` no emulador, no CI antes do deploy.') }
  );

  /* ---------- Coding style, one subset per language (group "Estilo de código"). The coding style of an agent lives here, in its
     DIRETRIZES, never in its system prompt; catalog agents start with the subsets of their stack (codeStyleKeys in app.js). ---------- */
  CONVENTION_SUBSETS.push(
    { key: 'style-ts', name: 'Estilo de código: TypeScript', group: 'style', icon: 'typescript', tags: 'estilo codigo typescript ts nomenclatura formatacao funcional prettier eslint', desc: 'TypeScript estrito e funcional, nomes e formatação.', content: md(
      '- Identificadores em inglês: `camelCase` para variáveis e funções, `PascalCase` para tipos, interfaces e classes, `UPPER_SNAKE_CASE` para constantes de módulo; arquivos em `kebab-case.ts`.',
      '- `strict: true` no tsconfig e nada de `any` (use `unknown` com narrowing); tipos explícitos em toda função exportada.',
      '- Estilo funcional: funções pequenas e puras, composição em vez de herança e dados imutáveis (`const`, `readonly`, spread em vez de mutação).',
      '- Union de literais em vez de `enum`; `type` para formas de dados, `interface` para contratos que podem ser estendidos.',
      '- `async/await` com erros tratados; nenhuma `Promise` sem `await` ou `.catch`.',
      '- Formatação: 2 espaços, ponto e vírgula, aspas simples, vírgula final e até 100 colunas, com Prettier e ESLint como fonte da verdade.',
      '- Imports nomeados e ordenados: nativos, pacotes, aliases internos e relativos, separados por linha em branco.') },
    { key: 'style-js', name: 'Estilo de código: JavaScript', group: 'style', icon: 'js', tags: 'estilo codigo javascript js esm nomenclatura formatacao prettier eslint', desc: 'ES modules, const por padrão, nomes e formatação.', content: md(
      '- Identificadores em inglês: `camelCase` para variáveis e funções, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; arquivos em `kebab-case.js`.',
      '- ES modules (`import`/`export` nomeados); `const` por padrão, `let` só quando reatribui e nunca `var`.',
      '- Igualdade estrita (`===`), optional chaining (`?.`) e nullish coalescing (`??`) no lugar de checagens manuais.',
      '- Funções pequenas e puras; tipos das funções exportadas documentados com JSDoc.',
      '- `async/await` sem callbacks aninhados, com os erros tratados.',
      '- Formatação: 2 espaços, ponto e vírgula, aspas simples, vírgula final e até 100 colunas, com Prettier e ESLint.') },
    { key: 'style-python', name: 'Estilo de código: Python', group: 'style', icon: 'python', tags: 'estilo codigo python pep8 ruff black type hints nomenclatura', desc: 'PEP 8, type hints, ruff e docstrings.', content: md(
      '- PEP 8: `snake_case` para funções, variáveis e módulos, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; identificadores em inglês.',
      '- Type hints em toda função pública, com `mypy` ou `pyright` sem erros.',
      '- Formatação e lint com `ruff format` (ou `black`) e `ruff`; linhas até 88 colunas; imports ordenados (stdlib, terceiros, locais).',
      '- f-strings para interpolação, `pathlib` para caminhos e context managers (`with`) para recursos.',
      '- Exceções específicas, nunca `except:` vazio, com mensagens claras.',
      '- Docstrings (Google ou NumPy) nas funções públicas; funções curtas e sem efeito colateral escondido.') },
    { key: 'style-go', name: 'Estilo de código: Go', group: 'style', icon: 'go', tags: 'estilo codigo go golang gofmt nomenclatura erros', desc: 'gofmt, nomes MixedCaps e erros como valores.', content: md(
      '- `gofmt` e `goimports` sempre; `go vet` e `staticcheck` sem avisos.',
      '- `MixedCaps` para exportados e `mixedCaps` para internos, sem underscores; siglas em caixa uniforme (`ID`, `HTTP`, `URL`).',
      '- Pacotes com nome curto, em minúsculas e de uma palavra; nada de `util` ou `common`.',
      '- Erros como valores: `error` como último retorno, contexto com `fmt.Errorf("...: %w", err)` e tratamento imediato; `panic` só para o que é irrecuperável.',
      '- Interfaces pequenas, definidas por quem consome: aceite interfaces e retorne structs.',
      '- `context.Context` como primeiro parâmetro em toda operação de I/O; comentário de documentação em todo identificador exportado, começando pelo nome dele.') },
    { key: 'style-java', name: 'Estilo de código: Java', group: 'style', icon: 'java', tags: 'estilo codigo java nomenclatura formatacao records optional', desc: 'Nomes, imutabilidade, Optional e exceções.', content: md(
      '- `camelCase` para métodos e variáveis, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes e pacotes em minúsculas; identificadores em inglês.',
      '- Formatação com google-java-format ou o formatador já configurado no projeto (Spotless, Checkstyle).',
      '- Imutabilidade por padrão: campos `final` e `record` para DTOs e objetos de valor.',
      '- `Optional` só como retorno, nunca como campo ou parâmetro; coleções vazias em vez de `null`.',
      '- Exceções específicas para regras de negócio; nunca engula exceções.',
      '- Injeção pelo construtor, sem `@Autowired` em campo; streams para transformações simples e laço comum quando ficar mais legível.') },
    { key: 'style-csharp', name: 'Estilo de código: C#', group: 'style', icon: 'csharp', tags: 'estilo codigo c# csharp dotnet nomenclatura async editorconfig', desc: 'Nomes .NET, nullable, async e dotnet format.', content: md(
      '- `PascalCase` para tipos, métodos, propriedades e constantes, `camelCase` para parâmetros e variáveis locais, `_camelCase` para campos privados e prefixo `I` em interfaces.',
      '- `dotnet format` e o `.editorconfig` como fonte da verdade; nullable reference types habilitado e sem avisos.',
      '- `async/await` de ponta a ponta, com sufixo `Async` e `CancellationToken` nas operações de I/O; nunca `.Result` ou `.Wait()`.',
      '- `var` quando o tipo é óbvio; `record` para DTOs imutáveis; namespaces com escopo de arquivo.',
      '- Injeção de dependência pelo construtor; consultas LINQ curtas e legíveis.',
      '- Exceções específicas; nunca `catch (Exception)` sem registrar ou relançar.') },
    { key: 'style-php', name: 'Estilo de código: PHP', group: 'style', icon: 'php', tags: 'estilo codigo php psr-12 strict types phpstan nomenclatura', desc: 'PSR-12, strict_types e tipos em tudo.', content: md(
      '- PSR-12 com php-cs-fixer ou Pint, e `declare(strict_types=1);` em todo arquivo.',
      '- `camelCase` para métodos e variáveis, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; namespaces e autoload PSR-4.',
      '- Tipos em parâmetros, retornos e propriedades, com PHPStan ou Psalm sem erros no nível do projeto.',
      '- Classes `final` por padrão e propriedades `readonly` quando possível; injeção pelo construtor (constructor promotion).',
      '- Exceções específicas; nunca use `@` para suprimir erros.') },
    { key: 'style-kotlin', name: 'Estilo de código: Kotlin', group: 'style', icon: 'kotlin', tags: 'estilo codigo kotlin android ktlint null safety coroutines', desc: 'Kotlin conventions, val e null safety.', content: md(
      '- Kotlin coding conventions com ktlint e detekt sem avisos.',
      '- `camelCase` para funções e propriedades, `PascalCase` para classes, `UPPER_SNAKE_CASE` para `const val`.',
      '- `val` por padrão, coleções imutáveis e `data class` para modelos.',
      '- Null safety explícita: nada de `!!`; use `?.`, `?:` e `requireNotNull` com mensagem.',
      '- Coroutines estruturadas (`suspend`, `viewModelScope`), nunca `GlobalScope`.',
      '- Funções de extensão e expressões de escopo com moderação, priorizando a leitura.') },
    { key: 'style-swift', name: 'Estilo de código: Swift', group: 'style', icon: 'swift', tags: 'estilo codigo swift ios swiftui swiftlint optionals', desc: 'API Design Guidelines, let e optionals seguros.', content: md(
      '- Swift API Design Guidelines, com SwiftLint e SwiftFormat sem avisos.',
      '- `lowerCamelCase` para funções e propriedades, `UpperCamelCase` para tipos e protocolos; nomes que se leem como frase no ponto de uso.',
      '- `let` por padrão; `struct` e `enum` antes de `class`; `final` em classes que não são herdadas.',
      '- Optionals tratados com `guard let` e `if let`; nada de force unwrap (`!`) fora dos testes.',
      '- `async/await` e `@MainActor` para código de interface; erros com `throws` ou `Result`.') },
    { key: 'style-dart', name: 'Estilo de código: Dart', group: 'style', icon: 'flutter', tags: 'estilo codigo dart flutter effective dart analyze widgets', desc: 'Effective Dart, const e widgets pequenos.', content: md(
      '- Effective Dart, com `dart format` e `flutter analyze` sem avisos (lints do projeto).',
      '- `lowerCamelCase` para variáveis e funções, `UpperCamelCase` para tipos e `snake_case` para arquivos e pacotes.',
      '- `final` e `const` por padrão, com widgets `const` sempre que possível.',
      '- Null safety sem `!` desnecessário; trate `null` na borda.',
      '- Widgets pequenos e compostos, com a lógica fora da árvore de widgets (no gerenciador de estado do projeto).') },
    { key: 'style-sql', name: 'Estilo de código: SQL', group: 'style', icon: 'database', tags: 'estilo codigo sql nomenclatura snake case consultas sqlfluff', desc: 'snake_case, cláusulas por linha e consultas parametrizadas.', content: md(
      '- Tabelas no plural e colunas em `snake_case`; FKs `<entidade>_id`.',
      '- Índices `idx_<tabela>_<colunas>`, constraints `fk_`, `uq_`, `ck_`.',
      '- Palavras-chave em MAIÚSCULAS e identificadores em inglês; datas `created_at`/`updated_at` em UTC e booleanos com `is_`/`has_`.',
      '- Uma cláusula por linha, indentada; colunas explícitas, nunca `SELECT *` em código de aplicação.',
      '- `JOIN` explícito com `ON` e aliases curtos e significativos.',
      '- Consultas sempre parametrizadas, nunca montadas por concatenação; sqlfluff (ou o lint do projeto) sem avisos.') },
    { key: 'style-css', name: 'Estilo de código: CSS', group: 'style', icon: 'css', tags: 'estilo codigo css scss bem tokens stylelint responsivo', desc: 'BEM, tokens, mobile first e baixa especificidade.', content: md(
      '- Classes em `kebab-case` com BEM (`bloco__elemento--modificador`) ou o padrão do projeto; nunca estilize por id.',
      '- Cores, espaçamentos e tipografia vêm de design tokens em custom properties (`--color-primary`), nunca de valores soltos.',
      '- Mobile first com `min-width`; unidades relativas (`rem`, `%`) para tipografia e espaçamento.',
      '- Especificidade baixa: no máximo dois níveis de seletor e sem `!important`, exceto em utilitários.',
      '- Stylelint e Prettier sem avisos; propriedades agrupadas por tipo (layout, caixa, tipografia, visual).',
      '- Animações respeitam `prefers-reduced-motion`.') },
    { key: 'style-shell', name: 'Estilo de código: Shell', group: 'style', icon: 'terminal', tags: 'estilo codigo shell bash script shellcheck shfmt', desc: 'set -euo pipefail, aspas e ShellCheck.', content: md(
      '- Bash com `#!/usr/bin/env bash` e `set -euo pipefail`; ShellCheck sem avisos e shfmt para formatar.',
      '- Variáveis sempre entre aspas (`"$var"`), `snake_case` para as locais e `UPPER_SNAKE_CASE` para as exportadas.',
      '- Funções pequenas com `local`; `$(...)` em vez de crases.',
      '- Entradas e caminhos validados; nunca `rm -rf` com uma variável que pode estar vazia.',
      '- Scripts idempotentes, com `--help` e código de saída diferente de zero em caso de falha.') },
    { key: 'style-yaml', name: 'Estilo de código: YAML', group: 'style', icon: 'code', tags: 'estilo codigo yaml kubernetes github actions helm yamllint', desc: '2 espaços, aspas em valores ambíguos e yamllint.', content: md(
      '- 2 espaços e nada de tabs; chaves no padrão da ferramenta (Kubernetes, GitHub Actions, Helm); yamllint sem avisos.',
      '- Valores ambíguos entre aspas (`"on"`, `"yes"`, versões como `"3.10"`).',
      '- Reaproveitamento pelos recursos da ferramenta (templates do Helm, reusable workflows) antes de âncoras do YAML.',
      '- Segredos só por referência (secrets e variáveis), nunca em texto.',
      '- Comentários explicam o porquê das configurações que não são óbvias.') },
    { key: 'style-hcl', name: 'Estilo de código: Terraform (HCL)', group: 'style', icon: 'terraform', tags: 'estilo codigo terraform hcl iac tflint modulos', desc: 'terraform fmt, snake_case e variáveis tipadas.', content: md(
      '- `terraform fmt` e `tflint` sem avisos; `terraform validate` antes de entregar.',
      '- Recursos, variáveis e outputs em `snake_case`, com nomes que não repetem o tipo (`aws_s3_bucket.logs`, não `logs_bucket`).',
      '- Arquivos `main.tf`, `variables.tf`, `outputs.tf` e `versions.tf`, com as versões dos providers fixadas.',
      '- Toda variável com `type` e `description`; valores sensíveis com `sensitive = true`.',
      '- Módulos pequenos e reutilizáveis, sem valores fixos de ambiente no código.') }
  );
  // Coding-style subsets each family suggests first (and gives its catalog agents by default, refined by specialty in codeStyleKeys).
  const CONV_STYLE_SUGGEST = {
    backend: ['style-ts'], node: ['style-ts'], java: ['style-java'], dotnet: ['style-csharp'], python: ['style-python'], go: ['style-go'], php: ['style-php'],
    supabase: ['style-ts', 'style-sql'], firebase: ['style-ts'],
    frontend: ['style-ts', 'style-css'], vanilla: ['style-js', 'style-css'], react: ['style-ts', 'style-css'], angular: ['style-ts', 'style-css'], vue: ['style-ts', 'style-css'], next: ['style-ts', 'style-css'],
    dba: ['style-sql'], devops: ['style-shell', 'style-yaml', 'style-hcl'], qa: ['style-ts'], mobile: ['style-dart', 'style-kotlin', 'style-swift', 'style-ts'], data: ['style-sql', 'style-python']
  };
  for (const [family, keys] of Object.entries(CONV_STYLE_SUGGEST)) { const fam = CONVENTION_FAMILIES[family]; if (fam) fam.suggest = [...keys, ...(fam.suggest || []).filter(k => !keys.includes(k))]; }
  return { families: CONVENTION_FAMILIES, groups: CONVENTION_GROUPS, subsets: CONVENTION_SUBSETS };
})();
const CONVENTIONS_BY_LANG = {
  en: { families: CONVENTION_FAMILIES, groups: CONVENTION_GROUPS, subsets: CONVENTION_SUBSETS },
  'pt-BR': { families: CONVENTION_FAMILIES_PT, groups: CONVENTION_GROUPS_PT, subsets: CONVENTION_SUBSETS_PT }
};
function conventionsFor(l) { return CONVENTIONS_BY_LANG[l] || CONVENTIONS_BY_LANG.en; }
