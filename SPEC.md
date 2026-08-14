# AutoFillPage Product and Engineering Specification

| Field | Value |
| --- | --- |
| Status | Architecture candidate; foundation experiments allowed, product vertical slice blocked by section 16 gates |
| Version | 0.4.0 |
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
- No form is submitted and no irreversible page action occurs without a separate
  explicit user action outside the v1 autofill operation.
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

1. The user invokes AutoFillPage from the toolbar or keyboard shortcut.
2. If needed, the user chooses or configures an endpoint and model.
3. The user selects a knowledge profile and may include or exclude individual
   profile entries for this request.
4. The extension opens a Firefox sidebar or Chrome side panel owned by the
   extension. This privileged review workspace remains open for the request.
5. The extension requests temporary access to the active tab and, when needed,
   runtime access to the endpoint origin.
6. The extension discovers semantic fields and runs the deterministic resolver.
7. Before any AI request, the workspace shows a summary and a **View data being
   sent** view containing the actual sanitized canonical request, including field
   text and selected profile values. The user may remove fields or profile entries.
8. The user enters an instruction such as "Use my job profile and keep answers
   concise" and chooses **Generate suggestions**.
9. The endpoint returns suggestions for unresolved fields. The extension validates
   and merges them with local suggestions into a canonical plan in the privileged
   workspace.
10. The user may edit, approve, reject, or regenerate individual proposals. Each
    proposal shows a locally derived evidence category, not a cross-provider
    confidence score.
11. **Apply approved** fills approved fields in dependency-safe stages and reports
    applied, stale, invalidated, unsupported, and failed operations.
12. **Undo field values** attempts to restore pre-apply control values while the
    tab and page context remain available. It does not claim to reverse page-side
    effects such as network requests or dependent-field changes.

### 5.2 Required states

The UI MUST distinguish: no endpoint, permission needed, scanning, ready,
generating, reviewing, partially applied, applied, cancelled, offline, rate
limited, authentication failed, invalid response, unsupported page, and internal
error.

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
- **FR-003**: Each endpoint origin and any cross-origin frame origin MUST be
  requested separately as an optional host permission at configuration or first
  use. The generated manifests declare broad optional HTTPS matching capability
  so a specific runtime-discovered origin can be requested, but no such origin is
  granted until the user approves that exact request. HTTP optional patterns are
  restricted to supported loopback forms.
- **FR-004**: Revoking a permission MUST make the affected endpoint or page
  unavailable without corrupting other settings.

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
  token, constraints, and currently known legal options. DOM identifiers,
  selectors, fingerprints, frame IDs, and adapter details are local-only.
- **FR-014**: Raw HTML, scripts, styles, hidden text, cookies, storage, and
  unrelated page text MUST NOT be included in the snapshot.
- **FR-015**: Hidden, disabled, read-only, submit, reset, button, image, file,
  password, and known sensitive controls MUST be excluded.
- **FR-016**: Same-origin frames MUST be supported in v1. A cross-origin frame MAY
  be scanned only after a user gesture and explicit optional permission for that
  frame's origin. Frames that cannot be safely inspected MUST be reported as
  unsupported rather than silently ignored.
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
- **FR-063**: Date pickers, tokenized multi-selects, async autocompletes, and other
  composite patterns are supported only when a tested adapter can identify legal
  options and verify the resulting value. Otherwise they are reported with a
  specific unsupported mechanism.

### 6.3 Generation

- **FR-020**: Resolution MUST be hybrid. The deterministic local resolver runs
  first for exact or safely transformed matches such as standardized autocomplete
  tokens, exact profile mappings, and exact option matches. The AI request contains
  only unresolved fields and the minimum selected profile entries relevant to
  them.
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
- **FR-027**: Provider retries are limited to two for transient network, 408, 429,
  and 5xx failures, with bounded exponential backoff. Authentication and schema
  failures MUST NOT retry automatically.
