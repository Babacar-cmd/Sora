import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sora UI runtime error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F6F3] dark:bg-[#0F1316] text-[#18181B] dark:text-[#F1F0EA] p-6">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#151A1E] border border-[#E4E2DA] dark:border-[#263038] p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-serif text-xl font-semibold">
              Un souci d’affichage est survenu
            </h1>
            <p className="text-sm text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
              Rechargez la page ou ouvrez le lien dans Google Chrome pour retrouver Sora normalement.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Recharger Sora
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
