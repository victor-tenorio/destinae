import {
  CATEGORY_LABELS,
  type DisposalPlan,
  type MaterialCategory,
  type UrbanImpactMetrics,
} from '../src/types/bora.ts';
import { classifyMaterialCategory } from './recifeRules.ts';

export function computeUrbanImpact(
  plans: DisposalPlan[],
  storageProvider: string
): UrbanImpactMetrics {
  const confirmed = plans.filter((p) => p.status === 'COMPLETED_SELF_DECLARED');
  const active = plans.filter((p) => p.status !== 'COMPLETED_SELF_DECLARED');
  const replanned = plans.filter((p) => p.version > 1 || p.status === 'REPLANNED');

  const completedEstimatedVolumeM3 = Number(
    confirmed.reduce((acc, p) => acc + (Number(p.estimatedVolumeM3) || 0), 0).toFixed(2)
  );

  const categoryCounts = new Map<MaterialCategory, number>();
  const neighborhoodCounts = new Map<string, number>();

  for (const plan of plans) {
    const nb = (plan.neighborhood || 'Recife').trim();
    neighborhoodCounts.set(nb, (neighborhoodCounts.get(nb) || 0) + 1);

    for (const mat of plan.materials || []) {
      const cat = classifyMaterialCategory(mat.name, mat.category);
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    }
  }

  const byCategory = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({
      category,
      label: CATEGORY_LABELS[category] || category,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const byNeighborhood = Array.from(neighborhoodCounts.entries())
    .map(([neighborhood, count]) => ({ neighborhood, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalPlansRegistered: plans.length,
    confirmedDisposals: confirmed.length,
    completedEstimatedVolumeM3,
    activePlansCount: active.length,
    replannedCount: replanned.length,
    byCategory,
    byNeighborhood,
    storageProvider,
  };
}
