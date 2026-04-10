import React, { useState } from 'react';
import { Search, Globe, Loader2, FileText, X, ArrowRight, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { askAI } from '../lib/aiService';
import ReactMarkdown from 'react-markdown';

interface ResearchAgentProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ResearchAgent({ isOpen, onClose }: ResearchAgentProps) {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');

  const handleResearch = async () => {
    if (!query.trim() || isLoading) return;

    setIsLoading(true);
    setReport(null);
    setStatus('Initializing Research Agent...');

    try {
      setStatus('Searching the web for latest information...');
      // We'll use the 'gemini' provider which supports googleSearch
      const response = await askAI(
        'gemini',
        `Conduct a deep research on: ${query}. Provide a detailed report with sections like Overview, Key Findings, Latest Trends, and Conclusion. Use Google Search to get the most recent data.`,
        [],
        undefined,
        true // Enable internet search
      );

      setReport(response);
      setStatus('Research complete.');
    } catch (error) {
      console.error('Research error:', error);
      setStatus('Error during research.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-[#0a0a0a] border border-[#222] w-full max-w-4xl h-[80vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b border-[#222] flex items-center justify-between bg-gradient-to-r from-[#00ff00]/10 to-transparent shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#00ff00]/20 flex items-center justify-center">
                  <Globe className="w-5 h-5 text-[#00ff00]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">Web Research Agent</h3>
                  <p className="text-xs text-gray-500 uppercase tracking-widest">AI-Powered Deep Search</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {!report && !isLoading && (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                  <div className="w-20 h-20 rounded-3xl bg-[#111] border border-[#222] flex items-center justify-center">
                    <Search className="w-10 h-10 text-gray-600" />
                  </div>
                  <div className="max-w-md space-y-2">
                    <h4 className="text-xl font-bold text-white">What should I research?</h4>
                    <p className="text-gray-500 text-sm">Enter a topic, and I'll scour the internet to provide you with a comprehensive, up-to-date report.</p>
                  </div>
                  <div className="w-full max-w-lg relative">
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="e.g., Future of AI in 2026, Latest stock market trends..."
                      className="w-full bg-[#111] border border-[#222] rounded-2xl py-4 pl-6 pr-16 text-white focus:outline-none focus:border-[#00ff00] transition-all"
                      onKeyDown={(e) => e.key === 'Enter' && handleResearch()}
                    />
                    <button
                      onClick={handleResearch}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-[#00ff00] text-black rounded-xl hover:bg-[#00cc00] transition-all"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {isLoading && (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                  <div className="relative">
                    <div className="w-24 h-24 rounded-full border-4 border-[#00ff00]/10 border-t-[#00ff00] animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Globe className="w-8 h-8 text-[#00ff00] animate-pulse" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-xl font-bold text-white">{status}</h4>
                    <p className="text-gray-500 text-sm">This may take a minute as I process multiple sources.</p>
                  </div>
                </div>
              )}

              {report && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[#00ff00]">
                      <FileText className="w-5 h-5" />
                      <span className="text-sm font-bold uppercase tracking-widest">Research Report</span>
                    </div>
                    <button
                      onClick={() => { setReport(null); setQuery(''); }}
                      className="text-xs text-gray-500 hover:text-white uppercase tracking-widest font-bold"
                    >
                      New Research
                    </button>
                  </div>
                  <div className="bg-[#111] border border-[#222] p-8 rounded-3xl prose prose-invert prose-sm max-w-none shadow-inner">
                    <ReactMarkdown>{report}</ReactMarkdown>
                  </div>
                </motion.div>
              )}
            </div>

            <div className="p-6 bg-[#111] border-t border-[#222] flex items-center justify-center shrink-0">
              <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold flex items-center gap-2">
                <Sparkles className="w-3 h-3" />
                Powered by ShomeDesk AI Research Engine
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
