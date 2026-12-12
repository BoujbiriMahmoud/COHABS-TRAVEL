import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { createCatalogue, type Catalogue, type OrganizerSnapshot } from '../server/travel/catalogue.ts';
import { createTravelServer } from '../server/travel/http.ts';
import { TravelStore } from '../server/travel/store.ts';
import { loadTerms } from '../server/travel/scenario2-policy.ts';

export const demoOrigin = new URL(process.env.COHABS_TEST_BASE_URL ?? 'http://127.0.0.1:8081').origin;
export const fixtureNow = () => new Date('2026-12-24T11:00:00Z');
const fixtureTerms = loadTerms();
export const acceptedDemoTerms = { accepted: true, version: fixtureTerms.version, checksum: fixtureTerms.checksum };

export function testSnapshot(): OrganizerSnapshot {
  const cities = ['Brussels', 'Paris', 'Madrid', 'Milan', 'New York', 'London'];
  return {
    source: 'cohabs-mock-mysql', fixtureDate: '2026-12-12',
    houses: Array.from({ length: 24 }, (_, index) => ({
      houseId: 'test-house-' + index, name: 'Demo House ' + (index + 1), city: cities[index % cities.length],
      district: 'Demo District', timezone: 'Europe/Brussels',
    })),
    residents: [...cities.map((city) => 'demo-' + city.toLowerCase().replace(' ', '-')), 'demo-milan-neighbour']
      .map((memberKey, position) => {
        const index = memberKey === 'demo-milan-neighbour' ? 9 : position;
        return {
          memberKey, roomId: 'test-room-' + index, houseId: 'test-house-' + index, leaseId: 'test-lease-' + index,
          roomLabel: 'Room ' + (index + 1), startDate: '2026-11-01', checkoutDate: '2027-02-01',
          category: 'classic', surface: 17, bathroom: 'private', hasBalcony: 0,
        };
      }),
  };
}

export async function testService(database = ':memory:', now = fixtureNow, catalogue: Catalogue = createCatalogue(testSnapshot())) {
  const store = new TravelStore(database, catalogue, now);
  const server = createTravelServer(store, new Set([demoOrigin]));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    store,
    origin: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    stop: () => new Promise<void>((resolve, reject) => server.close((error) => {
      store.db.close();
      if (error) reject(error); else resolve();
    })),
  };
}
