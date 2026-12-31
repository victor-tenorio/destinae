import type { CircularState, Demand, DemoPlace, Donation } from '../../types/circular';

export function isCompatible(donation: Donation, demand: Demand) {
  return donation.status === 'available' && demand.status === 'open'
    && donation.category === demand.category
    && (donation.condition === 'usable' || demand.acceptsRepair);
}

function distanceKm(from: DemoPlace, to: DemoPlace) {
  const radians = Math.PI / 180;
  const lat = (to.latitude - from.latitude) * radians;
  const lon = (to.longitude - from.longitude) * radians;
  const a = Math.sin(lat / 2) ** 2 + Math.cos(from.latitude * radians)
    * Math.cos(to.latitude * radians) * Math.sin(lon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function compareId(a: string, b: string) {
  return a === b ? 0 : a < b ? -1 : 1;
}

export function findMatches({ donations, demands }: CircularState) {
  return donations.flatMap(donation => demands
    .filter(demand => isCompatible(donation, demand))
    .map(demand => ({
      donation,
      demand,
      distanceKm: distanceKm(donation.pickup, demand.destination),
    })))
    .sort((a, b) => a.distanceKm - b.distanceKm
      || Number(a.donation.condition === 'needs_repair') - Number(b.donation.condition === 'needs_repair')
      || compareId(a.donation.id, b.donation.id)
      || compareId(a.demand.id, b.demand.id));
}
