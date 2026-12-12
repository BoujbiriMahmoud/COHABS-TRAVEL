import { env } from 'node:process';

import { loadCatalogue } from './catalogue.ts';
import { createTravelServer } from './http.ts';
import { TravelStore } from './store.ts';

if (env.COHABS_TRAVEL_ENABLE_DEMO !== '1') {
  throw new Error('Enable this service only for the local synthetic Travel demo.');
}
const catalogue = loadCatalogue(env.COHABS_TRAVEL_ORGANIZER ?? '.local/travel');
const amounts = Object.fromEntries([
  ['securityHold', env.COHABS_TRAVEL_SECURITY_HOLD_CENTS],
  ['bookingFee', env.COHABS_TRAVEL_BOOKING_FEE_CENTS],
  ['cleaningFee', env.COHABS_TRAVEL_CLEANING_FEE_CENTS],
  ['insuranceFee', env.COHABS_TRAVEL_INSURANCE_FEE_CENTS],
].filter(([, value]) => value !== undefined).map(([field, value]) => [field, Number(value)]));
const store = new TravelStore(
  env.COHABS_TRAVEL_DB ?? '.local/travel/travel.sqlite', catalogue, undefined,
  env.COHABS_TRAVEL_CHECK_IN, env.COHABS_TRAVEL_CHECK_OUT, amounts,
);
const origins = new Set<string>((env.COHABS_TRAVEL_ORIGINS ?? 'http://127.0.0.1:8081,http://localhost:8081').split(','));
const host = env.COHABS_TRAVEL_BIND ?? '127.0.0.1';
const port = Number(env.COHABS_TRAVEL_PORT ?? '8083');
const server = createTravelServer(store, origins);
server.listen(port, host, () => {
  const covers = [...catalogue.houses.values()].filter((house) => house.media.coverUrl).length;
  console.log('Synthetic Travel API ready. Houses: ' + catalogue.houses.size + '. Approved covers: ' + covers + '.');
});
