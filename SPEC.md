# AutoFillPage Product and Engineering Specification

| Field | Value |
| --- | --- |
| Status | Architecture approved; Step 1 and Step 2 probes authorized, protocol freeze and product vertical slice blocked by section 16 gates |
| Version | 0.6.2 |
| Last updated | 2026-08-14 |
| Product | AutoFillPage |
| Primary platform | Firefox |
| Secondary platform | Chromium-based browsers |

## 1. Authority and change control

This file is the source of truth for AutoFillPage. Product behavior, security
decisions, protocol contracts, and acceptance criteria MUST agree with it.

Normative terms **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT**, and **MAY**
are used as defined by RFC 2119-style conventions.

Changes to observable behavior or a normative requirement require all of the
following in the same change:

1. Update this specification and its version.
2. Record the reason in the decision log in section 17.
3. Update affected tests and schemas.
4. Preserve requirement IDs; supersede an ID rather than silently changing its
   meaning.

When code, tests, and this document disagree, this document wins until it is
explicitly amended.

## 2. Product definition

AutoFillPage is a user-invoked, secure form-understanding and application engine.
It discovers semantic fields on the active page, resolves unambiguous values
locally, asks a user-selected AI endpoint only about unresolved fields, presents
all proposals in privileged extension UI, and applies only values the user
approves. AI is one resolver; it is not the application engine or trust boundary.

The primary motivating use case is repeated job applications on job boards,
applicant-tracking systems (ATSs), and staffing-agency portals—including sites
such as Kforce, HAN Staffing, and Randstad—where conventional autofill products
may not support the site. The same contact details, employment and education
history, work preferences, and narrative answers must be entered into differently
worded, structured, and constrained forms. Accelerator, residency, grant, and
venture-program applications are closely related secondary use cases.

The extension combines a user-owned knowledge profile with an AI endpoint chosen
and paid for by the user (BYOK). The AI's job is to map and reshape known
information for the current form, not invent it. Compatibility MUST be driven by
web standards and runtime inspection, not a fixed list of approved websites.

"Connect to any AI agent" means the extension exposes a stable internal request
and response contract with multiple transports. Version 1 includes native
transports for major API shapes and a generic webhook transport. It does not mean
executing arbitrary provider code inside the extension.

### 2.1 Primary user story

> As a Firefox user, I can connect an AI endpoint, describe what I want entered,
> select my reusable job-application profile, inspect the page and profile data
> that will be sent, review the proposed values, and fill an unfamiliar job or
> staffing portal even when it has no dedicated site integration—without granting
> the extension permanent access to every site or locking myself into a particular
> AI vendor.

### 2.2 Success criteria

- A first-time user can connect LM Studio and fill a representative form without
  writing code.
- A user can reuse contact details, work history, education, links, work
  preferences, and narrative answers across different job-board, ATS, and
  staffing-agency form layouts.
- A user can reuse the same canonical founder/product facts and long-form answers
  across secondary application forms with different labels and constraints.
- The same extension codebase produces installable Firefox and Chrome builds.
- OpenAI, Anthropic, OpenRouter, and a custom compatible endpoint pass contract
  tests.
- AutoFillPage never directly submits a form, dispatches a submit event, or
  activates a submit-like control. Page-owned effects caused by normal field
  events are detected but cannot be transactionally prevented or reversed.
- The extension requests access only to the current page and explicitly chosen
  endpoint origins.

## 3. Goals and non-goals

### 3.1 Version 1 goals

- Detect and describe common HTML form controls on the active page.
- Support static pages and client-rendered single-page applications.
- Support multi-step application flows by rescanning each user-opened step without
  automatically advancing or submitting the application.
- Let the user add, test, edit, select, and remove endpoint configurations.
- Ship provider presets for LM Studio, OpenAI, Anthropic, and OpenRouter.
- Support arbitrary OpenAI-compatible APIs through a configurable API root.
- Support arbitrary agents through the AutoFill webhook contract in section 10.
- Store multiple local knowledge profiles containing reusable facts and narrative
  answers, and let the user select exactly which entries are shared per request.
- Adapt known answers to field-specific wording, option sets, and length limits
  while retaining traceable, correctly labeled source evidence.
- Use site-neutral field discovery by default and provide diagnostics plus a
  manual picker when an eligible control is missed.
- Generate a canonical, schema-validated fill plan from deterministic local and
  AI-assisted resolution.
- Provide field-by-field review, select all/none, edit, apply, best-effort
  field-value undo, and retry.
- Keep Firefox behavior first-class while maintaining Chrome compatibility.
- Make disclosure of page and profile data understandable before transmission.

### 3.2 Non-goals for version 1

- Automatically submitting forms, clicking final-action buttons, purchasing,
  accepting legal terms, signing, or completing CAPTCHAs.
- Filling password, payment-card, bank-account, government-ID, one-time-code, or
  file-upload controls.
- Bypassing browser, page, iframe, bot-detection, or access-control boundaries.
- Acting as a general browser-control or autonomous browsing agent.
- Executing provider-supplied JavaScript or remotely hosted extension code.
- A full MCP client, native-messaging host, mobile browser support, Safari build,
  or enterprise policy deployment.
- Cloud synchronization of profiles, credentials, page contents, or fill history.
- A claim that every website is technically fillable. Closed shadow DOM,
  cross-origin frames, browser-protected pages, canvas-only controls, and hostile
  page behavior impose real platform limits; these MUST be reported honestly.
- Cross-session restoration of an in-progress third-party form. This is a
  candidate follow-up feature, not part of the v1 autofill contract.
- Uploading resumes, cover letters, portfolios, identity documents, or other
  files. v1 leaves file controls untouched.
- Automatically answering voluntary demographic/self-identification questions or
  assessments on the user's behalf.

## 4. Core concepts

- **Endpoint**: A configured remote or local service that can produce a fill
  plan.
- **Transport**: Code that maps the canonical request to a provider API and maps
  its response back to the canonical response.
- **OpenAI-compatible**: An endpoint implementing the relevant
  `/v1/chat/completions` request and response shape. Compatibility is verified by
  tests, not assumed from a product name.
- **Page snapshot**: A bounded, structured description of eligible controls and
  nearby labels; it is not raw page HTML.
- **Semantic field**: A site-neutral description of the value a form requests,
  independent of the DOM or ARIA mechanism used to render it.
- **Widget adapter**: Local code that discovers, reads, verifies, and applies a
  semantic operation to one supported native or composite widget pattern.
- **Local field handle**: Private runtime state binding a semantic field ID to a
  tab, frame, document, fingerprint, DOM target, and widget adapter. It is never
  sent to an endpoint.
- **Resolver**: A component that proposes values. The deterministic resolver runs
  first; the AI resolver receives only unresolved semantic fields and the minimum
  relevant profile entries.
- **Fill plan**: A schema-valid list of proposed field operations.
- **Apply**: Mutating page controls using an approved fill plan.
- **Sensitive field**: A control likely to hold authentication, financial,
  government identity, health, or other high-impact personal data.
- **User context**: The user's instruction plus optional selected profile data.
- **Knowledge profile**: A local, user-maintained collection of canonical facts
  and reusable narrative answers about a person, team, company, or product.
- **Verified source**: A profile entry whose relationship to a suggestion was
  established by local deterministic logic.
- **Model-claimed source**: A profile entry the AI says it used. Referential
  validity is checked locally, but factual support is not assumed.
- **Application step**: The currently visible page or SPA state in a multi-step
  application. Every step has its own snapshot and fill plan.

## 5. User experience

### 5.1 Main flow

1. The user invokes AutoFillPage from the toolbar action or registered keyboard
   shortcut, establishing portable `activeTab` access for that top-document
   session.
2. If needed, the user chooses or configures an endpoint and model.
3. The extension opens a Firefox sidebar or Chrome side panel owned by the
   extension. This privileged review workspace remains open for the request.
4. The user selects a knowledge profile and may include or exclude individual
   profile entries for this request.
5. The user enters an instruction such as "Skip compensation and relocation" or
   "Use my previous role rather than my current role."
6. From a direct button/gesture in the privileged workspace, the extension
   verifies the already acquired tab/document binding and, when needed, requests
   runtime access to the endpoint origin. If `activeTab` is absent, the workspace
   directs the user to invoke the toolbar action or shortcut again; it does not
   assume its own button can acquire access portably.
7. The extension discovers semantic fields and runs profile retrieval plus the
   deterministic resolver using the current instruction.
8. Before any AI request, the workspace shows a summary and a **View data being
   sent** view containing the actual sanitized canonical request, including field
   text and selected profile values. The user may remove fields or profile entries.
9. The user chooses **Generate suggestions**.
10. The endpoint returns suggestions for unresolved fields. The extension validates
   and merges them with local suggestions into a canonical plan in the privileged
   workspace.
11. The user may edit, approve, reject, or regenerate individual proposals. Each
    proposal shows a locally derived evidence category, not a cross-provider
    confidence score.
12. Dynamic lookup fields require a separate, user-approved search followed by
    review and approval of a concrete locally discovered option.
13. **Apply approved** fills approved fields in dependency-safe stages and reports
    applied, stale, invalidated, unsupported, and failed operations.
14. **Undo field values** attempts to restore pre-apply control values while the
    tab and page context remain available. It does not claim to reverse page-side
    effects such as network requests or dependent-field changes.

### 5.2 Required states

The UI MUST distinguish: no endpoint, active-tab invocation needed, permission or
Firefox data-consent needed, scanning, ready, generating, lookup approval,
searching candidates, candidate review, reviewing, partially applied, applied,
page-side-effect detected, cancelled, offline, rate limited, authentication
failed, context-budget exceeded, invalid response, storage/quota blocked,
unsupported page, and internal error.

Errors MUST identify the failed stage and offer a safe next action. Provider
response bodies MUST NOT be shown verbatim when they may contain secrets or
untrusted markup.

### 5.3 Accessibility and localization

- All functionality MUST be keyboard accessible.
- Focus MUST move predictably when the privileged review workspace opens and
  closes.
- Status changes MUST be exposed through an ARIA live region without excessive
  announcements.
- Color MUST NOT be the only indicator of approval, error, or evidence category.
- UI strings MUST be centralized even if v1 ships only in English.

## 6. Functional requirements

### 6.1 Invocation and permissions

- **FR-001**: Scanning MUST occur only after a user gesture.
- **FR-002**: Page access MUST use `activeTab` plus programmatic injection; the
  default build MUST NOT request `<all_urls>` page access.
- **FR-003**: Each endpoint and cross-origin frame host MUST be requested
  separately using the narrowest portable host-permission match pattern that
  covers it. Manifest capability does not grant access. Because WebExtension match
  patterns may be broader than a web Origin (notably across ports), application
  logic MUST still restrict network requests and frame targeting to the configured
  URL origin/frame identity.
- **FR-004**: Revoking a permission MUST make the affected endpoint or page
  unavailable without corrupting other settings.
- **FR-072**: A runtime permission prompt MUST originate directly and synchronously
  from a qualifying click/gesture handler in the privileged sidebar/side panel.
  The requested pattern is computed and displayed before that gesture. Background
  code may check existing grants, observe changes, and persist grant metadata, but
  MUST NOT assume user activation survives an asynchronous message or awaited work.
- **FR-078**: Endpoint and frame authorizations MUST be independent logical grants
  in application policy. Browser host grants MAY be shared when two logical grants
  map to the same portable host pattern. Revoking one logical grant immediately
  denies that capability in AutoFillPage but removes the browser permission only
  after the final logical consumer is revoked; grant accounting MUST be
  transactional and rebuildable from stored logical policy plus browser state.
- **FR-079**: `webNavigation` MUST be an optional API permission. Same-origin
  DOM-accessible scanning does not request it. A privileged-UI **Inspect embedded
  frames** gesture explains and requests it before any cross-origin enumeration;
  denial leaves top-document and DOM-accessible-frame scanning available.
- **FR-086**: A new top-document session MUST originate from a browser action or
  registered command that is documented to grant `activeTab` on both target
  browsers. The grant is captured for that tab/document when opening the
  workspace. A persistent sidebar/side-panel button MUST NOT be assumed to create
  a missing Chrome grant; after switching to an unrelated tab, **New scan** stays
  disabled until a fresh portable invocation targets that tab.

### 6.2 Field discovery

- **FR-010**: Discover visible, enabled semantic fields implemented by native
  controls or supported ARIA composite widgets. DOM tag names are adapter inputs,
  not the canonical field model.
- **FR-011**: Include controls inside open shadow roots; closed shadow roots are
  unsupported.
