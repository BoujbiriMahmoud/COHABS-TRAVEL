import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { isDateOnly, type House, type RoomAttributes, type TravelHouse } from '../../src/features/travel/model.ts';

export type Resident = Omit<RoomAttributes, 'hasBalcony'> & {
  memberKey: string;
  memberId?: string;
  roomId: string;
  leaseId: string;
  houseId: string;
  startDate: string;
  checkoutDate: string;
  roomLabel: string;
  hasBalcony: number;
};

export type OrganizerSnapshot = {
  source: 'cohabs-mock-mysql';
  fixtureDate: string;
  houses: House[];
  residents: Resident[];
};

type ApprovedImage = { file: string; sha256: string };
type ApprovedMedia = { houseId: string; cover?: ApprovedImage; gallery?: ApprovedImage[] };
type MediaFile = { path: string; contentType: string; houseId: string };
const imageTypes: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function createCatalogue(snapshot: OrganizerSnapshot, approvals: ApprovedMedia[] = [], mediaDirectory?: string) {
  if (snapshot.source !== 'cohabs-mock-mysql' || !isDateOnly(snapshot.fixtureDate) || snapshot.houses.length !== 24) {
    throw new Error('Import the organizer’s 24-house demo catalogue first.');
  }
  const houses = new Map<string, TravelHouse>();
  const mediaFiles = new Map<string, MediaFile>();
  const root = mediaDirectory ? realpathSync(mediaDirectory) : undefined;

  for (const house of snapshot.houses) {
    if (!house.houseId || !house.name || !house.city || typeof house.district !== 'string' ||
        typeof house.timezone !== 'string' || houses.has(house.houseId)) {
      throw new Error('Invalid or duplicate organizer house.');
    }
    new Intl.DateTimeFormat('en-GB', { timeZone: house.timezone });
    houses.set(house.houseId, { ...house, media: { houseId: house.houseId, coverUrl: null, galleryUrls: [] } });
  }

  function mediaUrl({ file: filename, sha256 }: ApprovedImage, houseId: string) {
    if (!root || !/^[a-z0-9][a-z0-9._-]{0,127}\.(jpg|jpeg|png|webp)$/i.test(filename)) {
      throw new Error('Approved media must name a local JPG, PNG or WebP file.');
    }
    const existing = mediaFiles.get(filename);
    if (existing && existing.houseId !== houseId) throw new Error('A photo approval can belong to only one house.');
    const file = realpathSync(join(root, filename));
    if (dirname(file) !== root || !statSync(file).isFile()) throw new Error('Invalid approved house image path.');
    if (!/^[a-f0-9]{64}$/.test(sha256) || createHash('sha256').update(readFileSync(file)).digest('hex') !== sha256) {
      throw new Error('Approved house image checksum does not match the manifest.');
    }
    mediaFiles.set(filename, { houseId, path: file, contentType: imageTypes[filename.split('.').at(-1)!.toLowerCase()] });
    return '/api/travel/media/' + filename;
  }

  const mapped = new Set<string>();
  for (const item of approvals) {
    const house = houses.get(item.houseId);
    if (!house || mapped.has(item.houseId)) throw new Error('Unknown or duplicate approved media houseId.');
    mapped.add(item.houseId);
    house.media = {
      houseId: item.houseId,
      coverUrl: item.cover ? mediaUrl(item.cover, item.houseId) : null,
      galleryUrls: (item.gallery ?? []).map((file) => mediaUrl(file, item.houseId)),
    };
  }

  const residents = new Map<string, Resident>();
  const memberIds = new Set<string>();
  const rooms = new Set<string>();
  for (const resident of snapshot.residents) {
    if (!resident.memberKey || !resident.roomId || !resident.leaseId || !resident.roomLabel ||
        !houses.has(resident.houseId) || !isDateOnly(resident.startDate) || !isDateOnly(resident.checkoutDate) ||
        resident.startDate >= resident.checkoutDate || !resident.category ||
        residents.has(resident.memberKey) || rooms.has(resident.roomId) ||
        (resident.memberId !== undefined && (!resident.memberId || memberIds.has(resident.memberId)))) {
      throw new Error('Invalid or ambiguous organizer lease assignment.');
    }
    residents.set(resident.memberKey, resident);
    if (resident.memberId) memberIds.add(resident.memberId);
    rooms.add(resident.roomId);
  }
  if (!residents.has('demo-brussels') || !residents.has('demo-paris')) {
    throw new Error('The organizer import is missing the Brussels or Paris demo assignment.');
  }
  return { houses, residents, mediaFiles };
}

export type Catalogue = ReturnType<typeof createCatalogue>;

export function loadCatalogue(folder: string) {
  const root = resolve(folder);
  const snapshot = JSON.parse(readFileSync(join(root, 'organizer.json'), 'utf8')) as OrganizerSnapshot;
  let approvals: ApprovedMedia[] = [];
  try {
    approvals = JSON.parse(readFileSync(join(root, 'media.json'), 'utf8')) as ApprovedMedia[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return createCatalogue(snapshot, approvals, approvals.length ? join(root, 'media') : undefined);
}
