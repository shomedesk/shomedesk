import React, { useState, useEffect, useRef } from 'react';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import { collection, addDoc, query, orderBy, onSnapshot, limit, getDocs, doc, updateDoc } from 'firebase/firestore';
import { ChatMessage, UserProfile } from '../types';
import { askAI, AIProvider } from '../lib/aiService';
import { Send, Bot, User, Loader2, Sparkles, Users, Globe, Zap, Brain, Cpu, MessageSquareText, Rocket, CheckCircle2, X, Mic, Volume2, Mail, Search, Image as ImageIcon } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import TaskBoard from './TaskBoard';
import VoiceMode, { speak } from './VoiceMode';
import EmailDraftModal from './EmailDraftModal';
import ResearchAgent from './ResearchAgent';
import ImageGenerator from './ImageGenerator';

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}

const PROVIDERS: { id: AIProvider; label: string; icon: any; color: string }[] = [
  { id: 'gemini', label: 'Answer', icon: Brain, color: 'text-blue-400' },
  { id: 'claude', label: 'Analyse', icon: Cpu, color: 'text-orange-400' },
  { id: 'openai', label: 'Fast Reply', icon: Zap, color: 'text-green-400' },
  { id: 'meta', label: 'Smart', icon: Globe, color: 'text-purple-400' },
  { id: 'local', label: 'Local AI', icon: Rocket, color: 'text-pink-400' },
];

const MAX_STORAGE_SIZE = 10 * 1024 * 1024; // 10MB

