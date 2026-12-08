const RADII = [5000, 10000, 20000];
const MIN_PEERS = 3;
const MIN_REVIEWS = 15;
const BROAD_TYPES = new Set([
  "establishment", "point_of_interest", "business", "store", "government_office",
  "local_government_office", "corporate_office",
]);

const normalized = value => String(value || "").normalize("NFKC").trim().toLowerCase();

function marketOf(place) {
  const components = place.addressComponents || [];
  const part = type => normalized(components.find(component => component.types?.includes(type))?.shortText);
  const locality = part("locality") || part("postal_town");
  const region = part("administrative_area_level_1");
  const country = part("country");
  return locality && region && country ? [locality, region, country].join("|") : null;
}

function coordinates(place) {
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

function distanceMeters(a, b) {
  const radians = degrees => degrees * Math.PI / 180;
  const halfLat = Math.sin(radians(b.latitude - a.latitude) / 2);
  const halfLng = Math.sin(radians(b.longitude - a.longitude) / 2);
  const arc = halfLat ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * halfLng ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export async function researchLocalPeers(target, searchNearby) {
  const center = coordinates(target);
  const market = marketOf(target);
  const category = target.primaryType;
  const peers = [];
  let radiusKm = null;
  let failures = 0;
  if (!target.id || !center || !market || !category || BROAD_TYPES.has(category)) {
    return { peers, radiusKm, status: "unverified-target" };
  }

  const ids = new Set([target.id]);
  const names = new Set([normalized(target.name)]);
  for (const radius of RADII) {
    let candidates;
    try {
      candidates = await searchNearby(center, radius, category);
    } catch {
      failures++;
      continue;
    }
    radiusKm = radius / 1000;
    for (const place of candidates) {
      const name = normalized(place.name);
      const location = coordinates(place);
      if (!place.id || ids.has(place.id) || !name || names.has(name) ||
        place.primaryType !== category || place.businessStatus !== "OPERATIONAL" ||
        marketOf(place) !== market || !location || distanceMeters(center, location) > radius ||
        !Number.isFinite(place.rating) || place.rating < 1 || place.rating > 5 ||
        !Number.isSafeInteger(place.userRatingCount) || place.userRatingCount < MIN_REVIEWS) continue;
      ids.add(place.id);
      names.add(name);
      peers.push({ id: place.id, name: place.name.trim(), rating: place.rating, count: place.userRatingCount });
    }
    if (peers.length >= MIN_PEERS) break;
  }

  return { peers, radiusKm, status: failures ? "incomplete" : "searched" };
}
