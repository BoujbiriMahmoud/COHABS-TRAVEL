import { demoDisplayNames } from '../travel/model';

/** Synthetic demo accounts the Travel service can issue. The server assigns each account's lease, house and room. */
const demoRoles = {
  'demo-brussels': 'Publisher',
  'demo-paris': 'Booker',
  'demo-milan-neighbour': 'Publisher & Booker',
} as const;

export const demoPersonas = (Object.keys(demoRoles) as (keyof typeof demoRoles)[]).map((id) => ({
  id, label: demoDisplayNames[id], role: demoRoles[id],
}));
