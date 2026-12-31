import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado na interface.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Destinaê ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="surface pad stack max-w-lg" role="alert">
            <AlertTriangle />
            <h2>Não foi possível abrir esta tela</h2>
            <p>Recarregue a página para voltar ao Destinaê.</p>
            <button className="primary" onClick={() => window.location.reload()}>
              <RotateCcw size={16} />Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
