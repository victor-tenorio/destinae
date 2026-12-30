import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ExternalLink,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { EcoStationLocation, OFFICIAL_RECIFE_URLS } from '../types/bora';
import { AgentProvider } from '../types/bora';

export const DEMO_SCENARIO_TEXT =
  'Moro no Pina, em Recife. Tenho um sofá velho e resíduos de uma pequena reforma que fiz na minha residência. O volume total estimado é de 0,8 m³. Tenho transporte disponível e ainda não utilizei a coleta de volumosos neste mês. Quero descartar tudo corretamente. Resolva isso para mim e registre meu plano.';

const RECIFE_NEIGHBORHOODS = [
  'Pina',
  'Boa Viagem',
  'Santo Amaro',
  'São José',
  'Iputinga',
  'Imbiribeira',
  'Campo Grande',
  'Nova Descoberta',
  'Casa Forte',
  'Graças',
  'Madalena',
  'Várzea',
  'Afogados',
  'Boa Vista',
  'Torre',
  'Casa Amarela',
  'Espinheiro',
];

export interface IntakeSubmitData {
  message: string;
  neighborhood?: string;
  estimatedVolumeM3?: number;
  transportAvailable?: boolean;
  origin?: string;
  image?: {
    mimeType: string;
    base64Data: string;
  };
}

interface IntakeViewProps {
  loading: boolean;
  error: string | null;
  ecoStations: EcoStationLocation[];
  dataSource: string;
  storageProvider: string;
  agentProvider: AgentProvider;
  onSubmit: (data: IntakeSubmitData) => Promise<void>;
}