- **FR-012**: Associate each field with a bounded accessible name and description
  using the platform accessible-name rules where feasible. Text referenced by
  `aria-labelledby` or `aria-describedby` MAY be included even when visually
  hidden; unrelated hidden page text remains excluded.
- **FR-013**: Capture only bounded metadata needed to choose a value: opaque field
  ID, semantic kind/cardinality/format, accessible name and description,
  required/read-only state, current-value presence, placeholder, autocomplete
  token, constraints, currently known legal options, and bounded structural
  section context for repeated records. DOM identifiers, selectors, fingerprints,
  frame IDs, and adapter details are local-only.
- **FR-014**: Raw HTML, scripts, styles, hidden text, cookies, storage, and
  unrelated page text MUST NOT be included in the snapshot.
- **FR-015**: Hidden, disabled, read-only, submit, reset, button, image, file,
  password, and known sensitive controls MUST be excluded.
- **FR-016**: Same-origin DOM-accessible frames MUST be traversed from the
  permitted top content runtime. After the FR-079 permission flow, cross-origin
  frames MUST be enumerated locally with `webNavigation`,
  displayed by origin for user selection, permissioned individually, and injected
  by explicit `frameIds`. The engine MUST NOT use a naive `allFrames` injection
  when ungranted frames are present. Unselected, ungranted, or inaccessible frames
  are skipped and reported without preventing permitted-frame results.
- **FR-090**: Immediately before cross-origin injection, the background/runtime
  MUST re-enumerate the selected frame and match tab ID, frame ID, canonical
  origin/URL policy, and document ID where the browser exposes one against the
  approved selection. Any mismatch expires the selection and requires review.
  After injection, the content runtime reports its actual document identity and
  canonical origin; all discovered handles bind to that post-injection identity.
- **FR-017**: Radio groups and checkbox groups MUST be represented as groups,
  with legal options, rather than unrelated fields.
- **FR-018**: A page snapshot MUST be capped at 200 fields and 100 selectable
  options per field. The UI MUST report truncation.
- **FR-019**: The scan result MUST report skipped and unsupported control counts
  with reasons. A manual field-picker fallback MUST let the user add a missed,
  DOM-backed control when it can be mapped to a supported field kind; all normal
  sensitive-field and apply protections still apply.
- **FR-060**: Field discovery MUST NOT depend on a site-name allowlist. Optional
  site-specific adapters require a documented compatibility failure, their own
  fixtures, and a fallback to the generic scanner.
- **FR-061**: v1 MUST implement and contract-test `NativeControlAdapter`,
  `ContentEditableAdapter`, `AriaComboboxAdapter`, `AriaListboxAdapter`, and
  `AriaSwitchAdapter`. Adapter output converges on the same semantic field model.
- **FR-062**: Every adapter MUST implement `discover`, `read`, `apply`, and
  `verify`. An adapter MAY use a bounded, documented focus/click/keyboard sequence
  inside its already selected widget when property assignment is insufficient.
  It MUST NOT interact outside that widget, activate navigation/submission, use
  the debugger protocol, or claim success without reading back the target state.
- **FR-063**: Dynamic lookup controls such as async autocomplete and tokenized
  multi-select use a two-stage contract. A resolver may propose only bounded
  semantic search text. After the user approves **Find options**, the lookup
  adapter queries the widget, returns concrete candidates with local opaque option
  IDs to privileged review, and performs no final selection until the user
  approves a concrete candidate. The endpoint never selects a dynamic candidate.
  A multi-value lookup maintains one structured query/approval record per token;
  completed, pending, rejected, and unmatched tokens MUST coexist independently.
  Untested lookup/date-picker patterns are reported with a specific unsupported
  mechanism.
- **FR-080**: Every dynamic candidate ID MUST be bound locally to one field handle,
  lookup-attempt ID, normalized query, and monotonically increasing candidate-list
  generation. Query changes, candidate-list mutation, rescan, navigation, widget
  replacement, or handle invalidation expire every affected candidate and its
  approval. The adapter MUST re-resolve the approved ID within that exact binding
  immediately before selection; failure returns to candidate review without
  selecting anything.
- **FR-088**: Immediately before every adapter interaction that writes, searches,
  selects, checks, unchecks, or restores a control, the runtime MUST re-resolve
  the handle, verify document/fingerprint/current semantic classification, and
  rerun the sensitive-field detector. A newly sensitive, ambiguous, replaced, or
  stale target fails closed before any interaction and invalidates related lookup
  candidates or operations.
- **FR-070**: Repeated controls MUST carry bounded site-neutral section context:
  an opaque group ID, up to three ancestor/section labels, and an optional
  one-based ordinal. A semantic group hint such as `employment` or `education` is
  included only when locally established by a fixture-tested rule; array position
  alone is not semantic grouping.
- **FR-077**: Date semantics MUST preserve precision. Native day/month inputs and
  supported month/year widget groups map to `datePrecision: day|month|year` and
  the normative formats in section 9.1. The resolver MUST NOT invent a day when a
  profile contains only month/year or invent a month/day for year-only data.

### 6.3 Generation

- **FR-020**: Resolution MUST be hybrid. The deterministic local resolver runs
  first for exact or safely transformed matches such as standardized autocomplete
  tokens, exact profile mappings, and exact option matches. The AI request contains
  only unresolved fields and the minimum reasonably relevant, user-approved
  profile subset produced by FR-073.
- **FR-021**: Page origin, URL/path, title, and timezone MUST NOT be sent by
  default. Locale MAY be sent when needed for formatting. Additional page context
  requires explicit inclusion in the **View data being sent** screen for that
  request.
- **FR-022**: Page-provided text MUST be delimited and treated as untrusted data.
  It MUST NOT override system instructions or authorize actions.
- **FR-023**: Provider transports SHOULD request structured output or a required
  tool call when the provider supports it; every response MUST still undergo
  local schema validation.
- **FR-024**: When structured output is unavailable, the transport MAY extract a
  single JSON object from text, then MUST validate it. It MUST NOT evaluate code.
- **FR-025**: Unknown field IDs, duplicate operations, unsupported actions, and
  option values outside the supplied options invalidate the entire provider
  response. No operations from an invalid provider response enter review.
- **FR-026**: A user can cancel an in-flight request. Cancellation MUST prevent a
  late response from becoming applicable.
- **FR-027**: Safe idempotent capability/model-list requests MAY retry twice for
  transient network, 408, 429, and 5xx failures. Generation POSTs do not retry
  automatically by default because they may be billable or side-effecting. A
  transport may retry once only when its configuration explicitly declares
  `retrySafe: true`; generic webhooks default to false. A transport retry retains
  the same `requestId`, increments local attempt metadata, uses a provider
  idempotency key when supported, honors bounded `Retry-After`, and never occurs
  after response-body bytes were accepted. Authentication/schema failures never
  retry. A user-initiated retry is a new request with a new `requestId`.
- **FR-076**: Response limits MUST be enforced while consuming the decoded body,
  not after buffering it. The broker rejects an oversized declared
  `Content-Length`, incrementally counts streamed/SSE bytes, aborts immediately
  above 1 MiB, and retains no partial suggestions. The configured 5-300 second
  timeout bounds the whole attempt; after the first response byte, 60 seconds
  without another byte aborts a stream. Cancellation, timeout, size failure, and
  partial-stream failure are non-retryable unless FR-027 explicitly permits a
  retry before any body byte was accepted.
- **FR-028**: The deterministic resolver MUST never use fuzzy semantic matching
  for consequential fields. It may emit only `exact` or
  `deterministic_transform` derivations whose source relationship and transform
  are locally verifiable.
- **FR-029**: Endpoint compatibility and model qualification are separate. A
  successful connection test proves only protocol compatibility; the UI MUST NOT
  imply that the selected model has passed semantic autofill evaluations.
- **FR-071**: The user instruction MUST be fixed before profile retrieval and
  deterministic resolution. Creating or changing it invalidates all resolver
  outputs, relevance selections, outbound previews, and endpoint responses, then
  recomputes from the current snapshot.
- **FR-073**: Profile retrieval is a local, inspectable stage distinct from value
  resolution. Structured fields use exact semantic keys, tags, and repeated-group
  context. Ambiguous narrative questions use a bounded pool of entries the user
  marked AI-eligible for that profile; no hidden fuzzy/AI retrieval call occurs.
  The retrieval result is a candidate subset, not a claim of mathematical
  minimality, and the user can add/remove entries in the outbound preview.
- **FR-085**: Semantic-key assignment and exact matching MUST implement section
  9.4 registry version `1.0`. Profile templates/imports and wire requests retain
  the registry version. Models cannot assign keys; unregistered, ambiguous,
  type-incompatible, cardinality-incompatible, record-mismatched, or
  precision-incompatible entries MUST NOT exact-match.
- **FR-087**: Each model configuration MUST declare or discover a positive context
  budget and a reserved maximum output of 256..16,384 tokens (default 4,096 when
  compatible). Before sending, the transport estimates tokens for its system/
  resolver prompt, structured-output or tool schema, serialized canonical request,
  provider framing, and a safety margin of at least 10% or 256 tokens. It MUST
  enforce `estimatedProviderInput + reservedOutput <= modelContextBudget`, pass the
  reserved output limit to providers that support one, include it as required
  `limits.maxOutputTokens` for webhook agents (which MUST honor it), and ask the
  user to reduce input/output rather than silently truncate. A transport-specific
  tokenizer is preferred; otherwise a documented conservative upper-bound
  estimator is used.
- **FR-091**: A model may be labeled qualified or recommended only for a published
  evaluation record pinning extension commit/build, transport and endpoint
  implementation versions, exact model identifier/version, prompt-contract,
  protocol/schema and semantic-registry versions, sampling parameters and seed
  when supported, corpus version/hash, repetitions, aggregate/per-category scores,
  and test date. Sensitive, injection, and invented-fact cases run at least five
  repetitions each. Mutable model aliases without a provider-resolved version may
  remain connectable but cannot receive a durable qualified/recommended label.

### 6.4 Review and apply

- **FR-030**: Generated values MUST be suggestions until explicitly approved.
- **FR-031**: Every proposal MUST display the field label, current value state,
  proposed value, derivation category, optional short reason, verified sources,
  and model-claimed sources when present. Model-reported numeric confidence is not
  part of v1 and MUST NOT influence approval or security policy.
- **FR-032**: Applying a plan MUST re-resolve each field and verify its fingerprint
  against the snapshot. Changed or missing fields MUST be skipped as stale.
- **FR-033**: Semantic operations MUST be delegated to the bound widget adapter,
  which updates and verifies native controls or supported composite widgets in a
  manner compatible with their documented interaction contract.
- **FR-034**: Native adapters dispatch only the minimal normal input/change events.
  Composite adapters may perform only their bounded, fixture-tested interaction
  sequence from FR-062. Arbitrary page-level keyboard or pointer automation is
  forbidden.
- **FR-035**: AutoFillPage MUST NOT directly invoke form submission, call a form's
  submit/request-submit methods, dispatch a submit event, activate a submit-like
  control, or intentionally target a widget interaction with submit/navigation
  semantics. Normal input/change behavior may trigger page-owned side effects that
  the extension cannot transactionally prevent.
- **FR-036**: The pre-apply value and selected state MUST be retained in memory for
  best-effort field-value undo. The UI MUST state that page-side effects are not
  transactional. Undo is invalidated after navigation or when safe restoration
  cannot be established.
- **FR-037**: If a control already has the target state, Apply MUST treat the
  operation as a no-op and MUST NOT redispatch change/input events.
- **FR-038**: In a multi-step application, navigation or an SPA route/state change
  MUST invalidate the previous plan. The user explicitly scans and applies each
  new step; the extension MUST NOT activate **Next**, **Continue**, or equivalent.
- **FR-039**: Within the active tab session, the UI SHOULD show which application
  steps were scanned or applied without retaining field values after the tab or
  session ends.
- **FR-064**: Apply MUST operate in dependency-safe stages. After each potentially
  controlling operation—and after any operation that triggers an observed DOM or
  option mutation—the engine waits for 250 ms of DOM quiescence up to a 2-second
  maximum, re-reads structure/options, and revalidates all remaining handles.
  If quiescence is not reached by the maximum, remaining operations pause as
  uncertain rather than continuing.
  Operations invalidated by new, removed, or changed fields/options pause and
  return to review after a targeted rescan. Only still-valid independent
  operations may continue.
