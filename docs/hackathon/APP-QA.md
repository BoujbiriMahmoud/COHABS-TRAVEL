# Cohabs Travel app: QA and demo Q&A
10 December 2026 UTC. Independent prototype, not an official Cohabs app release.

## Results
| Test area | Result |
| --- | --- |
| JavaScript | Backend and browser scripts pass syntax checks. |
| Backend test suite | 6/6 pass: session attribution, publish validation, complete reciprocal journey, concurrent overlap rejection, same-origin and reset controls, and reset capability visibility. |
| Desktop Chromium 1350×900 | Pass: generated imagery loads; reset; invalid date produces a readable error; post real availability; request; both independently accept rules; mock check-in; outsider sees no private swap; credit preview and FAQ. |
| Mobile Chromium 390×844 | Same functional pass. No horizontal overflow and no page JavaScript errors. |
| Accessibility | Start screen tested on both viewports with axe WCAG 2.0 and 2.1 A/AA tags, no automated violations. FAQ also opens and closes by keyboard. This is not a full accessibility certification. |
| Independent API checks | Passed unknown persona, anonymous swap privacy, invalid/equal/reversed/overlong dates, adjacent availability, credits-only request rejection, repeat listing, early check-in rejection, and reset invalidation. |
| Docker / real starter | Docker configuration reviewed earlier. No Docker or Podman engine in this workspace; no real Cohabs starter received or tested. |

## Fixed during QA
- Room discovery no longer calls already booked offers “open”; available rooms appear first and booked rooms carry a separate status.
- Demo reset only appears when backend configuration allows it and the eligible demo persona is selected.
- A request links directly to the participant's swap panel. Credits-only offers remain clearly labeled as previews.
- Branded concept visuals are local assets. The demo requires no remote asset loads, no Cohabs account, and no actual Cohabs room images.

## Questions a jury might ask
**What works?** The two-person swap, from publishing dates through two independent decisions and a mock check-in. The app enforces the booking state and access rules server-side.

**Can anyone see my details?** An uninvolved Demo persona sees no private swap. Both participants have to confirm before check-in appears. Do not equate synthetic persona selection with production sign-in.

**Can I earn real Travel Credits?** No. The screen demonstrates one proposed earning and redemption story. There is no live balance, checkout, payment or credit settlement.

**Is this already integrated with Cohabs?** No. Authentication, member/room sources, durable storage and approved property/guest rules are integration work once the organizer supplies the starter.

**How do we run it for the pitch?** Follow the [sandbox README](../../sandbox/README.md), reset as Mika, and use the seeded Brussels offer. The Node path was run. Verify the Docker engine on the rehearsal laptop and confirm advance-work eligibility before using this branch as event code.
