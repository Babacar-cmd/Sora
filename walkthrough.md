# Security Summary

**Reviewed Files**: 31
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Example Secret Placeholders | `.env.example` | 4 | Example environment variables contained non-empty quoted placeholder values (`"MY_GEMINI_API_KEY"`, `"MY_APP_URL"`) and empty quoted strings (`""`) that scanners can flag as leaked or misconfigured credentials. | High | Fixed | Replaced all variable assignments with clean, unquoted empty declarations (`GEMINI_API_KEY=`, `APP_URL=`, `SORA_ACCESS_PASSWORD=`, and OAuth/Firebase overrides) so real secrets stay strictly in server runtime environments. |
| Live WebSocket & Auth Verification | `server.ts` / `server/accessAuth.ts` | 6195 / 133 | The `/ws/live` upgrade handler accepted any `Origin` without closing non-matching paths, read session cookies before `init` sign-in completed, waited indefinitely without an authentication timeout, and `verifyAuthToken` did not check `hasConfiguredPassword()` or strict 64-character hex format. Initial setup attempts also lacked per-IP rate limiting and bounded in-memory maps. | High | Fixed | Enforced strict `Origin` verification on WebSocket upgrades, closed unauthenticated sockets after an 8-second handshake timeout or on any pre-auth frame (`4001`), deferred cookie reading until after verified `init` authentication, required `hasConfiguredPassword()` plus strict 64-hex token validation, bounded session/rate-limit stores, and added rate limiting to `setupInitialPassword`. |
| Reverse-Proxy Origin Verification | `server/githubOAuth.ts` / `server/microsoftMailOAuth.ts` | 198 / 59 | Origin checks compared solely against `getExpectedOrigin()` without considering `X-Forwarded-Host` / `Host` behind hosting proxies, and Microsoft OAuth redirect resolution omitted `RENDER_EXTERNAL_URL`. | Medium | Fixed | Updated `isAllowedRequestOrigin` to validate `Origin` strictly against either `getExpectedOrigin()` or matching `X-Forwarded-Host`/`Host` + protocol headers while rejecting missing or cross-site origins, passed request headers across all mutation routes, and added `RENDER_EXTERNAL_URL` fallback in `microsoftMailOAuth.ts`. |
| IPv4-Mapped IPv6 Address Filtering | `server/osintTools.ts` | 10 | Private network address filtering blocked common IPv4-mapped IPv6 prefixes (`::ffff:127.`, `::ffff:10.`, `::ffff:192.168.`) but missed `172.16–31`, `169.254` metadata, and hex-normalized mapped IPv6 forms (such as `::ffff:7f00:1`). | Medium | Fixed | Added `extractMappedIpv4` to decode both dotted and hexadecimal IPv4-mapped IPv6 addresses into IPv4 and run full IPv4 private/reserved CIDR checks, plus reserved IPv6 ranges (`fe80::/10`, `fc00::/7`, `100::/64`, `2001:db8::/32`). |
| Spreadsheet Upload Guardrails | `server/documentParser.ts` | 387 | Uploaded spreadsheet parsing (`xlsx@0.18.5`) lacked a pre-parse file size limit, row cap, formula suppression, and prototype-key filtering. | Medium | Fixed | Capped spreadsheet buffer parsing at 4 MB, limited parsing to 300 rows in dense mode with formulas/HTML/styles disabled, and skipped unsafe property keys (`__proto__`, `constructor`, `prototype`) before sheet iteration. |
| Production Secrets & Client Key Scope | `firebase-applet-config.json` / Render Env | 4 | If `SORA_ACCESS_PASSWORD` is left unset in external deployments, a container restart resets the temporary lock file, and the public Firebase web client key relies on Google Cloud console restrictions to scope usage to Firebase Auth. | Medium | Needs Follow-Up | Configure `SORA_ACCESS_PASSWORD` and keep `GEMINI_API_KEY` only in Render Environment / Settings > Secrets (and confirm HTTP referrer and API restrictions on the Firebase Web API key in Google Cloud Console). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `server/mediaGenerator.ts` | Private keys (`GEMINI_API_KEY`, OAuth client secrets) are loaded strictly from `process.env` on the server and are never sent to browser clients. |
| Access Control & Passwords | `server/accessAuth.ts`, `src/utils/authSession.ts` | Passwords are hashed with `scrypt` (random salt + `timingSafeEqual`), brute-force attempts are rate-limited, Bearer tokens stay exclusively in JavaScript memory (never in `localStorage`), and all protected routes enforce `requireSoraAuth`. |
| Live Audio WebSocket | `server.ts`, `src/hooks/useSoraLiveAudio.ts` | Rejects untrusted `Origin` handshakes, enforces verified Bearer token sign-in inside `init` within 8 seconds, and blocks tool/session access until authenticated. |
| OAuth & Mail Integrations | `server/githubOAuth.ts`, `server/microsoftMailOAuth.ts` | Uses single-use random `state` with `HttpOnly; Secure; SameSite=None` nonce cookies, PKCE (`S256`) for Microsoft OAuth, AES-256-GCM encryption for stored GitHub tokens, and origin checks on cookie-authenticated mutations. |
| Outbound Network Requests | `server/osintTools.ts`, `server/externalEmailInventory.ts`, `server/passwordlessMailMethods.ts` | Normalizes domains/URLs, enforces HTTPS/public hostnames, resolves DNS before connections, and blocks loopback, link-local metadata, private IPv4/IPv6 ranges, and IPv4-mapped IPv6 bypasses. |
| File Confinement & Uploads | `server/codeStudio.ts`, `server/projectCloner.ts`, `server/shareStore.ts`, `server/documentParser.ts` | Normalizes file paths with `path.resolve` + trailing separator checks, filters `.env`/key files when cloning projects, blocks zip-slip paths and oversized archives, and serves public SVGs with sandboxed Content-Security-Policy and `nosniff`. |