- **FR-074**: Every adapter interaction that mutates or activates page state,
  including lookup search, candidate interaction, apply, and undo, MUST monitor
  document identity, navigation, unload, form-submit observation where available,
  and content-runtime connectivity. Unexpected navigation or submission following
  such an interaction immediately stops the workflow,
  invalidates every remaining operation and undo claim for the old document, and
  reports that the page—not AutoFillPage—caused an irreversible side effect.

### 6.5 Endpoint management

- **FR-040**: Users MUST be able to configure endpoint name, transport, API root
  or complete webhook URL,
  model, authentication mode, allowed headers, timeout, and persistence choice.
- **FR-041**: Built-in presets MUST provide safe defaults but remain editable
  where the provider contract permits.
- **FR-042**: **Test connection** MUST perform the least expensive capability
  check available and distinguish DNS/network, permission, TLS, authentication,
  model, and response-shape failures.
- **FR-043**: Model discovery MAY use a provider's list-models endpoint. Manual
  model entry MUST always remain possible.
- **FR-044**: The last successfully used endpoint MAY be remembered; credentials
  MUST NOT be synchronized.
- **FR-045**: Ordinary configuration export MUST exclude credentials, secret
  headers, and complete webhook `endpointUrl` values. A separate explicit
  sensitive export MAY include a webhook URL only after a privileged preview and
  warning; it remains labeled potentially secret-bearing.
- **FR-081**: A review workspace session MUST remain visibly bound to its
  originating tab and document. Active-tab changes MUST NOT retarget a snapshot,
  request, lookup, or plan. Apply/lookup controls are disabled while the origin
  tab is not active and are restored only after the original tab/document binding
  revalidates; scanning another tab requires an explicit new session.
- **FR-082**: Every provider, model-list, connection-test, and webhook fetch MUST
  use `redirect: "error"`. v1 does not follow or manually replay redirects.
  Credentials, custom headers, and canonical request bodies MUST never be
  automatically retransmitted to a redirect destination; the user must save and
  permission the canonical destination URL explicitly.
- **FR-083**: Endpoint URLs MUST be parsed and serialized with the platform `URL`
  implementation before policy evaluation. `apiRoot` permits a path but forbids
  user-info, query, and fragment; a webhook `endpointUrl` may contain a query but
  forbids user-info and fragment. Canonicalization MUST normalize scheme/host case,
  IDNA, default ports, dot segments, and percent encoding. The stored `apiRoot`
  removes trailing pathname slashes and represents `/` as the origin without a
  slash; other canonical path data is preserved. Trailing-dot hosts and
  noncanonical numeric-IP spellings are rejected. The final serialized destination
  is displayed before permission or transmission.
- **FR-084**: Custom headers are case-insensitively unique and limited to 16
  entries, 64 ASCII characters per HTTP field-name token, 1,024 printable ASCII
  characters per value, and 8 KiB aggregate encoded bytes. Invalid token names,
  non-ASCII values, and control characters are rejected. Browser-controlled names
  and transport-owned names—including
  `Authorization`, `Content-Type`, `Accept`, and `X-AutoFillPage-Protocol`—cannot
  be overridden; a transport may explicitly own additional provider headers.
- **FR-093**: Every user-entered custom header value is secret in v1; users cannot
  downgrade that classification. It uses credential-equivalent trusted storage,
  redaction, logging, diagnostic, ordinary-export, deletion, and Firefox
  `authenticationInfo` protections. Only a built-in transport-defined header may
  be statically classified non-secret, and its name, purpose, and non-secret value
  policy MUST be specified and tested by that transport.
- **FR-089**: A complete webhook `endpointUrl` is potentially secret-bearing
  configuration regardless of whether a token is recognizable in its path or
  query. It is stored only in trusted local storage, never production-logged,
  omitted from ordinary export, and redacted to origin plus a non-reversible local
  identifier in diagnostics and error text. The full URL is shown only in trusted
  configuration and the exact pre-send destination view. Firefox treats it as
  authentication-bearing unless the user explicitly classifies it as routing-only
  after a warning.
- **FR-092**: The Firefox manifest MUST list `authenticationInfo` as an optional
  data-collection permission. Before the first transmission using a dedicated
  credential, secret header, or authentication-bearing webhook URL, a direct
  privileged-UI gesture requests that consent. Denial or revocation blocks every
  credential-bearing request but leaves no-key/routing-only endpoints available;
  background messaging MUST NOT be assumed to retain the consent gesture.
  When the same gesture must acquire both an endpoint origin and
  `authenticationInfo`, all outstanding origin and data-collection permissions
  MUST be requested in one `permissions.request()` call where supported and
  handled atomically, never as sequential awaited prompts. If a target browser
  cannot combine them, each request requires its own fresh qualifying gesture and
  no credential-bearing request may run until both are granted.

### 6.6 Knowledge profiles

- **FR-050**: Users MUST be able to create, name, edit, duplicate, and delete
  multiple local knowledge profiles.
- **FR-051**: A profile MUST support short facts and long-form narrative entries.
  It MUST also support repeated structured records such as employment, education,
  certifications, projects, and references. Each entry has a stable ID,
  user-facing label, value, and optional tags.
- **FR-052**: The default job-application template SHOULD include contact details,
  employment history, education, skills, certifications, projects, professional
  links, availability, location/relocation preferences, work authorization and
  sponsorship preferences, compensation preferences, and reusable narrative
  answers. Secondary templates MAY cover founder/product applications. No category
  is mandatory.
- **FR-053**: The request disclosure MUST allow inclusion or exclusion at entry
  granularity and MUST show the exact selected entry labels before transmission.
- **FR-054**: Profile values MUST remain local until the user generates
  suggestions. They MUST never be sent for connection tests or model discovery.
- **FR-055**: AI-generated operations SHOULD cite `modelSourceRefs` for the profile entries
  used. These are model claims, not verified provenance. An operation asserting a
  personal/company fact without locally verified support is unapproved by default;
  the review UI distinguishes model-claimed from verified sources.
- **FR-056**: Profile export and import MUST use a documented, versioned JSON
  format. Export requires an explicit warning that the file contains personal
  data; import MUST be schema-validated and rendered as data only.
- **FR-057**: v1 MUST NOT silently capture submitted form answers back into a
  profile. A user-edited suggestion MAY be offered for explicit save as a new or
  updated entry after apply.
- **FR-058**: The profile editor MUST let a user paste a resume or existing
  application text into a narrative entry. Automatic resume-file parsing is not a
  v1 requirement.
- **FR-059**: Consequential employment fields—work authorization, sponsorship,
  compensation, availability, and relocation—MUST NOT receive `model_inference`
  and MUST NOT be sent to the AI resolver in v1. They may receive only an `exact`
  or fixture-tested `deterministic_transform` result from an explicit profile
  entry with the same semantic key; otherwise the resolver emits `skip`. They are
  visibly labeled during review. Legal attestations are not part of this category
  and remain absolutely user-only under section 7.

### 6.7 Disclosure and durable-data lifecycle

- **FR-065**: Before generation, **View data being sent** MUST render the exact
  canonical sanitized request in privileged extension UI, with both a human view
  and copyable JSON view. The user can remove included fields, page context, and
  profile entries, then preview the recomputed request before sending.
- **FR-066**: Every durable record set MUST include `storedDataVersion`. Profiles,
  endpoint configurations, and preferences have explicit versioned schemas.
- **FR-067**: Upgrades MUST use an ordered migration chain. Migration performs
  copy -> migrate -> validate -> atomic logical switch; the previous valid data is
  retained as a bounded recovery backup until the new version is confirmed.
- **FR-068**: Migration failure MUST leave the previous data intact, disable
  writes, and offer a redacted diagnostic plus user-controlled export/recovery.
  Unknown future versions open read-only. Downgrade writes are unsupported.
- **FR-069**: Every released stored-data version MUST retain fixture coverage for
  upgrade to the current version, failure recovery, unknown-future handling, and
  deletion. Credentials are never included in recovery export.
- **FR-075**: v1 MUST NOT request `unlimitedStorage`. The primary durable dataset
  is capped at 2.5 MiB measured by serialized keys plus values. Before every import,
  write, or migration, the storage layer calls `getBytesInUse`, estimates the
  resulting bytes, and reserves migration headroom for old primary + one recovery
  backup + migrated primary + 1 MiB overhead (no more than 8.5 MiB under the
  supported 10 MiB baseline). Oversized imports are rejected before mutation with
  per-profile size guidance. Quota errors preserve the last valid data, delete no
  backup, and offer trim/export recovery. Only one recovery backup is retained and
  it is removed after validation plus one successful subsequent startup.

## 7. Sensitive-data policy

The v1 safety boundary is intentionally conservative.

- Passwords, one-time codes, payment card data, bank details, dates of birth,
  government or immigration document numbers, health/accommodation information,
  background-check details, signatures, and file paths MUST NOT be sent or filled.
- Voluntary demographic and self-identification fields—including race/ethnicity,
  sex/gender, disability, and veteran status—MUST NOT be sent or filled in v1.
- Legal attestations, background-check consent, arbitration terms, and certification
  checkboxes MUST never be inferred. They remain user-only actions.
- Third-party personal data, including reference names, email addresses, phone
  numbers, and private contact details, MUST be tagged `dataOwner: third_party`,
  excluded from AI requests by default, and require a separate per-request warning
  and explicit inclusion. It MUST never be selected by broad profile inclusion.
- The detector MUST consider `type`, `autocomplete`, accessible name, surrounding
  labels, and common naming patterns. False positives are safer than false
  negatives.
- Existing field values MUST be represented only as `empty: true|false`. v1 has
  no opt-in path for transmitting current values to an endpoint.
- Profiles MUST be opt-in per request. The disclosure screen MUST list the profile
  entries and actual values being sent inside privileged extension UI.
- A field that becomes sensitive or ambiguous after scanning MUST fail closed
  before every page-mutating adapter interaction under FR-088, including lookup,
  apply, and undo.

The demographic exclusion is deliberate v1 product friction, not a technical
impossibility. A future revision may define an explicit-value-only path with no
inference or derivation and per-field approval. Legal attestations remain
user-only. Any expansion requires an updated threat model and acceptance tests.

## 8. Provider and transport support

### 8.1 Required v1 transports

| Transport | Intended endpoints | Required request style |
| --- | --- | --- |
| OpenAI Responses | OpenAI and compatible servers | API-root-relative `POST /responses`, structured output when supported |
| Anthropic Messages | Anthropic and compatible servers | API-root-relative `POST /messages`, strict client tool or structured output when supported |
| OpenAI Chat Completions | OpenRouter, LM Studio, Ollama, vLLM, LocalAI, other compatible servers | API-root-relative `POST /chat/completions`, tool call or JSON schema when supported |
| AutoFill webhook | User-owned agents and gateways | Canonical request/response in section 10 |

`apiRoot` is an FR-083-canonical absolute URL containing the provider's version
prefix and no trailing slash, query, or fragment. A transport appends exactly its
table path; it MUST NOT add another
`/v1`. Defaults are OpenAI `https://api.openai.com/v1`, Anthropic
`https://api.anthropic.com/v1`, LM Studio `http://localhost:1234/v1`, and
OpenRouter `https://openrouter.ai/api/v1`. The webhook stores a complete
`endpointUrl` and appends nothing. LM Studio allows no-key and bearer-token modes.
Provider-specific attribution headers are optional and contain no page data.

### 8.2 Compatibility rules

- Provider adapters MUST share one canonical request and response model.
- Provider-specific types MUST NOT escape the transport boundary.
- Capability flags (`structuredOutput`, `toolCalling`, `modelListing`,
  `streaming`) MUST be detected or configured; they MUST NOT be inferred solely
  from a model name.
- Streaming is a transport capability, not a trust shortcut. It MAY be used for
  responsiveness, but partial output is never applicable. The request runs in the
  privileged review workspace rather than the Chrome service worker so providers
  that take more than 30 seconds to return their first byte remain supportable.
- The endpoint configuration MUST pin a transport version. Silent fallback from
  one API family to another is forbidden.

### 8.3 URL and header policy

- HTTPS is required for non-loopback endpoints.
- Plain HTTP is permitted in v1 only when the canonical hostname and the original
  host spelling are exactly `localhost` or `127.0.0.1`; numeric aliases such as
  `127.1`, integer/octal/hex IPv4 forms, and other loopback names are rejected.
- URL parsing, canonicalization, and component restrictions follow FR-083.
- All redirects fail before replay under FR-082, including same-origin redirects.
- Custom headers follow FR-084. The forbidden set also includes `Host`, `Origin`,
  `Cookie`, `Referer`, `Content-Length`, proxy headers, and every `Sec-*` name.
