import { testService } from './travel-fixture.ts';

const service = await testService(process.argv[2]);
const { token } = service.store.issueSession(process.argv[3] ?? 'demo-brussels');
process.send?.({ origin: service.origin, token });