export const IntakeView: React.FC<IntakeViewProps> = ({
  loading,
  error,
  ecoStations,
  dataSource,
  storageProvider,
  agentProvider,
  onSubmit,
}) => {
  const [message, setMessage] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [volumeStr, setVolumeStr] = useState('');
  const [transportChoice, setTransportChoice] = useState<'auto' | 'yes' | 'no'>('auto');
  const [origin, setOrigin] = useState('residencial');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imagePayload, setImagePayload] = useState<{ mimeType: string; base64Data: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAllStations, setShowAllStations] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLoadDemo = () => {
    setMessage(DEMO_SCENARIO_TEXT);
    setNeighborhood('Pina');
    setVolumeStr('0.8');
    setTransportChoice('yes');
    setOrigin('residencial');
    setFormError(null);
  };

  const handleClear = () => {
    setMessage('');
    setNeighborhood('');
    setVolumeStr('');
    setTransportChoice('auto');
    setOrigin('residencial');
    setImagePreview(null);
    setImagePayload(null);
    setFileError(null);
    setFormError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFileError('Envie uma imagem JPEG, PNG ou WebP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setFileError('A fotografia deve ter no máximo 6 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx < 0) {
        setFileError('Não foi possível ler a imagem selecionada.');
        return;
      }
      setImagePreview(dataUrl);
      setImagePayload({
        mimeType: file.type,
        base64Data: dataUrl.slice(commaIdx + 1),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = message.trim();
    if (!trimmed && !imagePayload) {
      setFormError('Descreva o que deseja descartar ou envie uma fotografia dos materiais.');
      return;
    }

    const parsedVolume = volumeStr.trim()
      ? Number(volumeStr.replace(',', '.'))
      : undefined;

    if (volumeStr.trim() && (parsedVolume === undefined || Number.isNaN(parsedVolume) || parsedVolume < 0)) {
      setFormError('Informe um volume aproximado válido em m³ (ex: 0,8).');
      return;
    }

    const finalMessage =
      trimmed ||
      'Analise esta fotografia dos resíduos que preciso descartar no Recife, verifique as regras oficiais e organize a melhor solução para mim.';

    await onSubmit({
      message: finalMessage,
      neighborhood: neighborhood.trim() || undefined,
      estimatedVolumeM3: parsedVolume,
      transportAvailable:
        transportChoice === 'yes' ? true : transportChoice === 'no' ? false : undefined,
      origin: origin || undefined,
      image: imagePayload || undefined,
    });
  };

  const visibleStations = showAllStations ? ecoStations : ecoStations.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Hero Banner with subtle Capibaribe River & Bridge architectural line */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0B2545] text-white px-6 py-6 sm:px-8 sm:py-7">
        <svg
          aria-hidden="true"
          viewBox="0 0 900 180"
          fill="none"
          className="pointer-events-none absolute right-0 bottom-0 w-[520px] h-auto opacity-15"
        >
          <path
            d="M0 140 Q 150 40 300 140 T 600 140 T 900 140"
            stroke="#A3E635"
            strokeWidth="2"
          />
          <path
            d="M40 160 Q 220 90 420 155 T 860 150"
            stroke="#38BDF8"
            strokeWidth="1.5"
          />
          <line x1="0" y1="140" x2="900" y2="140" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="4 6" />
          <line x1="150" y1="90" x2="150" y2="140" stroke="#FFFFFF" strokeWidth="1" />
          <line x1="450" y1="90" x2="450" y2="140" stroke="#FFFFFF" strokeWidth="1" />
          <line x1="750" y1="90" x2="750" y2="140" stroke="#FFFFFF" strokeWidth="1" />
        </svg>

        <div className="relative max-w-2xl space-y-2.5">
          <p className="text-xs font-medium text-[#A3E635] tracking-wide">
            From waste to action. · ODS 11 e ODS 12
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-white">
            Transformando resíduos em soluções para Recife.
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed max-w-xl">
            Mostre o que deseja descartar. O RECAP encontra a melhor solução e organiza tudo para você.
          </p>
        </div>
      </section>

      {/* Main Agent Intake Panel */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B2545]">
              Descreva ou fotografe seus resíduos
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Escreva livremente como preferir — os campos abaixo são opcionais para agilizar a verificação das regras do Recife.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-[#166534]/30 bg-[#166534]/5 text-[#14532D] hover:bg-[#166534]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              Experimentar demonstração
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="pt-5 space-y-4">
          {/* Natural Language Input */}
          <div>
            <label
              htmlFor="bora-description"
              className="block text-sm font-semibold text-[#0B2545] mb-1.5"
            >
              O que você precisa descartar e qual é a sua situação?
            </label>
            <textarea
              id="bora-description"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={loading}
              placeholder="Ex.: Moro no Pina, tenho um sofá velho e restos de uma pequena reforma (cerca de 0,8 m³). Tenho carro disponível para levar..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-4 py-3 text-sm text-[#0B1F33] placeholder:text-slate-400 focus:bg-white focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15 transition-colors resize-y"
            />
          </div>

          {/* Gemini-only image analysis */}
          {agentProvider === 'gemini' ? (
            <div className="space-y-2">
            <span className="block text-sm font-semibold text-[#0B2545]">
              Fotografia dos materiais (opcional — análise multimodal)
            </span>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <input
                ref={fileInputRef}
                id="bora-photo-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-300 bg-white text-[#0B2545] hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4 text-[#166534]" />
                {imagePreview ? 'Trocar fotografia' : 'Enviar fotografia'}
              </button>
              <p className="text-xs text-slate-500">
                A imagem é analisada em memória pelo Gemini para estimar materiais e não é gravada no banco de dados.
              </p>
            </div>
            {fileError && (
              <p className="text-xs text-red-700 font-medium" role="alert">
                {fileError}
              </p>
            )}

            {imagePreview && (
              <div className="mt-3 relative inline-flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={imagePreview}
                  alt="Pré-visualização dos resíduos enviados"
                  className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                />
                <div className="pr-8">
                  <p className="text-xs font-semibold text-[#0B2545]">Foto pronta para análise</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Estimativas visuais servem como apoio e não substituem medição exata.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Remover fotografia"
                  onClick={() => {
                    setImagePreview(null);
                    setImagePayload(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="absolute top-2 right-2 p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
              O agente local usa regras determinísticas e não analisa fotografias. Descreva os materiais em texto.
            </p>
          )}

          {/* Optional Structured Context Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="bora-neighborhood" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bairro no Recife (opcional)
              </label>
              <input
                id="bora-neighborhood"
                type="text"
                list="recife-neighborhoods"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                disabled={loading}
                placeholder="Ex.: Pina"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F33] focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15"
              />
              <datalist id="recife-neighborhoods">
                {RECIFE_NEIGHBORHOODS.map((nb) => (
                  <option key={nb} value={nb} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="bora-volume" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Volume aproximado em m³
              </label>
              <input
                id="bora-volume"
                type="text"
                inputMode="decimal"
                value={volumeStr}
                onChange={(e) => setVolumeStr(e.target.value)}
                disabled={loading}
                placeholder="Ex.: 0,8"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#0B1F33] focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15"
              />
            </div>

            <div>
              <label htmlFor="bora-transport" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Transporte disponível
              </label>
              <select
                id="bora-transport"
                value={transportChoice}
                onChange={(e) => setTransportChoice(e.target.value as 'auto' | 'yes' | 'no')}
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F33] focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15"
              >
                <option value="auto">Identificar pelo texto</option>
                <option value="yes">Sim, possuo transporte</option>
                <option value="no">Não possuo transporte</option>
              </select>
            </div>

            <div>
              <label htmlFor="bora-origin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Origem dos materiais
              </label>
              <select
                id="bora-origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F33] focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15"
              >
                <option value="residencial">Residência própria</option>
                <option value="estabelecimento">Estabelecimento / comércio</option>
                <option value="via_publica">Material abandonado em via pública</option>
              </select>
            </div>
          </div>

          {(formError || error) && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {formError || error}
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-bold rounded-xl bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    RECAP analisando e executando ferramentas...
                  </>
                ) : (
                  <>
                    Resolver meu descarte
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {(message || neighborhood || volumeStr || imagePreview) && !loading && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-600 hover:text-[#0B2545] rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
            </div>

            <p className="text-xs text-slate-500">
              Armazenamento ativo: <span className="font-medium text-slate-700">{storageProvider}</span>
            </p>
          </div>
        </form>
      </section>

      {/* Official Recife Ecoestações Directory (Real Verified Addresses) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B2545]">
              Ecoestações do Recife — Base Pública Verificada
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Limite geral: até 1 m³/dia · Segunda a sábado, 8h às 16h (exceto feriados) · Fonte: {dataSource}
            </p>
          </div>
          <a
            href={OFFICIAL_RECIFE_URLS.ecoStationsMap}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534] hover:underline whitespace-nowrap shrink-0"
          >
            Mapa oficial Conecta Recife
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {visibleStations.map((st) => (
            <div
              key={st.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-[#0B2545]">{st.name}</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {st.address.toLowerCase().includes(st.neighborhood.toLowerCase())
                    ? st.address
                    : `${st.address} · ${st.neighborhood}`}
                </p>
              </div>
              <a
                href={st.navigationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B2545] hover:text-[#166534] whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" />
                Abrir endereço no mapa
              </a>
            </div>
          ))}
        </div>

        {ecoStations.length > 4 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAllStations((v) => !v)}
              className="text-xs font-semibold text-[#0B2545] hover:text-[#166534] cursor-pointer"
            >
              {showAllStations
                ? 'Mostrar menos unidades'
                : `Ver todas as ${ecoStations.length} Ecoestações verificadas`}
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
          <span>Canais oficiais da EMLURB:</span>
          <a
            href={OFFICIAL_RECIFE_URLS.ecoStationsPortal}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0B2545] hover:underline"
          >
            Conecta Recife (Ecoestações)
          </a>
          <a
            href={OFFICIAL_RECIFE_URLS.homeCollectionInfo}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0B2545] hover:underline"
          >
            Coleta de Volumosos (Serviço 1423)
          </a>
          <a
            href={OFFICIAL_RECIFE_URLS.homeCollectionSchedule}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0B2545] hover:underline"
          >
            Portal de Agendamento
          </a>
          <span>Central EMLURB: 156</span>
        </div>
      </section>

      {/* Independent Initiative Disclaimer */}
      <p className="text-xs text-slate-500 leading-relaxed">
        O RECAP é uma iniciativa independente de inovação urbana que utiliza dados públicos abertos do Recife. Não somos um aplicativo oficial da Prefeitura do Recife e não emitimos protocolos municipais.
      </p>
    </div>
  );
};
