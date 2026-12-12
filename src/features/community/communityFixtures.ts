import type { IconName } from '../../design-system';
import { demoHouse } from '../../fixtures/shell';

export const categories = ['clubs', 'events', 'people', 'houses'] as const;
export type Category = (typeof categories)[number];

export type CommunityEntry = {
  title: string;
  subtitle: string;
  description: string;
};

type CommunityGroup = {
  title: string;
  icon: IconName;
  entries: readonly [CommunityEntry, ...CommunityEntry[]];
};

export const community: Record<Category, CommunityGroup> = {
  clubs: {
    title: 'Clubs',
    icon: 'sparkles-outline',
    entries: [
      {
        title: 'The Weekend Sketchbook',
        subtitle: 'Art and making',
        description: 'Bring a sketchbook and give yourself an hour to draw with neighbors. All skill levels are welcome.',
      },
      {
        title: 'Slow Miles',
        subtitle: 'Walking and outdoors',
        description: 'A group for easy weekend walks around the neighborhood.',
      },
    ],
  },
  events: {
    title: 'Events',
    icon: 'calendar-outline',
    entries: [
      {
        title: 'Sunday supper',
        subtitle: 'Sunday at 18:30',
        description: `Bring a dish to share at ${demoHouse.name} and meet neighbors around the table.`,
      },
      {
        title: 'Board game night',
        subtitle: 'Wednesday at 19:00',
        description: 'Drop by the lounge for card games and board games. New players are welcome.',
      },
    ],
  },
  people: {
    title: 'People',
    icon: 'people-outline',
    entries: [
      {
        title: demoHouse.residents[1],
        subtitle: demoHouse.name,
        description: 'Likes sketching, cooking for friends, and browsing secondhand bookshops.',
      },
      {
        title: demoHouse.residents[2],
        subtitle: demoHouse.name,
        description: 'Enjoys unhurried walks, card games, and finding a new coffee spot.',
      },
    ],
  },
  houses: {
    title: 'Houses',
    icon: 'home-outline',
    entries: [
      {
        title: demoHouse.name,
        subtitle: demoHouse.city,
        description: `A shared house with ${demoHouse.sharedRooms} common spaces for neighbors to get together.`,
      },
      {
        title: 'Willow House',
        subtitle: 'Brussels',
        description: 'A quiet coliving house with a common kitchen and a reading nook.',
      },
    ],
  },
};
