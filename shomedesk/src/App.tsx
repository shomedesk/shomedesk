import React, { useState, Component, ErrorInfo, ReactNode } from 'react';
import Layout from './components/Layout';
import HomePage from './components/HomePage';
import Chat from './components/Chat';
import KnowledgeBase from './components/KnowledgeBase';
import AdminDashboard from './components/AdminDashboard';
import Settings from './components/Settings';
import { AlertCircle, RefreshCcw } from 'lucide-react';

// Error Boundary Component
interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "An unexpected error occurred.";
      try {
        // Check if it's a Firestore JSON error
        const parsed = JSON.parse(this.state.error?.message || "");
        if (parsed.error) {
          errorMessage = `Firestore Error: ${parsed.error} during ${parsed.operationType} on ${parsed.path}`;
        }
      } catch (e) {
        errorMessage = this.state.error?.message || errorMessage;
      }

      return (
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#141414] border border-red-900/30 rounded-2xl p-8 text-center">
            <div className="w-16 h-16 bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-4">Something went wrong</h1>
            <div className="bg-black/40 rounded-xl p-4 mb-6 text-left">
              <p className="text-red-400 text-sm font-mono break-words">{errorMessage}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="w-full bg-white text-black font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-gray-200 transition-colors"
            >
              <RefreshCcw className="w-5 h-5" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'chat' | 'knowledge' | 'admin' | 'settings'>('home');

  return (
    <ErrorBoundary>
      <Layout activeTab={activeTab} setActiveTab={setActiveTab}>
        {activeTab === 'home' && <HomePage onOpenAI={() => setActiveTab('chat')} />}
        {activeTab === 'chat' && <Chat />}
        {activeTab === 'knowledge' && <KnowledgeBase />}
        {activeTab === 'admin' && <AdminDashboard />}
        {activeTab === 'settings' && <Settings />}
      </Layout>
    </ErrorBoundary>
  );
}
