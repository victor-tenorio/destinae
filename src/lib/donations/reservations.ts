import type { CircularState, Demand, Donation, Reservation } from '../../types/circular';
import { isCompatible } from './matching.ts';

type Pickup = { pickupMethod: Reservation['pickupMethod'] };
type Request = Pickup & (
  | { demandId: string }
  | Pick<Reservation, 'recipientLabel' | 'destination'>
);

function update(state: CircularState, donation: Donation, demand?: Demand): CircularState {
  return {
    ...state,
    donations: state.donations.map(item => item.id === donation.id ? donation : item),
    demands: demand ? state.demands.map(item => item.id === demand.id ? demand : item) : state.demands,
  };
}

export function reserve(state: CircularState, donationId: string, request: Request): CircularState {
  const donation = state.donations.find(item => item.id === donationId);
  if (!donation || donation.status !== 'available' || donation.reservation) {
    throw new Error('Esta doação já não está disponível.');
  }

  const { pickupMethod } = request;
  if ('demandId' in request) {
    const demand = state.demands.find(item => item.id === request.demandId);
    if (!demand || demand.donationId || !isCompatible(donation, demand)) {
      throw new Error('A demanda não está aberta ou é incompatível com a doação.');
    }
    const reservation: Reservation = {
      demandId: demand.id,
      recipientLabel: demand.title,
      destination: demand.destination,
      pickupMethod,
    };
    return update(state, { ...donation, status: 'reserved', reservation },
      { ...demand, status: 'reserved', donationId });
  }

  const reservation = { ...request, recipientLabel: request.recipientLabel.trim() };
  if (!reservation.recipientLabel) throw new Error('Informe um destinatário fictício.');
  return update(state, { ...donation, status: 'reserved', reservation });
}

function finishReservation(state: CircularState, donationId: string, collected: boolean): CircularState {
  const donation = state.donations.find(item => item.id === donationId);
  if (donation?.status !== 'reserved' || !donation.reservation) {
    throw new Error('Esta reserva não está ativa.');
  }
  const { demandId } = donation.reservation;
  let demand: Demand | undefined;
  if (demandId !== undefined) {
    const linked = state.demands.find(item => item.id === demandId);
    if (linked?.status !== 'reserved' || linked.donationId !== donationId) {
      throw new Error('A demanda não corresponde à reserva.');
    }
    demand = { ...linked, status: collected ? 'fulfilled' : 'open' };
    if (!collected) delete demand.donationId;
  }
  const updated: Donation = { ...donation, status: collected ? 'collected' : 'available' };
  if (!collected) delete updated.reservation;
  return update(state, updated, demand);
}

export function cancelReservation(state: CircularState, donationId: string) {
  return finishReservation(state, donationId, false);
}

export function confirmPickup(state: CircularState, donationId: string) {
  return finishReservation(state, donationId, true);
}
