# Sprint 1 · Travel marketplace and availability

The [Sprint 2 contract](sprint-2-travel.md) covers the active demo enrollment and adds booking and management to this marketplace.

Community → Travel opens Available stays. The header plus follows the top-right creation control in the reference Clubs and Events screens. The separate My availability view displays the authenticated demo resident’s own records. The publishing screen automatically loads the assigned house and room, presents two selectable dates, and requests explicit hosting confirmation.

## API contract

| Method and path | Request | Result |
| --- | --- | --- |
| POST `/api/travel/demo/session` | Empty JSON object | Short-lived bearer token for an assigned synthetic resident. The local demo gateway alternates two eligible fixture residents. |
| GET `/api/travel/my-room` | Bearer token | Eligible assignment, room attributes, house media and limits (`today`, `timezone`, `minNights`, `maxNights`, earliest arrival, latest checkout and conflicts), or an ineligibility reason. |
| GET `/api/travel/availability` | Bearer token | Published `offers` from other eligible demo residents and separate `mine` records. |
| POST `/api/travel/availability` | Bearer token, `Idempotency-Key` header, JSON with `startDate`, `checkoutDate` and `hostingConfirmed` | 201 after the durable insert or 200 when replaying the same successful request. Reusing the key with a different payload yields 409. Errors return `code`, `message` and, when attributable to one input, `field`. |

Date coverage uses `[check-in, checkout)`. The house-local current calendar day determines the earliest check-in. The imported lease end is the latest checkout. The importer takes an earlier recorded move-out into account. A start day and its next calendar day count as one night regardless of DST. Confirmed booking conflicts are checked against the Travel reservation-block table. Sprint 1 provides no booking mutation interface.

## Local startup

Run commands from the Sprint 1 worktree. Import the allowlisted catalogue from the existing organizer container.

```powershell
.\scripts\Import-TravelOrganizer.ps1 -OrganizerDirectory 'C:\Users\pcdeh\Documents\cohabs-mock-data'
docker compose -f compose.travel.yaml up -d travel-api
```

For physical iPhone testing, use the same ignored `.env.expo-go.local` Wi-Fi address file as the [Expo Go setup](../README.md#live-development-on-an-iphone).

```powershell
docker compose --env-file .env.expo-go.local -f compose.travel.yaml -f compose.travel-lan.yaml up -d travel-api
```

The [shared environment](environment.md) records the active worktree, ports, Docker volumes and ownership. The browser tab and the Expo Go project sandbox keep their demo token across reloads until it expires. The Travel SQLite volume retains publications across API restarts.

## Approved photos

Network and repository discovery found the organizer house records and app screenshots. The supplied materials contained no approved house-to-photo catalogue. The import therefore provides exactly 24 house media records with neutral fallbacks.

When audited property covers arrive, place the optimized local files in `.local/travel/media/` and list approved assignments in `.local/travel/media.json`. The keys must match the imported organizer `houseId` exactly.

```json
[
  {
    "houseId": "<approved organizer houseId>",
    "cover": { "file": "approved-property-cover.webp", "sha256": "<64 lowercase hexadecimal digits>" },
    "gallery": [{ "file": "approved-property-lounge.webp", "sha256": "<64 lowercase hexadecimal digits>" }]
  }
]
```

The API rejects unknown or duplicate house IDs, unsupported paths, missing files and checksum mismatches. Attach property photos that have explicit approval for this demo. The caption identifies the house photo, and the room details identify the synthetic lease assignment. Claude’s illustrated cover set stays in the preserved worktree.

## Verification commands

```powershell
npm run typecheck
npm run lint
node --test tests/travel.api.test.ts
npm run test:browser
```

The browser publishing acceptance test uses an isolated SQLite instance and the same API implementation. This keeps QA offers out of the live iPhone marketplace. The runtime adapter and media approval boundaries are recorded in [ADR 0004](decisions/0004-travel-availability.md).

## Acceptance results

| Check | Result and evidence |
| --- | --- |
| AT-01 | Browser pass. Community opens Travel with Community selected. |
| AT-02 | Browser and API pass. Published stays load, and destination filters update the results. |
| AT-03 | Browser pass. The 44-point header plus opens Publish availability by keyboard. |
| AT-04 | Browser and API pass. The assigned house and room come from the server session. |
| AT-05 | Synthetic media mapping passed. The test verifies an approved fixture photo against its exact houseId. Actual property photography is pending an approved catalogue. |
| AT-06 | Browser pass. The assignment summary has no editable house or room controls. |
| AT-07 | Browser and API pass. Yesterday is disabled in the calendar and rejected on submission. |
| AT-08 | Browser and API pass. Checkout before check-in is disabled and rejected. |
| AT-09 | Browser and API pass. Same-day checkout is disabled and rejected. |
| AT-10 | Browser and API pass. A one-night publication returns a successful persisted listing. |
| AT-11 | Browser and API pass. The count shows four nights, the API accepts 14 and rejects 15. |
| AT-12 | Browser pass. Moving check-in past checkout selects the next valid calendar day. |
| AT-13 | API pass. Checkout outside lease coverage returns 422. |
| AT-14 | API pass. A published overlap and a confirmed booking overlap return 409. |
| AT-15 | API pass. Two concurrent requests with the same key return one listing. |
| AT-16 | API pass. Extra room and member fields are rejected, and an unauthenticated read returns 401. |
| AT-17 | Browser and API pass. The authenticated guest sees the published offer. A file-backed database reopened by the API retains the offer and session. The owner sees it under My availability. |
| AT-18 | Browser pass. An injected 503 displays a retry message, preserves dates and allows a successful retry. |
| AT-19 | Browser and catalogue pass. Missing photos use the neutral fallback. |
| AT-20 | Browser pass at 390 × 844, 320 × 740 and 1280 × 900. Screenshots reviewed. The iOS and Android Expo Go development bundles compiled and returned HTTP 200. Physical device interaction was outside the automated run. |
| AT-21 | API pass. The ineligible demo resident receives an explanation and a publication request returns 403. |
| AT-22 | API pass. The checkout of an existing listing can be check-in for another eligible listing. |
