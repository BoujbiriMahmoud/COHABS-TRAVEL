# Cohabs Travel: synthetic jury sandbox

Independent prototype. No official integration or advance-work eligibility is claimed.
Read [the short context index](../docs/hackathon/START-HERE.md) before changing the build.

## Run locally with Docker
From the repository root:

```sh
docker compose -f sandbox/compose.yaml config -q
docker compose -f sandbox/compose.yaml up --build -d
docker compose -f sandbox/compose.yaml ps
```

Open <http://127.0.0.1:3000>. Stop with `docker compose -f sandbox/compose.yaml down`.
The first build needs access to the open-source Node base image; keep it cached for offline operation.
The port is published on loopback only. No account, external service, install token or paid dependency is needed.
The Alpine tag follows Node 24; pin an organizer-approved digest after environment validation.

## Run without Docker
With Node 24: `node sandbox/src/server.mjs`, then open the same URL.
The default host is loopback. Do not expose this service publicly: persona switching is deliberately synthetic.
State is in memory and resets on restart. A credit display is a mock scenario, not a balance.

## Jury path
1. In **You**, choose Mika (Brussels) and use **Reset demo** if needed. Open **Community → Travel**. The seed includes a February 12–15 offer. To show publishing, add another non-overlapping interval first.
2. Switch to Jules (New York) in **You**, return to **Community → Travel**, open the existing Brussels offer, and request a reciprocal swap.
3. As Jules, acknowledge the destination rules and accept. The swap remains pending.
4. Switch to Mika in **You**, open **My swaps**, acknowledge the other room's rules and accept. Confirmed and the mock check-in card should appear. Record a mock check-in.
5. Switch to Camille (Paris) in **You** and open **My swaps** to confirm no private swap is visible. Close on the illustrative **Credits** tab.

## Checks
- Backend: `node --test sandbox/test/server.test.mjs`.
- Frontend syntax: `node --check sandbox/public/app.mjs`.
- Optional real browser smoke: with Python Playwright and Chromium, `CHROMIUM_BIN=/path/to/chromium python sandbox/test/browser-smoke.py`. Or omit CHROMIUM_BIN if Playwright's browser is installed. It exercises desktop and mobile layouts against a temporary Node server.
- Review test evidence in [verification notes](../docs/hackathon/VERIFICATION.md). None of these checks establish official-starter compatibility.

## Design boundary
The demo uses seeded fictional members and rooms, server-owned cookies and in-process state. Confirmed stays are visible only to participants; third parties are denied. Synthetic cities are not approvals. No actual room records, payment, contact, footage, tenant auth, keys, external media or live credit settlement. Never submit or rely on prebuilt code until event rules are confirmed.
