# Security audit

## Scope and result

Reviewed credential resolution/consent, OAuth, endpoint validation, HTTP/2 and proxy transport, debug logging, native fetch, and the installed dependency graph. This is a targeted source review, not a penetration test or a clean bill of health.

## Fixed in this change

- **Truncation bypass in debug redaction:** sanitize strings before truncating them, so a long JWT cannot lose its signature separator before the redactor recognizes it. A regression test covers an oversized JWT.
- **Credential disclosure in extension debug logs:** `src/extension/debug-hooks.ts` serialized nested tool arguments and errors without the recursive sanitizer already used by stream logging. It now uses `sanitizeForDebug` before writing. Regression tests cover nested opaque credentials and bearer tokens, disabled logging, and private file-creation permissions.
- **Credential disclosure in discovery errors:** both discovery catch blocks in `src/stream/model-discovery.ts` now use `safeError` rather than printing raw errors/objects. A regression test injects a bearer token into transport failures on both discovery paths.

Redaction is defense in depth, not a guarantee that arbitrary secrets embedded in natural-language text are recognized. Debug logs can still contain conversation snippets and tool arguments; keep debugging disabled for sensitive sessions and protect/delete existing logs. Creation mode does not repair permissions on pre-existing files.

## Native-fetch findings (resolved)

### High: native web fetch could reach private services

The former `execFetch` implementation in `src/stream/exec-native.ts` accepted arbitrary HTTP(S) URLs, including loopback/private/metadata destinations, and followed redirects by default. A model-directed native fetch could therefore read services reachable from the user's machine and send their response content upstream without passing through a registered Pi tool's access controls.

**Validation:** a mocked fetch probe dispatched `fetchArgs` to `http://127.0.0.1:12345/private`; the handler called fetch and returned the marker response as a success. Request options left redirects at their default `follow`. No actual private service was contacted.

**Remediation:** removed the native HTTP executor entirely. `server-messages.ts` now returns a synchronous, typed `fetchResult.error` naming only exposed Pi tools. No request is made, no response body is consumed, and no Pi tool is automatically invoked. The model must explicitly call a registered Pi tool according to its schema. Repeated fetch rejections share the existing retry budget; tool-free requests fail safely. Prompt guidance is retained even with prompt history disabled.

### Medium: native fetch buffered the entire response before truncating

The former handler called `response.arrayBuffer()` before applying `MAX_FETCH_BYTES`. The 1 MiB constant bounded returned text, not memory use. An attacker-controlled server could exhaust memory before the 20-second timeout.

**Validation:** a mocked response confirmed `arrayBuffer()` was fully consumed before the handler appended its truncation marker.

**Remediation:** deleted the fetch/body-buffering path rather than retaining another HTTP client. Regression tests cover public, private, IPv6 loopback, metadata, redirect-shaped, file and invalid URLs; they assert zero fetch calls, zero scheduled background work and a correctly correlated typed error. Tests also cover explicit Pi web-tool dispatch and the repeated-rejection budget.

**Remaining boundary:** registered Pi web tools must enforce their own network and response-size policies. Cursor-hosted web search/fetch are unchanged and run upstream, not on the client machine. Closing these two findings is not a claim that arbitrary third-party tools or upstream services are secure.

## Dependency audit

The original audit reported **57 security advisory records**: **1 critical, 31 high, 21 moderate, 4 low**, excluding two deprecation notices. After remediation, `corepack yarn npm audit --all --recursive --no-deprecations` returns **zero advisories**, with no exclusions or advisory suppressions. Counts are registry snapshots, not a guarantee about future advisories or source-level safety.

Updated Pi development dependencies to **1.8.0** and Vitest/coverage to **4.1.12**. Removed the obsolete Pi AI 0.84.2 and glob 13.0.6 resolutions. The updated toolchain requires **Node >= 22.19.0**. Tool-call parsing now declares Pi's argument type rather than a broader unknown-valued record; runtime parsing behavior is unchanged.

Targeted resolutions are still needed because several parents pin or retain vulnerable versions:

