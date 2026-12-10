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

## Member-app rework
Visual reference: Cohabs' published [iPhone screenshots](https://apps.apple.com/be/app/cohabs/id1444884817) and [Android screenshots](https://play.google.com/store/apps/details?id=com.cohabs.app), particularly Community, Feed and Home. Both listings show a warm off-white canvas, serif headings, image-led cards, and compact Feed / Home / Chat / Community / You navigation. The pale-blue pill action and inline status are adapted from visible interaction patterns. No store screenshots, private account assets, or real room records are embedded. Travel's Community placement is proposed, not released by Cohabs.

The standalone promotional hero and in-app FAQ were removed. The demo now starts in Community, then opens Cohabs Travel, room details, offer creation, My swaps and Credits. The bottom shell models the visible navigation without any actual Cohabs sign-in or chat; Chat shows local swap updates only. Persona switching is under You, out of the jury-facing data screens.

Re-tested end-to-end in Chromium at 1350×900, 390×844, and 320×736: Community → Travel, offer creation including a rejected date, room details, reciprocal request, two separate rule acknowledgments, mock check-in, outsider isolation, and credit preview. All three passed with no horizontal overflow, unexpected asset failures or external requests. Axe A/AA tagged checks reported zero automated violations on Community, Travel, room detail, confirmed swap and Credits at all three sizes. Node tests: 6/6. Docker runtime and official Cohabs integration remain unverified.
