# ADR 0003 · Expo application foundation

Status: Accepted for Sprint 0

## Context

The Sprint 0 brief puts Travel within Community in the mobile application. It calls for five primary destinations and an empty Travel entry point with a working back action. The prototype uses synthetic content and runs locally in the browser. The organizer's separate MySQL and Adminer environment remains the source of fixture data for a later integration milestone.

## Decision

- Use React Native, TypeScript in strict mode, Expo, Expo Router, and React Native Web. Pin the application dependencies in the npm lockfile and use the runtime version declared by the Dockerfile and package metadata.
- Keep route files thin. Primary tabs live in `app/(tabs)`, while Community owns the stack containing its index and the Travel route. Travel's UI lives in `src/features/travel`.
- Keep shared tokens and presentation components in `src/design-system`. Give the prototype an original visual treatment and use the reference screenshots for screen purposes, navigation, and interaction patterns. Bundled text and user-facing records are synthetic.
- Run Expo Metro in Docker Compose with a loopback-only host port for the browser. The frontend stack has its own lifecycle, dependencies, and network.
- Use a separate, optional Expo Go service for physical iPhone development. Bind its Metro port to the Windows Wi-Fi IPv4 address and advertise that same address in Expo’s development URLs. Docker Compose Watch syncs frontend edits into Metro, and Expo CLI sign-in uses a dedicated Docker volume.
- Introduce an API adapter only when a later feature has an approved contract and needs one. The candidate backend remains Node.js, TypeScript, REST, and an authorized read-only organizer interface around MySQL 8.4.3.

## Consequences

The web build and mobile implementation share React Native components. Native testing still requires an appropriate Expo client or a device build. Sprint 0 can demonstrate its navigation offline after dependencies have been installed. Future integration must preserve the organizer's authority over member, house, room, and lease records.

Expo and Expo Router are project choices. Cohabs production dependencies and production integrations are outside this decision.