| Resolution          | Reason and validation                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| cross-spawn 7.1.2   | ESLint still resolves 7.0.6. Verified literal argument forwarding with the synchronous API, plus lint.                                                                               |
| tar 8.1.3           | node-gyp's tar 7 line remains affected; the fixed major is required. Verified node-gyp's actual local-header extraction path with a generated tarball and its `tar.extract` options. |
| minimatch 11.0.10   | Older majors remain affected. Verified named/CommonJS matching APIs and ran lint plus the full provider suite.                                                                       |
| undici 8.14.1       | Pi and node-gyp pin earlier 8.x versions. Validated dependency resolution, provider tests and build; external network and TLS exploit tests were not performed.                      |
| ws 8.23.1           | Fixes the affected 8.x WebSocket dependency; no network-facing WebSocket server is added by this extension.                                                                          |
| source-map-js 1.3.0 | Fixes the source-map advisory; validated the build/tooling suite.                                                                                                                    |
| vite 8.4.1          | Vitest's existing lock entry retained vulnerable Vite 8.3.0; validated tests and coverage.                                                                                           |

The existing esbuild 0.28.2 resolution is retained. Revisit overrides when parent dependencies incorporate the fixed versions; do not blindly advance major overrides. Host Pi installations determine peer versions independently: local resolutions do not secure consumers' hosts, and Node's bundled fetch implementation is distinct from an installed undici package.

## Existing log review

Reviewed **27** existing extension/lifecycle logs in the default cache, plus the configured/current/temp locations available to the command shell. Existing files were already **0600**; the default `~/.cache/pi-cursor` directory was tightened from **0755 to 0700**. Symlinked/non-owned files were not followed or modified. No files were deleted, and no credential values were printed or retained in the review report.

The bounded scan found **zero recognizable JWT/bearer patterns**, and no reviewed file exceeded its 25 MiB scan cap. This does not prove absence of opaque or application-specific secrets, nor rule out previous exposure. There was no evidence requiring credential rotation. Debugging was disabled in the command shell; separately configured running sessions may differ.

The Homebrew Pi installation was verified as **1.8.0**. A stale pnpm `pi` 1.5.2 shim shadowed it in the command shell; at the user's request only that shim was removed. `pi --version` now reports **1.8.0**. Shared pnpm store contents, the separate `pi-ai` command and `~/.pi` user data were left intact.

## Continuous enforcement

- `yarn audit` reports all security advisories; `yarn audit:ci` fails on high/critical advisories without exceptions.
- CI already enforced high/critical audits; it now uses the shared command, also builds, and runs weekly and on manual dispatch to catch new advisories without a source change.
- Publishing now runs the same audit gate before the step with npm credentials.
- Git installation without development dependencies uses esbuild 0.28.2, matching the audited graph, instead of unpinned npx tsup or an ancestor's incomplete toolchain. An isolated production-only installation and Pi's real extension loader were exercised successfully; unit tests cover prebuilt/local/fallback paths and builder failures.
- Validation includes `yarn check`, `yarn build`, `yarn test:coverage`, an immutable reinstall, both audit commands, focused dependency compatibility probes and native-fetch rejection tests. Dependency auditing and source-level protections are separate checks.

## Existing safeguards checked

- Credential-bearing agent URLs pass an HTTPS/host allowlist; embedded URL credentials and suffix-spoofed hosts have existing regression tests.
- System credential harvesting honors the explicit opt-out and fails closed on unknown consent values.
- OAuth uses PKCE and request timeouts; existing tests cover cancellation, invalid token responses, and redacted refresh errors.
- Unary model responses have a 16 MiB bound; existing tests exercise cancellation and transport cleanup.
- No token values or real private service responses were recorded during this audit.

## Model verification limit

Neon's ID, image capability and pricing were checked against [Cursor's model documentation](https://cursor.com/docs/models/gemini-4-neon). Subsequent authenticated discovery confirmed low/medium/high/xhigh under `reasoning_effort`, 300K standard context and 1M Max context; the live 300K value supersedes the documentation's 200K when discovered. A sanitized Neon-only catalog fixture tests those exact controls and routes. One live standard-context Neon request with `high` effort completed successfully; the other effort levels and 1M streaming were not individually exercised. Offline entries remain conservative; discovered metadata remains authoritative.