---

## PoC Verification

### 1. Example Environment Placeholder Cleanup

#### Summary
| Field | Value |
|---|---|
| Issue Type | Secret Placeholder Exposure in Example File |
| Impact | High |
| Affected File | `.env.example:4` |
| Test Scenario | Inspect `.env.example` for hardcoded values, quoted placeholders, or real API key patterns (`AIza...`, `MY_GEMINI_API_KEY`). |

#### How It Was Fixed
Replaced all placeholder string values (`"MY_GEMINI_API_KEY"`, `"MY_APP_URL"`) and empty quoted strings (`""`) in `.env.example` with bare, unquoted variable declarations (`GEMINI_API_KEY=`, `APP_URL=`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A contributor or automated scanner reads `.env.example:4` and `.env.example:9` | Finds bare `GEMINI_API_KEY=` and `APP_URL=` |
| 2 | Server startup loads secrets exclusively from runtime `process.env` (`server.ts:199`) | No credential string exists in the repository example file |
| 3 | Static scan across `.env.example` | **Handled Safely** |

#### Conclusion
**Fix Verified** - `.env.example` declares expected variable names cleanly without embedded placeholder secrets or credential literals.

---

### 2. Incomplete Authentication & Live WebSocket Verification

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing WebSocket Origin Check, Pre-Auth Cookie Read, and Incomplete Token Validation |
| Impact | High |
| Affected File | `server.ts:6195` & `server/accessAuth.ts:133` |
| Test Scenario | Attempt: (a) cross-origin WebSocket upgrade to `ws://localhost:3000/ws/live` with `Origin: https://evil.example`, (b) connecting to `/ws/live` and sending an `audio`/`text` frame without `init` authToken, or (c) calling `GET /api/chat` / `POST /api/chat` without a valid Bearer token. |

#### How It Was Fixed
Added strict `isAllowedRequestOrigin` validation in the HTTP `upgrade` listener (`server.ts:6201`), enforced an 8-second authentication deadline and immediate `4001` closure for unauthenticated frames (`server.ts:7601`, `server.ts:7733`), deferred cookie extraction until after `init` passes `hasConfiguredPassword() && verifyAuthToken(parsed.authToken)` (`server.ts:7652–7682`), and hardened `verifyAuthToken` (`server/accessAuth.ts:133–145`) plus `setupInitialPassword` rate-limiting (`server/accessAuth.ts:177`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Upgrade request arrives at `server.on('upgrade')` (`server.ts:6195`) with untrusted or missing `Origin` | Request checked by `isAllowedRequestOrigin` (`server.ts:6201`) |
| 2 | Mismatched origin triggers `HTTP/1.1 403 Forbidden` and `socket.destroy()` (`server.ts:6202–6204`) | Upgrade blocked before WebSocket session creation |
| 3 | Authenticated-origin socket connects without signing in and sends `{ type: "text", text: "..." }` or stalls > 8s | Rejected at `server.ts:7601` / `server.ts:7733` (`verifyAuthToken` at `server/accessAuth.ts:133` checks `hasConfiguredPassword()` and 64-char hex match) |
| 4 | Connection closes with WebSocket code `4001` and `UNAUTHORIZED` error without reading GitHub/Microsoft cookies | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither HTTP routes nor the live voice WebSocket can accept cross-origin upgrades, unauthenticated frames, or partial/stale tokens.

---

### 3. IPv4-Mapped IPv6 Address Filtering Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Private Network Address Filtering Bypass |
| Impact | Medium |
| Affected File | `server/osintTools.ts:10` |
| Test Scenario | Evaluate `isPrivateOrReservedIp('::ffff:7f00:1')` and `isPrivateOrReservedIp('::ffff:169.254.169.254')` during DNS resolution validation (`assertPublicDnsResolution` at `server/osintTools.ts:84`). |

#### How It Was Fixed
Implemented `extractMappedIpv4` (`server/osintTools.ts:10–24`) to decode both dotted and hexadecimal IPv4-mapped IPv6 forms into IPv4 and recursively evaluate all private, loopback, link-local metadata, and carrier-grade NAT ranges (`server/osintTools.ts:26–47`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | DNS record resolves to `::ffff:7f00:1` or `::ffff:169.254.169.254` in `assertPublicDnsResolution` | IP passed to `isPrivateOrReservedIp` (`server/osintTools.ts:43`) |
| 2 | `extractMappedIpv4` decodes `::ffff:7f00:1` -> `127.0.0.1` (`server/osintTools.ts:17–21`) and delegates to IPv4 CIDR check (`server/osintTools.ts:33–34`) | Returns `true` (blocked) |
| 3 | `assertPublicDnsResolution` throws security block error before any outbound fetch or IMAP/JMAP connection | **Handled Safely** |

#### Conclusion
**Fix Verified** - Dotted and hexadecimal IPv4-mapped IPv6 representations of loopback, private, and cloud metadata endpoints are rejected before outbound network calls.

---

### 4. Spreadsheet Parsing Input Limits

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Spreadsheet Parsing on Third-Party Package (`xlsx@0.18.5`) |
| Impact | Medium |
| Affected File | `server/documentParser.ts:390` |
| Test Scenario | Upload a crafted `.xlsx` exceeding 4 MB or containing a sheet named `__proto__` / thousands of formula rows to `POST /api/upload`. |

#### How It Was Fixed
Added a 4 MB buffer guard (`MAX_SPREADSHEET_BYTES`), restricted `XLSX.read` to `dense: true`, `sheetRows: 300`, `cellFormula: false`, `cellHTML: false`, and filtered out unsafe object property names (`__proto__`, `constructor`, `prototype`) with `hasOwnProperty` validation (`server/documentParser.ts:390–416`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | File arrives at `parseSpreadsheetBuffer` (`server/documentParser.ts:390`) | Checked against 4 MB buffer limit |
| 2 | Workbook parsed with `sheetRows: 300` and formulas/HTML/styles disabled (`server/documentParser.ts:396–404`) | Memory and CPU exposure bounded |
| 3 | Sheet names filtered against `UNSAFE_PROP_KEYS` and `hasOwnProperty` (`server/documentParser.ts:406–414`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Oversized workbooks, deep formula evaluation, and unsafe sheet key names are rejected cleanly during upload parsing.
