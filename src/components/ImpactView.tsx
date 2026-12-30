import React from 'react';
import { UrbanImpactMetrics } from '../types/bora';

interface ImpactViewProps {
  impact: UrbanImpactMetrics;
}

export const ImpactView: React.FC<ImpactViewProps> = ({ impact }) => {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-bold text-[#0B2545]">
          Painel de impacto urbano
        </h2>
        <p className="text-sm text-slate-600">
          Indicadores internos do RECAP calculados exclusivamente a partir dos registros reais desta conta/sessão ({impact.storageProvider}). Não representam estatísticas oficiais da Prefeitura do Recife.
        </p>
      </div>

      {/* Primary KPI Grid — clean flat containers with tabular numerals */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Planos registrados</p>
          <p className="font-display text-3xl font-bold text-[#0B2545] tabular-nums">
            {impact.totalPlansRegistered}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Descartes confirmados</p>
          <p className="font-display text-3xl font-bold text-[#166534] tabular-nums">
            {impact.confirmedDisposals}
          </p>
          <p className="text-[11px] text-slate-400">por autodeclaração</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Volume concluído estimado</p>
          <p className="font-display text-3xl font-bold text-[#0B2545] tabular-nums">
            {impact.completedEstimatedVolumeM3.toFixed(1)} m³
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Replanejamentos realizados</p>
          <p className="font-display text-3xl font-bold text-[#0B2545] tabular-nums">
            {impact.replannedCount}
          </p>
        </div>
      </section>

      {/* Breakdowns */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0B2545]">
            Categorias de resíduos registradas
          </h3>
          {impact.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhuma categoria registrada ainda. Crie um plano para acompanhar a distribuição real.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {impact.byCategory.map((item) => (
                <li key={item.category} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-700">{item.label}</span>
                  <span className="font-mono font-semibold text-[#0B2545] tabular-nums">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0B2545]">
            Demandas registradas por bairro
          </h3>
          {impact.byNeighborhood.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum bairro registrado ainda. Os dados aparecerão conforme novos planos forem criados.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {impact.byNeighborhood.map((item) => (
                <li key={item.neighborhood} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-700">{item.neighborhood}</span>
                  <span className="font-mono font-semibold text-[#0B2545] tabular-nums">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ODS Alignment Note */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-600 leading-relaxed">
        <div>
          <p className="font-semibold text-[#0B2545] text-sm">
            ODS 11 · Cidades e comunidades sustentáveis
          </p>
          <p className="mt-1">
            Reduz o atrito entre cidadãos e a infraestrutura pública de limpeza urbana do Recife, protegendo canais, rios e manguezais contra o descarte irregular.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[#166534] text-sm">
            ODS 12 · Consumo e produção responsáveis
          </p>
          <p className="mt-1">
            Incentiva a separação adequada de móveis, restos de obras e materiais restritos conforme os limites e regras municipais vigentes.
          </p>
        </div>
      </section>
    </div>
  );
};
