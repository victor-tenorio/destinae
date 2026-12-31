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
  demands: [
    {
      id: 'estudos', title: 'Escrivaninha para estudos', category: 'furniture',
      acceptsRepair: false, destination: place('Boa Vista', -8.06, -34.89), status: 'open',
    },
    {
      id: 'oficina', title: 'Rádio para oficina de conserto', category: 'electronics',
      acceptsRepair: true, destination: place('Madalena', -8.052, -34.91), status: 'open',
    },
    {
      id: 'leitura', title: 'Livros para sala de leitura', category: 'other', acceptsRepair: false,
      destination: place('Cordeiro', -8.05, -34.93), status: 'reserved', donationId: 'livros',
    },
  ],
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
    {
      id: 'escrivaninha', title: 'Escrivaninha de madeira', category: 'furniture',
      description: 'Mesa com duas gavetas e tampo de 1,20 m.', volumeM3: 0.7,
      condition: 'usable', pickup: place('Graças', -8.046, -34.902), status: 'available',
    },
    {
      id: 'radio', title: 'Rádio portátil', category: 'electronics',
      description: 'O aparelho liga, mas o controle de volume precisa de reparo.', volumeM3: 0.02,
      condition: 'needs_repair', pickup: place('Várzea', -8.05, -34.96), status: 'available',
    },
    {
      id: 'casacos', title: 'Casacos infantis', category: 'clothing',
      description: 'Caixa com seis casacos em bom estado.', volumeM3: 0.08,
      condition: 'usable', pickup: place('Afogados', -8.08, -34.91), status: 'available',
    },
    {
      id: 'livros', title: 'Livros de literatura', category: 'other',
      description: 'Caixa com vinte livros.', volumeM3: 0.05,
      condition: 'usable', pickup: place('Casa Amarela', -8.03, -34.92), status: 'reserved',
      reservation: {
        demandId: 'leitura', recipientLabel: 'Livros para sala de leitura',
        destination: place('Cordeiro', -8.05, -34.93), pickupMethod: 'self',
      },
    },
  ],
};

const selectionKey = 'destinae:logistics:v1';

export function readExcludedIds(): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(selectionKey) ?? '[]');
    if (Array.isArray(ids) && ids.length <= 50 && ids.every(id => typeof id === 'string')) return ids;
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
