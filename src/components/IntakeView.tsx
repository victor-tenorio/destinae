import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ExternalLink,
  Loader2,
  MapPin,
  RotateCcw,
  BookOpen,
  ClipboardPaste,
  ChevronRight,
  X,
} from 'lucide-react';
import { EcoStationLocation, OFFICIAL_RECIFE_URLS } from '../types/bora';
import { Disclosure } from './Disclosure';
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
  onSolution?: () => void;
  agentProvider: AgentProvider;
  onSubmit: (data: IntakeSubmitData) => Promise<void>;
}

export const IntakeView: React.FC<IntakeViewProps> = ({
  loading,
  error,
  ecoStations,
  dataSource,
  onSolution,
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
    if (trimmed.length < 2 && !imagePayload) {
      setFormError('Descreva os materiais em pelo menos dois caracteres.');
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
    <>
      <div className="intro">
        <div>
          <p className="eyebrow"><MapPin size={16} />Recife, PE</p>
          <h1>Descarte de resíduos</h1>
          <p>Descubra onde e como descartar seus materiais.</p>
        </div>
        <img src="/recife.svg" alt="" width="250" height="108" />
      </div>

      <form className="surface pad intake" onSubmit={handleSubmit}>
        <div className="row spread">
          <label htmlFor="description">O que você quer descartar?</label>
          <button className="link" type="button" disabled={loading} onClick={handleLoadDemo}>
            <ClipboardPaste size={16} />Usar exemplo
          </button>
        </div>
        <textarea id="description" className="field" rows={3} maxLength={4000} disabled={loading}
          placeholder="Ex. Um sofá velho e restos de uma pequena reforma, cerca de 0,8 m³."
          value={message} onChange={e => setMessage(e.target.value)} />

        {agentProvider === 'gemini' && (
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-ink">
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
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-300 bg-white text-ink hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4 text-accent" />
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
                  <p className="text-xs font-semibold text-ink">Foto pronta para análise</p>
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
        )}

        <fieldset disabled={loading}>
          <legend className="sr-only">Sobre o descarte</legend>
          <div className="fields location">
            <label>Bairro
              <input className="field" list="neighborhoods" autoComplete="off" maxLength={120}
                placeholder="Ex. Pina" value={neighborhood} onChange={e => setNeighborhood(e.target.value)} />
              <datalist id="neighborhoods">
                {RECIFE_NEIGHBORHOODS.map(nb => <option key={nb} value={nb} />)}
              </datalist>
            </label>
            <label>Volume (m³)
              <input className="field" inputMode="decimal" placeholder="Ex. 0,8"
                value={volumeStr} onChange={e => setVolumeStr(e.target.value)} />
            </label>
          </div>
          <Disclosure title="Transporte e origem" note={
            [transportChoice === 'yes' ? 'Com transporte' : transportChoice === 'no' ? 'Sem transporte' : 'Conforme o texto',
              origin === 'residencial' ? 'Residência' : origin === 'estabelecimento' ? 'Estabelecimento' : 'Via pública'].join(' · ')
          }>
            <div className="fields">
              <label>Transporte próprio
                <select className="field" value={transportChoice} onChange={e => setTransportChoice(e.target.value as typeof transportChoice)}>
                  <option value="auto">Identificar pelo texto</option>
                  <option value="yes">Disponível</option>
                  <option value="no">Indisponível</option>
                </select>
              </label>
              <label>Origem dos materiais
                <select className="field" value={origin} onChange={e => setOrigin(e.target.value)}>
                  <option value="residencial">Residência</option>
                  <option value="estabelecimento">Estabelecimento ou comércio</option>
                  <option value="via_publica">Material abandonado em via pública</option>
                </select>
              </label>
            </div>
          </Disclosure>
        </fieldset>
        {(formError || error) && <p role="alert">{formError || error}</p>}
        <div className="row form-actions">
          {(message || neighborhood || volumeStr || imagePreview || origin !== 'residencial' || transportChoice !== 'auto') &&
            <button className="quiet" type="button" onClick={handleClear} disabled={loading}><RotateCcw size={16} />Limpar</button>}
          <button className="primary" type="submit" disabled={loading}>
            {loading ? <><Loader2 className="animate-spin" size={18} />Consultando…</> : <>Ver recomendação<ArrowRight size={18} /></>}
          </button>
        </div>
      </form>
      {onSolution && <button className="link mt-3" onClick={onSolution}>Voltar à solução<ChevronRight size={16} /></button>}

      <Disclosure icon={BookOpen} title="Ecoestações e canais oficiais">
        <p>Até 1 m³ por dia, de segunda a sábado, das 8h às 16h, exceto feriados. Confirme o funcionamento antes de sair.</p>
        <div className="row">
          <a href={OFFICIAL_RECIFE_URLS.ecoStationsMap} target="_blank" rel="noopener noreferrer">Mapa oficial <ExternalLink size={14} /></a>
          <a href={OFFICIAL_RECIFE_URLS.ecoStationsPortal} target="_blank" rel="noopener noreferrer">Conecta Recife</a>
        </div>
        {visibleStations.map(st => (
          <div className="row spread" key={st.id}>
            <div><h3>{st.name}</h3><p>{st.address}{!st.address.toLowerCase().includes(st.neighborhood.toLowerCase()) && ' · ' + st.neighborhood}</p></div>
            <a href={st.navigationUrl} aria-label={'Mapa de ' + st.name} target="_blank" rel="noopener noreferrer">Ver mapa</a>
          </div>
        ))}
        {ecoStations.length > 4 && <button className="link" onClick={() => setShowAllStations(v => !v)}>
          {showAllStations ? 'Mostrar menos' : `Ver todas as ${ecoStations.length} unidades`}
        </button>}
        <div className="row">
          <a href={OFFICIAL_RECIFE_URLS.homeCollectionInfo} target="_blank" rel="noopener noreferrer">Coleta de volumosos</a>
          <a href={OFFICIAL_RECIFE_URLS.homeCollectionSchedule} target="_blank" rel="noopener noreferrer">Agendamento oficial</a>
          <span>Central 156</span>
        </div>
        <p className="meta">{dataSource}</p>
        <p>O Destinaê não realiza agendamentos nem emite protocolos municipais.</p>
      </Disclosure>
    </>
  );
};