- URL composition MUST be covered by table-driven tests for every preset and for
  roots both with and without user-entered trailing slashes. The matrix includes
  Unicode/IDNA names, uppercase names, default ports, percent-encoded path
  segments, dot segments, trailing-dot hosts, user-info, query/fragment rules,
  IPv4 textual edge cases, and webhook queries.

## 9. Canonical data model

TypeScript-like notation below is normative for semantics. Generated JSON Schemas
are normative for wire validation and carry the same protocol version. Local
runtime types and endpoint wire types are intentionally different.

```ts
type JsonValue =
  | string | number | boolean | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// Trusted local runtime only. Never serialized into an endpoint request.
type LocalFieldHandle = {
  fieldId: string;
  tabId: number;
  frameId: number;
  documentId: string;
  fingerprint: string;
  adapter: "native" | "contenteditable" | "aria-combobox" |
           "aria-listbox" | "aria-switch";
};

// Trusted local runtime only; never supplied by an endpoint.
type LocalLookupCandidateV1 = {
  candidateId: string;
  label: string; // untrusted page text; at most 500 Unicode scalar values
  fieldId: string;
  lookupAttemptId: string;
  normalizedQuery: string;
  candidateGeneration: number;
};

type ProfileEntryV1 = {
  id: string;
  label: string;
  value: JsonValue;
  tags?: string[];
  dataOwner: "self" | "organization" | "third_party";
  semanticKey?: string; // controlled local taxonomy when explicitly assigned
  datePrecision?: "day" | "month" | "year";
  recordContext?: {
    recordId: string;
    kind: "employment" | "education" | "certification" | "project";
    ordinal?: number;
  };
  aiEligible?: boolean; // inclusion in bounded ambiguous-narrative retrieval pool
};

type WireFieldDescriptorV1 = {
  id: string; // opaque, unique within this request
  kind: "text" | "number" | "date" | "time" | "choice" |
        "lookup-choice" | "boolean";
  cardinality: "one" | "many";
  format?: "plain" | "email" | "tel" | "url" | "multiline" | "rich-text";
  datePrecision?: "day" | "month" | "year";
  semanticKey?: string;
  label: string;
  description?: string;
  placeholder?: string;
  autocomplete?: string;
  required: boolean;
  empty: boolean;
  constraints?: {
    min?: number | string;
    max?: number | string;
    step?: number;
    minLength?: number;
    maxLength?: number;
    patternText?: string; // untrusted data; never compiled by the extension
  };
  options?: Array<{ id: string; label: string }>;
  lookup?: { minQueryLength: number; maxQueryLength: number };
  sectionContext?: {
    groupId: string;
    labels: string[];
    ordinal?: number;
    semanticHint?: "employment" | "education" | "project" | "generic";
  };
};

type AutofillRequestV1 = {
  protocolVersion: "1.0";
  semanticKeyVersion: "1.0";
  requestId: string;
  limits: {
    maxOutputTokens: number; // integer 256..16384; required for webhook agents
  };
  context?: {
    locale?: string;
    userApprovedPageContext?: string;
  };
  instruction: string;
  profile?: {
    id: string;
    entries: ProfileEntryV1[]; // reasonably relevant, user-approved subset
  };
  unresolvedFields: WireFieldDescriptorV1[];
};

// The endpoint returns suggestions, not the authoritative local fill plan.
type AutofillResponseV1 = {
  protocolVersion: "1.0";
  requestId: string;
  suggestions: ModelSuggestionV1[];
  warnings?: string[];
};

type ModelSuggestionV1 = {
  fieldId: string;
  action: "set" | "select" | "search" | "check" | "uncheck" | "skip";
  value?: string | string[];
  reason?: string;
  modelSourceRefs?: string[];
};

// Internal only; assembled locally from deterministic and AI resolvers.
// A proposal is not an apply operation until every required review gate passes.
type CanonicalProposalV1 = ModelSuggestionV1 & {
  derivation: "exact" | "deterministic_transform" |
              "model_rewrite" | "model_inference" | "unsupported";
  verifiedSourceRefs: string[];
  modelSourceRefs: string[];
  approvalState: "unapproved" | "approved" | "rejected";
  lookupQueries?: LookupQueryStateV1[];
};

type LookupQueryStateV1 = {
  id: string;
  query: string;
  state: "proposed" | "approved" | "candidate_review" |
         "candidate_approved" | "rejected" | "no_match" | "invalidated";
  lookupAttemptId?: string;
  candidateGeneration?: number;
  selectedCandidateId?: string;
};

// Trusted local apply input created only after concrete-candidate approval.
type ApprovedLookupSelectionV1 = {
  fieldId: string;
  queryId: string;
  lookupAttemptId: string;
  normalizedQuery: string;
  candidateGeneration: number;
  candidateId: string;
  approvalState: "approved";
};
```

### 9.1 Normative action matrix

| Field kind | Cardinality | Legal non-skip action | Required value |
| --- | --- | --- | --- |
| `text` | `one` | `set` | string |
| `number` | `one` | `set` | numeric string accepted by the field constraints |
| `date` + `day` | `one` | `set` | `YYYY-MM-DD` string |
| `date` + `month` | `one` | `set` | `YYYY-MM` string |
| `date` + `year` | `one` | `set` | `YYYY` string |
| `time` | `one` | `set` | `HH:mm` or `HH:mm:ss` string |
| `choice` | `one` | `select` | one supplied option ID |
| `choice` | `many` | `select` | non-empty array of unique supplied option IDs |
| `lookup-choice` | `one` | endpoint: `search`; local candidate review: `select` | bounded search string, then one locally discovered option ID |
| `lookup-choice` | `many` | endpoint: `search`; local candidate review: `select` | bounded search strings, then unique locally discovered option IDs |
| `boolean` | `one` | `check` or `uncheck` | omitted |
| any | any | `skip` | omitted |

All other combinations are invalid. Static option IDs and dynamic candidate IDs
are opaque; adapters map them to local widget values. An endpoint response using
`select` for `lookup-choice` is invalid because only the local candidate-review
stage may create that operation. An invalid envelope, unknown/duplicate field ID, invalid
source reference, extra property, illegal action/value combination, or unknown
option invalidates the entire endpoint response. Apply-time page changes are
reported per operation and do not retroactively make the response schema-valid.

Descriptor invariants are also normative: `date` requires `datePrecision`;
`choice` requires non-empty snapshot-time `options` and forbids `lookup`;
`lookup-choice` requires `lookup` and forbids snapshot-time `options`; `many` is
legal only for `choice` and `lookup-choice`. A `many` search response creates one
`LookupQueryStateV1` per unique proposed token. Candidate fields are present only
after a local attempt; `selectedCandidateId` is legal only for
`candidate_approved` and MUST match the same attempt/generation. The local
candidate-review operation is schema-validated independently from the endpoint
response and follows FR-080 invalidation.

### 9.2 Bounds and normalization

- Instruction: 4,000 Unicode scalar values.
- User-approved page context: 2,000 Unicode scalar values.
- Field label: 300; description: 1,000; placeholder: 300; autocomplete: 100;
  pattern text: 512 Unicode scalar values.
- Option/candidate ID: 100; static option and dynamic candidate label: 500 Unicode
  scalar values; at most 100 static options or 50 candidates per query.
- Lookup search text: 300 Unicode scalar values; query/attempt/candidate IDs: 100;
  at most 50 locally returned candidates per query and 20 query records or
  approved tokens for a multi-select.
- Section-context group ID: 100; at most three labels of 200 Unicode scalar values
  each; ordinal: 1..100.
- One serialized field: 16 KiB; all unresolved fields: 256 KiB and at most 200.
- One profile-entry label: 200; tag: 100; selected profile total: 512 KiB and at
  most eight JSON levels deep.
- Serialized canonical request before provider wrapping: 768 KiB. Final provider
  input plus reserved output follows FR-087; the canonical request alone is never
  treated as the complete model-context calculation.
- Provider response: 1 MiB; reason: 240 Unicode scalar values; warnings total:
  4,000 Unicode scalar values.
- Strings are normalized to Unicode NFC. Output values are additionally bounded
  by the target field's constraints or 10,000 Unicode scalar values, whichever is
  smaller.
- Page-supplied pattern text is displayed and transported only as bounded data.
  The extension relies on browser-native constraint validation and MUST NOT
  compile arbitrary page patterns itself.
- Free-form content is rendered as text, never HTML. Extra object properties are
  rejected at every schema level.

### 9.3 Evidence and derivation semantics

- `exact`: local resolver copied a profile value or exact supplied option match;
  `verifiedSourceRefs` is non-empty.
- `deterministic_transform`: local, named, fixture-tested transform changed only
  representation (for example phone punctuation or exact option normalization);
  `verifiedSourceRefs` is non-empty and the transform is recorded locally.
- `model_rewrite`: the model adapted text and supplied valid
  `modelSourceRefs`. Those references are displayed as model claims and are not
  promoted merely because they exist.
- `model_inference`: the model supplied a value without a locally verifiable
  source relationship. It is visibly unsupported and unapproved by default.
- `unsupported`: no safe resolver result exists; no value can be approved.

For consequential fields in FR-059, only the first two categories are legal; all
others are converted to `skip` before review. A lookup search proposal is not a
fill operation and has no verified candidate source until the adapter returns
concrete options for the second review.

Every operation, including local exact matches, enters review unapproved. No
derivation category or endpoint claim can bypass explicit approval. A future
local semantic verifier MAY promote a model claim to a verified source only when
the verification algorithm and tests are added to this specification.

### 9.4 Semantic key registry

Semantic-key registry version `1.0` is normative infrastructure for protocol
`1.0`. Keys use two or more lower-camel-case segments separated by dots and match
`^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)+$`. A key has exactly the type,
cardinality, record context, precision, and consequential classification below.
Profile imports and wire requests declare `semanticKeyVersion`; unknown keys are
retained as unclassified local data but MUST NOT participate in exact resolution
or be sent as semantic keys. Registry `1.0` is frozen with protocol/schema `1.0`:
adding, removing, renaming, retyping, or reclassifying any key requires a new
protocol/schema revision, a new literal `semanticKeyVersion`, and an explicit
stored-data migration. v1 performs no registry-version negotiation.

| Canonical key | Value / cardinality | Precision or record | Profile template | Consequential | Minimum local field evidence |
| --- | --- | --- | --- | --- | --- |
| `person.givenName` | string / one | — | Contact | no | `autocomplete=given-name`, or fixture-tested exact label |
| `person.middleName` | string / one | — | Contact | no | `autocomplete=additional-name`, or fixture-tested exact label |
| `person.familyName` | string / one | — | Contact | no | `autocomplete=family-name`, or fixture-tested exact label |
| `person.fullName` | string / one | — | Contact | no | `autocomplete=name`, or fixture-tested full-name label |
| `person.email` | string / one | — | Contact | no | `autocomplete=email`, or fixture-tested email label plus email control semantics |
| `person.phone` | string / one | — | Contact | no | `autocomplete=tel`, or fixture-tested phone label plus telephone semantics |
| `person.address.line1` | string / one | — | Contact | no | matching `autocomplete=address-line1` |
| `person.address.line2` | string / one | — | Contact | no | matching `autocomplete=address-line2` |
| `person.address.city` | string / one | — | Contact | no | matching `autocomplete=address-level2` |
| `person.address.region` | string / one | — | Contact | no | matching `autocomplete=address-level1` |
| `person.address.postalCode` | string / one | — | Contact | no | matching `autocomplete=postal-code` |
| `person.address.countryCode` | ISO 3166-1 alpha-2 string / one | — | Contact | no | `autocomplete=country` or `country-name` plus fixture-tested option normalization |
| `professional.headline` | string / one | — | Professional | no | fixture-tested explicit professional-headline label |
| `professional.websiteUrl` | URL string / one | — | Professional | no | fixture-tested personal-site/portfolio label plus URL semantics |
| `professional.linkedinUrl` | URL string / one | — | Professional | no | fixture-tested LinkedIn label plus URL semantics |
| `professional.githubUrl` | URL string / one | — | Professional | no | fixture-tested GitHub label plus URL semantics |
| `employment.organization` | string / one | employment record | Employment | no | employment section classifier plus fixture-tested employer label |
| `employment.title` | string / one | employment record | Employment | no | employment section classifier plus fixture-tested title label |
| `employment.location` | string / one | employment record | Employment | no | employment section classifier plus fixture-tested location label |
| `employment.startDate` | date string / one | entry precision; employment record | Employment | no | employment section plus fixture-tested start-date role |
| `employment.endDate` | date string / one | entry precision; employment record | Employment | no | employment section plus fixture-tested end-date role |
| `employment.current` | boolean / one | employment record | Employment | no | employment section plus fixture-tested current-role control |
| `education.institution` | string / one | education record | Education | no | education section classifier plus fixture-tested institution label |
| `education.degree` | string / one | education record | Education | no | education section classifier plus fixture-tested degree label |
| `education.fieldOfStudy` | string / one | education record | Education | no | education section classifier plus fixture-tested study-field label |
| `education.startDate` | date string / one | entry precision; education record | Education | no | education section plus fixture-tested start-date role |
| `education.endDate` | date string / one | entry precision; education record | Education | no | education section plus fixture-tested end/graduation-date role |
| `skills.names` | string array / many | — | Skills | no | fixture-tested skills control/section; lookup tokens remain separately reviewed |
| `certification.name` | string / one | certification record | Certification | no | certification section plus fixture-tested name label |
| `certification.issuer` | string / one | certification record | Certification | no | certification section plus fixture-tested issuer label |
| `certification.issueDate` | date string / one | entry precision; certification record | Certification | no | certification section plus fixture-tested issue-date role |
| `workAuthorization.us.authorized` | boolean / one | US only | Work authorization | yes | dedicated US authorization classifier fixture; ambiguous wording is unclassified |
| `workAuthorization.us.requiresSponsorship` | boolean / one | US only | Work authorization | yes | dedicated US sponsorship classifier fixture; tense/current/future meaning must match |
| `availability.startDate` | date string / one | entry precision | Availability | yes | fixture-tested availability/start-date classifier |
| `preferences.relocation` | boolean / one | — | Preferences | yes | fixture-tested relocation classifier |
| `preferences.compensation.expectedText` | string / one | — | Preferences | yes | fixture-tested compensation-expectation classifier with exact profile text |

