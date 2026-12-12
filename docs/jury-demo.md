# Two-phone Cohabs Travel demo

## Set up the phones

Join the same trusted Wi-Fi as the Windows computer. Keep both phones on the same Expo Go development project at `exp://192.168.4.211:8082`. The current local QR is `.local/travel/expo-go-8082.png` in the active `.local/cohabs-travel-marketplace` worktree. If the Windows Wi-Fi address changes, update the LAN env file and regenerate the QR together with the Metro/API bindings.

- **iPhone**. Scan the QR using Camera and tap **Open in Expo Go**. Allow **Local Network** for Expo Go when iOS prompts. If a sign-in screen appears, use the Expo account already authorized for this development server.
- **Android**. Open the SDK-compatible Expo Go app, tap **Scan QR code**, and scan the same QR. Allow camera access if prompted. Use the same authorized Expo account if Expo Go asks.

The shared Travel API is on `192.168.4.211:8083`. Both phones use the same persistent `cohabs-travel-sprint1_travel-data` volume. Choose a separate Travel demo resident on each phone under **You**. The phones issue and store independent synthetic bearer tokens. If either phone cannot reach Metro, open `http://192.168.4.211:8082/status` in its browser. The display is intended for a trusted local network. MySQL and Adminer use loopback bindings.

## Jury sequence

1. **Phone A · Brussels demo resident** (`demo-brussels`). Horta 187, Saint-Gilles (organizer `hse_005`), Room 3. **Phone B · Paris demo resident** (`demo-paris`). Buttes Chaumont 10, 19th arrondissement (organizer `hse_010`), Room 11. Both are active synthetic organizer leases. Check each assignment in **House**.
2. On B, open **Community → Travel → Available stays** and leave it open. On A, open **Travel → +**. Choose **19 to 21 December 2026** (two nights), confirm hosting, explicitly accept the hackathon draft terms and publish. If the demo is repeated, choose a fresh open range inside the lease or use the existing management actions to withdraw or cancel the prior rehearsal record where allowed.
3. Give B’s marketplace up to five seconds to refresh while it is focused. Open Horta 187, advance the gallery, pick the two published nights and tap **Review booking**.
4. With optional insurance off, the simulated deposit totals **€150**. **Confirm booking** is disabled until B explicitly accepts the draft terms. Open the terms, return to the review, tick acceptance and confirm. Check the confirmation and the entry under **My bookings**.
5. On A, open **My availability** or leave the stay detail open. Within one polling interval, look for the booked dates and the Paris guest entry. Opening a Travel view also refetches immediately.

## Photo catalogue

All **24 organizer houses** have a verified Cohabs cover. The catalogue contains **119 unique photos**, comprising 24 covers and 95 gallery photos. **No house cover uses a placeholder**. Melrose 38 has three gallery photos after removing one exact duplicate. All other houses have four gallery photos. The optimized local files are about **25 MB** total.

Cohabs authorized the team to download and display the photos for the jury demo. The normal staging tour pages returned an app shell without the property gallery in the page payload, so the catalogue uses the corresponding official property pages. The local provenance file `.local/travel/media-provenance.json` records each exact organizer ID, verified slug, page, original media source URL, delivery URL, checksum and jury reuse scope. The photos are delivered from the local API media mount. Approved images and the intake manifest remain outside Git. A gallery shows property sample spaces, with each synthetic room assignment identified separately.

Photo sources for the jury path. [Horta 187 gallery](https://cohabs.com/cities/brussels/houses/horta-187) · [Buttes Chaumont 10 gallery](https://cohabs.com/cities/paris/houses/buttes-chaumont-10)

## Verification

The two-session Playwright run used separate browser contexts with the organizer assignments and real local photos, sharing one isolated test SQLite database. It verified live marketplace refresh, photo selection, a simulated deposit, an explicit consent gate, the confirmed booking, automatic host status refresh and the traveler’s My bookings view. No booking was created in the live database during automated QA. Physical-device execution requires each phone to connect and run the same sequence.
