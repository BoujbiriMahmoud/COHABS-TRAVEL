import type { DemoPersona } from '../travel/model';

/** Synthetic demo accounts the Travel service can issue. The server assigns each account's lease, house and room. */
export const demoPersonas: readonly { id: DemoPersona; label: string }[] = [
  { id: 'demo-brussels', label: 'Brussels demo resident' },
  { id: 'demo-paris', label: 'Paris demo resident' },
  { id: 'demo-london', label: 'London demo resident' },
];
