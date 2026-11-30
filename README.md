# Password Spraying & Authentication Security Demo Harness

A small, local-only teaching harness for comparing the `vulnerable` and `secured` branches of your own authentication application.

## Safety boundaries built into this version

- The runner binds only to `127.0.0.1:5000`.
- The target is a source-code constant: `http://127.0.0.1:4000/api/auth/login`.
- The browser cannot supply a target, usernames, passwords, wordlists, delays, proxy settings, or concurrency settings.
- Four fixed scenarios send at most 9 sequential requests per run.
- Simulated source addresses use RFC 5737 documentation ranges (`192.0.2.10` and `192.0.2.20`) through your target's demo-only `X-Demo-Client-IP` header. No proxy or real network IP change is performed.
- The result file stores usernames, simulated addresses, HTTP statuses, and short outcome labels. Passwords, OTPs, and authentication tokens are not stored.

Use only synthetic accounts in an isolated local environment. Do not put production credentials in `server/config.js`.

## Requirements

- Node.js 20 or newer
- Your target application running locally on port `4000`
- Your target login endpoint accepting `POST /api/auth/login` with JSON `{ "username": "...", "password": "..." }`

## 1. Configure the synthetic fixtures

Edit `server/config.js` and replace the example usernames/passwords with values from your **local synthetic seed data**. Keep the lists small and use dedicated demo-only accounts.

| Fixture | Used by |
|---|---|
| `horizontalAccounts` | Five one-per-account attempts in the horizontal scenario |
| `rateLimitAccounts` | Nine one-per-account attempts for the single-source rate-limit scenario |
| `verticalAccount` | Five incorrect attempts against one account |
| `mfaAccount` | One valid login intended to trigger new-source MFA |
| `horizontalDemoPassword` | The one fixed candidate password in the horizontal scenario |
| `incorrectDemoPassword` | Deliberately wrong password for lockout and rate-limit scenarios |
| `mfaDemoPassword` | Password for the dedicated synthetic MFA account |

The horizontal demo shows a successful match only if one of your synthetic accounts is seeded with `horizontalDemoPassword`. The rate-limit scenario needs nine synthetic account identifiers to show an 8-per-60-second limit being crossed. If your local target has a different policy, adjust the fixture count only within the hard maximum of nine requests and document the changed expectation in your presentation.

## 2. Configure the target application's demo mode

In the target application's local development environment, enable the test-only IP resolver behavior described in your project plan:

```env
ENABLE_IP_SIMULATION=true
```

Restart the target app after changing the environment. The target should only honor `X-Demo-Client-IP` in this isolated demo configuration. Do not enable this behavior in a deployed environment.

If your actual login route differs from `/api/auth/login`, edit the fixed `TARGET_LOGIN_URL` in `server/config.js` to the correct **localhost-only** route. Do not add a URL field to the UI.

## 3. Install and run

From this directory:

```bash
npm install
npm run dev
```

Open the dashboard at:

```text
http://127.0.0.1:5174
```

The Express runner listens at `http://127.0.0.1:5000`. Keep the target application running at `http://127.0.0.1:4000`.

For a production-style local run:

```bash
npm run build
npm start
```

Then open `http://127.0.0.1:5000`.

## 4. Demonstration sequence

1. Start the target app on the `vulnerable` branch.
2. Run **Vertical lockout demonstration**. It sends five incorrect attempts to one synthetic account.
3. Reset the target's demo data as appropriate, then run **Horizontal demonstration**. It sends the same fixed candidate password once to each of five synthetic accounts.
4. Switch the target to the `secured` branch and restart it.
5. Run **Single-source rate-limit**. It sends up to nine sequential requests across nine demo accounts from the same simulated source address. With an 8-request/60-second policy, the last request should be rate-limited, assuming no other requests from that simulated address are counted in the window.
6. Optionally run **New-source MFA demonstration**. This uses one dedicated valid synthetic account and may send one real OTP email via your target application's configured SMTP account. The dashboard asks for confirmation first.

Reset or reseed the target's demo database between scenarios when the previous scenario's lockout state would affect the next result.

## Scenario behavior

| Scenario | Pattern | Request bound |
|---|---|---:|
| Horizontal | One fixed password, five accounts, one attempt each | 5 |
| Vertical | Five incorrect attempts, one account | 5 |
| Single-source rate limit | One incorrect attempt per account, one simulated source | 9 |
| New-source MFA | One valid demo credential pair, one unrecognized simulated source | 1 |

All attempts are sequential. There is no arbitrary wordlist support, no credential-pair queue, no proxy integration, no real IP rotation, and no external-target mode.

## Troubleshooting

- **Target unavailable:** Check that your target listens on `127.0.0.1:4000` and that the login route matches `TARGET_LOGIN_URL`.
- **No simulated source is shown in target logs:** Confirm `ENABLE_IP_SIMULATION=true` and that your local IP resolver reads `X-Demo-Client-IP` only in demo mode.
- **Horizontal scenario returns only failures:** Check that one synthetic account uses the configured `horizontalDemoPassword` and that the target accepts `username` in the request body.
- **Rate-limit scenario does not return HTTP 429:** Check that the secured branch's limit is 8 requests per 60 seconds and that the nine attempts use the same effective simulated source address.
- **MFA scenario is rejected:** Confirm the dedicated MFA account/password and ensure the simulated source address is not already in that account's `known_ips` list. The target should only start MFA after successful credential verification.

## Data

Execution history is written to `data/results.json` (up to the 100 most recent runs). Remove its contents to clear the local dashboard history. This does not reset account state in PostgreSQL.