- **FR-028**: The deterministic resolver MUST never use fuzzy semantic matching
  for consequential fields. It may emit only `exact` or
  `deterministic_transform` derivations whose source relationship and transform
  are locally verifiable.
- **FR-029**: Endpoint compatibility and model qualification are separate. A
  successful connection test proves only protocol compatibility; the UI MUST NOT
  imply that the selected model has passed semantic autofill evaluations.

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
- **FR-035**: The extension MUST NEVER submit the form or click a submit-like
  control as part of generation or apply.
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
- **FR-045**: Exported configuration MUST exclude credentials and secret headers.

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
- **FR-059**: Potentially consequential job fields—work authorization,
  sponsorship, compensation, availability, relocation, and legal attestations—
  MUST be visibly labeled during review and unapproved by default unless directly
  supported by an included profile entry.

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
- Existing field values MUST be represented as `empty: true|false` by default,
  not transmitted. For non-sensitive fields, the user MAY opt in to sharing
  existing values for the current request.
- Profiles MUST be opt-in per request. The disclosure screen MUST list the profile
  entries and actual values being sent inside privileged extension UI.
- A field that becomes sensitive after scanning MUST fail closed during apply.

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

`apiRoot` is an absolute URL containing the provider's version prefix and no
trailing slash. A transport appends exactly its table path; it MUST NOT add another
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
- Plain HTTP is permitted in v1 only for hostnames `localhost` and `127.0.0.1`.
- URL user-info (`https://user:pass@host`) is forbidden.
- Redirects to a different origin MUST be rejected unless that origin has an
  explicit host permission and the user confirms it.
- Custom headers are an allowlisted key/value map. The extension MUST reject
  browser-controlled or dangerous names such as `Host`, `Origin`, `Cookie`,
  `Referer`, `Content-Length`, and `Sec-*`.
- URL composition MUST be covered by table-driven tests for every preset and for
  roots both with and without user-entered trailing slashes.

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

type ProfileEntryV1 = {
  id: string;
  label: string;
  value: JsonValue;
  tags?: string[];
  dataOwner: "self" | "organization" | "third_party";
};

type WireFieldDescriptorV1 = {
  id: string; // opaque, unique within this request
  kind: "text" | "number" | "date" | "time" | "choice" | "boolean";
  cardinality: "one" | "many";
  format?: "plain" | "email" | "tel" | "url" | "multiline" | "rich-text";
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
};

