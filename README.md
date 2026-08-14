# AutoFillPage

AutoFillPage will be a Firefox-first, Chrome-compatible, BYOK extension for job
boards, applicant-tracking systems, and staffing-agency portals that conventional
autofill tools do not support. It understands native and supported ARIA form
widgets, resolves obvious profile matches locally, asks a user-selected AI only
about unresolved fields, lets the user review every proposal in privileged browser
UI, and applies only approved values.

Specification v0.6.1 is the implementation-grade architecture candidate and
approves Foundation experiments. Protocol freeze and the product vertical slice
remain blocked until the browser architecture gates in section 16 pass. No
implementation has been started.

## Source of truth

Read [SPEC.md](./SPEC.md) before making product or implementation changes. It is
the authoritative definition of scope, behavior, protocols, security boundaries,
acceptance criteria, and delivery order.
