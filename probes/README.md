# Architecture probes

This directory contains non-product infrastructure for the Foundation and Step 2
experiments required by [SPEC.md](../SPEC.md), section 16. The specification remains
the sole source of truth. `registry.json` is only a machine-readable execution
index: every gate must trace to existing requirement or acceptance-criterion IDs.

No passing probe authorizes the product vertical slice by itself. Step 3 starts
only after every Step 2 gate in the specification has reproducible passing evidence
from both target browsers where the registry requires both.

## Commands

```text
npm run lint:probes
npm run test:fixtures
npm run check
```

The fixture server binds two distinct loopback origins on ephemeral ports. This
lets browser tests exercise same-origin and cross-origin frames, strict CSP,
redirect rejection, and delayed responses without contacting an external service.

## Evidence contract

Probe implementations should use `lib/evidence.mjs` to emit one JSON record per
gate/browser/run under a caller-selected artifact directory. A record includes the
commit, browser name and version, extension artifact digest, operating system,
fixture IDs, timestamps, result, observations, and artifact paths. Generated run
artifacts are intentionally not committed; CI uploads them when browser probes are
added. Stable conclusions and any resulting spec decision belong in `SPEC.md`.

Statuses in `registry.json` have narrow meanings:

- `planned`: the required probe is indexed but not implemented.
- `implemented`: automation exists, but qualifying evidence is incomplete.
- `passed` or `failed`: qualifying evidence exists for every listed browser.

The initial registry is deliberately `planned`. This PR builds the measuring
equipment; later commits in the same draft PR can add browser runners gate by gate.
