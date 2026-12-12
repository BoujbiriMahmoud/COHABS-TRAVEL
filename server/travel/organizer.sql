START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;

WITH candidates AS (
  SELECT l.id AS lease_id, l.memberId AS member_id, r.id AS room_id, h.id AS house_id, c.name AS city,
    GREATEST(l.startDate, l.moveInDate) AS eligible_from,
    LEAST(l.endDate, COALESCE(l.moveoutDate, l.endDate)) AS lease_checkout,
    r.number AS room_number, r.category, r.surface, r.bathroom, r.hasBalcony,
    ROW_NUMBER() OVER (PARTITION BY h.cityId ORDER BY l.endDate DESC, l.id) AS position
  FROM leases l
  JOIN rooms r ON r.id=l.roomId AND r.houseId=l.houseId
  JOIN houses h ON h.id=r.houseId
  JOIN cities c ON c.id=h.cityId
  JOIN members m ON m.id=l.memberId
  WHERE l.status='active' AND r.isOffMarket=0
    AND l.startDate<=DATE '2026-12-12' AND l.moveInDate<=DATE '2026-12-12'
    AND LEAST(l.endDate, COALESCE(l.moveoutDate, l.endDate))>=DATE '2027-03-12'
    AND r.number IS NOT NULL AND r.category IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM leases x
      WHERE x.id<>l.id AND (x.roomId=l.roomId OR x.memberId=l.memberId)
        AND x.status IN ('active', 'signed')
        AND x.startDate<LEAST(l.endDate, COALESCE(l.moveoutDate, l.endDate))
        AND x.endDate>DATE '2026-12-12'
    )
)
SELECT JSON_OBJECT(
  'source', 'cohabs-mock-mysql', 'fixtureDate', '2026-12-12',
  'houses', (SELECT JSON_ARRAYAGG(JSON_OBJECT(
    'houseId', h.id, 'name', h.name, 'city', c.name, 'district', h.district, 'timezone', c.timezone
  )) FROM houses h JOIN cities c ON c.id=h.cityId),
  'residents', (SELECT JSON_ARRAYAGG(JSON_OBJECT(
    'memberKey', CONCAT('demo-', REPLACE(LOWER(city), ' ', '-'), IF(position=1, '', '-neighbour')),
    'memberId', member_id, 'leaseId', lease_id, 'roomId', room_id, 'houseId', house_id,
    'startDate', CAST(eligible_from AS CHAR), 'checkoutDate', CAST(lease_checkout AS CHAR),
    'roomLabel', CONCAT('Room ', room_number), 'category', category,
    'surface', surface, 'bathroom', bathroom, 'hasBalcony', IF(hasBalcony=1, 1, 0)
  )) FROM candidates WHERE position=1 OR (city IN ('Brussels', 'Milan') AND position=2))
) AS travel_catalogue;

ROLLBACK;
