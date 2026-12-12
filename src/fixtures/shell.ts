export const demoHouse = {
  name: 'Juniper House',
  city: 'Brussels',
  sharedRooms: 3,
  residents: ['Sam Rivera', 'Mina Park', 'Jules Laurent', 'Noor Saleh'],
} as const;

export const demoResident = {
  name: demoHouse.residents[0],
  initials: 'SR',
} as const;