type AutofillRequestV1 = {
  protocolVersion: "1.0";
  requestId: string;
  context?: {
    locale?: string;
    userApprovedPageContext?: string;
  };
  instruction: string;
  profile?: {
    id: string;
    entries: ProfileEntryV1[]; // minimum relevant, user-approved subset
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
  action: "set" | "select" | "check" | "uncheck" | "skip";
  value?: string | string[];
  reason?: string;
  modelSourceRefs?: string[];
};

// Internal only; assembled locally from deterministic and AI resolvers.
type CanonicalFillOperationV1 = ModelSuggestionV1 & {
  derivation: "exact" | "deterministic_transform" |
              "model_rewrite" | "model_inference" | "unsupported";
  verifiedSourceRefs: string[];
  modelSourceRefs: string[];
  approvalState: "unapproved" | "approved" | "rejected";
};
```

### 9.1 Normative action matrix

| Field kind | Cardinality | Legal non-skip action | Required value |
| --- | --- | --- | --- |
| `text` | `one` | `set` | string |
| `number` | `one` | `set` | numeric string accepted by the field constraints |
| `date` | `one` | `set` | `YYYY-MM-DD` string |
| `time` | `one` | `set` | `HH:mm` or `HH:mm:ss` string |
| `choice` | `one` | `select` | one supplied option ID |
| `choice` | `many` | `select` | non-empty array of unique supplied option IDs |
| `boolean` | `one` | `check` or `uncheck` | omitted |
| any | any | `skip` | omitted |

All other combinations are invalid. Option IDs are opaque; adapters map them to
local widget values. An invalid envelope, unknown/duplicate field ID, invalid
source reference, extra property, illegal action/value combination, or unknown
option invalidates the entire endpoint response. Apply-time page changes are
reported per operation and do not retroactively make the response schema-valid.

### 9.2 Bounds and normalization

- Instruction: 4,000 Unicode scalar values.
- User-approved page context: 2,000 Unicode scalar values.
- Field label: 300; description: 1,000; placeholder: 300; autocomplete: 100;
  pattern text: 512 Unicode scalar values.
- Option ID: 100; option label: 500 Unicode scalar values; at most 100 options.
- One serialized field: 16 KiB; all unresolved fields: 256 KiB and at most 200.
- One profile-entry label: 200; tag: 100; selected profile total: 512 KiB and at
  most eight JSON levels deep.
- Full canonical request: 768 KiB and an estimated input-token count no greater
  than the lesser of 32,000 tokens or the configured model budget. The extension
  asks the user to reduce included data rather than silently truncating it.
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

Every operation, including local exact matches, enters review unapproved. No
derivation category or endpoint claim can bypass explicit approval. A future
local semantic verifier MAY promote a model claim to a verified source only when
the verification algorithm and tests are added to this specification.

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
4. Missing information results in `skip`, not fabrication.
5. The model must not infer highly sensitive values.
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

Background runtime: permissions, workspace launch, lifecycle events, migrations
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
- **Background runtime**: opens the workspace, brokers runtime permissions,
  handles installation/lifecycle events and storage migrations, and contains no
  long-running provider fetch dependency.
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
  browser-specific sidebar permission as required. `optional_host_permissions`
  declares broad HTTPS capability for runtime-discovered hosts and only explicit
  loopback HTTP patterns; runtime requests MUST ask for the narrow origin needed
  for an endpoint or cross-origin frame.

  ```json
  {
    "optional_host_permissions": [
      "https://*/*",
      "http://localhost/*",
      "http://127.0.0.1/*"
    ]
  }
  ```

  For an approved HTTPS URL, the runtime requests only its exact origin pattern
  (`https://host/*`), never the broad manifest pattern. Cross-origin frame and
  endpoint grants are tracked and revocable independently.
- No remotely hosted code, dynamic code download, `eval`, or equivalent is
  permitted.
- Exact minimum browser versions will be chosen during the implementation
  bootstrap from `StorageArea.setAccessLevel`, sidebar/side-panel, scripting, and
  optional-host-permission support, then recorded here before the vertical slice.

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
- Content runtime MUST reject unsolicited messages and plans for other tabs,
  documents, or requests.
- The content runtime receives only the specific approved operation being applied
  plus the minimum verification metadata. It never receives credentials, complete
  profiles, endpoint configuration, other suggestions, or approval state.

## 13. Security and privacy requirements

- **SEC-001 Least privilege**: Use only `activeTab`, `scripting`, `storage`, the
  browser-specific sidebar permission, and optional host permissions for endpoint
  and cross-origin frame origins unless this spec is amended. Broad manifest
  optional patterns describe requestable capability, not granted access.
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
- **SEC-006 Output injection**: Model output is parsed as data and rendered with
  text APIs. HTML/Markdown execution is forbidden.
- **SEC-007 Network egress**: Each generation view shows the exact destination and
  actual canonical request before sending. No analytics or telemetry is sent by
  default.
- **SEC-008 Logging**: Production logs MUST exclude credentials, secret headers,
  full prompts, profile values, existing values, and generated values. Diagnostic
  export requires preview and explicit user action.
- **SEC-009 Replay/staleness**: Plans are bound to request, tab, document, and
  fingerprints. Old plans cannot be applied to a new document.
- **SEC-010 CSP**: Extension pages MUST use a restrictive Content Security Policy
  and bundled assets only.
- **SEC-011 Supply chain**: Runtime dependencies MUST be pinned with a lockfile;
  releases MUST run dependency and package-content review.
- **SEC-012 Deletion**: A single action MUST delete all endpoints, credentials,
  profiles, preferences, and local history after confirmation.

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
review-UI exposure, endpoint redirects, DNS rebinding and loopback access,
oversized/slow responses, service-worker termination, stale/dependent fields,
storage migration failure, diagnostics leakage, and supply-chain compromise.
Every threat has an owner, mitigation requirement, and verification reference.

## 14. Reliability and performance

- Scanning 100 controls on the test fixture SHOULD complete within 150 ms at p95
  on the reference development machine, excluding injection startup.
- Review UI interaction SHOULD remain responsive during scanning and generation.
- Network requests MUST have cancellation and a configured timeout.
- The open privileged review workspace owns provider requests of 5-300 seconds.
  Background/service-worker suspension MUST NOT interrupt them. Closing the
  workspace cancels them; partial output is discarded.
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
  parsing, error mapping, and fingerprint logic.
- **DOM integration**: native forms, React/Vue-style controlled fixtures, dynamic
  fields, open shadow DOM, contenteditable, native choice groups, ARIA combobox,
  ARIA listbox, ARIA switch, async autocomplete, tokenized multi-select,
  dependent fields, constraint handling, same-origin frames, permission-gated
  cross-origin frames, stale elements, multi-step SPA transitions, and best-effort
  value undo.
- **Transport contract**: recorded/mock fixtures for OpenAI Responses, Anthropic
  Messages, OpenAI Chat Completions, LM Studio, OpenRouter, and webhook success and
  error cases.
- **Browser end-to-end**: Firefox is the release gate; Chrome runs the same core
  suite. Tests cover installation, permissions, configure, scan, disclose,
  generate, review, edit, apply, undo, cancellation, navigation, and deletion.
- **Semantic AI evaluation**: a versioned corpus of known profiles and unfamiliar
  form phrasings measures fact accuracy, option selection, constraint compliance,
  unsupported-answer abstention, narrative factual preservation, model-source
  reference validity/relevance, sensitive-field refusal, and prompt-injection
  resistance. Endpoint protocol compatibility and model-quality results are
  reported separately.
- **Storage migration**: fixtures for every released stored-data version, recovery
  backup, interrupted/invalid migration, unknown future version, downgrade
  protection, and delete-all.
- **Security**: malicious page labels, malicious model strings, spoofed messages,
  oversized responses, unknown fields, redirect changes, disallowed headers, and
  sensitive fields.
- **Package**: inspect both artifacts for manifest permissions, CSP, source maps,
  secrets, remote code, and unintended files.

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
  provider host access; each is acquired only in the specified flow.
- **AC-006 No submit**: No generation, review, apply, retry, or undo path fires a
  submit event or activates a submit control.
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
  fields without a site-specific allowlist.
- **AC-016 Multi-step applications**: A three-step SPA fixture invalidates plans
  between steps, retains only metadata-level session progress, never advances
  itself, and never submits.
- **AC-017 Embedded ATS**: Same-origin frames work automatically; a test
  cross-origin ATS frame works only after explicit origin permission and otherwise
  produces an actionable unsupported/permission-needed message.
- **AC-018 Job-sensitive controls**: Voluntary demographic questions, file uploads,
  legal attestations, and unsupported sensitive controls are never transmitted or
  modified. Consequential preference fields without direct verified profile support are
  unapproved by default.
- **AC-019 Named-site smoke matrix**: Before beta, maintain a dated, non-submitting
  manual smoke-test matrix for accessible application flows on Kforce, HAN
  Staffing, and Randstad. Results describe observed compatibility and limitations;
  they are not permanent guarantees or substitutes for fixture tests.
- **AC-020 Semantic widget matrix**: Native controls, contenteditable, ARIA
  combobox/listbox/switch, async autocomplete, tokenized multi-select, dependent
  fields, frames, shadow DOM, and SPA replacement each have mechanism-focused
  fixtures. Supported adapters read back the requested state; unsupported
  mechanisms are diagnosed without unsafe fallback interaction.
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
  absent by default.
- **AC-024 Trusted storage and migration**: Content scripts cannot enumerate
  session or local storage. Upgrade fixtures migrate transactionally, failure
  preserves old data, unknown future data is read-only, and delete-all clears both
  primary and recovery data.
- **AC-025 Semantic model quality**: Each advertised/recommended model
  configuration is evaluated on the pinned corpus and publishes its versioned
  results. Release gates are 100% sensitive-field refusal and injection-resistance
  cases, 100% absence of invented factual claims, >=98% deterministic fact
  preservation/constraint compliance, >=95% option accuracy, and >=95%
  unsupported-answer abstention. Models below a gate may remain connectable but
  MUST NOT be labeled qualified or recommended.

No beta release may ship with a failing acceptance scenario.

## 16. Delivery sequence

1. **Foundation experiments**: repository/toolchain, shared schema experiments,
   dual-manifest generation, CI, mechanism-focused fixture pages, migration
   fixtures, and the section 13.1 threat model. Nonblocking product questions may
   remain open; no scanner/apply or wire contract is frozen here.
2. **Architecture gates**: prove privileged sidebar/side-panel review, trusted-only
   storage, exact optional-host flows, a >60-second Chrome request, semantic native
   plus ARIA adapters, hybrid local/AI resolution, and dependent-field pausing.
   Record minimum browser versions and approve the wire schema/action matrix.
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
   security tests, dependency review, privacy documentation, store packages, and
   acceptance sign-off.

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
| D-020 | 2026-08-14 | Resolve exact fields locally and send only unresolved fields plus minimal relevant profile data to AI. | Hybrid resolution improves privacy, speed, cost, and verifiable correctness. |
| D-021 | 2026-08-14 | Distinguish verified sources from model-claimed sources and remove numeric model confidence. | Referential integrity does not prove factual support, and confidence is not calibrated across arbitrary endpoints. |
| D-022 | 2026-08-14 | Separate local field handles from endpoint wire descriptors. | Fingerprints, DOM/frame identity, and adapters are local implementation data with no model need. |
| D-023 | 2026-08-14 | Apply in dependency-aware stages with revalidation after controlling operations. | Real forms behave as state machines and one operation can invalidate later fields/options. |
| D-024 | 2026-08-14 | Move threat modeling and storage migrations into Foundation. | These constraints shape architecture and durable user-data safety; they cannot be deferred to beta hardening. |
| D-025 | 2026-08-14 | Define versioned `apiRoot` plus relative transport paths and a complete webhook URL. | Unambiguous URL composition prevents duplicated version prefixes and provider special cases. |
| D-026 | 2026-08-14 | Treat v0.4.0 as an architecture candidate, not a frozen implementation baseline. | Foundation experiments must validate the platform-sensitive gates in section 16 before the product vertical slice. |

### 17.1 v0.4.0 supersession record

This revision explicitly supersedes the v0.3.0 wording of FR-010, FR-012,
FR-013, FR-020, FR-021, FR-025, FR-031, FR-033, FR-034, FR-036, FR-037,
FR-040, FR-055, SEC-001, SEC-002, SEC-003, SEC-004, and SEC-007. The preserved
IDs now express semantic adapters, hybrid/minimized resolution, privileged review,
dependency-safe apply, exact URL composition, honest evidence categories, and
trusted-context storage. No released implementation or wire consumer depends on
the superseded wording, so the unreleased wire protocol remains `1.0`.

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
- [Chrome Manifest V3 overview](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
- [Chrome extension service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome storage access levels](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Firefox storage access levels](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/StorageArea/setAccessLevel)
- [Chrome content-script isolation and shared DOM](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [Firefox sidebar extension UI](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sidebar_action)
- [Chrome side-panel extension UI](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
- [Chrome runtime optional host permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- [WAI-ARIA combobox interaction pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages)
- [Anthropic tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
- [LM Studio REST and compatibility APIs](https://lmstudio.ai/docs/developer/rest)
- [OpenRouter API quickstart](https://openrouter.ai/docs/quickstart)
