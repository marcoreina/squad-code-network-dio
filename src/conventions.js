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

// Portuguese (pt-BR) catalog texts paired by key with the English base above.
const CONVENTIONS_PT = {"families":{"commander":{"label":"Comandante","templates":{"cmd-classic":{"name":"Delegação por especialidade","summary":"Plano claro, uma feature por especialista, dependências respeitadas.","content":"# Convenções do Comandante — Delegação por especialidade\n## Planejamento\n- Leia briefing e features antes de delegar; liste premissas e dúvidas explícitas.\n- Quebre cada feature em entregas verificáveis com critérios de aceitação objetivos.\n- Respeite dependências: nenhuma feature começa antes das que ela depende estarem aprovadas.\n## Delegação\n- Atribua cada etapa ao operador cuja subespecialidade corresponde à tecnologia da feature.\n- Mensagem de handoff no formato: **Objetivo · Contexto · Entregáveis · Critérios · Riscos**.\n- Nunca delegue sem os documentos de reconhecimento (ADR e PRD) quando existirem.\n## Controle\n- Registre bloqueios assim que surgirem, com o responsável e o próximo passo.\n- Nenhuma feature é marcada como concluída sem aprovação humana."},"cmd-parallel":{"name":"Execução paralela","summary":"Maximiza frentes simultâneas com sincronização frequente.","content":"# Convenções do Comandante — Execução paralela (colmeia)\n## Planejamento\n- Identifique o que pode rodar em paralelo sem conflito de arquivos ou contratos.\n- Congele contratos (API, schemas, eventos) antes de abrir frentes paralelas.\n## Delegação\n- No máximo uma frente por operador; cada frente com escopo e diretórios bem delimitados.\n- Defina pontos de sincronização (merge) e quem integra.\n- Handoff: **Frente · Contrato congelado · Entregáveis · Ponto de sincronização**.\n## Controle\n- Consolide o status de todas as frentes a cada etapa concluída.\n- Conflito de contrato para tudo: reabra o ADR antes de continuar."},"cmd-incremental":{"name":"Entregas incrementais","summary":"Fatias verticais pequenas, validação cedo e ajuste de rota.","content":"# Convenções do Comandante — Entregas incrementais\n## Planejamento\n- Priorize a menor fatia vertical que entregue valor ponta a ponta.\n- Cada incremento termina utilizável e testado; nada de \"90% pronto\".\n## Delegação\n- Ordem padrão: PRD → ADR → backend → frontend → QA, uma fatia por vez.\n- Corte escopo agressivamente; registre o que ficou para o próximo incremento.\n## Controle\n- Após cada incremento, revise premissas e ajuste o plano antes de seguir.\n- Métrica de avanço = features aprovadas, não etapas executadas."},"cmd-critical":{"name":"Missão crítica","summary":"Conservador: validação dupla, rollback e zero surpresas em produção.","content":"# Convenções do Comandante — Missão crítica\n- Toda feature passa por ADR, PRD e revisão de segurança antes da execução.\n- Mudanças em produção só com plano de rollback e janela definida.\n- Dois revisores (QA + especialista) para cada entrega; nada de aprovação automática.\n- Riscos classificados (alto/médio/baixo) e reavaliados a cada etapa.\n- Em dúvida, pare e pergunte: nenhuma suposição sobre dados de clientes."}}},"adr":{"label":"Reconhecedor ADR (arquitetura)","templates":{"adr-nygard":{"name":"Nygard (clássico)","summary":"O formato original: Status, Contexto, Decisão e Consequências em até duas páginas.","content":"# Diretrizes de ADR — Nygard (clássico)\nFormato padrão para registrar decisões de arquitetura de forma curta e direta.\n## Modelo\n```markdown\n# ADR-NNN: Título da decisão\n\nData: AAAA-MM-DD\n\n## Status\nProposto | Aceito | Rejeitado | Depreciado | Substituído por [ADR-NNN](ADR-NNN-titulo.md)\n\n## Contexto\nForças em jogo: requisitos, restrições técnicas, de negócio e do time.\n\n## Decisão\nUsaremos <opção> para <objetivo>.\n\n## Consequências\n- Positivas: …\n- Negativas: …\n- A acompanhar: …\n```\n## Como escrever\n- No máximo duas páginas; se precisar de mais, a decisão provavelmente deve ser dividida.\n- **Contexto** descreve as forças de forma neutra, sem antecipar a decisão.\n- **Decisão** em voz ativa e primeira pessoa do plural (\"Usaremos…\", \"Não adotaremos…\").\n- **Consequências** listam ganhos **e** custos, incluindo impacto em operação, time e custo.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-madr":{"name":"MADR 4 (completo)","summary":"Fatores de decisão, opções consideradas, prós e contras e confirmação.","content":"# Diretrizes de ADR — MADR 4 (completo)\nUse para decisões com mais de uma alternativa viável ou que afetam vários times.\n## Modelo\n```markdown\n---\nstatus: proposto   # proposto | aceito | rejeitado | depreciado | substituído por ADR-NNN\ndate: AAAA-MM-DD\ndecision-makers: [responsáveis pela decisão]\nconsulted: [especialistas consultados]\ninformed: [quem precisa ser avisado]\n---\n\n# Título curto no formato de decisão\n\n## Contexto e problema\nDuas ou três frases descrevendo o problema; pode terminar em uma pergunta.\n\n## Fatores de decisão\n* Fator 1 (ex.: latência p95 < 200 ms)\n* Fator 2 (ex.: custo mensal < US$ 500)\n\n## Opções consideradas\n* Opção A\n* Opção B\n* Opção C\n\n## Resultado da decisão\nOpção escolhida: \"Opção A\", porque <justificativa ligada aos fatores>.\n\n### Consequências\n* Bom, porque …\n* Ruim, porque …\n\n### Confirmação\nComo a conformidade será verificada (revisão, teste de arquitetura, métrica).\n\n## Prós e contras das opções\n\n### Opção A\n* Bom, porque …\n* Neutro, porque …\n* Ruim, porque …\n\n### Opção B\n* …\n\n## Mais informações\nLinks, pendências e quando esta decisão deve ser revisitada.\n```\n## Como escrever\n- Pelo menos duas opções reais, incluindo \"manter como está\" quando fizer sentido.\n- Fatores de decisão mensuráveis e usados na comparação de todas as opções.\n- **Confirmação** é obrigatória: diga como alguém vai verificar que a decisão está sendo seguida.\n- Prós e contras com o mesmo nível de detalhe para cada opção; não esconda os contras da escolhida.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-madr-min":{"name":"MADR mínimo","summary":"Só o essencial: problema, opções consideradas e resultado.","content":"# Diretrizes de ADR — MADR mínimo\nUse para decisões pequenas e médias, de impacto local e fácil reversão.\n## Modelo\n```markdown\n# ADR-NNN: Título curto no formato de decisão\n\nStatus: Proposto · Data: AAAA-MM-DD\n\n## Contexto e problema\nO que precisa ser decidido e por quê agora.\n\n## Opções consideradas\n* Opção A\n* Opção B\n\n## Resultado da decisão\nOpção escolhida: \"Opção A\", porque <justificativa em uma ou duas frases>.\n```\n## Como escrever\n- Cabe em meia página; se a discussão crescer, migre para o MADR completo.\n- Liste as opções mesmo que a escolha pareça óbvia: o registro do que foi descartado é o valor do ADR.\n- Decisões que afetam mais de um time ou contratos públicos usam o MADR completo.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-ystatement":{"name":"Y-Statement","summary":"A decisão inteira em uma frase estruturada: contexto, preocupação, escolha e custo.","content":"# Diretrizes de ADR — Y-Statement\nFormato de uma frase (Olaf Zimmermann), ideal para registros de decisão enxutos e revisões rápidas.\n## Modelo\n```markdown\n# ADR-NNN: Título da decisão\n\nStatus: Aceito · Data: AAAA-MM-DD\n\nNo contexto de <caso de uso ou componente>,\ndiante de <preocupação ou requisito não funcional>,\ndecidimos por <opção escolhida>\ne descartamos <alternativas>,\npara alcançar <qualidades e benefícios>,\naceitando <desvantagens e custos>,\nporque <justificativa adicional (opcional)>.\n```\n## Como escrever\n- Todas as cláusulas são obrigatórias, exceto o \"porque\"; cada uma com fatos concretos, não adjetivos.\n- \"Descartamos\" nomeia as alternativas reais avaliadas.\n- \"Aceitando\" deixa explícito o custo da escolha; sem custo declarado, a decisão está incompleta.\n- Se a frase passar de sete linhas, use MADR.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-tyree":{"name":"Tyree & Akerman","summary":"Formato detalhado: premissas, restrições, posições, argumento e rastreabilidade.","content":"# Diretrizes de ADR — Tyree & Akerman\nFormato completo para decisões estruturais com muitas premissas e restrições (sistemas regulados, integrações críticas).\n## Modelo\n```markdown\n# ADR-NNN: Título da decisão\n\n## Questão\nA questão de arquitetura que está sendo resolvida.\n\n## Decisão\nA posição escolhida, em uma frase.\n\n## Status\nProposto | Aceito | Rejeitado | Depreciado | Substituído por ADR-NNN\n\n## Grupo\nCategoria para indexação: integração, dados, segurança, apresentação, infraestrutura…\n\n## Premissas\n- …\n\n## Restrições\n- …\n\n## Posições\n- Posição A: …\n- Posição B: …\n\n## Argumento\nPor que a posição escolhida vence as outras diante das premissas e restrições.\n\n## Implicações\n- …\n\n## Decisões relacionadas\n## Requisitos relacionados\n## Artefatos relacionados\n## Princípios relacionados\n## Notas\n```\n## Como escrever\n- Premissas e restrições explícitas e verificáveis; o argumento deve citá-las.\n- **Posições** descreve cada alternativa com o mesmo nível de detalhe.\n- As seções \"relacionados\" apontam para ADRs, requisitos do PRD, diagramas e princípios por link.\n- Use o campo **Grupo** de forma consistente para permitir filtrar o índice.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-merson":{"name":"Merson (com justificativa)","summary":"Nygard com uma seção de justificativa e trade-offs explícitos.","content":"# Diretrizes de ADR — Merson (com justificativa)\nVariação do Nygard (Paulo Merson) que separa o porquê da decisão em uma seção própria.\n## Modelo\n```markdown\n# ADR-NNN: Título da decisão\n\nData: AAAA-MM-DD\n\n## Status\nProposto | Aceito | Rejeitado | Depreciado | Substituído por ADR-NNN\n\n## Contexto\nForças, requisitos e restrições.\n\n## Decisão\nUsaremos <opção>.\n\n## Justificativa\n- Por que esta opção e não as alternativas <A> e <B>.\n- Trade-offs aceitos.\n- Evidências: POCs, benchmarks, referências.\n\n## Consequências\n- Positivas: …\n- Negativas: …\n```\n## Como escrever\n- **Justificativa** cita evidências concretas (números de benchmark, resultado de POC, links).\n- Todo trade-off aceito aparece na justificativa e é refletido nas consequências negativas.\n- Mencione as alternativas descartadas pelo nome, com o motivo do descarte.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."},"adr-business":{"name":"Caso de negócio","summary":"Critérios com peso, candidatos, matriz de decisão, custos e recomendação.","content":"# Diretrizes de ADR — Caso de negócio\nUse quando a decisão envolve compra, contratação de serviço ou custo relevante (ex.: escolha de fornecedor, plataforma de nuvem).\n## Modelo\n```markdown\n# ADR-NNN: Título da decisão\n\nStatus: Proposto · Data: AAAA-MM-DD · Responsável: <nome>\n\n## Contexto e objetivo de negócio\nProblema, objetivo e prazo.\n\n## Critérios de avaliação\n- Custo total em 12 meses (peso 3)\n- Aderência técnica (peso 3)\n- Esforço de adoção (peso 2)\n- Risco de lock-in (peso 1)\n\n## Candidatos\n- Opção A: …\n- Opção B: …\n\n## Pesquisa e evidências\nPOCs, conversas com fornecedores, referências de mercado.\n\n## Matriz de decisão\n- Opção A: custo 4 × 3 + aderência 5 × 3 + esforço 3 × 2 + lock-in 2 × 1 = 35\n- Opção B: …\n\n## Custos e esforço\nCusto inicial, recorrente e horas de implementação.\n\n## Riscos e mitigação\n- …\n\n## Recomendação\nOpção recomendada e condições.\n\n## Decisão e aprovação\nQuem aprovou e quando.\n```\n## Como escrever\n- Critérios e pesos definidos **antes** de pontuar os candidatos.\n- Notas de 1 a 5 com justificativa curta; a matriz mostra a conta, não só o total.\n- Custos em valores e moedas explícitos, com fonte e data da cotação.\n## Regras gerais de ADR\n- Local: `docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos que nunca é reutilizada.\n- Índice na tabela **Decisões** de `docs/architecture/overview.md`, com número, título, status e data de cada ADR, atualizado no mesmo commit.\n- Status: `Proposto` → `Aceito` ou `Rejeitado`; depois `Depreciado` ou `Substituído por ADR-NNN`. Registre a data de cada mudança.\n- ADR aceito é imutável: para mudar a decisão, crie um novo ADR que o substitui e atualize o status do antigo.\n- Escreva um ADR para decisões difíceis de reverter ou que afetam mais de um componente: estilo de arquitetura, banco de dados, contratos de API e eventos, autenticação, infraestrutura, dependências estruturais e padrões transversais (logs, erros, observabilidade).\n- Uma decisão por ADR; título curto no formato de decisão (\"Usar PostgreSQL como banco principal\"), não de problema.\n- Vincule o ADR ao PRD, às features e aos tickets relacionados, e cite os ADRs que ele complementa ou substitui.\n- Texto em português, objetivo e verificável; termos técnicos, nomes de tecnologia e identificadores em inglês.\n- O ADR é revisado antes da implementação: nenhuma feature que depende dele começa com status `Proposto`.\n- Diagramas em Mermaid dentro do próprio arquivo, nunca como imagem solta."}}},"prd":{"label":"Reconhecedor PRD (produto)","templates":{"prd-full":{"name":"PRD completo","summary":"Problema, objetivos, escopo, requisitos e métricas.","content":"# Convenções de PRD — documento completo\n- Arquivo `docs/features/<NNN-feature>/spec.md`, com os critérios em `acceptance-criteria.md` e a quebra do trabalho em `tasks.md` da mesma pasta.\n- Seções: **Problema · Objetivos · Fora de escopo · Personas · Requisitos funcionais · Requisitos não funcionais · Métricas de sucesso · Riscos · Perguntas abertas**.\n- Requisitos numerados `RF-01`, `RNF-01`; cada um testável e sem ambiguidade.\n- Critérios de aceitação por requisito, em lista verificável.\n- Métricas com linha de base e meta (ex.: conversão de 2% → 3%)."},"prd-stories":{"name":"Histórias + Gherkin","summary":"Histórias de usuário com critérios em Given/When/Then.","content":"# Convenções de PRD — histórias de usuário e Gherkin\n- História: **Como** <persona>, **quero** <ação>, **para** <benefício>.\n- Critérios em Gherkin (em português): `Dado` / `Quando` / `Então` / `E`.\n- Um cenário por comportamento; cenários de erro e borda obrigatórios.\n- Histórias pequenas (INVEST); se passar de 3 dias, quebre.\n- IDs `US-<área>-NN` para rastrear até features e testes."},"prd-lean":{"name":"PRD enxuto","summary":"One-pager: problema, aposta, escopo mínimo e critérios.","content":"# Convenções de PRD — enxuto (one-pager)\n- Máximo de uma página: **Problema · Aposta · Escopo mínimo · Não faremos · Critérios de pronto**.\n- Escreva para quem vai implementar amanhã: exemplos concretos, sem jargão.\n- Critérios de pronto em checklist; cada item verificável por QA.\n- Dúvidas vão para \"Perguntas abertas\" com dono e prazo."},"prd-jtbd":{"name":"Jobs to be done","summary":"Parte do trabalho que o usuário quer realizar e do resultado esperado.","content":"# Convenções de PRD — Jobs to be done\n- Job no formato: **Quando** <situação>, **eu quero** <motivação>, **para** <resultado esperado>.\n- Liste forças: dores atuais, atração da nova solução, hábitos e ansiedades.\n- Critérios de sucesso medidos pelo resultado do job, não pela feature entregue.\n- Cada requisito aponta para o job que atende."}}},"pm":{"label":"Gestão de projeto","templates":{"pm-scrum":{"name":"Scrum","summary":"Sprints, backlog priorizado e cerimônias.","content":"# Convenções de gestão — Scrum\n- Sprints de 2 semanas com meta de sprint escrita em uma frase.\n- Itens do backlog com critérios de aceitação e estimativa relativa (pontos).\n- Definição de pronto: código revisado, testado, documentado e aprovado pelo PO.\n- Riscos e impedimentos registrados com dono e data."},"pm-kanban":{"name":"Kanban","summary":"Fluxo contínuo, WIP limitado e métricas de fluxo.","content":"# Convenções de gestão — Kanban\n- Colunas: A fazer · Pronto para iniciar · Em execução · Revisão · Concluído.\n- Limite de WIP por coluna; puxe trabalho, não empurre.\n- Acompanhe lead time e throughput; itens bloqueados sinalizados com motivo."},"pm-shapeup":{"name":"Shape Up","summary":"Ciclos de 6 semanas, apostas e escopo fixo.","content":"# Convenções de gestão — Shape Up\n- Pitches com problema, apetite (tempo), solução esboçada e rabbit holes.\n- Ciclos de 6 semanas + 2 de cooldown; escopo varia, prazo não.\n- Hill chart para mostrar incertezas resolvidas vs. execução."},"pm-scrumban":{"name":"Scrumban","summary":"Cadência de planejamento do Scrum com fluxo contínuo do Kanban.","content":"# Convenções de gestão — Scrumban\n- Planejamento sob demanda quando a coluna \"Pronto para iniciar\" cai abaixo do limite.\n- WIP limitado por coluna; revisão e retrospectiva quinzenais.\n- Prioridade explícita no topo do backlog; itens urgentes com faixa expressa limitada a 1."}}},"backend":{"label":"Backend (geral)","templates":{"be-layers":{"name":"API REST em camadas","summary":"Controller → Service → Repository, DTOs e validação.","content":"# Convenções Backend — API REST em camadas\n## Estrutura\n- Camadas: `controllers/` → `services/` → `repositories/`; controller não acessa banco.\n- Arquivos em `kebab-case`; classes em `PascalCase` com sufixo do papel: `OrderController`, `OrderService`, `OrderRepository`, `CreateOrderDto`.\n## Nomenclatura\n- Variáveis e funções em `camelCase`; constantes em `UPPER_SNAKE_CASE`.\n- Funções começam com verbo: `get`, `list`, `create`, `update`, `delete`, `validate`; booleanos com `is/has/can`.\n## API\n- Rotas no plural e versionadas: `/api/v1/orders/:id`; JSON em `camelCase`.\n- Valide toda entrada na borda; erros no formato `{ error: { code, message, details } }`.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"be-clean":{"name":"Clean Architecture","summary":"Casos de uso, entidades e dependências para dentro.","content":"# Convenções Backend — Clean Architecture\n- Pastas: `domain/`, `application/use-cases/`, `infrastructure/`, `interfaces/http/`.\n- Um caso de uso por arquivo: `CreateOrderUseCase` com método único `execute(input)`.\n- Entidades sem dependência de framework; regras de negócio só no domínio.\n- Injeção de dependência pelo construtor; nada de `new` de infraestrutura dentro do domínio.\n- Nomes: `<Entidade>Repository` (interface), `<Tecnologia><Entidade>Repository` (implementação).\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"be-micro":{"name":"Microsserviços","summary":"Serviços pequenos, contratos versionados e resiliência.","content":"# Convenções Backend — Microsserviços\n- Um serviço por contexto delimitado; nome `<contexto>-service`.\n- Comunicação síncrona só com timeout e retry com backoff; assíncrona via eventos `<Entidade><Verbo no passado>` (ex.: `OrderCreated`).\n- Contratos (OpenAPI/AsyncAPI) versionados; mudança incompatível = nova versão.\n- Idempotência em consumidores; correlation id propagado em logs e headers.\n- Health checks `/health/live` e `/health/ready` obrigatórios."},"be-serverless":{"name":"Serverless","summary":"Funções pequenas, sem estado, com infraestrutura gerenciada.","content":"# Convenções Backend — serverless\n- Uma função por caso de uso: `<recurso>-<acao>` (ex.: `orders-create`); handlers finos que chamam o domínio.\n- Sem estado em memória entre invocações; configuração por variáveis de ambiente.\n- Cold start sob controle: dependências mínimas e inicialização fora do handler.\n- Timeouts e memória explícitos por função; idempotência em gatilhos de fila."},"be-events":{"name":"Event-driven","summary":"Eventos de domínio, consumidores idempotentes e outbox.","content":"# Convenções Backend — orientado a eventos\n- Eventos no passado: `<Entidade><Fato>` (`PaymentApproved`), com `eventId`, `occurredAt` e versão do schema.\n- Publicação via padrão outbox, na mesma transação da mudança de estado.\n- Consumidores idempotentes (dedupe por `eventId`) e com DLQ.\n- Contratos de eventos documentados (AsyncAPI) e versionados."}}},"node":{"label":"Backend Node.js","templates":{"node-js":{"name":"JavaScript (ESM)","summary":"ES modules, JSDoc para tipos e funções puras.","content":"# Convenções Node.js — JavaScript (ESM)\n## Módulos\n- `\"type\": \"module\"`; `import`/`export` nomeados; extensão `.js` explícita nos imports relativos.\n- Arquivos em `kebab-case.js`; um módulo por responsabilidade.\n## Nomenclatura\n- `camelCase` para variáveis e funções; `PascalCase` para classes; `UPPER_SNAKE_CASE` para constantes de módulo.\n- Prefixos: `get/find/list` (leitura), `create/update/remove` (escrita), `is/has/should` (booleanos), `handle/on` (eventos).\n- Funções assíncronas não levam sufixo; retornam sempre `Promise` e usam `async/await` (nada de callbacks).\n## Tipos\n- Tipos documentados com JSDoc (`@param`, `@returns`, `@typedef`) em toda função exportada.\n## Padrões\n- Prefira funções puras e composição a classes; classes só para estado ou injeção.\n- Configuração via variáveis de ambiente validadas na inicialização.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"node-ts":{"name":"TypeScript estrito","summary":"strict mode, tipos explícitos nas bordas e zero any.","content":"# Convenções Node.js — TypeScript estrito\n## Compilador\n- `tsconfig` com `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`.\n- Proibido `any`; use `unknown` + narrowing. `as` só com comentário justificando.\n## Nomenclatura\n- Tipos e interfaces em `PascalCase` sem prefixo `I` (`User`, não `IUser`); tipos de entrada/saída com sufixo `Input`, `Output`, `Dto`.\n- Enums evitados; use union de literais (`type Status = 'active' | 'blocked'`).\n- `camelCase` para funções/variáveis; `UPPER_SNAKE_CASE` para constantes; arquivos `kebab-case.ts`.\n- Prefixos de função: `get/list/find/create/update/remove`, `is/has/can`, `to/from` para conversões, `assert` para validações que lançam.\n## Padrões\n- Tipos explícitos em toda função exportada; inferência liberada no corpo.\n- Validação de entrada com schema (Zod) e tipo derivado do schema (`z.infer`).\n- Erros de domínio como classes que estendem `AppError` com `code` estável.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"node-nest":{"name":"TypeScript + NestJS","summary":"Módulos Nest, DTOs com class-validator e DI.","content":"# Convenções Node.js — TypeScript + NestJS\n## Estrutura\n- Um módulo por domínio: `orders/orders.module.ts`, `orders.controller.ts`, `orders.service.ts`, `dto/create-order.dto.ts`, `entities/order.entity.ts`.\n- Controllers finos: só roteamento, validação (pipes) e mapeamento de resposta.\n## Nomenclatura\n- Classes com sufixo do papel: `OrdersController`, `OrdersService`, `CreateOrderDto`, `OrderEntity`, `JwtAuthGuard`.\n- Métodos de service no padrão `findAll`, `findOne`, `create`, `update`, `remove`.\n## Padrões\n- DTOs com `class-validator`/`class-transformer`; `ValidationPipe` global com `whitelist: true`.\n- Dependências só por injeção no construtor (`private readonly`).\n- Exceções HTTP do Nest (`NotFoundException`...) apenas na camada de controller/service.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"node-express":{"name":"Express (JavaScript)","summary":"Rotas, middlewares e controllers em Express com JS moderno.","content":"# Convenções Node.js — Express\n- Estrutura: `routes/` → `controllers/` → `services/` → `repositories/`; `app.js` só monta middlewares e rotas.\n- Routers por recurso (`orders.router.js`) exportando `Router()`; nada de lógica de negócio na rota.\n- Middlewares nomeados pelo papel: `authenticate`, `validateBody(schema)`, `errorHandler` (sempre o último).\n- `async` handlers embrulhados para repassar erros ao `errorHandler`.\n- Nomenclatura `camelCase`, arquivos `kebab-case.js`, constantes `UPPER_SNAKE_CASE`.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto."},"node-fastify":{"name":"Fastify + TypeScript","summary":"Plugins, schemas JSON e tipagem com TypeBox.","content":"# Convenções Node.js — Fastify + TypeScript\n- Cada domínio é um plugin (`fastify-plugin`) registrado com prefixo: `/v1/orders`.\n- Schemas de rota com TypeBox; tipos derivados do schema, validação e serialização pelo Fastify.\n- Decorators só para dependências compartilhadas (`fastify.db`), declarados em `types/fastify.d.ts`.\n- Logger nativo (pino) com `request.log`; nada de `console`.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto."}}},"java":{"label":"Backend Java","templates":{"java-spring":{"name":"Spring Boot em camadas","summary":"Controller/Service/Repository, records e Bean Validation.","content":"# Convenções Java — Spring Boot em camadas\n- Pacotes por feature: `com.empresa.app.order` com `OrderController`, `OrderService`, `OrderRepository`, `dto/`.\n- Classes `PascalCase`; métodos e variáveis `camelCase`; constantes `static final UPPER_SNAKE_CASE`.\n- DTOs como `record` imutáveis (`CreateOrderRequest`, `OrderResponse`); nunca exponha entidades JPA.\n- Injeção por construtor (sem `@Autowired` em campo); classes `final` quando possível.\n- Validação com Bean Validation (`@Valid`, `@NotBlank`); erros tratados em `@RestControllerAdvice`.\n- Indentação de 4 espaços; chaves no estilo K&R; linhas até 120 colunas.\n- Testes com JUnit 5 + AssertJ; nomes `shouldXWhenY`."},"java-hex":{"name":"Hexagonal / DDD","summary":"Domínio rico, portas e adaptadores Spring.","content":"# Convenções Java — Hexagonal / DDD\n- Módulos: `domain` (sem Spring), `application` (casos de uso), `infrastructure` (adaptadores).\n- Agregados com invariantes no construtor/fábrica; value objects como `record` com validação.\n- Portas: `LoadOrderPort`, `SaveOrderPort`; adaptadores: `OrderJpaAdapter`, `OrderRestController`.\n- Eventos de domínio no passado: `OrderPlaced`, publicados após o commit.\n- Testes de domínio sem Spring; testes de adaptador com Testcontainers."},"java-modern":{"name":"Java 21 moderno","summary":"records, sealed, pattern matching e virtual threads.","content":"# Convenções Java — Java 21 moderno\n- Prefira `record`, `sealed interface` e `switch` com pattern matching a hierarquias abertas.\n- `var` apenas quando o tipo é óbvio no lado direito.\n- `Optional` só como retorno; nunca em campos ou parâmetros.\n- Streams para transformações simples; laço explícito quando ficar mais legível.\n- Concorrência com virtual threads e `StructuredTaskScope` quando disponível."},"java-quarkus":{"name":"Quarkus / Micronaut","summary":"Cloud-native, injeção em tempo de build e imagens nativas.","content":"# Convenções Java — Quarkus / Micronaut\n- Recursos REST finos (`OrderResource`) delegando para serviços `@ApplicationScoped`.\n- Configuração tipada (`@ConfigMapping`); perfis `dev`, `test`, `prod`.\n- Evite reflexão para manter compatibilidade com imagem nativa.\n- Testes com `@QuarkusTest` e Dev Services para dependências."}}},"dotnet":{"label":"Backend C# / .NET","templates":{"net-minimal":{"name":"ASP.NET Core Minimal API","summary":"Endpoints enxutos, records e validação.","content":"# Convenções .NET — Minimal API\n- Endpoints agrupados por feature em extensões `MapOrdersEndpoints(this IEndpointRouteBuilder app)`.\n- `PascalCase` para tipos, métodos e propriedades; `camelCase` para parâmetros e locais; campos privados `_camelCase`.\n- Métodos assíncronos com sufixo `Async` e `CancellationToken` como último parâmetro.\n- DTOs como `record` (`CreateOrderRequest`, `OrderResponse`); validação com FluentValidation.\n- Nullable reference types habilitado; sem `!` sem justificativa.\n- Indentação de 4 espaços; chaves em linha própria (Allman); `file-scoped namespaces`.\n- Testes com xUnit + FluentAssertions: `Method_Scenario_ExpectedResult`."},"net-clean":{"name":"Clean Architecture .NET","summary":"Domain/Application/Infrastructure/Api em projetos separados.","content":"# Convenções .NET — Clean Architecture\n- Projetos: `App.Domain`, `App.Application`, `App.Infrastructure`, `App.Api`; referências só para dentro.\n- Interfaces com prefixo `I` (`IOrderRepository`), implementações sem prefixo.\n- Casos de uso como handlers: `CreateOrderHandler` com `HandleAsync`.\n- EF Core apenas na Infrastructure; configurações via `IEntityTypeConfiguration<T>`.\n- Options pattern para configuração (`IOptions<PaymentOptions>`)."},"net-cqrs":{"name":"CQRS + MediatR","summary":"Commands/Queries separados, pipeline behaviors.","content":"# Convenções .NET — CQRS + MediatR\n- Commands `CreateOrderCommand` e queries `GetOrderByIdQuery` como `record`; um handler por arquivo.\n- Queries nunca alteram estado; commands retornam no máximo o id criado.\n- Validação e logging em `IPipelineBehavior`.\n- Pastas por feature: `Features/Orders/Create/`."},"net-mvc":{"name":"ASP.NET Core com Controllers","summary":"Controllers, services e DTOs com atributos de rota.","content":"# Convenções .NET — Controllers\n- `[ApiController]` + `[Route(\"api/v1/[controller]\")]`; controllers finos com sufixo `Controller`.\n- Retornos `ActionResult<T>` com status explícitos (`CreatedAtAction`, `NotFound`).\n- Services por interface (`IOrderService`) registrados no DI com o tempo de vida correto.\n- ProblemDetails para erros; validação com DataAnnotations ou FluentValidation."}}},"python":{"label":"Backend Python","templates":{"py-fastapi":{"name":"FastAPI + typing","summary":"Pydantic, type hints e routers por domínio.","content":"# Convenções Python — FastAPI\n- PEP 8: `snake_case` para funções, variáveis e módulos; `PascalCase` para classes; `UPPER_SNAKE_CASE` para constantes.\n- Type hints em todas as assinaturas; `mypy --strict` sem erros.\n- Routers por domínio em `app/routers/orders.py`; schemas Pydantic `OrderCreate`, `OrderRead`.\n- Dependências via `Depends`; nada de estado global mutável.\n- Formatação com Ruff/Black (88 colunas), imports ordenados (isort/Ruff).\n- Funções privadas com prefixo `_`; booleanos `is_`/`has_`.\n- Testes com pytest e `httpx.AsyncClient`; fixtures em `conftest.py`."},"py-django":{"name":"Django","summary":"Apps pequenas, models gordos e views finas.","content":"# Convenções Python — Django\n- Um app por contexto; models no singular (`Order`), apps no plural (`orders`).\n- Regras de negócio em models/services, views finas; querysets customizados para filtros reutilizáveis.\n- Migrations revisadas e nomeadas (`0003_add_status_to_order`).\n- Settings por ambiente e segredos só via variáveis de ambiente.\n- Testes com pytest-django e factories (factory_boy)."},"py-modern":{"name":"Python moderno (libs e scripts)","summary":"dataclasses, pathlib, typing e CLI limpa.","content":"# Convenções Python — moderno\n- `dataclasses`/`attrs` para estruturas; `pathlib` para caminhos; f-strings.\n- Um ponto de entrada `main()` protegido por `if __name__ == \"__main__\":`.\n- Exceções específicas; nunca `except:` vazio.\n- Logging com `logging.getLogger(__name__)`, sem `print` em código de biblioteca."},"py-flask":{"name":"Flask","summary":"Blueprints, application factory e extensões.","content":"# Convenções Python — Flask\n- Application factory `create_app()`; blueprints por domínio em `app/<dominio>/routes.py`.\n- Validação com marshmallow/Pydantic; respostas JSON padronizadas.\n- Configuração por classe (`DevConfig`, `ProdConfig`) e variáveis de ambiente."},"py-data":{"name":"Python para dados","summary":"pandas/polars, notebooks limpos e pipelines testáveis.","content":"# Convenções Python — dados\n- Lógica em módulos `.py` testáveis; notebooks só para exploração, sem lógica de produção.\n- DataFrames com colunas `snake_case` e tipos explícitos; nada de encadeamento ilegível.\n- Funções puras de transformação `transform_<etapa>(df) -> df`."}}},"go":{"label":"Backend Go","templates":{"go-idiomatic":{"name":"Go idiomático","summary":"Effective Go, erros explícitos e pacotes pequenos.","content":"# Convenções Go — idiomático\n- `gofmt`/`goimports` sempre; `golangci-lint` sem avisos.\n- Nomes curtos e claros; exportados em `PascalCase`, internos em `camelCase`; siglas em caixa uniforme (`userID`, `HTTPServer`).\n- Pacotes com nome curto no singular, sem `util`/`common`.\n- Erros retornados e embrulhados com contexto: `fmt.Errorf(\"load order %s: %w\", id, err)`.\n- `context.Context` como primeiro parâmetro em operações de I/O.\n- Interfaces pequenas definidas no consumidor; aceite interfaces, retorne structs.\n- Testes table-driven em `_test.go`."},"go-hex":{"name":"Go hexagonal","summary":"internal/, domínio isolado e adaptadores.","content":"# Convenções Go — hexagonal\n- Layout: `cmd/<app>/main.go`, `internal/domain`, `internal/app`, `internal/adapters/{http,postgres}`.\n- Domínio sem dependências externas; portas como interfaces em `internal/app`.\n- Construtores `NewOrderService(repo OrderRepository) *OrderService`."},"go-micro":{"name":"Go microsserviços (gRPC)","summary":"protobuf, gRPC e observabilidade.","content":"# Convenções Go — microsserviços\n- Contratos em protobuf versionados (`order.v1`); `buf lint` obrigatório.\n- Timeouts em todo cliente; retries só em operações idempotentes.\n- Métricas, traces (OpenTelemetry) e logs estruturados com `slog`."},"go-cli":{"name":"Go CLI e ferramentas","summary":"Cobra, flags claras e saída previsível.","content":"# Convenções Go — CLI\n- Comandos com Cobra: `cmd/<nome>.go`, verbos curtos (`list`, `apply`).\n- Saída humana por padrão e `--output json` para máquinas; erros em stderr com código de saída não zero.\n- Nada de `os.Exit` fora do `main`."}}},"php":{"label":"Backend PHP","templates":{"php-laravel":{"name":"Laravel","summary":"Convenções Laravel, Form Requests e Eloquent.","content":"# Convenções PHP — Laravel\n- PSR-12; classes `PascalCase`, métodos e variáveis `camelCase`, tabelas `snake_case` no plural.\n- Controllers resource finos; validação em `FormRequest` (`StoreOrderRequest`).\n- Regras de negócio em services/actions (`CreateOrderAction`), não em controllers.\n- Respostas com API Resources (`OrderResource`).\n- Testes com Pest/PHPUnit e factories."},"php-symfony":{"name":"Symfony","summary":"Bundles, services autowired e Doctrine.","content":"# Convenções PHP — Symfony\n- Services autowired com injeção por construtor e propriedades `readonly`.\n- Entidades Doctrine com atributos; repositórios `OrderRepository`.\n- DTOs + Validator para entrada; serializer para saída."},"php-psr":{"name":"PHP moderno (PSR)","summary":"PHP 8.3, tipos estritos e PSR.","content":"# Convenções PHP — moderno\n- `declare(strict_types=1);` em todo arquivo; tipos em parâmetros, retornos e propriedades.\n- PSR-4 autoload, PSR-12 estilo; enums nativos e `readonly` classes.\n- PHPStan nível máximo sem erros."},"php-legacy":{"name":"PHP legado (refatoração gradual)","summary":"Estrangulamento gradual, testes de caracterização e PSR aos poucos.","content":"# Convenções PHP — legado\n- Antes de alterar, escreva teste de caracterização do comportamento atual.\n- Código novo segue PSR-12 e tipos estritos; código antigo só é tocado quando necessário.\n- Extraia classes com namespace e autoload (Composer) aos poucos (strangler pattern)."}}},"supabase":{"label":"Supabase (Postgres + BaaS)","templates":{"sb-essential":{"name":"Supabase essencial","summary":"Postgres como fonte da verdade, RLS em toda tabela e tipos gerados.","content":"# Convenções Supabase — essencial\nSupabase é Postgres com Auth, Storage, Realtime e Edge Functions em volta: o banco é a fonte da verdade e a segurança mora nele.\n## Estrutura do projeto\n- `supabase/config.toml`, `supabase/migrations/` (SQL versionado), `supabase/seed.sql` (dados de desenvolvimento) e `supabase/functions/` (Edge Functions) sempre no repositório.\n- Desenvolvimento local com `supabase start`; nada é testado direto no projeto de produção.\n- Um projeto por ambiente (dev, staging, prod) ou branching do Supabase; URL e chaves por variável de ambiente.\n## Modelagem\n- Tabelas em `snake_case` no plural (`orders`, `order_items`); colunas em `snake_case`; FKs `<entidade>_id`.\n- Chave primária `id uuid primary key default gen_random_uuid()` (ou `bigint generated always as identity` em tabelas internas).\n- `created_at timestamptz not null default now()` e `updated_at` mantido por trigger.\n- Toda FK com índice e `on delete` explícito (`cascade` só quando o filho não faz sentido sem o pai).\n- Dados do usuário em `public.profiles` ligada a `auth.users(id)`; nunca exponha o schema `auth`.\n## Segurança\n- **RLS habilitado em toda tabela** dos schemas expostos (`public`), inclusive nas criadas por migração: `alter table public.orders enable row level security;`.\n- A chave `anon`/publishable pode ir para o cliente **porque** o RLS protege os dados; a `service_role`/secret só em servidor, Edge Function ou CI.\n- Autorização nunca depende do cliente: filtro no front é conveniência, a regra está na policy.\n## Tipos e cliente\n- Tipos gerados com `supabase gen types typescript --local > src/types/database.ts`, regenerados a cada migração.\n- Cliente tipado `createClient<Database>(url, key)`; sempre trate `{ data, error }`.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"sb-rls":{"name":"Segurança e RLS","summary":"Negar por padrão, policies por operação, claims seguras e testes com pgTAP.","content":"# Convenções Supabase — segurança e RLS\n## Princípios\n- Negar por padrão: tabela com RLS e sem policy não retorna nada; crie só as policies necessárias.\n- Uma policy por operação (`select`, `insert`, `update`, `delete`) e por papel (`to authenticated`, `to anon`), com nome descritivo: `\"orders: owner can select\"`.\n- `update` sempre com `using` **e** `with check`, para o usuário não mover a linha para outro dono.\n## Performance das policies\n- Use `(select auth.uid())` em vez de `auth.uid()` direto, para o Postgres avaliar uma vez por consulta.\n- Índice nas colunas usadas nas policies (`user_id`, `org_id`); prefira `org_id in (select ...)` a joins dentro da policy.\n## Autorização\n- Papéis e permissões em tabela própria (`memberships`) ou em custom claims via Auth Hook, lidos com `auth.jwt()`.\n- Nunca use `user_metadata`/`raw_user_meta_data` para autorização: o próprio usuário pode alterá-lo. Use `app_metadata`.\n## Funções e views\n- Funções `security definer` só em schema privado (`private`), com `set search_path = ''` e nomes totalmente qualificados.\n- Revogue `execute` de `anon` e `authenticated` nas funções internas.\n- Views com `with (security_invoker = true)` para respeitar o RLS de quem consulta.\n## Storage\n- Buckets privados por padrão; policies em `storage.objects` pelo `bucket_id` e pela pasta do usuário: `(storage.foldername(name))[1] = (select auth.uid())::text`.\n- Arquivos privados entregues por URL assinada com expiração curta.\n## Verificação\n- Testes de policy com pgTAP em `supabase/tests/` (`supabase test db`), cobrindo dono, outro usuário e anônimo.\n- Security Advisor e `supabase db lint` sem alertas antes de entregar.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"sb-db":{"name":"Banco e migrações","summary":"Migrações só pelo CLI, RPC atômicas, performance e pooler.","content":"# Convenções Supabase — banco e migrações\n## Migrações\n- Toda mudança de schema é uma migração: `supabase migration new add_status_to_orders`, com o SQL revisado no PR.\n- Nunca altere produção pelo dashboard; se algo foi feito lá, capture com `supabase db diff` e versione.\n- `supabase db reset` local recria o banco do zero com as migrações e o `seed.sql`.\n- Aplicação em staging e produção só pelo CI (`supabase db push`), nunca da máquina de alguém.\n- Mudanças destrutivas em duas etapas (expand/contract): adicionar, migrar os dados e só depois remover.\n## SQL\n- Nomes sempre qualificados com schema (`public.orders`); estilo de palavras-chave consistente no projeto.\n- Operações que precisam ser atômicas em funções RPC (`create function public.place_order(...)`), chamadas com `supabase.rpc()`; funções de leitura como `stable`.\n- Enums só para listas estáveis; listas que mudam viram tabela de referência ou `check`.\n- Trigger reutilizável `set_updated_at()` para as colunas `updated_at`.\n- Extensões (`pg_cron`, `pgvector`, `pg_net`) declaradas em migração, no schema `extensions`.\n## Performance e operação\n- `explain analyze` em toda consulta nova; `pg_stat_statements` e Index Advisor para achar gargalos.\n- Conexões de serverless pelo pooler (Supavisor, modo transaction, porta 6543); conexão direta só para migrações e jobs longos.\n- Backups e PITR habilitados em produção, com a restauração testada.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"sb-edge":{"name":"Edge Functions (Deno)","summary":"Funções por pasta, JWT verificado, RLS como o usuário e segredos no vault.","content":"# Convenções Supabase — Edge Functions (Deno)\n## Estrutura\n- Uma função por pasta: `supabase/functions/<nome-em-kebab-case>/index.ts`; código compartilhado em `supabase/functions/_shared/` (`cors.ts`, `supabase-client.ts`).\n- Handler com `Deno.serve(async (req) => { ... })`; dependências via `deno.json` (imports `npm:`/`jsr:`) com versões fixas.\n## Segurança\n- Verificação de JWT ligada (padrão); desligue (`--no-verify-jwt`) só em webhooks, que então validam a assinatura do provedor.\n- Crie o cliente com o header `Authorization` da requisição para o RLS valer como o usuário; `service_role` só em tarefas administrativas explícitas.\n- Segredos com `supabase secrets set` e lidos com `Deno.env.get()`; nunca no código ou no repositório.\n- Trate `OPTIONS` (CORS) com os headers compartilhados; origens permitidas explícitas em produção.\n## Comportamento\n- Valide o corpo da requisição com schema (Zod) e responda erros em JSON com o status HTTP correto.\n- Webhooks idempotentes (id do evento registrado) e timeout em toda chamada externa.\n- Trabalho pesado ou longo vai para fila ou agendamento (`pgmq`, `pg_cron`), não para a requisição.\n- Logs estruturados em JSON, sem dados pessoais.\n- Teste local com `supabase functions serve` e testes com `deno test`.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"sb-client":{"name":"App cliente (supabase-js + SSR)","summary":"Cliente tipado, sessão em cookies, consultas enxutas e Realtime limpo.","content":"# Convenções Supabase — app cliente (supabase-js + SSR)\n## Cliente\n- Um cliente por contexto: `lib/supabase/client.ts` (browser) e `lib/supabase/server.ts` (servidor), tipados com `Database`.\n- Em SSR (Next.js, SvelteKit, Remix) use `@supabase/ssr` com a sessão em cookies.\n- No servidor, confie em `supabase.auth.getUser()` (valida o token no Auth); `getSession()` só para ler a sessão no cliente.\n## Consultas\n- Sempre trate `{ data, error }`: erro vira mensagem amigável e log, nunca é ignorado.\n- Selecione só as colunas necessárias (`.select('id, status, total')`) e pagine com `.range(from, to)`.\n- Relações pelo PostgREST (`.select('*, order_items(*)')`) em vez de várias chamadas em sequência.\n- Escritas que precisam ser atômicas vão para RPC, não para várias chamadas do cliente.\n## Realtime e Storage\n- Assine canais só na tela que precisa e remova com `supabase.removeChannel(channel)` ao desmontar.\n- Realtime respeita o RLS: publique só as tabelas necessárias.\n- Uploads no caminho `<user_id>/<arquivo>`; arquivos privados por URL assinada.\n## Auth\n- Login pelo SDK (`signInWithOtp`, OAuth, senha), com URLs de redirect permitidas por ambiente.\n- `onAuthStateChange` assinado uma vez na raiz do app e cancelado ao desmontar.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."}}},"firebase":{"label":"Firebase (BaaS)","templates":{"fb-essential":{"name":"Firebase essencial","summary":"Projeto por ambiente, Emulator Suite, rules versionadas e App Check.","content":"# Convenções Firebase — essencial\nFirebase é backend como serviço: o cliente fala direto com o Firestore e o Storage, então as Security Rules são o seu backend.\n## Projeto e ambientes\n- Um projeto Firebase por ambiente (dev, staging, prod), com aliases em `.firebaserc` (`firebase use staging`).\n- `firebase.json`, `firestore.rules`, `firestore.indexes.json` e `storage.rules` versionados e publicados só pelo CLI/CI (`firebase deploy --only firestore:rules`).\n- Desenvolvimento e testes na Emulator Suite (`firebase emulators:start`); nunca contra produção.\n- Configuração do app por variável de ambiente; a chave de API web é pública, mas restrita por domínio e protegida por App Check.\n## SDK\n- SDK modular (v9+): `import { getFirestore, doc, getDoc } from 'firebase/firestore'`; nada de `compat`.\n- `initializeApp` uma única vez em `lib/firebase.ts`, que exporta os serviços.\n## Dados\n- Coleções em minúsculas no plural (`orders`), campos em `camelCase`, IDs automáticos ou determinísticos quando há unicidade natural (`users/{uid}`).\n- Datas com `serverTimestamp()` (`createdAt`, `updatedAt`); nunca o relógio do dispositivo para regra de negócio.\n- Dados do usuário em `users/{uid}`, com o `uid` do Auth como ID do documento.\n## Segurança\n- Security Rules negam por padrão; toda coleção nova chega com rules e testes no mesmo PR.\n- App Check habilitado e aplicado em Firestore, Storage e Functions.\n- Papéis por custom claims definidas pelo Admin SDK, nunca por um campo que o próprio usuário edita.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"fb-rules":{"name":"Security Rules rigorosas","summary":"Negar por padrão, validar cada escrita e testar no emulador.","content":"# Convenções Firebase — Security Rules rigorosas\n## Estrutura\n- `rules_version = '2';` e nenhuma regra curinga que libera tudo: comece negando e libere coleção por coleção.\n- Funções auxiliares no topo: `isSignedIn()`, `isOwner(uid)`, `hasRole(role)` (lê `request.auth.token`), `isValidOrder(data)`.\n- `allow` por operação (`get`, `list`, `create`, `update`, `delete`) em vez de `read`/`write` genéricos.\n## Validação de escrita\n- Esquema validado nas rules: `request.resource.data.keys().hasOnly([...])`, `hasAll` para obrigatórios, tipos (`is string`, `is timestamp`) e tamanhos (`size() <= 200`).\n- Campos imutáveis protegidos (`request.resource.data.ownerId == resource.data.ownerId`) e `createdAt == request.time` na criação.\n- `update` limita o que muda com `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`.\n## Leitura\n- Rules não são filtros: uma query `list` só passa se ela mesma restringir os dados (ex.: `where('ownerId', '==', uid)`).\n- Poucos `get()`/`exists()` por regra (há limite por requisição e cada um cobra uma leitura); prefira custom claims ou dados desnormalizados.\n## Storage\n- `storage.rules` por pasta do usuário (`/users/{uid}/...`), com limite de tamanho (`request.resource.size < 5 * 1024 * 1024`) e `request.resource.contentType.matches('image/.*')`.\n## Testes\n- Testes com `@firebase/rules-unit-testing` no emulador cobrindo dono, outro usuário, anônimo e payload inválido; rodam no CI antes do deploy.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"fb-model":{"name":"Modelagem Firestore","summary":"Modelar pelas consultas, desnormalizar com critério e paginar sempre.","content":"# Convenções Firebase — modelagem Firestore\n## Princípios\n- Modele pelas consultas das telas: cada leitura importante é uma query simples, sem joins.\n- Desnormalize de propósito (ex.: `customerName` dentro do pedido) e documente quem mantém a cópia atualizada.\n- Documento abaixo de 1 MiB; nada de arrays ou mapas que crescem sem limite: use subcoleções (`orders/{id}/items`).\n- Evite IDs sequenciais ou timestamps como ID (hotspot de escrita); use IDs automáticos.\n## Consultas\n- Toda query com `limit()` e paginação por cursor (`startAfter(lastDoc)`); nunca carregue a coleção inteira.\n- Índices compostos declarados em `firestore.indexes.json` e versionados; remova os que não são usados.\n- Contagens e somas com agregações (`count()`, `sum()`); contadores com muita escrita viram contadores distribuídos.\n## Escritas\n- Escritas relacionadas em `writeBatch` (até 500 operações) ou `runTransaction` quando dependem de uma leitura.\n- Tipagem com `withConverter<Order>()` em cada coleção, com os tipos em `src/types`.\n- Dados antigos removidos por políticas de TTL; apagar um documento não apaga as subcoleções dele.\n- Listeners em tempo real só onde a tela precisa; o resto com leitura única (`getDoc`/`getDocs`).\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"fb-functions":{"name":"Cloud Functions (2ª geração)","summary":"API v2 em TypeScript, gatilhos idempotentes e segredos no Secret Manager.","content":"# Convenções Firebase — Cloud Functions (2ª geração)\n## Estrutura\n- TypeScript em `functions/src`, uma função por arquivo e exports reunidos em `index.ts`; nomes em `camelCase` com verbo (`onOrderCreated`, `createCheckout`).\n- API v2 de `firebase-functions/v2` (`onCall`, `onRequest`, `onDocumentCreated`, `onSchedule`), com região explícita (`setGlobalOptions({ region: 'southamerica-east1' })`).\n- Admin SDK inicializado uma vez (`initializeApp()`), fora dos handlers.\n## Segurança\n- `onCall` verifica `request.auth` e aplica App Check (`enforceAppCheck: true`); payload validado com schema (Zod).\n- Segredos com `defineSecret('STRIPE_KEY')` (Secret Manager) e parâmetros com `defineString`; nada de `.env` com segredo no repositório.\n- Erros para o cliente com `HttpsError` e o código adequado; detalhes internos só no log.\n## Gatilhos\n- Gatilhos idempotentes: use `event.id` para não processar o mesmo evento duas vezes (a entrega é \"pelo menos uma vez\").\n- Nunca escreva no documento que dispara a função sem uma condição de parada (loop infinito e custo).\n- Trabalho longo em filas (Cloud Tasks) com retry; timeout e memória definidos por função.\n## Operação\n- Logs estruturados com o `logger` de `firebase-functions`, sem dados pessoais.\n- `minInstances` só onde o cold start prejudica a experiência (é custo fixo).\n- Testes com o emulador e `firebase-functions-test`; deploy só pelo CI (`firebase deploy --only functions`).\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"fb-client":{"name":"App cliente + Auth","summary":"SDK modular no app, Auth centralizado, listeners limpos e Hosting.","content":"# Convenções Firebase — app cliente + Auth\n## SDK no app\n- Imports modulares e específicos para manter o bundle pequeno; serviços vindos de `lib/firebase.ts`.\n- Em desenvolvimento, conecte aos emuladores (`connectFirestoreEmulator`, `connectAuthEmulator`) por variável de ambiente.\n- Cache offline com `initializeFirestore(app, { localCache: persistentLocalCache() })` quando o app precisa funcionar sem rede.\n## Auth\n- Um único `onAuthStateChanged` na raiz do app, com o usuário exposto por contexto/store e cancelado ao desmontar.\n- Papéis lidos das custom claims (`getIdTokenResult()`) só para montar a interface; a permissão real está nas rules.\n- Depois de mudar claims no servidor, force a renovação do token (`getIdToken(true)`).\n## Dados em tela\n- Todo `onSnapshot` guarda o `unsubscribe` e o chama ao sair da tela.\n- Erros tratados pelo código (`permission-denied`, `unavailable`, `auth/invalid-credential`) com mensagens em português.\n- Estados de carregamento, vazio e erro em toda lista vinda do Firestore.\n## Hosting\n- `firebase.json` com headers de segurança e cache (assets com hash `immutable`, `index.html` sem cache) e rewrites de SPA.\n- Preview channels (`firebase hosting:channel:deploy`) para revisar cada PR.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."}}},"frontend":{"label":"Frontend (geral)","templates":{"fe-components":{"name":"Componentes + BEM","summary":"Componentes pequenos, CSS BEM e estados completos.","content":"# Convenções Frontend — componentes\n## Nomenclatura\n- Componentes em `PascalCase` (`OrderCard`); arquivos na mesma grafia do componente.\n- Variáveis/funções em `camelCase`; handlers com prefixo `handle` (`handleSubmit`) e props de evento com `on` (`onSubmit`).\n- Booleanos com `is/has/should` (`isLoading`, `hasError`); constantes `UPPER_SNAKE_CASE`.\n- CSS em BEM: `.order-card`, `.order-card__title`, `.order-card--highlighted`.\n## Padrões\n- Todo componente de dados cobre estados: carregando, vazio, erro e sucesso.\n- Componentes de apresentação sem chamada de API; dados entram por props.\n- HTML semântico primeiro; ARIA só quando o HTML não resolve.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto."},"fe-ds":{"name":"Design system first","summary":"Tokens, componentes do DS e zero valores mágicos.","content":"# Convenções Frontend — design system first\n- Use somente componentes e tokens do design system; nada de cores, espaçamentos ou fontes soltas.\n- Tokens semânticos (`--color-surface`, `--space-3`), nunca valores brutos.\n- Componente novo só depois de verificar o catálogo; documente no Storybook.\n- Variantes por props (`variant`, `size`), não por classes ad hoc."},"fe-perf":{"name":"Performance first","summary":"Orçamento de bundle, lazy loading e Core Web Vitals.","content":"# Convenções Frontend — performance first\n- Orçamento: JS inicial ≤ 170 KB gzip; imagens responsivas (`srcset`) e modernas (AVIF/WebP).\n- Code splitting por rota; componentes pesados com lazy loading.\n- Metas: LCP < 2,5 s, INP < 200 ms, CLS < 0,1; meça antes e depois.\n- Evite re-renderizações: memorize apenas com medição que justifique."},"fe-tailwind":{"name":"Utility-first (Tailwind)","summary":"Classes utilitárias, tema centralizado e componentes extraídos.","content":"# Convenções Frontend — utility-first\n- Tailwind com tema em `tailwind.config` (cores, espaçamentos, fontes); nada de valores arbitrários soltos.\n- Ordem de classes pelo plugin oficial (prettier-plugin-tailwindcss).\n- Padrão repetido 3 vezes vira componente; `@apply` só em casos pontuais."}}},"vanilla":{"label":"Frontend HTML + CSS + JS","templates":{"van-esm":{"name":"ES modules + BEM","summary":"Módulos nativos, BEM e JS sem framework.","content":"# Convenções Frontend vanilla — ES modules + BEM\n## HTML\n- HTML5 semântico (`header`, `main`, `nav`, `section`, `button`); atributos em minúsculas e aspas duplas.\n- `id` só para âncoras e rótulos; estilo e JS por classes/`data-*` (`data-action=\"save\"`).\n## CSS\n- BEM: `.card`, `.card__title`, `.card--active`; estados com `.is-open`, `.is-loading`.\n- Variáveis CSS em `:root` (`--color-primary`); mobile first com `min-width`.\n- Indentação de 2 espaços; uma declaração por linha; propriedades agrupadas (layout → caixa → tipografia → visual).\n## JavaScript\n- `<script type=\"module\">`; módulos em `kebab-case.js`; sem variáveis globais.\n- `const` por padrão, `let` quando reatribuir; nunca `var`.\n- Funções: `camelCase` com verbo (`renderList`, `toggleMenu`); handlers `handleClick`; seletores em constantes (`const SELECTORS = {...}`).\n- Delegação de eventos no contêiner; manipule o DOM em lote (fragmentos).\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto."},"van-wc":{"name":"Web Components","summary":"Custom elements, Shadow DOM e eventos customizados.","content":"# Convenções Frontend vanilla — Web Components\n- Custom elements com prefixo do projeto e hífen: `<app-order-card>`; classe `AppOrderCard`.\n- Atributos refletidos em `kebab-case`, propriedades em `camelCase`.\n- Shadow DOM para encapsular estilo; partes expostas com `::part()`.\n- Comunicação por `CustomEvent` com nome `app-order-selected` e `bubbles: true, composed: true`."},"van-progressive":{"name":"Progressive enhancement","summary":"Funciona sem JS; JS apenas melhora.","content":"# Convenções Frontend vanilla — progressive enhancement\n- A página funciona com HTML e CSS; JS adiciona comportamento, nunca é requisito.\n- Formulários com `action`/`method` reais; interceptação opcional via JS.\n- Feature detection (`if ('IntersectionObserver' in window)`), nunca user agent."},"van-tailwind":{"name":"HTML + Tailwind + JS","summary":"Markup semântico com utilitários e JS modular.","content":"# Convenções Frontend vanilla — HTML + Tailwind\n- HTML semântico com utilitários Tailwind; componentes repetidos em partials/templates.\n- JS em módulos ES com `data-*` como gancho, nunca classes utilitárias.\n- Tema no `tailwind.config`; sem cores fora da paleta."}}},"react":{"label":"Frontend React","templates":{"react-hooks":{"name":"Hooks + TypeScript","summary":"Componentes funcionais tipados e hooks customizados.","content":"# Convenções React — hooks + TypeScript\n## Nomenclatura\n- Componentes `PascalCase` em arquivos `OrderCard.tsx`; um componente exportado por arquivo.\n- Hooks com prefixo `use` (`useOrders`) em `hooks/useOrders.ts`.\n- Props tipadas como `type OrderCardProps = {...}`; handlers `handleX`, props de evento `onX`.\n- Booleanos `is/has/should`; constantes `UPPER_SNAKE_CASE` fora do componente.\n## Padrões\n- Somente componentes funcionais; estado local mínimo; derive em vez de duplicar.\n- Efeitos só para sincronizar com sistemas externos; dados remotos com TanStack Query.\n- Keys estáveis (ids), nunca índice do array quando a lista muda.\n- Estilos com CSS Modules (`OrderCard.module.css`) ou o padrão do projeto.\n## Formatação\n- Indentação de **2 espaços**, sem tabs; ponto e vírgula sempre; aspas simples em JS/TS.\n- Linhas com até 100 colunas; vírgula final (trailing comma) em listas multilinha.\n- Um export principal por arquivo; imports ordenados: nativos → pacotes → aliases internos → relativos, separados por linha em branco.\n- Nada de código comentado ou `console.log` esquecido; use o logger do projeto.\n## Testes\n- Todo comportamento novo ou corrigido vem com teste.\n- Nome do teste descreve o comportamento: `should <resultado> when <condição>`.\n- Padrão AAA (Arrange, Act, Assert); um motivo de falha por teste; sem dependência de ordem."},"react-fsd":{"name":"Feature-sliced design","summary":"Camadas app/pages/widgets/features/entities/shared.","content":"# Convenções React — Feature-sliced design\n- Camadas: `app/`, `pages/`, `widgets/`, `features/`, `entities/`, `shared/`; importe só de camadas abaixo.\n- Cada slice expõe API pública por `index.ts`; nada de import profundo.\n- Segmentos por slice: `ui/`, `model/`, `api/`, `lib/`.\n- Nomes de features no formato verbo-substantivo: `features/add-to-cart`."},"react-atomic":{"name":"Atomic design","summary":"atoms, molecules, organisms, templates e pages.","content":"# Convenções React — Atomic design\n- Pastas `atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`.\n- Átomos sem estado de negócio; organismos podem ter estado de UI; dados só em pages.\n- Cada componente com story e teste de acessibilidade básico."},"react-redux":{"name":"React + Redux Toolkit","summary":"Slices, RTK Query e selectors tipados.","content":"# Convenções React — Redux Toolkit\n- Um slice por domínio em `features/<dominio>/<dominio>Slice.ts`; actions no formato `dominio/acao`.\n- Dados remotos com RTK Query (`ordersApi`); nada de thunk manual para CRUD.\n- Hooks tipados `useAppDispatch`/`useAppSelector`; selectors com prefixo `select`.\n- Estado da store só com dados serializáveis."},"react-tailwind":{"name":"React + Tailwind","summary":"Componentes com utilitários, variantes via cva e tema central.","content":"# Convenções React — Tailwind\n- Variantes com `class-variance-authority` (`buttonVariants`) e `cn()` para mesclar classes.\n- Nada de estilos inline; tokens no tema do Tailwind.\n- Componentes base em `components/ui/`, compostos em `components/`."}}},"angular":{"label":"Frontend Angular","templates":{"ng-signals":{"name":"Standalone + Signals","summary":"Componentes standalone, signals e OnPush.","content":"# Convenções Angular — standalone + signals\n- Style guide oficial: arquivos `order-card.component.ts`, `orders.service.ts`, `auth.guard.ts`.\n- Classes com sufixo do tipo: `OrderCardComponent`, `OrdersService`; seletores com prefixo `app-`.\n- Componentes standalone com `ChangeDetectionStrategy.OnPush`.\n- Estado com `signal`, `computed` e `effect`; `input()`/`output()` em vez de decorators.\n- Injeção com `inject()`; serviços `providedIn: 'root'` quando globais.\n- Formulários reativos tipados; sem lógica no template além de exibição."},"ng-ngrx":{"name":"NgRx (estado global)","summary":"Store, actions, reducers, effects e selectors.","content":"# Convenções Angular — NgRx\n- Actions com `createActionGroup({ source: 'Orders', events: {...} })`.\n- Reducers puros; efeitos para I/O; selectors memorizados com prefixo `select`.\n- Feature state por domínio; nada de estado derivado guardado na store."},"ng-modules":{"name":"Módulos clássicos","summary":"NgModules por feature com lazy loading.","content":"# Convenções Angular — módulos clássicos\n- `CoreModule` (singletons), `SharedModule` (componentes reutilizáveis), módulos de feature lazy.\n- RxJS: sufixo `$` em observables; `async` pipe em vez de `subscribe` manual."},"ng-material":{"name":"Angular Material","summary":"Componentes Material, tema customizado e CDK.","content":"# Convenções Angular — Angular Material\n- Use componentes do Material/CDK antes de criar novos; tema definido em um único arquivo SCSS.\n- Densidade e tipografia pelo tema, nunca por overrides locais.\n- Diálogos e snackbars via serviços dedicados (`DialogService`)."}}},"vue":{"label":"Frontend Vue","templates":{"vue-composition":{"name":"Composition API + TS","summary":"<script setup lang=\"ts\">, composables e Pinia.","content":"# Convenções Vue — Composition API + TypeScript\n- SFC com `<script setup lang=\"ts\">`; componentes `PascalCase` com nome multi-palavra (`OrderCard.vue`).\n- Composables com prefixo `use` em `composables/useOrders.ts`.\n- Props com `defineProps<Props>()` e eventos com `defineEmits`; eventos em `kebab-case`.\n- Estado global com Pinia: stores `useOrdersStore`.\n- Ordem do SFC: `<script>`, `<template>`, `<style scoped>`."},"vue-nuxt":{"name":"Nuxt","summary":"Convenções de pastas Nuxt e server routes.","content":"# Convenções Vue — Nuxt\n- Pastas Nuxt: `pages/`, `components/`, `composables/`, `server/api/`; auto-imports sem caminhos manuais.\n- Dados com `useFetch`/`useAsyncData` e chaves estáveis.\n- Runtime config para variáveis de ambiente."},"vue-options":{"name":"Options API","summary":"Ordem de opções padronizada.","content":"# Convenções Vue — Options API\n- Ordem: `name`, `components`, `props`, `emits`, `data`, `computed`, `watch`, ciclo de vida, `methods`.\n- Props sempre com tipo e default."},"vue-tailwind":{"name":"Vue + Tailwind","summary":"SFC com utilitários e componentes base.","content":"# Convenções Vue — Tailwind\n- Utilitários no template; variantes centralizadas em composables ou objetos de classes.\n- Componentes base com prefixo `Base` (`BaseButton.vue`)."}}},"next":{"label":"Frontend Next.js","templates":{"next-app":{"name":"App Router","summary":"Server Components por padrão e route handlers.","content":"# Convenções Next.js — App Router\n- Server Components por padrão; `'use client'` só em folhas interativas.\n- Rotas em `app/` com `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`; segmentos em `kebab-case`.\n- Busca de dados no servidor com cache/revalidate explícitos.\n- Metadata via `generateMetadata`; imagens com `next/image`."},"next-pages":{"name":"Pages Router","summary":"getServerSideProps/getStaticProps e API routes.","content":"# Convenções Next.js — Pages Router\n- Páginas em `pages/`; dados via `getStaticProps` (preferido) ou `getServerSideProps`.\n- API routes finas em `pages/api/` delegando para services."},"next-fullstack":{"name":"Full-stack (Server Actions)","summary":"Server Actions com validação e revalidação.","content":"# Convenções Next.js — full-stack\n- Server Actions em arquivos `actions.ts` com `'use server'` e validação Zod.\n- Após mutação, `revalidatePath`/`revalidateTag`; nunca exponha segredos ao client."},"next-shadcn":{"name":"Next.js + Tailwind + shadcn/ui","summary":"App Router com componentes shadcn e tema em CSS variables.","content":"# Convenções Next.js — Tailwind + shadcn/ui\n- Componentes shadcn em `components/ui/` sem editar a API pública; customização via variantes.\n- Tema em CSS variables (`--primary`, `--background`) com suporte a dark mode.\n- Server Components por padrão; formulários com react-hook-form + Zod."}}},"dba":{"label":"Banco de dados","templates":{"db-postgres":{"name":"PostgreSQL","summary":"snake_case, constraints explícitas e índices justificados.","content":"# Convenções de banco — PostgreSQL\n- Tabelas no plural em `snake_case` (`order_items`); colunas `snake_case`; PK `id` (`uuid` ou `bigint identity`).\n- FKs `<tabela_singular>_id` com constraint nomeada `fk_<tabela>_<coluna>`; índices `idx_<tabela>_<colunas>`.\n- `created_at`/`updated_at` `timestamptz` em toda tabela; dinheiro em `numeric(12,2)`.\n- Constraints (`NOT NULL`, `CHECK`, `UNIQUE`) no banco, não só na aplicação.\n- Índice novo só com `EXPLAIN ANALYZE` que o justifique; `CREATE INDEX CONCURRENTLY` em produção.\n- SQL em maiúsculas para palavras-chave, uma cláusula por linha."},"db-mysql":{"name":"MySQL / MariaDB","summary":"InnoDB, utf8mb4 e chaves consistentes.","content":"# Convenções de banco — MySQL / MariaDB\n- InnoDB e `utf8mb4` em todas as tabelas; nomes `snake_case` no plural.\n- PK `BIGINT UNSIGNED AUTO_INCREMENT`; FKs indexadas.\n- Evite `SELECT *`; paginação por chave (keyset) em tabelas grandes."},"db-nosql":{"name":"NoSQL (MongoDB / Redis)","summary":"Modelagem por acesso, TTL e chaves nomeadas.","content":"# Convenções de banco — NoSQL\n## MongoDB\n- Coleções no plural `camelCase`; campos `camelCase`; modele pelo padrão de acesso (embed vs reference).\n- Índices para toda consulta frequente; schema validation na coleção.\n## Redis\n- Chaves no formato `<app>:<entidade>:<id>:<campo>`; TTL obrigatório em cache.\n- Nada de `KEYS *` em produção; use `SCAN`."},"db-sqlserver":{"name":"SQL Server","summary":"Schemas por domínio, PascalCase e procedures versionadas.","content":"# Convenções de banco — SQL Server\n- Schemas por domínio (`sales.Orders`); tabelas e colunas em `PascalCase`.\n- PK `Id` `INT IDENTITY` ou `UNIQUEIDENTIFIER` com `NEWSEQUENTIALID()`.\n- Procedures com prefixo `usp_` versionadas no repositório; nada de SQL dinâmico sem parâmetros."},"db-sqlite":{"name":"SQLite","summary":"PRAGMAs por conexão, um escritor por vez, migrações por user_version e backup seguro.","content":"# Convenções de banco — SQLite\n- Toda conexão abre com `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000` e `synchronous = NORMAL`.\n- Tabelas no plural em `snake_case`; PK `id INTEGER PRIMARY KEY` (alias do rowid), ou UUID/ULID em `TEXT` quando o id nasce fora do banco (apps offline, réplicas); tabelas `STRICT` quando a versão permitir.\n- Datas em ISO 8601 (`TEXT`) ou epoch em `INTEGER`, um formato só por projeto; dinheiro em centavos (`INTEGER`), nunca `REAL`.\n- Migrações numeradas e versionadas no repositório, controladas por `PRAGMA user_version` ou tabela de migrações; quando o `ALTER TABLE` não basta, recrie a tabela (criar, copiar, trocar) dentro de uma transação.\n- Escritas em transações explícitas (`BEGIN IMMEDIATE`), um escritor por vez; leituras concorrentes ficam com o WAL. Escritas em lote numa transação só.\n- Índice para cada consulta frequente, conferido com `EXPLAIN QUERY PLAN`; FTS5 para busca textual e JSON (`json_extract`) só para dados de fato semiestruturados.\n- Backup pela API de backup ou `VACUUM INTO`, nunca copiando o arquivo com o banco aberto; em produção, Litestream ou a réplica da plataforma (Turso, D1).\n- Na borda e no aparelho: conheça os limites da plataforma (tamanho, transações, consistência das réplicas) e teste as migrações com um banco antigo de verdade."},"db-modeling":{"name":"Modelagem de dados","summary":"Normalização, invariantes no banco e documentação do modelo.","content":"# Convenções de banco — modelagem\n- Normalize até a 3FN; desnormalize só com medição que justifique.\n- Diagrama ER atualizado a cada migração (Mermaid `erDiagram`).\n- Soft delete apenas quando exigido, com `deleted_at` e índices parciais."}}},"devops":{"label":"DevOps / Cloud","templates":{"ops-k8s":{"name":"Containers & Kubernetes","summary":"Imagens mínimas, manifests declarativos e probes.","content":"# Convenções DevOps — containers e Kubernetes\n- Dockerfile multi-stage, imagem base mínima fixada por versão, usuário não root.\n- Tags imutáveis (sha ou semver), nunca `latest` em produção.\n- Manifests com `requests/limits`, `livenessProbe` e `readinessProbe`.\n- Labels padrão `app.kubernetes.io/*`; namespaces por ambiente.\n- Segredos via Secret/External Secrets, nunca no repositório."},"ops-iac":{"name":"Infra como código (Terraform)","summary":"Módulos, state remoto e plan revisado.","content":"# Convenções DevOps — Terraform\n- Recursos e variáveis em `snake_case`; módulos por componente em `modules/<nome>`.\n- State remoto com lock; workspaces ou diretórios por ambiente.\n- `terraform fmt` e `validate` no CI; `plan` anexado ao PR antes do `apply`.\n- Tags obrigatórias: `project`, `env`, `owner`; menor privilégio em IAM."},"ops-cicd":{"name":"CI/CD (GitHub Actions)","summary":"Pipelines rápidos, cache e deploy por ambiente.","content":"# Convenções DevOps — CI/CD\n- Workflows em `.github/workflows/<acao>.yml`; jobs pequenos e nomeados.\n- Ordem: lint → testes → build → scan de segurança → deploy.\n- Actions fixadas por SHA; segredos só em environments protegidos.\n- Deploy de produção com aprovação manual e rollback documentado."},"ops-serverless":{"name":"Serverless (AWS Lambda)","summary":"Funções empacotadas, IAM mínimo e observabilidade por função.","content":"# Convenções DevOps — serverless\n- Infra da função no mesmo repositório (SAM/Serverless/CDK); um stack por serviço.\n- Papel IAM por função com o mínimo de permissões.\n- Logs estruturados, traces (X-Ray/OTel) e alarmes de erro e duração por função."},"ops-sre":{"name":"SRE / observabilidade","summary":"SLOs, error budget, alertas acionáveis e runbooks.","content":"# Convenções DevOps — SRE\n- Todo serviço com SLI/SLO definidos e error budget acompanhado.\n- Alertas acionáveis com link para runbook; nada de alerta sem dono.\n- Postmortems sem culpados em até 5 dias após incidente."}}},"qa":{"label":"QA / Testes","templates":{"qa-pyramid":{"name":"Pirâmide de testes","summary":"Muitos unitários, alguns de integração, poucos E2E.","content":"# Convenções QA — pirâmide de testes\n- Proporção alvo: 70% unitários, 20% integração, 10% E2E.\n- Testes determinísticos: sem dependência de horário, rede ou ordem; use fakes e relógio controlado.\n- Nome: `should <resultado> when <condição>`; padrão AAA.\n- Cobertura não é meta; todo bug corrigido ganha teste de regressão.\n- Relate cada falha com passos, esperado, obtido e evidência."},"qa-bdd":{"name":"BDD / Gherkin","summary":"Cenários executáveis a partir dos critérios do PRD.","content":"# Convenções QA — BDD\n- Um arquivo `.feature` por história; cenários em português (`Funcionalidade`, `Cenário`, `Dado`, `Quando`, `Então`).\n- Steps reutilizáveis e declarativos (o quê, não como).\n- Tags `@smoke`, `@regressao`, `@bloqueante`."},"qa-e2e":{"name":"E2E (Playwright)","summary":"Seletores por papel, page objects e dados isolados.","content":"# Convenções QA — E2E com Playwright\n- Seletores por papel e rótulo (`getByRole`, `getByLabel`), nunca por classe CSS.\n- Page objects `OrdersPage` com métodos de intenção (`createOrder`).\n- Cada teste cria e limpa seus dados; nada de dependência entre testes.\n- Traces e screenshots em falha; testes `@smoke` rodam em todo PR."},"qa-api":{"name":"Testes de API / contrato","summary":"Contratos consumidor-provedor e validação de schema.","content":"# Convenções QA — API e contrato\n- Cada endpoint com testes de sucesso, validação (422), autorização (401/403) e não encontrado (404).\n- Respostas validadas contra o schema OpenAPI.\n- Contratos consumidor-provedor (Pact) para integrações entre serviços."},"qa-perf":{"name":"Performance e carga","summary":"Metas de latência, cenários realistas e comparação com a linha de base.","content":"# Convenções QA — performance\n- Cenários com k6/Gatling baseados em tráfego real; aquecimento antes da medição.\n- Metas p95/p99 definidas antes do teste; resultado comparado com a linha de base.\n- Relate gargalo, evidência (gráfico/métrica) e recomendação."}}},"mobile":{"label":"Mobile","templates":{"mob-flutter":{"name":"Flutter / Dart","summary":"Effective Dart, widgets pequenos e estado previsível.","content":"# Convenções Mobile — Flutter\n- Effective Dart: `lowerCamelCase` para membros, `UpperCamelCase` para tipos, arquivos `snake_case.dart`.\n- Widgets pequenos e `const` sempre que possível; lógica fora da árvore de widgets.\n- Estado com Riverpod/BLoC conforme o projeto; um estado imutável por tela.\n- `dart format` e `flutter analyze` sem avisos."},"mob-rn":{"name":"React Native","summary":"Componentes tipados, navegação e estilos por StyleSheet.","content":"# Convenções Mobile — React Native\n- Componentes funcionais em TypeScript; telas com sufixo `Screen` (`OrdersScreen`).\n- Estilos com `StyleSheet.create` no fim do arquivo; sem valores mágicos (tema).\n- Navegação tipada (React Navigation) com parâmetros declarados.\n- Teste em iOS e Android; trate safe areas e teclado."},"mob-native":{"name":"Nativo (Swift / Kotlin)","summary":"SwiftUI e Jetpack Compose com arquitetura MVVM.","content":"# Convenções Mobile — nativo\n- iOS: Swift API Design Guidelines, SwiftUI + MVVM, `camelCase` para membros, tipos `UpperCamelCase`.\n- Android: Kotlin coding conventions, Jetpack Compose + ViewModel, coroutines com `viewModelScope`.\n- Camada de dados com repositórios; nada de chamadas de rede em views."},"mob-expo":{"name":"Expo (React Native)","summary":"Expo Router, EAS e bibliotecas compatíveis.","content":"# Convenções Mobile — Expo\n- Navegação com Expo Router (`app/`), telas em arquivos por rota.\n- Builds e updates via EAS; variáveis por ambiente em `app.config.ts`.\n- Prefira bibliotecas do SDK Expo antes de módulos nativos."}}},"security":{"label":"Segurança","templates":{"sec-owasp":{"name":"OWASP Top 10","summary":"Revisão guiada pelo OWASP Top 10 e ASVS.","content":"# Convenções de segurança — OWASP\n- Revise cada mudança contra o OWASP Top 10 e registre o item avaliado.\n- Entrada sempre validada; consultas parametrizadas; saída escapada no contexto certo.\n- Segredos nunca em código ou logs; rotação documentada.\n- Dependências com vulnerabilidade conhecida bloqueiam o merge.\n- Achados classificados por severidade (Crítica/Alta/Média/Baixa) com recomendação."},"sec-ssdlc":{"name":"Secure SDLC","summary":"Ameaças modeladas, SAST/DAST e gates no CI.","content":"# Convenções de segurança — Secure SDLC\n- Modelagem de ameaças (STRIDE) para toda feature que toca dados sensíveis.\n- SAST e varredura de dependências no CI; DAST em homologação.\n- Pentest só em escopo autorizado e documentado."},"sec-iam":{"name":"IAM / Zero trust","summary":"Menor privilégio, MFA e tokens de curta duração.","content":"# Convenções de segurança — IAM / zero trust\n- Menor privilégio por padrão; permissões revisadas a cada mudança.\n- OAuth 2.1/OIDC; tokens de acesso curtos, refresh com rotação.\n- Senhas com Argon2id; MFA para contas administrativas."},"sec-lgpd":{"name":"LGPD / privacidade","summary":"Minimização de dados, bases legais e direitos do titular.","content":"# Convenções de segurança — LGPD\n- Colete só o necessário; cada dado pessoal com finalidade e base legal documentadas.\n- Dados sensíveis criptografados em repouso e mascarados em logs.\n- Fluxos para acesso, correção e exclusão a pedido do titular."}}},"data":{"label":"Dados","templates":{"data-elt":{"name":"ELT / dbt","summary":"Camadas staging/intermediate/marts e testes de dados.","content":"# Convenções de dados — ELT / dbt\n- Camadas: `staging` (`stg_`), `intermediate` (`int_`), `marts` (`fct_`, `dim_`).\n- Modelos e colunas em `snake_case`; chaves `<entidade>_id`.\n- Testes `unique`/`not_null`/`relationships` em toda chave; documentação de colunas.\n- Pipelines idempotentes e reprocessáveis."},"data-stream":{"name":"Streaming (Kafka)","summary":"Tópicos nomeados, schemas versionados e idempotência.","content":"# Convenções de dados — streaming\n- Tópicos `<dominio>.<entidade>.<evento>.v<N>`; schemas no registry (Avro/Protobuf).\n- Consumidores idempotentes com commit após processamento; DLQ para falhas.\n- Chave de partição definida pelo agregado."},"data-analytics":{"name":"Analytics / BI","summary":"Métricas definidas uma vez e dashboards rastreáveis.","content":"# Convenções de dados — analytics\n- Métricas com definição única (camada semântica); nomes `<metrica>_<granularidade>`.\n- Todo dashboard indica fonte, atualização e dono."},"data-quality":{"name":"Qualidade de dados","summary":"Contratos de dados, validações e alertas de anomalia.","content":"# Convenções de dados — qualidade\n- Contratos de dados entre produtores e consumidores (schema, frequência, dono).\n- Validações automáticas (Great Expectations/dbt tests) em toda carga.\n- Anomalias de volume e frescor geram alerta para o dono do dataset."}}},"design":{"label":"Design","templates":{"ds-tokens":{"name":"Design tokens","summary":"Tokens semânticos e componentes documentados.","content":"# Convenções de design — tokens\n- Tokens em três níveis: primitivos → semânticos → componente.\n- Nomes `<categoria>/<papel>/<estado>` (ex.: `color/surface/hover`).\n- Componentes com variantes documentadas e specs de espaçamento."},"ds-a11y":{"name":"Acessibilidade first","summary":"Contraste, foco visível e fluxos por teclado.","content":"# Convenções de design — acessibilidade first\n- Contraste mínimo 4,5:1 (texto) e 3:1 (componentes).\n- Estados de foco visíveis e ordem de tabulação desenhada.\n- Alvos de toque ≥ 44×44 px."},"ds-mobile":{"name":"Mobile first","summary":"Layouts a partir de 360 px e breakpoints claros.","content":"# Convenções de design — mobile first\n- Frames a partir de 360 px; breakpoints 360/768/1280.\n- Handoff no Figma com auto layout, nomes de camadas e tokens aplicados."},"ds-ux-writing":{"name":"UX writing","summary":"Textos claros, tom consistente e microcopy acionável.","content":"# Convenções de design — UX writing\n- Frases curtas, voz ativa e tratamento por \"você\".\n- Botões com verbo de ação (\"Salvar pedido\"), nunca \"OK\" genérico.\n- Mensagens de erro dizem o que houve e como resolver."}}},"docs":{"label":"Documentação","templates":{"docs-diataxis":{"name":"Diátaxis","summary":"Tutoriais, guias, referência e explicação.","content":"# Convenções de documentação — Diátaxis\n- Separe tutoriais, guias práticos, referência e explicações em pastas distintas.\n- Títulos no imperativo para guias (\"Configure o ambiente\").\n- Exemplos copiáveis e testados; comandos em blocos de código."},"docs-api":{"name":"Docs de API (OpenAPI)","summary":"Referência gerada do contrato com exemplos.","content":"# Convenções de documentação — API\n- Referência gerada do OpenAPI; todo endpoint com exemplo de requisição, resposta e erros.\n- Descrições em português claro; campos com tipo, formato e obrigatoriedade."},"docs-readme":{"name":"README padrão","summary":"Visão geral, requisitos, instalação e uso.","content":"# Convenções de documentação — README\n- Seções: **Visão geral · Requisitos · Instalação · Uso · Configuração · Testes · Contribuição**.\n- Changelog no formato Keep a Changelog; versões em SemVer."},"docs-release":{"name":"Changelog e release notes","summary":"Keep a Changelog, SemVer e notas voltadas ao usuário.","content":"# Convenções de documentação — releases\n- `CHANGELOG.md` no formato Keep a Changelog: Added, Changed, Deprecated, Removed, Fixed, Security.\n- Versões em SemVer; release notes em linguagem de usuário, com impacto e ação necessária."}}},"general":{"label":"Geral","templates":{"gen-clean":{"name":"Clean Code","summary":"Nomes expressivos, funções pequenas e sem duplicação.","content":"# Convenções gerais — Clean Code\n- Nomes revelam intenção; nada de abreviações obscuras.\n- Funções pequenas com um único propósito e no máximo 3 parâmetros.\n- Sem duplicação (DRY), mas sem abstração prematura.\n- Siga o estilo existente do repositório acima de qualquer preferência pessoal.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"gen-pragmatic":{"name":"Pragmático","summary":"Simplicidade, entrega rápida e dívidas registradas.","content":"# Convenções gerais — pragmático\n- A solução mais simples que atende aos critérios de aceitação.\n- Dívida técnica aceita só com registro (TODO com dono e motivo).\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"gen-strict":{"name":"Estrito / revisão","summary":"Checklists, lint sem avisos e revisão obrigatória.","content":"# Convenções gerais — estrito\n- Lint e formatador sem avisos; testes passando antes de qualquer entrega.\n- Toda mudança acompanha descrição, evidência de teste e plano de rollback.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."},"gen-tdd":{"name":"TDD","summary":"Teste primeiro, ciclo vermelho → verde → refatora.","content":"# Convenções gerais — TDD\n- Escreva o teste que falha antes do código de produção.\n- Implemente o mínimo para passar; refatore com os testes verdes.\n- Commits pequenos a cada ciclo concluído.\n## Entregas\n- Mudanças pequenas e revisáveis; um assunto por commit.\n- Relate arquivos alterados, como validou e riscos conhecidos.\n- Não invente resultados de execução: se não rodou, diga que não rodou."}}}},"groups":{"style":"Estilo de código","quality":"Qualidade de código","architecture":"Arquitetura","tests":"Testes","delivery":"Git & entrega","security":"Segurança","frontend":"Frontend & UX","backend":"Backend & APIs","data":"Dados","ops":"Operação","comms":"Comunicação"},"subsets":{"commits":{"name":"Commits convencionais","tags":"git commit mensagem conventional","desc":"Formato tipo(escopo): descrição para todas as mensagens.","content":"- Mensagens no formato `tipo(escopo): descrição` — tipos `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `ci`.\n- Descrição no imperativo, minúscula, sem ponto final, até 72 caracteres.\n- Mudança incompatível: `!` após o tipo e rodapé `BREAKING CHANGE:`."},"unit-tests":{"name":"Testes unitários (Vitest / Jest)","tags":"teste unitario vitest jest mock","desc":"Onde ficam, como nomear e o que mockar.","content":"- Arquivos `*.test.ts` ao lado do código testado.\n- `describe` com o nome da unidade; `it('should ... when ...')`.\n- Mocks só nas bordas (rede, relógio, banco); sem mock do que está sendo testado.\n- Um comportamento por teste; cobertura mínima de caminhos felizes e de erro."},"clean-arch":{"name":"Clean Architecture","tags":"arquitetura camadas dominio casos de uso","desc":"Dependências apontando para o domínio.","content":"- Dependências sempre apontam para o domínio; domínio não conhece framework nem banco.\n- Casos de uso com entrada e saída explícitas; um caso de uso por arquivo.\n- Adaptadores implementam interfaces definidas pelo núcleo."},"solid":{"name":"SOLID","tags":"principios oop design orientacao a objetos","desc":"Responsabilidade única e abstrações nas fronteiras.","content":"- Uma responsabilidade por classe/módulo; extensão por composição.\n- Dependa de abstrações nas fronteiras; interfaces pequenas e específicas."},"errors":{"name":"Tratamento de erros","tags":"erro excecao exception tratamento","desc":"Códigos estáveis e conversão de erros na borda.","content":"- Erros de domínio com `code` estável e mensagem clara; nunca engula exceções.\n- Converta erros na borda (HTTP, fila) para o formato público; detalhes internos só no log.\n- Mensagens para o usuário em português, acionáveis."},"logs":{"name":"Logs estruturados","tags":"log logging json monitoramento","desc":"Logs em JSON, níveis e o que nunca registrar.","content":"- Logs em JSON com `level`, `message`, `timestamp`, `correlationId` e contexto.\n- Níveis: `error` (ação necessária), `warn` (degradação), `info` (eventos de negócio), `debug` (diagnóstico).\n- Nunca registre segredos, tokens ou dados pessoais."},"security-owasp":{"name":"Segurança (OWASP)","tags":"owasp vulnerabilidade injecao xss seguranca","desc":"Validação de entrada, autorização e saída escapada.","content":"- Valide e normalize toda entrada; consultas parametrizadas; saída escapada.\n- Autorização checada no servidor em toda operação.\n- Sem segredos no código; dependências atualizadas e verificadas."},"a11y":{"name":"Acessibilidade (WCAG 2.2 AA)","tags":"acessibilidade wcag aria leitor de tela teclado","desc":"WCAG 2.2 AA: semântica, teclado e contraste.","content":"- HTML semântico; todo controle com nome acessível; imagens com `alt` significativo.\n- Navegação completa por teclado com foco visível; sem armadilhas de foco.\n- Contraste AA; não dependa só de cor para transmitir informação.\n- Anuncie mudanças dinâmicas com `aria-live` quando necessário."},"web-perf":{"name":"Performance web","tags":"performance web vitals lcp bundle velocidade","desc":"Metas de Core Web Vitals e peso de página.","content":"- Metas: LCP < 2,5 s, INP < 200 ms, CLS < 0,1.\n- Imagens com dimensões definidas e lazy loading abaixo da dobra.\n- Divida o bundle por rota; carregue scripts de terceiros com `defer`."},"i18n":{"name":"Internacionalização (i18n)","tags":"traducao idioma localizacao intl internacionalizacao","desc":"Textos por chave e formatação por localidade.","content":"- Nenhum texto de interface fixo no código; chaves no formato `area.componente.texto`.\n- Datas, números e moedas formatados com `Intl` conforme a localidade."},"jsdoc":{"name":"Documentação no código (JSDoc / TSDoc)","tags":"documentacao jsdoc tsdoc comentario codigo","desc":"Documentação de funções exportadas.","content":"- Toda função exportada documentada com propósito, parâmetros, retorno e erros lançados.\n- Comentários explicam o porquê, não o quê."},"git-flow":{"name":"Branches e PRs","tags":"git branch pull request pr revisao","desc":"Nomes de branches e tamanho de PR.","content":"- Branches `feature/<id>-descricao`, `fix/<id>-descricao`, `chore/<descricao>`.\n- PR pequeno (idealmente < 400 linhas) com descrição, como testar e screenshots quando houver UI."},"review-checklist":{"name":"Checklist de revisão","tags":"revisao checklist code review qualidade","desc":"Checklist antes de entregar.","content":"- [ ] Critérios de aceitação atendidos\n- [ ] Testes novos/ajustados e passando\n- [ ] Sem segredos, logs de debug ou código morto\n- [ ] Nomes e estrutura seguem este guia\n- [ ] Riscos e pendências registrados na entrega"},"feature-flags":{"name":"Feature flags","tags":"flag release toggle lancamento","desc":"Funcionalidade incompleta atrás de flag com dono.","content":"- Funcionalidade incompleta entra desligada atrás de flag `ff_<area>_<nome>`.\n- Toda flag tem dono e data de remoção."},"observability":{"name":"Observabilidade","tags":"metricas traces slo opentelemetry monitoramento","desc":"Métricas RED, traces e alertas por SLO.","content":"- Métricas RED (rate, errors, duration) por endpoint; traces com OpenTelemetry.\n- Alertas baseados em SLO, não em sintomas isolados."},"api-rest":{"name":"Padrão de API REST","tags":"api rest http endpoint status","desc":"Recursos, status HTTP, paginação e versão.","content":"- Recursos no plural, verbos HTTP corretos e status adequados (201 criação, 204 sem corpo, 409 conflito, 422 validação).\n- Paginação `?page=&pageSize=` ou por cursor; filtros por query string.\n- Versão no caminho (`/v1`); datas em ISO 8601 UTC."},"migrations":{"name":"Migrações seguras","tags":"migracao banco schema sql ddl","desc":"Migrações reversíveis no padrão expand/contract.","content":"- Migrações pequenas, reversíveis e compatíveis com a versão anterior do código (expand → migrate → contract).\n- Nunca renomeie ou remova coluna em uso na mesma entrega.\n- Backfill em lotes; índices criados sem bloquear a tabela."},"ptbr":{"name":"Idioma das entregas (PT-BR)","tags":"idioma portugues linguagem comunicacao","desc":"Português nas entregas, inglês no código.","content":"- Comunicação, documentação e mensagens para o usuário em português do Brasil.\n- Identificadores de código, commits e nomes técnicos em inglês."},"tdd":{"name":"TDD","tags":"teste primeiro tdd red green refactor","desc":"Teste que falha antes do código.","content":"- Escreva o teste que falha antes do código de produção.\n- Faça passar com o mínimo; refatore com os testes verdes."},"integration-tests":{"name":"Testes de integração","tags":"teste integracao banco api testcontainers","desc":"Integrações reais com dependências isoladas.","content":"- Teste integrações com dependências reais em contêiner (Testcontainers) ou fakes oficiais.\n- Cada teste prepara e limpa seus dados; nada de estado compartilhado."},"contract-tests":{"name":"Testes de contrato","tags":"teste contrato pact openapi consumidor provedor","desc":"Consumidor e provedor presos ao mesmo contrato.","content":"- Toda integração entre serviços coberta por contrato (Pact ou schema OpenAPI).\n- Quebra de contrato falha o pipeline do provedor."},"e2e-tests":{"name":"Testes E2E","tags":"teste e2e ponta a ponta playwright cypress","desc":"Fluxos críticos cobertos ponta a ponta.","content":"- Fluxos críticos (login, compra, cadastro) com teste E2E.\n- Seletores por papel/rótulo; nada de esperas fixas (`sleep`)."},"semver":{"name":"Versionamento semântico","tags":"versao semver release pacote","desc":"MAJOR.MINOR.PATCH conforme o impacto.","content":"- MAJOR para quebra de compatibilidade, MINOR para funcionalidade nova, PATCH para correção.\n- Tags `vX.Y.Z` geradas a partir dos commits convencionais."},"changelog":{"name":"Changelog e release notes","tags":"changelog release notes versao historico","desc":"Toda entrega registrada no changelog.","content":"- Atualize o `CHANGELOG.md` (Keep a Changelog) em toda entrega visível ao usuário.\n- Notas de release descrevem impacto e ação necessária."},"secrets":{"name":"Segredos e credenciais","tags":"segredo senha token credencial env vault","desc":"Segredos só em cofre ou variáveis de ambiente.","content":"- Nenhum segredo no código, testes ou logs; use cofre/variáveis de ambiente.\n- `.env` fora do versionamento, com `.env.example` documentado.\n- Segredo vazado é revogado imediatamente."},"lgpd":{"name":"LGPD / dados pessoais","tags":"lgpd privacidade dados pessoais gdpr","desc":"Minimização e proteção de dados pessoais.","content":"- Colete só dados pessoais necessários, com finalidade registrada.\n- Dados pessoais mascarados em logs e ambientes de teste."},"deps":{"name":"Dependências seguras","tags":"dependencia pacote npm vulnerabilidade audit","desc":"Pacotes auditados e fixados.","content":"- Lockfile versionado; dependências novas justificadas na entrega.\n- `audit` sem vulnerabilidades altas/críticas antes do merge."},"responsive":{"name":"Responsivo / mobile first","tags":"responsivo mobile breakpoint layout css","desc":"Layouts a partir do celular.","content":"- Estilos partem do mobile (360 px) e crescem com `min-width`.\n- Nada de largura fixa em contêineres; teste em 360, 768 e 1280 px."},"seo":{"name":"SEO","tags":"seo meta tags indexacao google sitemap","desc":"Metadados, semântica e indexação.","content":"- `title` e `meta description` únicos por página; um `h1` por página.\n- URLs legíveis, `canonical`, sitemap e dados estruturados quando fizer sentido."},"graphql":{"name":"GraphQL","tags":"graphql schema query mutation resolver","desc":"Schema-first, nomes consistentes e paginação.","content":"- Tipos em `PascalCase`, campos em `camelCase`, mutations no formato `verboSubstantivo` (`createOrder`).\n- Paginação por cursor (Connection); erros de negócio no payload da mutation.\n- DataLoader para evitar N+1."},"cache":{"name":"Cache","tags":"cache redis ttl invalidacao performance","desc":"Chaves nomeadas, TTL e invalidação explícita.","content":"- Chaves `<app>:<entidade>:<id>` com TTL sempre definido.\n- Invalidação explícita na escrita; nunca cache de dados sensíveis sem criptografia."},"queues":{"name":"Filas e mensageria","tags":"fila mensageria kafka rabbitmq sqs evento","desc":"Consumidores idempotentes com DLQ.","content":"- Mensagens com id, tipo e versão; consumidores idempotentes.\n- Retentativas com backoff e DLQ monitorada."},"resilience":{"name":"Resiliência","tags":"resiliencia timeout retry circuit breaker falha","desc":"Timeouts, retries e circuit breaker.","content":"- Toda chamada externa com timeout; retry só em operações idempotentes, com backoff e jitter.\n- Circuit breaker em dependências instáveis; degrade com elegância."},"containers":{"name":"Containers","tags":"docker container imagem kubernetes deploy","desc":"Imagens pequenas, seguras e reproduzíveis.","content":"- Dockerfile multi-stage, usuário não root e versão de base fixada.\n- Um processo por contêiner; configuração por variáveis de ambiente."},"data-quality":{"name":"Qualidade de dados","tags":"dados qualidade validacao contrato dataset","desc":"Validação automática em toda carga.","content":"- Validações de nulos, unicidade e faixa em toda carga de dados.\n- Falha de qualidade interrompe a publicação do dataset."},"sql-naming":{"name":"Nomenclatura SQL","tags":"sql nomenclatura tabela coluna indice banco","desc":"Tabelas, colunas, chaves e índices padronizados.","content":"- Tabelas no plural e colunas em `snake_case`; FKs `<entidade>_id`.\n- Índices `idx_<tabela>_<colunas>`, constraints `fk_`, `uq_`, `ck_`."},"refactor":{"name":"Refatoração segura","tags":"refatoracao refactor legado divida tecnica","desc":"Passos pequenos cobertos por testes.","content":"- Refatore em passos pequenos, com testes verdes antes e depois.\n- Nunca misture refatoração e mudança de comportamento no mesmo commit."},"delivery-report":{"name":"Relatório de entrega","tags":"entrega relatorio resumo comunicacao handoff","desc":"Formato padrão do resumo de cada etapa.","content":"- Termine toda etapa com: **O que foi feito · Arquivos · Como validar · Riscos · Próximo passo**.\n- Seja específico: cite caminhos, comandos e resultados reais."},"hexagonal":{"name":"Arquitetura hexagonal","tags":"arquitetura hexagonal portas adaptadores ports adapters dominio","desc":"Domínio isolado, portas e adaptadores.","content":"- `domain/` (entidades, value objects, regras) não importa nada de infraestrutura.\n- `application/` (casos de uso) depende apenas de portas (interfaces) do domínio.\n- `adapters/` (HTTP, banco, filas, serviços externos) implementam as portas.\n- Portas: `<Recurso>Repository`, `<Recurso>Gateway`, `<Acao>UseCase`; adaptadores: `<Tecnologia><Recurso>Repository` (ex.: `PostgresOrderRepository`).\n- Cada nova dependência externa exige um ADR com o contrato da porta."},"c4-diagrams":{"name":"Diagramas C4","tags":"c4 diagrama contexto conteiner componente mermaid arquitetura","desc":"Contexto, contêineres e componentes versionados.","content":"- Diagramas em Mermaid/PlantUML versionados em `docs/architecture/diagrams/`.\n- Níveis: **Contexto** (sistema e atores) → **Contêineres** (apps, bancos, filas) → **Componentes**; código só quando necessário.\n- Cada elemento com nome, tecnologia e responsabilidade em uma frase.\n- Toda mudança estrutural atualiza o diagrama e referencia o ADR correspondente."},"supabase-app":{"name":"Supabase no app","tags":"supabase supabase-js cliente auth ssr realtime storage postgrest baas","desc":"Cliente tipado, SSR com cookies e consultas enxutas.","content":"- Cliente tipado `createClient<Database>` único por contexto; em SSR, `@supabase/ssr` com a sessão em cookies.\n- No servidor, `auth.getUser()` para confiar na sessão; sempre trate `{ data, error }`.\n- `.select()` só com as colunas necessárias e `.range()` para paginar.\n- Canais Realtime removidos ao desmontar; arquivos privados por URL assinada.\n- Nunca use a chave `service_role` no app: ela ignora o RLS."},"supabase-rls":{"name":"RLS do Supabase","tags":"supabase rls row level security policy postgres auth baas","desc":"RLS em toda tabela exposta e policies testadas.","content":"- `enable row level security` em toda tabela de `public`: sem policy, nada é acessível.\n- Uma policy por operação e papel; `update` com `using` e `with check`.\n- `(select auth.uid())` nas policies e índice nas colunas que elas usam.\n- Autorização por `app_metadata`/custom claims, nunca por `user_metadata`.\n- Policies testadas com pgTAP (`supabase test db`)."},"firebase-app":{"name":"Firebase no app","tags":"firebase firestore sdk modular cliente auth emulador baas","desc":"SDK modular, listeners cancelados e emuladores em dev.","content":"- SDK modular (v9+) inicializado uma vez em `lib/firebase.ts`.\n- Emuladores em desenvolvimento; nunca teste contra produção.\n- Todo `onSnapshot` com `unsubscribe` ao desmontar; queries sempre com `limit()`.\n- Papéis por custom claims; no cliente, só para montar a interface.\n- Erros tratados pelo código (`permission-denied`, `auth/...`)."},"firebase-rules":{"name":"Security Rules do Firebase","tags":"firebase security rules firestore storage regras seguranca baas","desc":"Negar por padrão, validar escritas e testar no emulador.","content":"- Negar por padrão e liberar por operação (`get`, `list`, `create`, `update`, `delete`).\n- Validar o esquema nas escritas (`keys().hasOnly`, tipos e tamanhos) e proteger campos imutáveis.\n- Rules não filtram: a query do cliente precisa restringir os dados.\n- Poucos `get()`/`exists()` por regra; prefira custom claims.\n- Testes com `@firebase/rules-unit-testing` no emulador, no CI antes do deploy."},"style-ts":{"name":"Estilo de código: TypeScript","tags":"estilo codigo typescript ts nomenclatura formatacao funcional prettier eslint","desc":"TypeScript estrito e funcional, nomes e formatação.","content":"- Identificadores em inglês: `camelCase` para variáveis e funções, `PascalCase` para tipos, interfaces e classes, `UPPER_SNAKE_CASE` para constantes de módulo; arquivos em `kebab-case.ts`.\n- `strict: true` no tsconfig e nada de `any` (use `unknown` com narrowing); tipos explícitos em toda função exportada.\n- Estilo funcional: funções pequenas e puras, composição em vez de herança e dados imutáveis (`const`, `readonly`, spread em vez de mutação).\n- Union de literais em vez de `enum`; `type` para formas de dados, `interface` para contratos que podem ser estendidos.\n- `async/await` com erros tratados; nenhuma `Promise` sem `await` ou `.catch`.\n- Formatação: 2 espaços, ponto e vírgula, aspas simples, vírgula final e até 100 colunas, com Prettier e ESLint como fonte da verdade.\n- Imports nomeados e ordenados: nativos, pacotes, aliases internos e relativos, separados por linha em branco."},"style-js":{"name":"Estilo de código: JavaScript","tags":"estilo codigo javascript js esm nomenclatura formatacao prettier eslint","desc":"ES modules, const por padrão, nomes e formatação.","content":"- Identificadores em inglês: `camelCase` para variáveis e funções, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; arquivos em `kebab-case.js`.\n- ES modules (`import`/`export` nomeados); `const` por padrão, `let` só quando reatribui e nunca `var`.\n- Igualdade estrita (`===`), optional chaining (`?.`) e nullish coalescing (`??`) no lugar de checagens manuais.\n- Funções pequenas e puras; tipos das funções exportadas documentados com JSDoc.\n- `async/await` sem callbacks aninhados, com os erros tratados.\n- Formatação: 2 espaços, ponto e vírgula, aspas simples, vírgula final e até 100 colunas, com Prettier e ESLint."},"style-python":{"name":"Estilo de código: Python","tags":"estilo codigo python pep8 ruff black type hints nomenclatura","desc":"PEP 8, type hints, ruff e docstrings.","content":"- PEP 8: `snake_case` para funções, variáveis e módulos, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; identificadores em inglês.\n- Type hints em toda função pública, com `mypy` ou `pyright` sem erros.\n- Formatação e lint com `ruff format` (ou `black`) e `ruff`; linhas até 88 colunas; imports ordenados (stdlib, terceiros, locais).\n- f-strings para interpolação, `pathlib` para caminhos e context managers (`with`) para recursos.\n- Exceções específicas, nunca `except:` vazio, com mensagens claras.\n- Docstrings (Google ou NumPy) nas funções públicas; funções curtas e sem efeito colateral escondido."},"style-go":{"name":"Estilo de código: Go","tags":"estilo codigo go golang gofmt nomenclatura erros","desc":"gofmt, nomes MixedCaps e erros como valores.","content":"- `gofmt` e `goimports` sempre; `go vet` e `staticcheck` sem avisos.\n- `MixedCaps` para exportados e `mixedCaps` para internos, sem underscores; siglas em caixa uniforme (`ID`, `HTTP`, `URL`).\n- Pacotes com nome curto, em minúsculas e de uma palavra; nada de `util` ou `common`.\n- Erros como valores: `error` como último retorno, contexto com `fmt.Errorf(\"...: %w\", err)` e tratamento imediato; `panic` só para o que é irrecuperável.\n- Interfaces pequenas, definidas por quem consome: aceite interfaces e retorne structs.\n- `context.Context` como primeiro parâmetro em toda operação de I/O; comentário de documentação em todo identificador exportado, começando pelo nome dele."},"style-java":{"name":"Estilo de código: Java","tags":"estilo codigo java nomenclatura formatacao records optional","desc":"Nomes, imutabilidade, Optional e exceções.","content":"- `camelCase` para métodos e variáveis, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes e pacotes em minúsculas; identificadores em inglês.\n- Formatação com google-java-format ou o formatador já configurado no projeto (Spotless, Checkstyle).\n- Imutabilidade por padrão: campos `final` e `record` para DTOs e objetos de valor.\n- `Optional` só como retorno, nunca como campo ou parâmetro; coleções vazias em vez de `null`.\n- Exceções específicas para regras de negócio; nunca engula exceções.\n- Injeção pelo construtor, sem `@Autowired` em campo; streams para transformações simples e laço comum quando ficar mais legível."},"style-csharp":{"name":"Estilo de código: C#","tags":"estilo codigo c# csharp dotnet nomenclatura async editorconfig","desc":"Nomes .NET, nullable, async e dotnet format.","content":"- `PascalCase` para tipos, métodos, propriedades e constantes, `camelCase` para parâmetros e variáveis locais, `_camelCase` para campos privados e prefixo `I` em interfaces.\n- `dotnet format` e o `.editorconfig` como fonte da verdade; nullable reference types habilitado e sem avisos.\n- `async/await` de ponta a ponta, com sufixo `Async` e `CancellationToken` nas operações de I/O; nunca `.Result` ou `.Wait()`.\n- `var` quando o tipo é óbvio; `record` para DTOs imutáveis; namespaces com escopo de arquivo.\n- Injeção de dependência pelo construtor; consultas LINQ curtas e legíveis.\n- Exceções específicas; nunca `catch (Exception)` sem registrar ou relançar."},"style-php":{"name":"Estilo de código: PHP","tags":"estilo codigo php psr-12 strict types phpstan nomenclatura","desc":"PSR-12, strict_types e tipos em tudo.","content":"- PSR-12 com php-cs-fixer ou Pint, e `declare(strict_types=1);` em todo arquivo.\n- `camelCase` para métodos e variáveis, `PascalCase` para classes, `UPPER_SNAKE_CASE` para constantes; namespaces e autoload PSR-4.\n- Tipos em parâmetros, retornos e propriedades, com PHPStan ou Psalm sem erros no nível do projeto.\n- Classes `final` por padrão e propriedades `readonly` quando possível; injeção pelo construtor (constructor promotion).\n- Exceções específicas; nunca use `@` para suprimir erros."},"style-kotlin":{"name":"Estilo de código: Kotlin","tags":"estilo codigo kotlin android ktlint null safety coroutines","desc":"Kotlin conventions, val e null safety.","content":"- Kotlin coding conventions com ktlint e detekt sem avisos.\n- `camelCase` para funções e propriedades, `PascalCase` para classes, `UPPER_SNAKE_CASE` para `const val`.\n- `val` por padrão, coleções imutáveis e `data class` para modelos.\n- Null safety explícita: nada de `!!`; use `?.`, `?:` e `requireNotNull` com mensagem.\n- Coroutines estruturadas (`suspend`, `viewModelScope`), nunca `GlobalScope`.\n- Funções de extensão e expressões de escopo com moderação, priorizando a leitura."},"style-swift":{"name":"Estilo de código: Swift","tags":"estilo codigo swift ios swiftui swiftlint optionals","desc":"API Design Guidelines, let e optionals seguros.","content":"- Swift API Design Guidelines, com SwiftLint e SwiftFormat sem avisos.\n- `lowerCamelCase` para funções e propriedades, `UpperCamelCase` para tipos e protocolos; nomes que se leem como frase no ponto de uso.\n- `let` por padrão; `struct` e `enum` antes de `class`; `final` em classes que não são herdadas.\n- Optionals tratados com `guard let` e `if let`; nada de force unwrap (`!`) fora dos testes.\n- `async/await` e `@MainActor` para código de interface; erros com `throws` ou `Result`."},"style-dart":{"name":"Estilo de código: Dart","tags":"estilo codigo dart flutter effective dart analyze widgets","desc":"Effective Dart, const e widgets pequenos.","content":"- Effective Dart, com `dart format` e `flutter analyze` sem avisos (lints do projeto).\n- `lowerCamelCase` para variáveis e funções, `UpperCamelCase` para tipos e `snake_case` para arquivos e pacotes.\n- `final` e `const` por padrão, com widgets `const` sempre que possível.\n- Null safety sem `!` desnecessário; trate `null` na borda.\n- Widgets pequenos e compostos, com a lógica fora da árvore de widgets (no gerenciador de estado do projeto)."},"style-sql":{"name":"Estilo de código: SQL","tags":"estilo codigo sql nomenclatura snake case consultas sqlfluff","desc":"snake_case, cláusulas por linha e consultas parametrizadas.","content":"- Tabelas no plural e colunas em `snake_case`; FKs `<entidade>_id`.\n- Índices `idx_<tabela>_<colunas>`, constraints `fk_`, `uq_`, `ck_`.\n- Palavras-chave em MAIÚSCULAS e identificadores em inglês; datas `created_at`/`updated_at` em UTC e booleanos com `is_`/`has_`.\n- Uma cláusula por linha, indentada; colunas explícitas, nunca `SELECT *` em código de aplicação.\n- `JOIN` explícito com `ON` e aliases curtos e significativos.\n- Consultas sempre parametrizadas, nunca montadas por concatenação; sqlfluff (ou o lint do projeto) sem avisos."},"style-css":{"name":"Estilo de código: CSS","tags":"estilo codigo css scss bem tokens stylelint responsivo","desc":"BEM, tokens, mobile first e baixa especificidade.","content":"- Classes em `kebab-case` com BEM (`bloco__elemento--modificador`) ou o padrão do projeto; nunca estilize por id.\n- Cores, espaçamentos e tipografia vêm de design tokens em custom properties (`--color-primary`), nunca de valores soltos.\n- Mobile first com `min-width`; unidades relativas (`rem`, `%`) para tipografia e espaçamento.\n- Especificidade baixa: no máximo dois níveis de seletor e sem `!important`, exceto em utilitários.\n- Stylelint e Prettier sem avisos; propriedades agrupadas por tipo (layout, caixa, tipografia, visual).\n- Animações respeitam `prefers-reduced-motion`."},"style-shell":{"name":"Estilo de código: Shell","tags":"estilo codigo shell bash script shellcheck shfmt","desc":"set -euo pipefail, aspas e ShellCheck.","content":"- Bash com `#!/usr/bin/env bash` e `set -euo pipefail`; ShellCheck sem avisos e shfmt para formatar.\n- Variáveis sempre entre aspas (`\"$var\"`), `snake_case` para as locais e `UPPER_SNAKE_CASE` para as exportadas.\n- Funções pequenas com `local`; `$(...)` em vez de crases.\n- Entradas e caminhos validados; nunca `rm -rf` com uma variável que pode estar vazia.\n- Scripts idempotentes, com `--help` e código de saída diferente de zero em caso de falha."},"style-yaml":{"name":"Estilo de código: YAML","tags":"estilo codigo yaml kubernetes github actions helm yamllint","desc":"2 espaços, aspas em valores ambíguos e yamllint.","content":"- 2 espaços e nada de tabs; chaves no padrão da ferramenta (Kubernetes, GitHub Actions, Helm); yamllint sem avisos.\n- Valores ambíguos entre aspas (`\"on\"`, `\"yes\"`, versões como `\"3.10\"`).\n- Reaproveitamento pelos recursos da ferramenta (templates do Helm, reusable workflows) antes de âncoras do YAML.\n- Segredos só por referência (secrets e variáveis), nunca em texto.\n- Comentários explicam o porquê das configurações que não são óbvias."},"style-hcl":{"name":"Estilo de código: Terraform (HCL)","tags":"estilo codigo terraform hcl iac tflint modulos","desc":"terraform fmt, snake_case e variáveis tipadas.","content":"- `terraform fmt` e `tflint` sem avisos; `terraform validate` antes de entregar.\n- Recursos, variáveis e outputs em `snake_case`, com nomes que não repetem o tipo (`aws_s3_bucket.logs`, não `logs_bucket`).\n- Arquivos `main.tf`, `variables.tf`, `outputs.tf` e `versions.tf`, com as versões dos providers fixadas.\n- Toda variável com `type` e `description`; valores sensíveis com `sensitive = true`.\n- Módulos pequenos e reutilizáveis, sem valores fixos de ambiente no código."}}};
const CONVENTION_FAMILIES_PT = Object.fromEntries(Object.entries(CONVENTION_FAMILIES).map(([fk, fam]) => {
  const pf = CONVENTIONS_PT.families[fk] || {};
  return [fk, {
    ...fam,
    label: pf.label || fam.label,
    templates: fam.templates.map(tpl => ({ ...tpl, ...(pf.templates?.[tpl.key] || {}) }))
  }];
}));
const CONVENTION_GROUPS_PT = CONVENTION_GROUPS.map(g => ({ ...g, label: CONVENTIONS_PT.groups[g.key] || g.label }));
const CONVENTION_SUBSETS_PT = CONVENTION_SUBSETS.map(s => ({ ...s, ...(CONVENTIONS_PT.subsets[s.key] || {}) }));
const CONVENTIONS_BY_LANG = {
  en: { families: CONVENTION_FAMILIES, groups: CONVENTION_GROUPS, subsets: CONVENTION_SUBSETS },
  "pt-BR": { families: CONVENTION_FAMILIES_PT, groups: CONVENTION_GROUPS_PT, subsets: CONVENTION_SUBSETS_PT }
};
function conventionsFor(l) { return CONVENTIONS_BY_LANG[l] || CONVENTIONS_BY_LANG.en; }
