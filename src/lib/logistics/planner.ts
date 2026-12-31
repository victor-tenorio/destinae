import type {
  DeliveryRequest, DemoPlace, DemoVehicle, Donation, LogisticsComparison, RouteStop, SharedRoute,
} from '../../types/circular';

const MAX_REQUESTS = 4;

export function deliveryRequests(donations: Donation[]): DeliveryRequest[] {
  const requests = new Map<string, DeliveryRequest>();
  for (const { id, title, pickup, volumeM3, status, reservation } of donations) {
    if (status !== 'reserved' || reservation?.pickupMethod !== 'transport' || requests.has(id)) continue;
    requests.set(id, { id, title, pickup, volumeM3, destination: reservation.destination });
  }
  return [...requests.values()];
}

export function haversineKm(a: DemoPlace, b: DemoPlace): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad)
    * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function validPlace(place: DemoPlace) {
  return Math.abs(place.latitude) <= 90 && Math.abs(place.longitude) <= 180;
}

export function requestProblem(request: DeliveryRequest, vehicle: DemoVehicle) {
  if (!validPlace(request.pickup) || !validPlace(request.destination)) return 'Coordenadas inválidas';
  if (!Number.isFinite(request.volumeM3) || request.volumeM3 <= 0) return 'Volume inválido';
  if (request.volumeM3 > vehicle.capacityM3) return 'Excede a capacidade do veículo';
  return null;
}

// Cada viagem começa na base e termina na última entrega, sem retorno.
function shortestTrip(group: DeliveryRequest[], vehicle: DemoVehicle) {
  const stops: RouteStop[] = [];
  let best: RouteStop[] = [];
  let distanceKm = Infinity;
  const picked = new Set<string>();
  const delivered = new Set<string>();

  function visit(from: DemoPlace, load: number, distance: number) {
    if (distance >= distanceKm) return;
    if (delivered.size === group.length) {
      best = [...stops];
      distanceKm = distance;
      return;
    }
    for (const request of group) {
      const { id, volumeM3 } = request;
      if (delivered.has(id)) continue;
      const pickup = !picked.has(id);
      const nextLoad = load + (pickup ? volumeM3 : -volumeM3);
      // Tolera apenas o erro de ponto flutuante nas somas de volumes.
      if (nextLoad > vehicle.capacityM3 + 1e-9) continue;
      const location = pickup ? request.pickup : request.destination;
      const visited = pickup ? picked : delivered;
      visited.add(id);
      stops.push({ requestId: id, action: pickup ? 'pickup' : 'delivery', location });
      visit(location, nextLoad, distance + haversineKm(from, location));
      stops.pop();
      visited.delete(id);
    }
  }

  visit(vehicle.depot, 0, 0);
  const costCents = vehicle.fixedCostCents + Math.round(distanceKm * vehicle.costPerKmCents);
  return { requestIds: group.map(r => r.id), stops: best, distanceKm, costCents };
}

// Rateio proporcional aos fretes individuais pelo método dos maiores restos.
function splitCost(total: number, individual: Map<string, number>, ids: string[]) {
  const sum = ids.reduce((acc, id) => acc + individual.get(id)!, 0);
  const shares = ids.map(requestId => {
    const product = total * individual.get(requestId)!;
    return {
      requestId,
      costCents: sum ? Math.floor(product / sum) : 0,
      remainder: sum ? product % sum : 0,
    };
  });
  const remaining = total - shares.reduce((acc, share) => acc + share.costCents, 0);
  const ordered = [...shares].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < remaining; i++) ordered[i].costCents++;
  return shares.map(({ requestId, costCents }) => ({ requestId, costCents }));
}

export interface TransportPlan extends LogisticsComparison {
  individual: Map<string, number>;
  unavailable: DeliveryRequest[];
}

export function planTransport(requests: DeliveryRequest[], vehicle: DemoVehicle): TransportPlan {
  if (!validPlace(vehicle.depot) || !Number.isFinite(vehicle.capacityM3) || vehicle.capacityM3 <= 0
    || ![vehicle.fixedCostCents, vehicle.costPerKmCents].every(v => Number.isSafeInteger(v) && v >= 0)) {
    throw new RangeError('Base, capacidade ou tarifa inválida');
  }

  const unavailable: DeliveryRequest[] = [];
  const pending = new Map<string, DeliveryRequest>();
  const individual = new Map<string, number>();
  for (const request of requests) {
    if (requestProblem(request, vehicle)) {
      unavailable.push(request);
      continue;
    }
    pending.set(request.id, request);
    individual.set(request.id, shortestTrip([request], vehicle).costCents);
  }

  // Heurística gulosa. Cada grupo começa pelo primeiro pedido pendente.
  const sharedRoutes: SharedRoute[] = [];
  for (const first of pending.values()) {
    pending.delete(first.id);
    const group = [first];
    let trip = shortestTrip(group, vehicle);
    while (group.length < MAX_REQUESTS && pending.size) {
      let saving = 0;
      let choice: { candidate: DeliveryRequest; combined: typeof trip } | undefined;
      for (const candidate of pending.values()) {
        const combined = shortestTrip([...group, candidate], vehicle);
        const gain = trip.costCents + individual.get(candidate.id)! - combined.costCents;
        if (gain > saving) {
          saving = gain;
          choice = { candidate, combined };
        }
      }
      if (!choice) break;
      group.push(choice.candidate);
      pending.delete(choice.candidate.id);
      trip = choice.combined;
    }
    sharedRoutes.push({ ...trip, shares: splitCost(trip.costCents, individual, trip.requestIds) });
  }

  const individualCostCents = [...individual.values()].reduce((sum, value) => sum + value, 0);
  const totalSharedCostCents = sharedRoutes.reduce((sum, route) => sum + route.costCents, 0);
  return {
    individual, unavailable, individualCostCents, sharedRoutes, totalSharedCostCents,
    savingsCents: individualCostCents - totalSharedCostCents,
  };
}