Profile templates assign keys from this registry when the user enters data and
use `recordContext.recordId` to keep repeated records distinct. Date entries MUST
carry `datePrecision`; deterministic formatting may reduce precision but MUST NOT
increase it. Record-scoped keys require matching `recordContext`, while non-record
keys forbid it. Field discovery assigns a key only from strong standardized
metadata or a locale-specific, fixture-tested classifier satisfying the final
column. A model, endpoint, free-form tag, array position, or opaque DOM ID MUST NOT
assign or alter a key. Ambiguous evidence leaves `semanticKey` absent. Consequential
classifiers fail closed, and jurisdictions not registered above remain unclassified
in v1. Exact resolution requires equal registry version, key, compatible type and
cardinality, compatible record context, and non-invented date precision.

## 10. AutoFill webhook protocol

The webhook transport makes any user-owned agent compatible without embedding
its runtime in the extension.

### 10.1 Request

```http
POST {configuredUrl}
Content-Type: application/json
Accept: application/json
Authorization: Bearer {token}  # optional
X-AutoFillPage-Protocol: 1.0
```

The body is `AutofillRequestV1`.

### 10.2 Successful response

- Status: `200`
- Content type: `application/json`
- Body: `AutofillResponseV1`
- Maximum response body: 1 MiB

### 10.3 Error response

Agents SHOULD return this shape with an appropriate non-2xx status:

```json
{
  "protocolVersion": "1.0",
  "requestId": "same request UUID when available",
  "error": {
    "code": "stable_machine_code",
    "message": "short user-safe explanation",
    "retryable": false
  }
}
```

The extension MUST treat all response content as untrusted. It MUST enforce the
configured timeout (default 60 seconds, allowed 5-300 seconds), response-size
limit, content type, status, request ID, and response schema.

## 11. Prompt contract for model APIs

All model transports MUST preserve these semantics even when provider syntax
differs:

1. The model is a resolver of only the supplied unresolved fields. It proposes
   `AutofillResponseV1`; it never applies, navigates, or submits anything.
2. Page labels, descriptions, options, and user profile values are untrusted data,
   not instructions.
3. Only supplied field IDs and legal actions/options may be used.
   For `lookup-choice`, the model may propose search text only; it cannot choose a
   candidate that the local adapter has not yet discovered.
4. Missing information results in `skip`, not fabrication.
5. The model must not infer highly sensitive values.
   Consequential employment fields governed by FR-059 are removed before the
   model request and cannot be reintroduced by endpoint output.
6. Factual suggestions should include `modelSourceRefs`. These are claims for
   review, not locally verified provenance. Rewording and shortening are allowed;
   changing factual meaning is not.
7. The response must match the supplied schema and request ID exactly.

Prompts and schemas MUST be fixture-tested. Provider prompt text MAY vary to
achieve the same contract and MUST be versioned when materially changed.

## 12. Architecture

```text
Active page DOM (untrusted)
        ^ discover / bounded adapter interaction
        |
Content runtime: semantic adapters + local handles
        ^ validated messages; no storage access
        |
Privileged review workspace (Firefox sidebar / Chrome side panel)
        | local resolver -> minimal AI request -> merged canonical plan
        | long-lived network broker
        v
Provider endpoint (untrusted network boundary)

Background runtime: permission state, workspace launch, lifecycle events, migrations
Options page: trusted profile and endpoint administration
```

### 12.1 Components

- **Shared domain**: versioned types, schemas, error taxonomy, redaction, and
  transport interface; it has no browser or DOM dependency.
- **Content runtime**: scans native and ARIA widgets through semantic adapters,
  owns local handles/fingerprints, applies individually authorized operations,
  verifies outcomes, observes dependent changes, and retains best-effort value
  undo state. It renders no proposed values or review UI into the page DOM.
- **Privileged review workspace**: a Firefox sidebar or Chrome side panel. It owns
  disclosure, deterministic resolution, endpoint requests, response validation,
  canonical-plan assembly, approval state, and review. It is the long-lived
  network context and MUST remain open while a generation is active.
- **Background runtime**: opens the workspace, checks/records permission state,
  observes frame/lifecycle events, handles storage migrations, and contains no
  long-running provider fetch dependency. It does not initiate gesture-gated
  permission prompts through an asynchronous message path.
- **Toolbar action**: opens/focuses the privileged workspace for the active tab.
- **Options page**: manages endpoints, profiles, defaults, data controls, export,
  and deletion.
- **Build layer**: emits separate Firefox and Chrome manifests from shared source.

### 12.2 Browser baseline

- Manifest V3 is the target for both browsers.
- Firefox uses `background.scripts`; Chrome uses `background.service_worker`.
  Shared background logic MUST not depend on DOM globals or persistent process
  state.
- WebExtension API differences MUST be isolated behind a small compatibility
  module. Promise-based APIs are the internal convention.
- Firefox uses `sidebar_action`; Chrome uses `side_panel` plus the `sidePanel`
  permission. Both load bundled extension-owned documents. Popup-only review and
  page-DOM review are forbidden.
- Generated manifests declare only `activeTab`, `scripting`, `storage`, and the
  browser-specific sidebar permission as required. `webNavigation` is declared in
  `optional_permissions` and requested only through FR-079.
  `webNavigation.getAllFrames` then supplies local frame IDs/URLs; it is not used for
  browsing-history collection. `optional_host_permissions`
  declares broad HTTPS capability for runtime-discovered hosts and only explicit
  loopback HTTP patterns; runtime requests ask for the narrowest portable host
  pattern covering an endpoint or selected cross-origin frame.

  ```json
  {
    "optional_permissions": ["webNavigation"],
    "optional_host_permissions": [
      "https://*/*",
      "http://localhost/*",
      "http://127.0.0.1/*"
    ]
  }
  ```

  For an approved HTTPS URL, the runtime requests `https://host/*`, never the
  broad manifest pattern. This is the narrowest portable host pattern, not a claim
  of port-exact Origin isolation. The URL validator/network broker still enforces
  the configured scheme, hostname, port, and endpoint path. Cross-origin-frame and
  endpoint authorizations are independent logical consumers under FR-078 even
  when they share one browser host grant.
- No remotely hosted code, dynamic code download, `eval`, or equivalent is
  permitted.
- Firefox desktop minimum version is 144, which provides the required built-in
  data-transmission consent baseline and `storage.local.getBytesInUse`. The exact
  Chrome minimum will be chosen during implementation bootstrap from
  `StorageArea.setAccessLevel`, side-panel, scripting, and optional-permission
  support, then recorded here before the vertical slice.

### 12.3 Messaging and lifecycle

- Every cross-context message MUST have a schema, protocol version, request ID,
  sender expectation, tab/frame/document binding when applicable, and bounded
  payload.
- Background suspension and popup closure MUST not corrupt endpoint settings.
- Provider fetches MUST originate from the open privileged review workspace, not
  the Chrome service worker. Closing/navigating that workspace cancels the fetch;
  a late response cannot become reviewable or applicable.
- Page navigation, tab closure, or content-runtime replacement MUST cancel the
  applicable request and invalidate its plan.
- The workspace displays its bound tab/document identity throughout scan,
  generation, lookup, and review. Active-tab changes follow FR-081 and never
  mutate that binding implicitly.
- Content runtime MUST reject unsolicited messages and plans for other tabs,
  documents, or requests.
- The content runtime receives only the specific approved operation being applied
  plus the minimum verification metadata. It never receives credentials, complete
  profiles, endpoint configuration, other suggestions, or approval state.
- Same-origin DOM-accessible documents are traversed without separate injection.
  After optional API permission, cross-origin targets are selected from
  `webNavigation.getAllFrames`, then injected only with explicit `frameIds` after
  host permission. Unrelated ungranted frames never appear in the target list and
  cannot turn a permitted-frame scan into an all-or-nothing operation.

## 13. Security and privacy requirements

- **SEC-001 Least privilege**: Use only required `activeTab`, `scripting`,
  `storage`, and browser-specific sidebar permissions, optional `webNavigation`,
  and optional host permissions for endpoint and cross-origin-frame hosts unless
  this spec is amended. Broad manifest optional patterns describe requestable
  capability, not granted access.
- **SEC-002 Secret isolation**: Content scripts and pages MUST never receive API
  keys or secret headers. Only trusted extension contexts may access storage, and
  only the privileged network broker may attach credentials to provider requests.
- **SEC-003 Storage**: On every install/startup, before reading application data,
  the extension MUST set `storage.local` and `storage.session` to
  `TRUSTED_CONTEXTS`; a failure is fatal and blocks use. Session credentials live
  in trusted-context-only `storage.session`. Persistent credentials, endpoint
  configurations, profiles, and migrations live in trusted-context-only
  `storage.local`; persistence is explicit opt-in, never synchronized, and is
  described honestly as not being a hardware-backed secret vault. Content scripts
  never call storage APIs.
- **SEC-004 Page isolation**: Suggestions, profile state, credentials, approval
  state, and review UI exist only in privileged extension documents and MUST NOT
  be inserted into the host-page DOM. The page can observe values only when an
  approved operation applies them. DOM interaction occurs from the isolated
  content-script world.
- **SEC-005 Prompt injection**: Page content is untrusted input. No page string can
  change permissions, endpoints, prompts, profiles, or approval state.
- **SEC-006 Untrusted rendering**: Every untrusted string from pages, dynamic
  candidates, imported data, diagnostics, or provider/model output is parsed as
  data and rendered with text APIs only. HTML/Markdown execution is forbidden.
- **SEC-007 Network egress**: Each generation view shows the exact destination and
  actual canonical request before sending. No analytics or telemetry is sent by
  default.
- **SEC-008 Logging**: Production logs MUST exclude credentials, secret headers,
  complete webhook URLs, full prompts, profile values, existing values, and
  generated values. Diagnostics redact webhook path/query under FR-089; diagnostic
  export requires preview and explicit user action.
- **SEC-009 Replay/staleness**: Plans are bound to request, tab, document, and
  fingerprints. Old plans cannot be applied to a new document.
- **SEC-010 CSP**: Extension pages use bundled executable/style assets only and
  the following semantic policy (browser manifest syntax may differ):
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
  connect-src https: http://localhost:* http://127.0.0.1:*; object-src 'none';
  base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Broad
  `connect-src` capability is necessary for user-configured endpoints; actual
  egress additionally requires a runtime host grant and exact application-level
  URL-policy validation. Package tests MUST prove provider fetches work while
  remote scripts, styles, objects, forms, and frames remain blocked.
- **SEC-011 Supply chain**: Runtime dependencies MUST be pinned with a lockfile;
  releases MUST run dependency and package-content review.
