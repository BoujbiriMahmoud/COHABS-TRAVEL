# Three-device Cohabs Travel demo

Join the same trusted Wi-Fi as the Windows host. In the active worktree, open the QR at `.local/travel/expo-go-8082.png` for `exp://192.168.4.211:8082`. On iPhone, use Camera, tap **Open in Expo Go**, and allow **Local Network** when prompted. On Android, scan from a compatible Expo Go app. Use the same authorized Expo account if Expo Go asks. Choose a distinct synthetic Travel resident under **You → Demo only** on each device. If a third phone is unavailable, use a separate browser window or profile at `http://127.0.0.1:8081` on the Windows host.

| Device | Select | Check in House |
| --- | --- | --- |
| 1 | Paul Publisher · Publisher | Horta 187, Brussels · Room 3 |
| 2 | Broke Booker · Booker | Buttes Chaumont 10, Paris · Room 11 |
| 3 | Alex Allrounder · Publisher & Booker | West Hampstead 75, London · Room 22 |

Both platforms use the same persistent Travel API. Browser requests use `127.0.0.1:8083` and Expo Go uses `192.168.4.211:8083`. See the [environment map](environment.md) if the Windows Wi-Fi address changes. All three profiles can publish and book. Tokens persist independently and expire after 12 hours. To resume, select the same resident again.

## Run the scenarios

1. **Publish and book.** Open **Community → Travel** on all devices. On Phone 1, tap **+**, choose **21–24 December 2026**, confirm hosting, accept the draft terms and publish. Phones 2 and 3 should see Horta 187 within one polling interval while Travel is open. On Phone 2, open the gallery, select **21–23 December**, tap **Review booking**, and review the €150 simulated deposit with optional insurance off. Open the full terms, return, check acceptance and confirm. Phone 1 sees the incoming booking in **My availability**. Phone 2 sees **My bookings**. Phone 3 sees the reserved dates and the remaining night without participant details.
2. **Cancel and check synchronization.** On Phone 2, open the confirmed booking and confirm **Cancel booking**. Phone 1 should see the cancellation and Phone 3 should see the dates released. Self-service cancellation closes exactly 48 hours before 18:00 check-in in the destination timezone.
3. **Publish and travel from one account.** On Phone 3, publish **26–28 December** at West Hampstead 75. On Phone 2, discover and book Alex's dates. On Phone 3, discover Broke's existing Buttes Chaumont 10 listing for **31 December 2026–14 January 2027** and book a free subrange, such as **31 December–2 January**. Phone 3 should show the incoming reservation for West Hampstead 75 and the outgoing trip to Paris. If the Paris listing has changed, ask Phone 1 or 2 to publish a fresh window in another house.
4. **Race confirmation.** On Phone 1, publish **28–30 December**. Phones 2 and 3 open the same stay and select the same two dates. Both open the terms and check acceptance. Press **Confirm booking** together. Exactly one person should see confirmation, and the other should see **Choose other dates**. The second account has no funded booking.
5. **Account privacy.** Open a booking as its traveler, then switch to the third uninvolved resident from **You**. Verify that only the third resident's House and bookings appear. The unavailable booking view should show no guest or host details.

Use fresh dates if previous rehearsals used these windows. The dashboard refreshes on focus and after successful changes, polls every five seconds on relevant active screens, and supports pull-to-refresh on iOS and Android.

## Photos and legal copy

The local approved catalogue contains **24 house covers and 95 gallery photos**, with no cover placeholders. The organizer house ID links each gallery. The local `media-provenance.json` records verified slugs, source page URLs and checksums. Galleries show example property spaces. The app displays the synthetic assigned room separately.

The full versioned hackathon draft remains available in-app. The [traceability matrix](scenario-2-traceability.md) documents the conflict between the demo cancellation cutoff and Article 3.
