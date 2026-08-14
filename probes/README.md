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
npm run probe:gate-003
npm run evidence:status
```

The fixture server binds three distinct loopback hosts on ephemeral ports:
`127.0.0.1` for the primary page, `localhost` for the permission-granted ATS, and
`127.0.0.2` for unrelated analytics. Host permissions can therefore cover the ATS
without covering analytics even though portable extension match patterns cannot
distinguish ports. The topology also supports same-origin frames, strict CSP,
redirect rejection, and delayed responses without contacting an external service.

Every fixture server exposes a shared, bounded request recorder through
`GET /__probe/requests` and `POST /__probe/reset`. It records only method, bounded
pathname, origin role, secret-header presence booleans, body size and SHA-256, and
timestamp—never header values, query strings, or body content. Redirect probes use
`X-Probe-Secret` as the custom-secret sentinel.

## Evidence contract

Probe implementations should use `lib/evidence.mjs` to create a unique directory
for every run using `probe-results/<commit>/<run-id>/`, then emit one JSON record
per gate/browser inside it. The generated run ID combines a UTC timestamp and UUID;
intentional reruns therefore never share the same output directory or silently
replace evidence. A record includes the
commit, browser name and version, extension artifact digest, operating system,
fixture IDs, timestamps, result, observations, and artifact paths. Generated run
artifacts are intentionally not committed; CI uploads them when browser probes are
added. Stable conclusions and any resulting spec decision belong in `SPEC.md`.

Statuses in `registry.json` have narrow meanings:

- `planned`: the required probe is indexed but not implemented.
- `implemented`: automation exists, but qualifying evidence is incomplete.
- `passed` or `failed`: qualifying evidence exists for every listed browser.

Unimplemented gates remain deliberately `planned`; the first gate moves only to
`implemented` when its executable probe lands. No gate becomes `passed` or
`failed` by editing the registry: the validator derives those states from the
latest qualifying required-browser evidence.

GATE-003 is the first implemented probe. It uses Chrome's DevTools extension-action
command and Firefox's browser-chrome WebDriver context to exercise real packaged
toolbar actions, plus registered keyboard shortcuts and the unrelated-tab guard.
The runner refuses qualifying evidence from a dirty worktree; `--allow-dirty` is
available only for diagnostic runs and the aggregator rejects those records.