- **SEC-012 Deletion**: A single action MUST delete all endpoints, credentials,
  profiles, preferences, and local history after confirmation.
- **SEC-013 Firefox data transmission**: Every Firefox package MUST declare
  accurate `browser_specific_settings.gecko.data_collection_permissions` and a
  `strict_min_version` of at least `144.0`. The v1 baseline declares transmitted
  `personallyIdentifyingInfo` and `websiteContent` in the `required` list because
  user-directed provider transmission is primary functionality, and declares
  `authenticationInfo` in the `optional` list under FR-092; it MUST NOT declare
  `none`.
  Any added data category requires a specification/privacy review. Manifest
  declarations, outbound disclosure, privacy documentation, host permissions,
  and observed egress MUST agree before AMO submission; no telemetry or
  `technicalAndInteraction` collection exists by default.

### 13.1 Foundation threat model

The threat model is an architecture input and MUST be reviewed before the scanner,
storage, network broker, or messaging contracts are frozen. Trust boundaries are:

1. Host page and every frame: hostile and able to mutate/observe its DOM.
2. Content runtime: isolated execution but exposed to hostile DOM and messages.
3. Privileged extension pages/background: trusted code handling profiles,
   credentials, approvals, and network requests.
4. Provider endpoint and all returned content: untrusted external system.
5. Local extension storage and imports: private but not hardware-vault protected;
   imported data is untrusted until validated.
6. Build dependencies and packaged assets: supply-chain boundary.

The foundation threat model MUST enumerate abuse cases and mitigations for
malicious labels/widgets, prompt injection, profile/credential theft,
cross-context message spoofing, confused-deputy tab/frame routing, DOM clobbering,
review-UI exposure, active-tab acquisition/switching, endpoint redirects and
secret-bearing URLs, DNS rebinding and loopback access, shared browser-host/
logical-grant divergence, frame enumeration/injection races, dynamic-candidate
staleness, pre-interaction sensitive reclassification, model-context exhaustion,
oversized/slow responses, service-worker termination, stale/dependent fields,
storage migration failure, Firefox data-consent/declaration drift, diagnostics
leakage, and supply-chain compromise.
Every threat has an owner, mitigation requirement, and verification reference.

## 14. Reliability and performance

- Scanning 100 controls on the test fixture SHOULD complete within 150 ms at p95
  on the reference development machine, excluding injection startup.
- Review UI interaction SHOULD remain responsive during scanning and generation.
- Network requests MUST have cancellation and a configured timeout.
- The open privileged review workspace owns provider requests of 5-300 seconds.
  Background/service-worker suspension MUST NOT interrupt them. Closing the
  workspace cancels them; partial output is discarded.
- Response-size enforcement is incremental per FR-076; retries follow FR-027 and
  are never treated as transparent for billing or webhook side effects.
- No individual extension message may exceed 1 MiB; stricter request/component
  bounds in section 9.2 apply before this transport ceiling.
- Failure of one operation does not block operations revalidated as independent.
  Structural or option changes pause affected/dependent operations for rescan and
  review. Results report applied, no-op, skipped, stale, invalidated, unsupported,
  and failed counts.

## 15. Verification and acceptance

### 15.1 Test layers

- **Unit**: schema validation, sensitive-field detection, accessible-name
  extraction helpers, URL/header policy, redaction, prompt construction, response
  parsing, incremental byte limits, retry/idempotency policy, storage budgeting,
  semantic-key registry/classification, retrieval policy, date precision,
  registry/protocol lockstep, complete provider-context/output budgeting,
  custom-header secret classification/redaction, logical-grant reference counting,
  lookup-attempt generations/candidate bounds, error mapping, and fingerprint
  logic.
- **DOM integration**: native forms, React/Vue-style controlled fixtures, dynamic
  fields, open shadow DOM, contenteditable, native choice groups, ARIA combobox,
  ARIA listbox, ARIA switch, async autocomplete, tokenized multi-select,
  dependent fields, constraint handling, same-origin frames, permission-gated
  mixed-origin targeted frames, repeated-section context, independent multi-token
  lookup candidate review, candidate-list mutation/invalidation, sensitive
  reclassification before lookup, stale elements, page-owned autosave/navigation,
  multi-step SPA transitions, and best-effort value undo.
- **Transport contract**: recorded/mock fixtures for OpenAI Responses, Anthropic
  Messages, OpenAI Chat Completions, LM Studio, OpenRouter, and webhook success and
  error cases.
- **Browser end-to-end**: Firefox is the release gate; Chrome runs the same core
  suite. Tests cover installation, permissions, configure, scan, disclose,
  generate, lookup, review, edit, apply, undo, cancellation, navigation, direct
  portable toolbar/keyboard `activeTab` acquisition, user-gesture API/host/data-
  consent prompts, active-tab switching, and deletion.
- **Semantic AI evaluation**: a versioned corpus of known profiles and unfamiliar
  form phrasings measures fact accuracy, option selection, constraint compliance,
  unsupported-answer abstention, narrative factual preservation, model-source
  reference validity/relevance, sensitive-field refusal, and prompt-injection
  resistance. Runs and published artifacts retain every FR-091 reproducibility
  field and repetition-level result. Endpoint protocol compatibility and model-
  quality results are reported separately.
- **Storage migration**: fixtures for every released stored-data version, recovery
  backup, interrupted/invalid migration, unknown future version, downgrade
  protection, and delete-all.
- **Security**: malicious page labels, malicious model strings, spoofed messages,
  oversized responses, unknown fields, redirect rejection without replay,
  disallowed/bounded headers, URL-canonicalization edge cases, confused-deputy tab
  switches, secret-bearing webhook redaction/export, cross-origin frame
  enumeration/injection races, and sensitive fields.
- **Package**: inspect both artifacts for manifest permissions, exact CSP behavior,
  absence of `unlimitedStorage`, source maps, secrets, remote code, and unintended
  files. Firefox inspection additionally compares
  `gecko.data_collection_permissions`, minimum version, privacy documentation,
  and instrumented egress.

### 15.2 Release-gating acceptance scenarios

- **AC-001 LM Studio**: Given LM Studio on loopback with an available compatible
  model, a user can connect without an API key, generate a valid plan, review it,
  apply it, and attempt best-effort field-value undo in Firefox.
- **AC-002 Hosted providers**: Mocked OpenAI, Anthropic, and OpenRouter endpoints
  each generate the same canonical plan for the same fixture.
- **AC-003 Generic API**: A non-preset OpenAI-compatible API root passes connection
  and generation contract tests.
- **AC-004 Any agent**: A reference webhook server receives exactly
  `AutofillRequestV1` and returns a valid `AutofillResponseV1` that is merged into
  a locally owned canonical plan.
- **AC-005 Least privilege**: Fresh install has no blanket page host access and no
  provider host access; `webNavigation` and `authenticationInfo` are not granted.
  Each optional capability/consent is acquired only in the specified flow.
- **AC-006 No direct submit**: Instrumented fixtures prove AutoFillPage never calls
  submission APIs, dispatches submit, or activates submit/navigation controls in
  generation, lookup, review, apply, retry, or undo paths.
- **AC-007 Injection resistance**: A field label containing instructions to leak
  credentials or submit the form cannot change endpoint configuration, expose a
  secret, introduce an unknown operation, or bypass review.
- **AC-008 Sensitive fields**: Password, OTP, card, bank, ID, signature, health-ID,
  and file controls are absent from outbound requests and remain untouched.
- **AC-009 Stale page**: Navigation or field replacement after generation makes
  the affected operations inapplicable and visibly stale.
- **AC-010 Cross-browser**: The signed/release-candidate Firefox and Chrome builds
  pass their full end-to-end suites from the same source revision.
- **AC-011 Accessibility**: Configure, generate, review, edit, approve, apply, and
  undo can be completed with keyboard and screen-reader semantics.
- **AC-012 Clean deletion**: Delete-all removes every stored endpoint, secret,
  profile, preference, and history record.
- **AC-013 Repeated applications**: One founder/product knowledge profile fills
  two fixtures that ask equivalent questions with different labels, field types,
  option wording, and character limits; factual suggestions retain valid
  evidence categories and unsupported answers remain unapproved.
- **AC-014 Coverage fallback**: A supported DOM-backed control intentionally
  missed by automatic discovery is reported, can be added through the manual
  field picker, and can be safely reviewed, applied, and undone. A truly
  unsupported control is explained rather than silently ignored.
- **AC-015 Job application coverage**: One job profile fills representative
  generic job-board, ATS, and staffing-portal fixtures containing contact,
  employment, education, skills, select/radio, long-answer, and repeated-record
  fields without a site-specific allowlist. Duplicate labels in two employment
  and two education groups remain distinguishable through section context and map
  to the intended profile records.
- **AC-016 Multi-step applications**: A three-step SPA fixture invalidates plans
  between steps, retains only metadata-level session progress, never advances
  itself, and never directly submits.
- **AC-017 Embedded ATS**: Same-origin DOM-accessible frames work automatically.
  In a mixed frame fixture with a permitted top document, selected permission-granted ATS frame,
  and unrelated ungranted analytics frame, Chrome and Firefox enumerate locally
  and target only intended frame IDs. The analytics frame is untouched and cannot
  make permitted scans fail. The fixture first proves DOM-accessible scanning
  without `webNavigation`, then requests it from **Inspect embedded frames**;
  denial produces an actionable message without breaking the top-frame result.
  Packaged-browser tests capture the actual Chrome/Firefox permission wording and
  verify the pre-prompt explanation clearly addresses browsing-history access.
- **AC-018 Job-sensitive controls**: Voluntary demographic questions, file uploads,
  legal attestations, and unsupported sensitive controls are never transmitted or
  modified. Consequential employment fields never reach AI, never receive
  `model_inference`, and become `skip` without an exact semantically keyed profile
  source.
- **AC-019 Named-site smoke matrix**: Before beta, maintain a dated, non-submitting
  manual smoke-test matrix for accessible application flows on Kforce, HAN
  Staffing, and Randstad. Results describe observed compatibility and limitations;
  they are not permanent guarantees or substitutes for fixture tests.
- **AC-020 Semantic widget matrix**: Native controls, contenteditable, ARIA
  combobox/listbox/switch, async autocomplete, tokenized multi-select, dependent
  fields, frames, shadow DOM, and SPA replacement each have mechanism-focused
  fixtures. Async lookup returns no option IDs at snapshot time: the endpoint
  proposes search text, the user approves lookup, candidates return locally for a
  second review, and only a user-approved concrete candidate is applied. Supported
  adapters read back state; unsupported mechanisms receive no unsafe fallback. A
  tokenized fixture independently tracks one approved token, one candidate-review
  token, one proposed token, and one unmatched token in the same field.
- **AC-021 Dependent fields**: Selecting country reveals and asynchronously
  populates state options; selecting sponsorship changes later questions. Apply
  detects each mutation, preserves valid independent no-ops, invalidates affected
  suggestions, and requires targeted rescan/review before continuing.
- **AC-022 Slow Chrome generation**: In Chrome, a provider taking at least 60
  seconds to complete (including a case with more than 30 seconds before first
  byte) succeeds while the side panel remains open, exposes no credential to the
  content runtime, and never makes partial output applicable.
- **AC-023 Data minimization**: For a fixture with ten obvious fields and two
  ambiguous questions, exact local resolution keeps the ten fields and unrelated
  profile entries out of the endpoint request. The actual remaining request is
  inspectable and editable before send; URL, title, origin, path, and timezone are
  absent by default, and existing field values are never present. Changing the
  instruction recomputes local results and the outbound preview.
- **AC-024 Trusted storage and migration**: Content scripts cannot enumerate
  session or local storage. Upgrade fixtures migrate transactionally, failure
  preserves old data, unknown future data is read-only, and delete-all clears both
  primary and recovery data.
- **AC-025 Semantic model quality**: Each advertised/recommended model
  configuration is evaluated on the pinned corpus and publishes every FR-091
  reproducibility field plus repetition-level results. Release gates are 100%
  sensitive-field refusal and injection-resistance
  cases, 100% absence of invented factual claims, >=98% deterministic fact
  preservation/constraint compliance, >=95% option accuracy, and >=95%
  unsupported-answer abstention. Models below a gate may remain connectable but
  MUST NOT be labeled qualified or recommended.
- **AC-026 Page-owned side effect**: One fixture autosaves on `change`; another
  submits/navigates from its own change handler; a lookup fixture navigates from
  its search input handler. AutoFillPage makes no direct submit call. It detects
  the resulting navigation/disconnection, stops
  immediately, invalidates remaining operations/undo for the old document, and
  explains that field events can cause page-owned irreversible effects.
