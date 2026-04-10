import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Rocket, 
  FileText, 
  Table, 
  BookOpen, 
  Sparkles, 
  Mail, 
  Palette, 
  Image, 
  TrendingUp, 
  Briefcase, 
  ExternalLink,
  ChevronRight,
  LayoutGrid,
  Search,
  ArrowRight,
  Globe,
  Zap,
  X
} from 'lucide-react';
import { cn } from '../lib/utils';
import { collection, onSnapshot, query, orderBy, doc } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError, auth } from '../firebase';
import { ToolLink } from '../types';

interface HomePageProps {
  onOpenAI: () => void;
}

export default function HomePage({ onOpenAI }: HomePageProps) {
  const [toolLinks, setToolLinks] = useState<ToolLink[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [businessErpUrl, setBusinessErpUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (user) {
      const userRef = doc(db, 'users', user.uid);
      onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          setBusinessErpUrl(snap.data().businessErpUrl || '');
        }
      });
    }

    const path = 'toolLinks';
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const links = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ToolLink[];
      setToolLinks(links);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return () => unsubscribe();
  }, []);

  const categories = ['All', ...Array.from(new Set(toolLinks.filter(t => !t.isQuickAccess).map(t => t.category)))];

  const quickAccessTools = toolLinks.filter(t => t.isQuickAccess);

  const filteredTools = toolLinks.filter(tool => {
    if (tool.isQuickAccess) return false;
    const matchesSearch = tool.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         tool.tagline.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = activeCategory === 'All' || tool.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="h-full overflow-y-auto bg-[#050505] text-white selection:bg-[#00ff00]/30 relative">
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#00ff00]/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/5 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-12">
        {/* Minimal Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <h1 className="text-3xl md:text-4xl font-black tracking-tighter flex items-center gap-3">
              <div className="w-10 h-10 bg-[#00ff00] rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(0,255,0,0.3)]">
                <Zap className="w-6 h-6 text-black fill-current" />
              </div>
              SHOMEDESK <span className="text-[#00ff00]">HUB</span>
            </h1>
            <p className="text-gray-500 text-sm font-medium uppercase tracking-[0.2em]">Unified Enterprise Workspace</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-[#00ff00] transition-colors" />
              <input 
                type="text"
                placeholder="Search tools..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-[#111] border border-[#222] rounded-xl py-2.5 pl-10 pr-4 text-sm w-full md:w-64 focus:outline-none focus:border-[#00ff00] transition-all"
              />
            </div>
            <button 
              onClick={onOpenAI}
              className="bg-[#00ff00] text-black font-bold px-6 py-2.5 rounded-xl hover:scale-105 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(0,255,0,0.2)]"
            >
              <Sparkles className="w-4 h-4" />
              AI
            </button>
          </div>
        </header>

        {/* Business Portal Banner (Refined) */}
        <motion.section 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="group relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-[#111] to-[#080808] border border-[#222] p-8 md:p-10"
        >
          <div className="absolute top-0 right-0 w-full h-full opacity-10 pointer-events-none">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#00ff00_0%,transparent_70%)]" />
          </div>
          
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-4 text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00ff00]/10 border border-[#00ff00]/20 text-[#00ff00] text-[10px] font-bold uppercase tracking-widest">
                <Briefcase className="w-3 h-3" />
                Enterprise Solution
              </div>
              <h2 className="text-3xl md:text-4xl font-black tracking-tight">BUSINESS <span className="text-[#00ff00]">ERP</span> PORTAL</h2>
              <p className="text-gray-400 max-w-lg text-sm md:text-base leading-relaxed">
                Seamlessly manage your business operations, inventory, and team productivity from our centralized high-performance dashboard.
              </p>
            </div>
            {businessErpUrl ? (
              <a 
                href={businessErpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-10 py-4 bg-white text-black font-black rounded-2xl hover:bg-[#00ff00] hover:shadow-[0_0_30px_rgba(0,255,0,0.4)] transition-all uppercase tracking-widest text-xs flex items-center gap-3"
              >
                Launch Portal
                <ArrowRight className="w-4 h-4" />
              </a>
            ) : (
              <div className="text-gray-600 text-xs font-bold uppercase tracking-widest border border-dashed border-gray-800 px-6 py-4 rounded-2xl">
                Portal Link Not Configured
              </div>
            )}
          </div>
        </motion.section>

        {/* Quick Access Row */}
        {quickAccessTools.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500">Quick Access Tools</h3>
              <div className="h-px flex-1 bg-gradient-to-r from-[#222] to-transparent ml-4" />
            </div>
            <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar px-2">
              {quickAccessTools.map(tool => (
                <a
                  key={tool.id}
                  href={tool.url}
                  target={tool.openInNewTab ? "_blank" : "_self"}
                  rel="noopener noreferrer"
                  className="flex-none flex items-center gap-3 p-3 rounded-2xl bg-[#141414] border border-[#333] hover:border-[#00ff00]/50 transition-all group min-w-[160px] shadow-lg shadow-black/50"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#0a0a0a] flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                    {tool.icon.length <= 2 ? tool.icon : <Zap className="w-5 h-5 text-[#00ff00]" />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white truncate group-hover:text-[#00ff00] transition-colors">{tool.name}</h4>
                    <p className="text-[8px] text-gray-600 uppercase font-black tracking-tighter truncate">{tool.category}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Categories & Tools */}
        <div className="space-y-8">
          <div className="flex items-center gap-4 overflow-x-auto pb-2 no-scrollbar">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={cn(
                  "px-5 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap border",
                  activeCategory === cat 
                    ? "bg-[#00ff00] text-black border-[#00ff00]" 
                    : "bg-[#111] text-gray-500 border-[#222] hover:border-gray-700"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            <AnimatePresence mode="popLayout">
              {filteredTools.map((tool, idx) => (
                <motion.div
                  key={tool.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2, delay: idx * 0.05 }}
                  className="group relative p-5 md:p-6 rounded-[2rem] bg-[#111] border border-[#222] hover:border-[#00ff00]/50 transition-all duration-300 hover:-translate-y-2 flex flex-col"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#1a1a1a] border border-[#222] flex items-center justify-center group-hover:bg-[#00ff00]/10 group-hover:border-[#00ff00]/20 transition-colors text-2xl">
                      {tool.icon.length <= 2 ? tool.icon : <LayoutGrid className="w-6 h-6 text-gray-400 group-hover:text-[#00ff00] transition-colors" />}
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setPreviewUrl(tool.url)}
                        className="p-2 rounded-full bg-[#1a1a1a] opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100 hover:bg-[#00ff00]/20"
                        title="Preview in App"
                      >
                        <BookOpen className="w-4 h-4 text-[#00ff00]" />
                      </button>
                      <a 
                        href={tool.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-full bg-[#1a1a1a] opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100 hover:bg-[#00ff00]/20"
                        title="Open in New Tab"
                      >
                        <ExternalLink className="w-4 h-4 text-[#00ff00]" />
                      </a>
                    </div>
                  </div>
                  
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-base md:text-lg font-bold text-white group-hover:text-[#00ff00] transition-colors truncate">{tool.name}</h4>
                    </div>
                    <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">{tool.category}</p>
                    <p className="text-xs text-gray-400 line-clamp-2 mt-2 leading-relaxed opacity-70 group-hover:opacity-100 transition-opacity">
                      {tool.tagline}
                    </p>
                  </div>

                  {/* Hover Glow */}
                  <div className="absolute inset-0 rounded-[2rem] bg-[#00ff00]/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {filteredTools.length === 0 && (
            <div className="text-center py-20 opacity-20">
              <Globe className="w-16 h-16 mx-auto mb-4" />
              <p className="text-xl font-bold">No tools found matching your search.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="pt-12 border-t border-[#111] flex flex-col md:flex-row items-center justify-between gap-6 text-gray-600 text-[10px] font-bold uppercase tracking-[0.2em]">
          <div className="flex items-center gap-8">
            <a href="#" className="hover:text-[#00ff00] transition-colors">Security</a>
            <a href="#" className="hover:text-[#00ff00] transition-colors">Privacy</a>
            <a href="#" className="hover:text-[#00ff00] transition-colors">API Status</a>
          </div>
          <p>© 2026 SHOMEDESK ENTERPRISE. ALL RIGHTS RESERVED.</p>
        </footer>
      </div>

      {/* Link Preview Modal */}
      <AnimatePresence>
        {previewUrl && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-[#0a0a0a] border border-[#222] w-full max-w-6xl h-[90vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="p-4 border-b border-[#222] flex items-center justify-between bg-[#111]">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#00ff00]/20 flex items-center justify-center">
                    <Globe className="w-4 h-4 text-[#00ff00]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate max-w-md">{previewUrl}</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">In-App Preview</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a 
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 bg-[#00ff00] text-black text-xs font-bold rounded-xl hover:bg-[#00cc00] transition-all"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open in New Tab
                  </a>
                  <button
                    onClick={() => setPreviewUrl(null)}
                    className="p-2 hover:bg-[#222] rounded-xl text-gray-500 hover:text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-white relative group">
                <iframe 
                  src={previewUrl} 
                  className="w-full h-full border-none"
                  title="Link Preview"
                />
                {/* Overlay explaining potential issues */}
                <div className="absolute bottom-4 right-4 max-w-xs p-4 bg-black/90 border border-[#222] rounded-2xl text-[10px] text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  <p className="font-bold text-[#00ff00] mb-1 uppercase tracking-widest">💡 Why is it blank?</p>
                  <p>Some websites (like Google or Facebook) block being opened inside other apps for security. If this page is blank, please click <strong>"Open in New Tab"</strong> above.</p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
