import type { CircularState, DemoPlace, DemoVehicle, Donation } from '../types/circular';

function place(neighborhood: string, latitude: number, longitude: number): DemoPlace {
  return { neighborhood, latitude, longitude };
}

export const demoVehicle: DemoVehicle = {
  depot: place('Boa Vista', -8.058, -34.889),
  capacityM3: 3,
  fixedCostCents: 1200,
  costPerKmCents: 280,
};

function reserved(
  id: string, title: string, category: Donation['category'], volumeM3: number,
  pickup: DemoPlace, destination: DemoPlace, recipientLabel: string,
): Donation {
  return {
    id, title, category, volumeM3, pickup,
    description: 'Objeto fictício para simulação de transporte.',
    condition: 'usable',
    status: 'reserved',
    reservation: { recipientLabel, destination, pickupMethod: 'transport' },
  };
}

export const circularDemo: CircularState = {
  demands: [],
  donations: [
    reserved('mesa', 'Mesa de jantar', 'furniture', 1.2,
      place('Derby', -8.056, -34.899), place('Casa Forte', -8.034, -34.918), 'Família A'),
    reserved('cadeiras', 'Quatro cadeiras', 'furniture', 0.8,
      place('Espinheiro', -8.042, -34.896), place('Parnamirim', -8.035, -34.909), 'Família B'),
    reserved('estante', 'Estante', 'furniture', 1.5,
      place('Graças', -8.044, -34.903), place('Poço da Panela', -8.037, -34.927), 'Biblioteca C'),
    reserved('ventilador', 'Ventilador', 'appliances', 0.2,
      place('Aflitos', -8.039, -34.9), place('Tamarineira', -8.03, -34.904), 'Instituição D'),
    reserved('lavadora', 'Máquina de lavar', 'appliances', 0.6,
      place('Pina', -8.091, -34.885), place('Boa Viagem', -8.129, -34.903), 'Família E'),
  ],
};

const selectionKey = 'destinae:logistics:v1';

// Somente a seleção é persistida. Reservas e custos são sempre derivados novamente.
export function readExcludedIds(): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(selectionKey) ?? '[]');
    if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return ids;
  } catch {
    // O navegador pode bloquear o armazenamento ou conter dados corrompidos.
  }
  return [];
}

export function saveExcludedIds(ids: string[]): boolean {
  try {
    window.localStorage.setItem(selectionKey, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}
