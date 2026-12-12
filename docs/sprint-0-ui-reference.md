# Sprint 0 UI reference review

Reviewed all 24 screenshots supplied in the team’s ZIP, IMG_4433 through IMG_4456. The references were inspected locally for screen structure and design patterns. The repository fixtures use original names, places, text, and icon treatments.

| Reference frames | Observed structure | Sprint 0 implementation |
| --- | --- | --- |
| 4433–4441 | Launch, Feed highlights and announcements, a weekday agenda, and separate notification and assistant screens | Feed puts a house highlight above a weekly agenda and expandable house notices. |
| 4442–4447 | Home identity and house photo, address and member views, stats, and house resources | House uses an illustrated identity card, fixture housemates and stats, and browsable resource details. |
| 4448 | Chat categories, avatars and message snippets | Messages has searchable fixture conversations, category filters and read-only threads. |
| 4449–4454 | Community links to clubs, events, people and houses, followed by highlights and searchable directories | Community keeps the four directories, adds a Travel entry in the same stack, and uses synthetic previews and detail content. |
| 4455–4456 | You profile, badges, perks, account and feedback rows | You uses a synthetic profile and browsable profile, perks and settings details. |

The source tab labels and order are Feed, Home, Chat, Community and You. The sprint brief specifies Feed, House, Community, Messages and You, which the prototype follows.

The reference samples include warm backgrounds `#FAF0E6` and `#F8F0E7`, dark text `#01030F`, sage `#E4EEE0` and periwinkle `#C3D4FB`. These are screenshot samples. The design system adds its own surface, border and accessible text colors. Reference titles appear serif and controls use sans-serif. The typeface was unverified, so display text uses platform serif and controls use the system font. Layout distinctions include inset cards, left-aligned headers, the active tab pill and locally drawn icon treatments. The reference screenshots contain no views of the proposed Travel module.

The shell keeps the content in a safe area, scrolls vertically, caps wide screens and gives controls a 44-point target where the platform permits. The browser checks capture Feed, House, Community, Messages, You and Travel screenshots at 390 × 844. See the [startup and verification instructions](../README.md).

## Verification on December 12, 2026

- TypeScript and ESLint passed. ESLint 9 is pinned because the currently installed Expo configuration’s import and React lint plugins declare support through ESLint 9.
- Docker Compose built the frontend image and reported the service healthy at `127.0.0.1:8081` after the startup arguments were corrected. The single-worker web export also passed.
- Headless Edge passed nine Playwright checks against Docker at 390 × 844, 320 × 740 and 1280 × 900. They check tab navigation, keyboard entry into Travel, in-app and browser back navigation, direct Travel links, horizontal overflow, broken visible images and browser errors. Six mobile screenshots were captured from the Docker app.
- The npm audit of the runtime lockfile reported three moderate entries in the Expo dependency chain, with zero high or critical entries. The suggested automatic fix would downgrade Expo to SDK 52.
- The Expo Go service passed Expo’s dependency version check, TypeScript, and ESLint. It served the SDK 58 iOS manifest and development bundle on the Windows Wi-Fi address. A temporary host edit and its restoration both arrived as Metro WebSocket updates without restarting the service. Opening on a physical iPhone still requires Expo Go and the CLI to use the same Expo account. Native interaction testing remains pending.