export default function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [contextUserIds, setContextUserIds] = useState<string[]>([]);
  const [isAllContext, setIsAllContext] = useState(false);
  const [useInternet, setUseInternet] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<AIProvider | 'all'>('gemini');
  const [activeResponseTab, setActiveResponseTab] = useState<Record<string, string>>({});
  const [showTasks, setShowTasks] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [emailDraft, setEmailDraft] = useState<{ isOpen: boolean; content: string }>({ isOpen: false, content: '' });
  const [showResearch, setShowResearch] = useState(false);
  const [showImageGen, setShowImageGen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load messages from localStorage
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const stored = localStorage.getItem(`shomedesk_chats_${user.uid}`);
    if (stored) {
      try {
        setMessages(JSON.parse(stored));
      } catch (e) {
        console.error("Failed to parse stored chats", e);
      }
    }

    const path = `users/${user.uid}`;
    onSnapshot(doc(db, path), (snap) => {
      if (snap.exists()) {
        const p = snap.data() as UserProfile;
        setProfile(p);
        if (p.role === 'admin' || p.role === 'manager') {
          getDocs(collection(db, 'users')).then(s => {
            setAllUsers(s.docs.map(d => d.data() as UserProfile));
          });
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  }, []);

  // Auto-admin for the owner
  useEffect(() => {
    const user = auth.currentUser;
    if (user?.email === 'shomedesk@gmail.com' && profile && profile.role !== 'admin') {
      const path = `users/${user.uid}`;
      updateDoc(doc(db, path), { role: 'admin' }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, path);
      });
    }
  }, [profile]);

  // Save messages to localStorage with 10MB limit
  const saveMessages = (newMessages: ChatMessage[]) => {
    const user = auth.currentUser;
    if (!user) return;

    let messagesToSave = [...newMessages];
    let serialized = JSON.stringify(messagesToSave);
    
    // If exceeds 10MB, remove oldest chats until it fits
    while (serialized.length > MAX_STORAGE_SIZE && messagesToSave.length > 0) {
      messagesToSave.shift(); // Remove oldest
      serialized = JSON.stringify(messagesToSave);
    }

    localStorage.setItem(`shomedesk_chats_${user.uid}`, serialized);
    setMessages(messagesToSave);
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const isAdmin = profile?.role === 'admin';

  const handleSend = async (e?: React.FormEvent, customPrompt?: string, forceProvider?: AIProvider) => {
    if (e) e.preventDefault();
    const promptToUse = customPrompt || input;
    if (!promptToUse.trim() || isLoading) return;

    setIsLoading(true);
    const user = auth.currentUser;
    if (!user) {
      setIsLoading(false);
      return;
    }

    setInput('');

    const contextToUse = isAllContext ? 'all' : (contextUserIds.length > 0 ? contextUserIds : undefined);
    const providerToUse = forceProvider || selectedProvider;

    try {
      const userMsg: ChatMessage = {
        id: Date.now().toString(),
        userId: user.uid,
        role: 'user',
        content: promptToUse,
        provider: providerToUse === 'all' ? 'Deep Analyse' : providerToUse,
        createdAt: new Date().toISOString()
      };

      const updatedMessages = [...messages, userMsg];
      saveMessages(updatedMessages);

      const history = updatedMessages.map(m => ({ role: m.role, content: m.content }));

      if (providerToUse === 'all') {
        const modelMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          userId: user.uid,
          role: 'model',
          content: "Deep Analysis in progress...",
          responses: [],
          provider: 'all',
          createdAt: new Date().toISOString()
        };

        let currentMessages = [...updatedMessages, modelMsg];
        setMessages(currentMessages);

        const responses: { provider: string; content: string }[] = [];
        
        // Run all providers and update as they finish
        const promises = PROVIDERS.map(async (p) => {
          try {
            const res = await askAI(p.id, promptToUse, history, contextToUse, useInternet);
            responses.push({ provider: p.id, content: res });
            
            // Update local state with the new response
            currentMessages = currentMessages.map(m => 
              m.id === modelMsg.id 
                ? { 
                    ...m, 
                    responses: [...responses],
                    content: responses.length === PROVIDERS.length 
                      ? "Deep Analysis complete. View individual AI responses below." 
                      : `Deep Analysis in progress (${responses.length}/${PROVIDERS.length})...`
                  } 
                : m
            );
            saveMessages(currentMessages);

            // Set active tab if it's the first one
            if (responses.length === 1) {
              setActiveResponseTab(prev => ({ ...prev, [modelMsg.id]: p.id }));
            }
          } catch (err: any) {
            responses.push({ provider: p.id, content: `Error: ${err.message}` });
            currentMessages = currentMessages.map(m => 
              m.id === modelMsg.id 
                ? { 
                    ...m, 
                    responses: [...responses],
                    content: responses.length === PROVIDERS.length 
                      ? "Deep Analysis complete. View individual AI responses below." 
                      : `Deep Analysis in progress (${responses.length}/${PROVIDERS.length})...`
                  } 
                : m
            );
            saveMessages(currentMessages);
          }
        });

        await Promise.all(promises);
      } else {
        const aiResponse = await askAI(providerToUse as AIProvider, promptToUse, history, contextToUse, useInternet);

        const modelMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          userId: user.uid,
          role: 'model',
          content: aiResponse,
          provider: providerToUse,
          createdAt: new Date().toISOString()
        };

        saveMessages([...updatedMessages, modelMsg]);

        // Voice Mode: Speak the response
        if (profile?.automationSettings?.voiceMode) {
          setIsSpeaking(true);
          speak(aiResponse, () => setIsSpeaking(false));
        }
      }
    } catch (error: any) {
      console.error('Chat error:', error);
      const errorMsg: ChatMessage = {
        id: (Date.now() + 2).toString(),
        userId: user.uid,
        role: 'model',
        content: `**Error:** ${error.message}. Please check your API keys in settings.`,
        createdAt: new Date().toISOString()
      };
      saveMessages([...messages, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCombineAnalyse = async (msg: ChatMessage) => {
    if (!msg.responses || isLoading) return;
    
    // Filter out error responses or missing key messages
    const validResponses = msg.responses.filter(r => {
      const content = r.content.toLowerCase();
      return !content.includes('error:') && 
             !content.includes('api key missing') &&
             !content.includes('please check your api keys') &&
             !content.includes('please add it to use this model') &&
             !content.includes('unsupported ai provider');
    });

    if (validResponses.length === 0) {
      alert("No valid AI responses found to combine. Please configure your API keys in Settings.");
      return;
    }
    
    const combinedContent = validResponses.map(r => `### ${r.provider.toUpperCase()} Response:\n${r.content}`).join("\n\n");
    const prompt = `Based on the following AI responses, provide a comprehensive combined analysis and final recommendation:\n\n${combinedContent}`;
    
    // Use the currently selected provider (if not 'all') or default to gemini
    const provider = selectedProvider === 'all' ? 'gemini' : selectedProvider;
    await handleSend(undefined, prompt, provider as AIProvider);
  };

  const exportReport = () => {
    const report = messages.map(m => {
      const header = `[${m.createdAt}] ${m.role.toUpperCase()} (${m.provider || 'AI'}):`;
      let body = m.content;
      if (m.responses) {
        body += "\n\n--- Individual AI Responses ---\n" + m.responses.map(r => `\n[${r.provider.toUpperCase()}]\n${r.content}`).join("\n");
      }
      return `${header}\n${body}\n\n`;
    }).join("---\n\n");

    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ShomeDesk_Report_${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const filteredUsers = allUsers.filter(u => {
    if (profile?.role === 'manager' && u.role === 'admin') return false;
    return u.displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
           u.email.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const toggleUserContext = (uid: string) => {
    setIsAllContext(false);
    setContextUserIds(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';

  return (
    <div className="flex flex-col h-full max-w-5xl mx-auto w-full">
      {/* Context Selector for Admins/Managers */}
      {isAdminOrManager && (
        <div className="px-6 py-3 border-b border-[#222] flex items-center gap-3 overflow-x-auto no-scrollbar bg-[#0a0a0a]">
          <button
            onClick={() => setUseInternet(!useInternet)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap border",
              useInternet ? "bg-[#00ff00]/20 border-[#00ff00] text-[#00ff00]" : "bg-[#1a1a1a] border-transparent text-gray-400 hover:text-white"
            )}
          >
            <Globe className="w-3.5 h-3.5" />
            Internet Data
          </button>

          <div className="w-px h-4 bg-[#333] mx-1" />

          <button
            onClick={() => { setContextUserIds([]); setIsAllContext(false); }}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
              (!isAllContext && contextUserIds.length === 0) ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
            )}
          >
            <Brain className="w-3.5 h-3.5" />
            My Context
          </button>

          <button
            onClick={() => { setIsAllContext(true); setContextUserIds([]); }}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
              isAllContext ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
            )}
          >
            <Users className="w-3.5 h-3.5" />
            All Database
          </button>

          <div className="relative">
            <button
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
                contextUserIds.length > 0 ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
              )}
            >
              <Brain className="w-3.5 h-3.5" />
              {contextUserIds.length > 0 
                ? `${contextUserIds.length} User${contextUserIds.length > 1 ? 's' : ''} Selected`
                : "Others"}
            </button>

            {showUserDropdown && (
              <div className="absolute top-full mt-2 left-0 w-64 bg-[#111] border border-[#222] rounded-xl shadow-2xl z-50 p-2">
                <input
                  type="text"
                  placeholder="Search user..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-[#1a1a1a] border border-[#333] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#00ff00] mb-2"
                  autoFocus
                />
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filteredUsers.map(u => (
                    <button
                      key={u.uid || u.email}
                      onClick={() => toggleUserContext(u.uid || u.email)}
                      className={cn(
                        "w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors",
                        contextUserIds.includes(u.uid || u.email) ? "bg-[#00ff00]/10 text-[#00ff00]" : "hover:bg-[#1a1a1a] text-gray-400 hover:text-white"
                      )}
                    >
                      <img src={u.photoURL} alt="" className="w-4 h-4 rounded-full" />
                      <div className="truncate flex-1">
                        <p className="font-bold">{u.displayName}</p>
                        <p className="text-[10px] opacity-50">{u.email}</p>
                      </div>
                      {contextUserIds.includes(u.uid) && <div className="w-1.5 h-1.5 bg-[#00ff00] rounded-full" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={exportReport}
            className="ml-auto flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1a1a1a] text-gray-400 hover:text-white border border-[#333]"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Export Report
          </button>
        </div>
      )}

      {/* Provider Selector */}
      <div className="px-6 py-3 border-b border-[#222] flex items-center justify-between gap-4 bg-[#0a0a0a]">
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">AI Mode:</span>
          <div className="flex items-center gap-2">
            {PROVIDERS.map(p => (
              <button
                key={`provider-selector-${p.id}`}
                onClick={() => setSelectedProvider(p.id)}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border",
                  selectedProvider === p.id 
                    ? "bg-[#1a1a1a] border-[#00ff00] text-[#00ff00]" 
                    : "bg-transparent border-transparent text-gray-500 hover:text-gray-300"
                )}
              >
                <p.icon className={cn("w-3.5 h-3.5", selectedProvider === p.id ? p.color : "text-gray-600")} />
                {isAdmin ? `${p.label} (${p.id === 'openai' ? 'ChatGPT' : p.id.charAt(0).toUpperCase() + p.id.slice(1)})` : p.label}
              </button>
            ))}
            <button
              onClick={() => setSelectedProvider('all')}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border",
                selectedProvider === 'all' 
                  ? "bg-[#00ff00] text-black border-[#00ff00]" 
                  : "bg-transparent border-[#333] text-[#00ff00] hover:bg-[#00ff00]/5"
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Deep Analyse (All AI)
            </button>
          </div>
        </div>

        <button 
          onClick={() => setShowTasks(!showTasks)}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border shrink-0",
            showTasks 
              ? "bg-[#00ff00]/10 border-[#00ff00]/30 text-[#00ff00]" 
              : "bg-[#111] border-[#222] text-gray-400 hover:text-white"
          )}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span className="hidden md:inline">Tasks</span>
        </button>

        <button 
          onClick={() => setShowResearch(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border bg-[#111] border-[#222] text-gray-400 hover:text-white shrink-0"
        >
          <Search className="w-4 h-4" />
          <span className="hidden md:inline">Research Agent</span>
        </button>

        <button 
          onClick={() => setShowImageGen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border bg-[#111] border-[#222] text-gray-400 hover:text-white shrink-0"
        >
          <ImageIcon className="w-4 h-4" />
          <span className="hidden md:inline">Image Gen</span>
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 scroll-smooth">
            {messages.length === 0 && !isLoading && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
                <Sparkles className="w-12 h-12 text-[#00ff00]" />
                <div>
                  <h3 className="text-xl font-semibold text-white">Welcome to ShomeDesk AI</h3>
                  <p className="text-gray-400 max-w-xs mx-auto">
                    {isAllContext ? "Analyzing all users' data." : contextUserIds.length > 0 ? `Analyzing ${contextUserIds.length} users' data.` : "Ask me anything. I'll use your Knowledge Base to give you personalized answers."}
                  </p>
                </div>
              </div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    msg.role === 'user' ? 'bg-[#222] border border-[#333]' : 'bg-[#00ff00]/10 border border-[#00ff00]/20'
                  }`}>
                    {msg.role === 'user' ? <User className="w-5 h-5 text-gray-400" /> : <Bot className="w-5 h-5 text-[#00ff00]" />}
                  </div>
                  <div className={`max-w-[80%] p-4 rounded-2xl ${
                    msg.role === 'user' ? 'bg-[#1a1a1a] text-white rounded-tr-none' : 'bg-[#111] border border-[#222] text-gray-200 rounded-tl-none'
                  }`}>
                    {msg.role === 'model' && (
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">
                            {msg.provider === 'all' ? 'Deep Analysis' : PROVIDERS.find(p => p.id === msg.provider)?.label || msg.provider}
                          </span>
                        </div>
                        {msg.responses && msg.responses.length === PROVIDERS.length && (
                          <button
                            onClick={() => handleCombineAnalyse(msg)}
                            className="text-[10px] font-bold text-[#00ff00] uppercase tracking-widest hover:underline"
                          >
                            Combine Analyse
                          </button>
                        )}
                      </div>
                    )}
                    
                    <div className="prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>

                    {msg.role === 'model' && (
                      <div className="flex items-center gap-2 mt-4 pt-4 border-t border-[#222]">
                        <button
                          onClick={() => setEmailDraft({ isOpen: true, content: msg.content })}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#00ff00]/10 border border-[#00ff00]/20 text-[#00ff00] text-[10px] font-bold uppercase tracking-widest hover:bg-[#00ff00]/20 transition-all"
                        >
                          <Mail className="w-3 h-3" />
                          Draft Email
                        </button>
                      </div>
                    )}

                    {msg.responses && (
                      <div className="mt-4 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          {msg.responses.map(r => (
                            <button
                              key={`msg-response-${msg.id}-${r.provider}`}
                              onClick={() => setActiveResponseTab(prev => ({ ...prev, [msg.id]: r.provider }))}
                              className={cn(
                                "px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all",
                                activeResponseTab[msg.id] === r.provider
                                  ? "bg-[#00ff00] text-black border-[#00ff00]"
                                  : "bg-[#1a1a1a] text-gray-400 border-[#222] hover:border-[#333]"
                              )}
                            >
                              {PROVIDERS.find(p => p.id === r.provider)?.label || r.provider}
                            </button>
                          ))}
                        </div>
                        
                        <AnimatePresence mode="wait">
                          {activeResponseTab[msg.id] && (
                            <motion.div
                              key={activeResponseTab[msg.id]}
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -10 }}
                              className="bg-[#0a0a0a] border border-[#222] p-4 rounded-xl"
                            >
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-[10px] font-bold text-[#00ff00] uppercase tracking-widest">
                                  {PROVIDERS.find(p => p.id === activeResponseTab[msg.id])?.label} Output
                                </span>
                              </div>
                              <div className="prose prose-invert prose-xs max-w-none text-gray-400">
                                <ReactMarkdown>{msg.responses.find(r => r.provider === activeResponseTab[msg.id])?.content || ''}</ReactMarkdown>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {isLoading && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#00ff00]/10 border border-[#00ff00]/20 flex items-center justify-center shrink-0">
                  <Loader2 className="w-5 h-5 text-[#00ff00] animate-spin" />
                </div>
                <div className="bg-[#111] border border-[#222] p-4 rounded-2xl rounded-tl-none">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-[#00ff00] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-1.5 h-1.5 bg-[#00ff00] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-1.5 h-1.5 bg-[#00ff00] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          <div className="p-6 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a] to-transparent">
            <div className="max-w-4xl mx-auto flex items-center gap-3">
              <VoiceMode 
                onTranscript={(text) => { setInput(text); handleSend(undefined, text); }}
                isListening={isListening}
                setIsListening={setIsListening}
                isSpeaking={isSpeaking}
                setIsSpeaking={setIsSpeaking}
              />
              <form onSubmit={(e) => handleSend(e)} className="relative group flex-1">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={isAllContext ? "Ask about all users' data..." : contextUserIds.length > 0 ? `Ask about ${contextUserIds.length} users' data...` : "Type your message..."}
                  className="w-full bg-[#141414] border border-[#262626] rounded-2xl py-4 pl-6 pr-16 focus:outline-none focus:border-[#00ff00] transition-all placeholder-gray-600"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-[#00ff00] text-black rounded-xl hover:bg-[#00cc00] disabled:opacity-50 disabled:hover:bg-[#00ff00] transition-all"
                >
                  <Send className="w-5 h-5" />
                </button>
              </form>
            </div>
            <p className="text-center text-[10px] text-gray-600 mt-3 uppercase tracking-widest">
              {isAllContext ? "Analyzing All Databases" : contextUserIds.length > 0 ? `Analyzing ${contextUserIds.length} Knowledge Bases` : "ShomeDesk AI analyzes your internal database for every response"}
            </p>
          </div>
        </div>
      </div>

      {/* Task Board Sidebar (Desktop) */}
      <AnimatePresence>
        {showTasks && (
          <motion.div
            initial={{ opacity: 0, x: 300 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 300 }}
            className="w-80 flex-none hidden lg:block border-l border-[#222] bg-[#0a0a0a]"
          >
            <TaskBoard />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Task Board Overlay */}
      <AnimatePresence>
        {showTasks && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-black/80 backdrop-blur-sm"
            onClick={() => setShowTasks(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              className="absolute right-0 top-0 bottom-0 w-full max-w-xs bg-[#0a0a0a]"
              onClick={e => e.stopPropagation()}
            >
              <div className="h-full flex flex-col">
                <div className="p-4 border-b border-[#222] flex justify-end">
                  <button onClick={() => setShowTasks(false)} className="p-2 text-gray-500 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-hidden">
                  <TaskBoard />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Email Draft Modal */}
      <EmailDraftModal 
        isOpen={emailDraft.isOpen} 
        onClose={() => setEmailDraft({ ...emailDraft, isOpen: false })} 
        content={emailDraft.content} 
        profile={profile}
      />

      {/* Research Agent Modal */}
      <ResearchAgent 
        isOpen={showResearch} 
        onClose={() => setShowResearch(false)} 
      />

      {/* Image Generator Modal */}
      <ImageGenerator 
        isOpen={showImageGen} 
        onClose={() => setShowImageGen(false)} 
      />
    </div>
  );
}