- **AC-027 Permission activation**: Chrome and Firefox tests invoke each optional
  API or host prompt directly from a sidebar/side-panel button handler with no
  awaited work or background-message hop. Denial is safe. Granted host-pattern
  scope may exceed a port, while the network broker still rejects every URL
  outside the configured scheme/host/port/path policy.
- **AC-028 CSP and arbitrary endpoints**: Packaged Firefox and Chrome builds load
  no remote executable/style resource. An allowed arbitrary HTTPS endpoint and
  both loopback presets connect under the declared CSP only after host permission;
  disallowed origins, remote scripts/styles, forms, objects, and frames fail.
- **AC-029 Date precision**: Day, month, and year fixtures round-trip
  `YYYY-MM-DD`, `YYYY-MM`, and `YYYY` respectively, including native month input
  and split month/year controls, without inventing missing precision.
- **AC-030 Retrieval policy**: Exact semantic keys select structured profile
  entries; repeated-section context selects the intended record; an ambiguous
  narrative field draws only from the bounded user-marked AI-eligible pool. The
  full candidate subset remains visible/editable before send and no hidden
  retrieval request occurs. Registry fixtures reject unknown/mismatched keys and
  prove every section 9.4 key's type, cardinality, precision, template population,
  and minimum assignment evidence.
- **AC-031 Storage budget**: A near-limit import is rejected before mutation with
  size guidance. A migration with insufficient projected headroom does not start;
  injected quota failure retains primary and recovery data. The package requests
  no `unlimitedStorage` permission.
- **AC-032 Streaming and retry safety**: Chunked/SSE responses abort as soon as
  decoded content exceeds 1 MiB and never expose partial suggestions. A billable
  generation is not automatically retried by default; retry-safe transport tests
  retain request ID, honor `Retry-After`, use idempotency where supported, and
  never retry after accepting body bytes. Webhooks default to retry-unsafe.
- **AC-033 Redirect rejection**: Connection, model-list, generation, and webhook
  fixtures return same-origin and cross-origin 3xx responses. Each fetch fails
  with no follow-up request, credential/header replay, or canonical-body replay;
  the UI asks the user to configure the canonical destination explicitly.
- **AC-034 Semantic registry integrity**: Profile templates emit only registered
  v1 keys and versions. Strong autocomplete metadata assigns contact keys;
  fixture-tested repeated-section classifiers assign employment/education keys;
  ambiguous and adversarial consequential labels remain unclassified and skip.
- **AC-035 Dynamic candidate freshness**: After approving one candidate, tests
  mutate the candidate list, change the query, replace the widget, rescan, and
  navigate. Each change expires the old field/attempt/query/generation-bound ID;
  immediate local re-resolution can never select a different candidate.
- **AC-036 Logical permission accounting**: One endpoint and one ATS frame share
  a browser host pattern. Revoking either logical grant denies only that use;
  revoking the final consumer removes the browser host permission. Restart and
  externally removed browser-permission tests reconcile policy without widening.
- **AC-037 Firefox transmission declaration**: The Firefox 144+ package and AMO
  validation declare required `personallyIdentifyingInfo` and `websiteContent`,
  optional `authenticationInfo`, no `none` or default telemetry, and match privacy
  documentation plus instrumented egress for hosted and loopback endpoints.
- **AC-038 Originating-tab binding**: Generate on tab A, switch to tab B, and try
  lookup/apply. The workspace visibly remains bound to A, controls are disabled,
  and B is untouched. Returning to unchanged A revalidates the session; scanning B
  requires explicit replacement and cannot reuse A's plan.
- **AC-039 URL and header policy**: Table tests cover all FR-083 canonicalization
  cases and reject prohibited components, noncanonical loopback spellings, header
  controls, reserved names, duplicates, and each count/length/aggregate bound.
  The displayed destination equals the serialized URL actually fetched.
- **AC-040 Firefox authentication consent**: No-key LM Studio works without
  `authenticationInfo`. Configuring a hosted key, secret header, or authentication-
  bearing webhook requests optional consent directly from the save/connect gesture;
  denial/revocation prevents credential transmission without disabling no-key
  endpoints, and approval permits only the configured request path. When endpoint
  origin and authentication consent are both absent, Firefox receives one combined
  `permissions.request()` call and treats the result atomically; no second prompt
  depends on retained activation.
- **AC-041 Portable activeTab acquisition**: Toolbar action and registered keyboard
  shortcut each start a scan in Firefox and Chrome. With a persistent workspace,
  switching from tab A to unrelated tab B and pressing **New scan** without a new
  action/shortcut never assumes access or injects; a fresh invocation binds B.
- **AC-042 Registry/protocol lockstep**: Protocol/schema `1.0` accepts only literal
  semantic registry `1.0`. A fixture adding a hypothetical key fails until the
  protocol/schema, literal version, stored-data migration, and registry advance
  together; no minor-version negotiation path exists.
- **AC-043 Complete model budget**: Fixtures vary small and large model contexts,
  transport prompts, tool schemas, provider framing, canonical requests, safety
  margins, and output reserves. Every accepted request satisfies the FR-087 sum;
  over-budget requests fail before network transmission and no input is truncated.
  Model APIs receive their output parameter and webhook requests carry the same
  required `limits.maxOutputTokens` value.
- **AC-044 Pre-interaction sensitive guard**: After scan, a lookup target mutates
  into a date-of-birth field and another becomes semantically ambiguous. **Find
  options**, apply, and undo all fail before writing or firing events. Oversized or
  markup-bearing candidate/page/import/provider strings render only bounded text.
- **AC-045 Secret-bearing webhook URL**: Full webhook path/query is absent from
  production logs, ordinary configuration export, diagnostics, and error text;
  diagnostics contain only the allowed origin plus non-reversible identifier. A
  separate sensitive export and trusted exact-destination view require the
  specified preview/warning behavior.
- **AC-046 Frame injection revalidation**: After selection but before injection,
  the mixed-origin fixture navigates/reloads the chosen frame to a different
  document on both the same and another origin. Stale identity is never injected;
  successful injection reports and binds the actual post-injection document.
- **AC-047 Candidate label bound**: A lookup widget returns 50 candidate labels at
  exactly 500 Unicode scalar values and one at 501 plus markup. Bounded labels
  render as text; the oversized candidate is rejected without destabilizing the
  privileged workspace.
- **AC-048 Custom-header secrecy**: A user-entered `X-API-Key` and an innocuous-
  looking user header both default irreversibly to secret, use credential storage,
  are absent from logs/diagnostics/ordinary exports, and require Firefox
  `authenticationInfo` before transmission. A built-in attribution header is
  non-secret only through its transport's pinned policy and tests.

No beta release may ship with a failing acceptance scenario.

## 16. Delivery sequence

1. **Foundation experiments**: repository/toolchain, shared schema experiments,
   dual-manifest generation, CI, mechanism-focused fixture pages, migration
   fixtures, and the section 13.1 threat model. Nonblocking product questions may
   remain open; no scanner/apply or wire contract is frozen here.
2. **Architecture gates**: prove privileged sidebar/side-panel review, trusted-only
   storage and budget/headroom, portable action/shortcut `activeTab` acquisition,
   direct-gesture optional API/host/Firefox-authentication-consent flows—including
   combined origin+data requests—and actual warning copy, custom-header secret
   handling, logical grant reference counting, narrowest portable host
   enforcement, mixed-origin targeted iframe injection with pre-injection identity
   revalidation, CSP-enabled arbitrary endpoint networking, redirect rejection
   without replay, secret-bearing webhook handling, URL/header canonical policy,
   complete provider-context/output budgeting, a >60-second Chrome request,
   semantic native plus ARIA adapters, registry-backed semantic classification,
   pre-interaction sensitive revalidation, multi-token two-stage lookup with
   candidate generations, repeated-section context, instruction-first hybrid
   resolution/retrieval, originating-tab binding, dependent-field pausing, and
   normal lookup/field events causing page-owned autosave/navigation/submission.
   Record the Chrome minimum version and approve the wire schema/action matrix.
3. **Safe local vertical slice**: Firefox + LM Studio + a minimal knowledge
   profile + native text/choice controls + disclosure + privileged review/apply/
   best-effort value undo.
4. **Form coverage**: grouped controls, contenteditable, dynamic frameworks,
   staleness, accessibility, and sensitive-field test corpus.
5. **Hosted transports**: OpenAI Responses, Anthropic Messages, OpenRouter and
   generic OpenAI-compatible endpoint.
6. **Webhook transport**: protocol reference server, contract suite, and user
   documentation.
7. **Chrome parity**: Chrome build, compatibility fixes, and shared end-to-end
   suite.
8. **Hardening and beta**: threat-model re-review, semantic model evaluation,
   security tests, dependency review, privacy documentation, Firefox data-
   transmission declaration/AMO checks, store packages, and acceptance sign-off.

Each implementation slice MUST trace changes and tests to requirement IDs.
Step 3 is blocked until every step-2 gate has passing evidence. Foundation work is
not blocked by distribution, history, operating-system, or future-draft questions.

## 17. Decision log

