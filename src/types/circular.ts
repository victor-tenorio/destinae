export type CircularCategory = 'furniture' | 'appliances' | 'electronics' | 'clothing' | 'other';

export type ItemCondition = 'usable' | 'needs_repair';

export interface DemoPlace {
  neighborhood: string;
  latitude: number;
  longitude: number;
}

export interface Reservation {
  recipientLabel: string;
  destination: DemoPlace;
  demandId?: string;
  pickupMethod: 'self' | 'transport';
}

export interface Donation {
  id: string;
  title: string;
  description: string;
  category: CircularCategory;
  condition: ItemCondition;
  volumeM3: number;
  pickup: DemoPlace;
  status: 'available' | 'reserved' | 'collected';
  reservation?: Reservation;
}

export interface Demand {
  id: string;
  title: string;
  category: CircularCategory;
  acceptsRepair: boolean;
  destination: DemoPlace;
  status: 'open' | 'reserved' | 'fulfilled';
  donationId?: string;
}

export interface CircularState {
  donations: Donation[];
  demands: Demand[];
}

export interface DeliveryRequest {
  id: string;
  title: string;
  pickup: DemoPlace;
  destination: DemoPlace;
  volumeM3: number;
}

export interface DemoVehicle {
  capacityM3: number;
  depot: DemoPlace;
  fixedCostCents: number;
  costPerKmCents: number;
}

export interface RouteStop {
  requestId: string;
  action: 'pickup' | 'delivery';
  location: DemoPlace;
}

export interface SharedRoute {
  requestIds: string[];
  stops: RouteStop[];
  distanceKm: number;
  costCents: number;
  shares: { requestId: string; costCents: number }[];
}

export interface LogisticsComparison {
  individualCostCents: number;
  sharedRoutes: SharedRoute[];
  totalSharedCostCents: number;
  savingsCents: number;
}