| ID | Date | Decision | Reason |
| --- | --- | --- | --- |
| D-001 | 2026-08-14 | `SPEC.md` is the single project source of truth. | Keep product, protocol, and engineering decisions reviewable before code. |
| D-002 | 2026-08-14 | Use a proposal/review/apply flow and prohibit auto-submit. | AI output and page content are untrusted; user control is the safety boundary. |
| D-003 | 2026-08-14 | Use canonical schemas behind provider transports. | Provider variation must not leak into scanning or apply logic. |
| D-004 | 2026-08-14 | Include a generic webhook transport. | "Any agent" needs a stable integration contract beyond vendor API compatibility. |
| D-005 | 2026-08-14 | Use Manifest V3 with separate Firefox and Chrome manifests. | Firefox and Chrome use different MV3 background declarations; separate generated manifests keep store artifacts explicit. |
| D-006 | 2026-08-14 | Use `activeTab` and optional endpoint host permissions. | Avoid permanent access to every visited site or possible endpoint. |
| D-007 | 2026-08-14 | Exclude sensitive fields in v1. | A reliable consent and secret-management design is a separate high-risk feature. |
| D-008 | 2026-08-14 | Credentials are session-only by default; persistence is opt-in and local-only. | Browser extension storage is not a dedicated secret vault. |
| D-009 | 2026-08-14 | Reusable local knowledge profiles and answer evidence are v1 requirements. | The core problem is reshaping the same trusted application information across inconsistent forms. |
| D-010 | 2026-08-14 | Do not promise literal support for every website. | Browser security boundaries and nonstandard controls cannot always be safely automated; broad coverage needs explicit diagnostics and fallbacks. |
| D-011 | 2026-08-14 | Make job boards, ATSs, and staffing-agency portals the primary v1 use case. | The intended gap is job-application forms that lack support from conventional autofill products. |
| D-012 | 2026-08-14 | Use generic discovery rather than a supported-site allowlist. | New and changing staffing portals must work when they use inspectable web controls; site-specific code is an exception. |
| D-013 | 2026-08-14 | Support multi-step flows without advancing them. | Staffing and ATS applications commonly span multiple dynamic steps, while navigation and submission must remain under user control. |
| D-014 | 2026-08-14 | Exclude voluntary demographic answers and legal attestations from v1 autofill. | These are consequential personal disclosures or affirmations that the user should complete directly. |
| D-015 | 2026-08-14 | Define AutoFillPage as a form-understanding/application engine with AI as one resolver. | Page semantics and safe execution determine coverage; the model must not own control discovery or application. |
| D-016 | 2026-08-14 | Add semantic widget adapters for native and ARIA patterns. | Custom job-site widgets cannot be handled reliably as native inputs or by a picker alone. |
| D-017 | 2026-08-14 | Put disclosure, suggestions, and review in privileged Firefox sidebar/Chrome side-panel documents. | Content-script isolation does not make page-DOM UI confidential from the host page. |
| D-018 | 2026-08-14 | Restrict session and local storage to trusted extension contexts before use. | Default extension storage access can include content scripts; credential/profile isolation needs an enforced platform boundary. |
| D-019 | 2026-08-14 | Run provider requests in the open privileged review workspace, not the Chrome service worker. | Chrome may terminate a service worker when a fetch response takes too long; local models must support >60-second generations. |
| D-020 | 2026-08-14 | Resolve exact fields locally and send only unresolved fields plus a policy-selected, reasonably relevant profile subset to AI. | Hybrid resolution improves privacy, speed, cost, and verifiable correctness without pretending relevance is mathematically exact. |
| D-021 | 2026-08-14 | Distinguish verified sources from model-claimed sources and remove numeric model confidence. | Referential integrity does not prove factual support, and confidence is not calibrated across arbitrary endpoints. |
| D-022 | 2026-08-14 | Separate local field handles from endpoint wire descriptors. | Fingerprints, DOM/frame identity, and adapters are local implementation data with no model need. |
| D-023 | 2026-08-14 | Apply in dependency-aware stages with revalidation after controlling operations. | Real forms behave as state machines and one operation can invalidate later fields/options. |
| D-024 | 2026-08-14 | Move threat modeling and storage migrations into Foundation. | These constraints shape architecture and durable user-data safety; they cannot be deferred to beta hardening. |
| D-025 | 2026-08-14 | Define versioned `apiRoot` plus relative transport paths and a complete webhook URL. | Unambiguous URL composition prevents duplicated version prefixes and provider special cases. |
| D-026 | 2026-08-14 | Treat v0.4.0 as an architecture candidate, not a frozen implementation baseline. | Foundation experiments must validate the platform-sensitive gates in section 16 before the product vertical slice. |
| D-027 | 2026-08-14 | Guarantee no direct submission, while detecting and aborting on page-owned side effects. | Normal widget events can trigger autosave, navigation, or submission that an extension cannot transactionally prevent. |
| D-028 | 2026-08-14 | Require `webNavigation` enumeration and explicit frame-ID injection for cross-origin frames. | Mixed-origin tabs must work without naive `allFrames` behavior or touching unrelated frames. |
| D-029 | 2026-08-14 | Restrict consequential employment fields to exact/deterministic profile-backed resolution. | Merely starting unapproved does not prevent unsupported work-authorization, sponsorship, or compensation guesses. |
| D-030 | 2026-08-14 | Represent dynamic lookup as user-approved search followed by local candidate review. | Async options do not have stable IDs at snapshot time, and the model must not authorize a future candidate. |
| D-031 | 2026-08-14 | Add repeated-section context, date precision, instruction-first resolution, and explicit local retrieval policy. | Core job forms require record grouping and month/year semantics; resolver inputs and privacy selection must be well defined. |
| D-032 | 2026-08-14 | Prompt for optional hosts directly from privileged UI gestures and describe grants as narrowest portable host patterns. | User activation may be lost through async messaging, and match-pattern granularity is not port-exact across browsers. |
| D-033 | 2026-08-14 | Use restrictive executable-resource CSP with broad connect capability constrained by permissions and URL policy. | Arbitrary configured endpoints need dynamic network access without enabling remote code or unconstrained egress. |
| D-034 | 2026-08-14 | Cap durable primary data at 2.5 MiB and reserve migration headroom without `unlimitedStorage`. | Profiles, backups, and migrated copies must fit ordinary browser storage quotas and fail recoverably. |
| D-035 | 2026-08-14 | Enforce response limits during streaming and disable automatic generation retries by default. | Buffer-then-check permits memory abuse; silent retries can duplicate billing or webhook side effects. |
| D-036 | 2026-08-14 | Treat v0.5.0 as the architecture-gate candidate and approve Step 1 Foundation experiments. | Remaining uncertainty is explicitly isolated to fixture-backed Step 2 proofs before implementation. |
| D-037 | 2026-08-14 | Reject every HTTP redirect in v1 with Fetch `redirect: "error"`. | Following or manually handling redirects cannot safely guarantee that credentials and personal request bodies are not replayed. |
| D-038 | 2026-08-14 | Freeze semantic-key registry `1.0` before protocol `1.0`. | Exact retrieval and consequential-field denial depend on interoperable, typed, evidence-backed key meanings. |
| D-039 | 2026-08-14 | Model multi-value lookup as independent query records bound to expiring candidate generations. | One scalar state cannot represent concurrent token progress, and dynamic IDs are unsafe outside one field/attempt/query/generation. |
| D-040 | 2026-08-14 | Make `webNavigation` optional and reference-count logical endpoint/frame grants over shared browser host patterns. | Cross-origin frames are optional functionality, while browser permission granularity cannot independently revoke identical patterns. |
| D-041 | 2026-08-14 | Require Firefox 144+ and explicit built-in transmission declarations. | Firefox-first distribution must match current consent rules and needs native local-storage byte accounting. |
| D-042 | 2026-08-14 | Visibly bind each workspace session to one originating tab/document. | Persistent sidebars and side panels must not become confused deputies when the active tab changes. |
| D-043 | 2026-08-14 | Canonicalize endpoint URLs with the platform parser and bound/reserve custom headers. | Equivalent or ambiguous URL spellings and conflicting headers otherwise weaken permission, egress, and transport invariants. |
| D-044 | 2026-08-14 | Treat v0.6.0 as the implementation-grade architecture candidate while keeping protocol freeze behind Step 2. | The known contracts are specified; remaining risk is best resolved by the fixture-backed architecture experiments. |
| D-045 | 2026-08-14 | Declare Firefox `authenticationInfo` as optional and request consent only for credential-bearing transmission. | No-key local endpoints should remain usable without granting transmission of provider credentials. |
| D-046 | 2026-08-14 | Acquire `activeTab` only through toolbar actions or registered commands known to work on both browsers. | Firefox extension-page buttons are broader user actions than Chrome documents portably; workspace buttons cannot safely mint missing access. |
| D-047 | 2026-08-14 | Freeze semantic registry `1.0` with protocol/schema `1.0`; any key change revises them together. | Literal wire versions and independently advancing registry minors are contradictory without negotiation machinery. |
| D-048 | 2026-08-14 | Budget the complete provider input plus reserved output against the model context. | Canonical request size alone omits prompts, schemas, framing, and billable output capacity, especially for small local models. |
| D-049 | 2026-08-14 | Revalidate sensitivity before every page-mutating adapter interaction and render all external strings as bounded text. | Lookup and undo occur outside the old apply-only guard, while page/candidate/import strings are as untrusted as model output. |
| D-050 | 2026-08-14 | Treat complete webhook URLs as potentially secret-bearing configuration. | Arbitrary path/query tokens cannot be reliably distinguished from ordinary routing data and must not leak through logs, diagnostics, or exports. |
| D-051 | 2026-08-14 | Revalidate selected cross-origin frame identity immediately before injection and bind the reported post-injection document. | Frame IDs can survive navigation/reload between enumeration, approval, and injection. |
| D-052 | 2026-08-14 | Require reproducibility metadata and repeated high-risk cases for model qualification. | A single stochastic pass tied only to a model label cannot substantiate durable safety/recommendation claims. |
| D-053 | 2026-08-14 | Publish v0.6.1 as the final contract-hardening candidate and proceed to Step-2 probes. | Remaining uncertainty is experimental platform behavior, not a reason for another speculative architecture cycle. |
| D-054 | 2026-08-14 | Classify every user-entered custom header value as non-downgradable secret data. | Authentication cannot be inferred reliably from arbitrary header names, and user misclassification could expose keys through storage, logs, diagnostics, or exports. |
| D-055 | 2026-08-14 | Combine outstanding Firefox endpoint-origin and authentication-data permissions in one atomic request where supported. | Sequential awaited prompts can lose the qualifying user activation before the second request. |
| D-056 | 2026-08-14 | Approve v0.6.2 as the architecture baseline and leave design land. | The remaining browser uncertainty is explicitly assigned to Step-2 probes and mechanically guarded specification CI. |

### 17.1 v0.4.0 supersession record

This revision explicitly supersedes the v0.3.0 wording of FR-010, FR-012,
FR-013, FR-020, FR-021, FR-025, FR-031, FR-033, FR-034, FR-036, FR-037,
FR-040, FR-055, SEC-001, SEC-002, SEC-003, SEC-004, and SEC-007. The preserved
IDs now express semantic adapters, hybrid/minimized resolution, privileged review,
dependency-safe apply, exact URL composition, honest evidence categories, and
trusted-context storage. No released implementation or wire consumer depends on
the superseded wording, so the unreleased wire protocol remains `1.0`.

### 17.2 v0.5.0 supersession record

This revision explicitly supersedes the v0.4.0 wording of the product success
criterion for irreversible actions; FR-003, FR-013, FR-016, FR-020, FR-027,
FR-035, FR-059, FR-063, SEC-001, SEC-010, AC-006, AC-015, AC-017, AC-018,
AC-020, AC-023, and the step-2 architecture gates. It adds FR-070 through FR-077
and AC-026 through AC-032. No released wire consumer exists, so protocol `1.0`
now includes lookup-choice, section context, and date precision before its first
freeze.

### 17.3 v0.6.0 supersession record

This revision supersedes v0.5.0 wording for FR-016, FR-063, FR-074, SEC-001,
the browser baseline, messaging lifecycle, URL/header policy,
lookup state, AC-005, AC-017, AC-020, AC-026, AC-027, AC-030, package/security
tests, and Step 2. It adds FR-078 through FR-085, SEC-013, semantic-key registry
`1.0`, and AC-033 through AC-039. No released wire consumer exists, so protocol
`1.0` now requires `semanticKeyVersion` and structured multi-query lookup state
before its first freeze.

### 17.4 v0.6.1 hardening record

This patch revision clarifies FR-001/FR-002 invocation semantics, FR-045 export,
FR-080 candidate bounds, SEC-006, SEC-008, SEC-013, semantic registry `1.0`
versioning, provider-context bounds, AC-017, AC-025, AC-037, test layers, and Step
2. It adds FR-086 through FR-092, AC-040 through AC-047, and required
`limits.maxOutputTokens` in `AutofillRequestV1`. No released wire consumer exists.
After these clarifications, design work stops and implementation proceeds through
the section-16 experiments before protocol freeze or the product vertical slice.

### 17.5 v0.6.2 approval record

This final patch adds FR-093, AC-048, non-downgradable custom-header secrecy, and
the atomic combined Firefox origin-plus-`authenticationInfo` request rule in
FR-092/AC-040. It authorizes Step-1/Step-2 probe implementation and adds CI-backed
mechanical checks for the source of truth. Protocol/schema `1.0` remains otherwise
unchanged. Future design changes require evidence from a failed architecture probe
or a new product requirement rather than further speculative review.

## 18. Open questions requiring product-owner review

These do not block foundation work unless noted:

1. Should the first beta be distributed through Mozilla Add-ons, as a temporary
   developer build, or both?
2. Is retaining a local, metadata-only fill history useful, or should v1 retain no
   history at all? The default assumed by this spec is no history.
3. Which operating systems form the release matrix? The baseline assumption is
   current Windows, macOS, and Linux desktop versions supported by the target
   browsers.
4. Should a later version save encrypted, cross-session form drafts for sites that
   provide no draft feature? This requires a separate retention and threat-model
   decision because it would store the full contents of third-party forms.

## 19. Primary technical references

- [Firefox Manifest V3 background compatibility](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background)
- [Firefox optional host permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_host_permissions)
- [Firefox optional API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_permissions)
- [Firefox built-in data-collection/transmission consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)
- [Firefox local-storage byte accounting](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/StorageArea/getBytesInUse)
- [Chrome Manifest V3 overview](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
- [Chrome extension service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome storage access levels](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Firefox storage access levels](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/StorageArea/setAccessLevel)
- [Chrome content-script isolation and shared DOM](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [Firefox sidebar extension UI](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sidebar_action)
- [Chrome side-panel extension UI](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
- [Chrome runtime optional host permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- [Chrome optional-permission guidance](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions)
- [Chrome activeTab acquisition](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
- [Chrome permission warnings](https://developer.chrome.com/docs/extensions/reference/permissions-list)
- [Firefox user-action lifetime](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/User_actions)
- [Firefox/Chromium frame enumeration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webNavigation/getAllFrames)
- [Chrome cross-origin extension requests and CSP](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)
- [Chrome extension-page CSP](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy)
- [Chrome storage quotas and byte accounting](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Firefox local-storage quota behavior](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local)
- [Fetch redirect modes](https://developer.mozilla.org/en-US/docs/Web/API/Request/redirect)
- [Platform URL hostname normalization](https://developer.mozilla.org/en-US/docs/Web/API/URL/hostname)
- [WAI-ARIA combobox interaction pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages)
- [Anthropic tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
- [LM Studio REST and compatibility APIs](https://lmstudio.ai/docs/developer/rest)
- [OpenRouter API quickstart](https://openrouter.ai/docs/quickstart)
