import React, { useState, useEffect } from 'react';
import { auth, db, signIn, logOut, OperationType, handleFirestoreError } from '../firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, collection, query, where, getDocs, deleteDoc, updateDoc } from 'firebase/firestore';
import { MessageSquare, Database, LogOut, LogIn, Menu, X, BrainCircuit, ShieldCheck, Settings, Home, Phone, ArrowRight, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';
import { cn } from '../lib/utils';
import DailyBriefing from './DailyBriefing';
import { format } from 'date-fns';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: 'home' | 'chat' | 'knowledge' | 'admin' | 'settings';
  setActiveTab: (tab: 'home' | 'chat' | 'knowledge' | 'admin' | 'settings') => void;
}

export default function Layout({ children, activeTab, setActiveTab }: LayoutProps) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [isSubmittingPhone, setIsSubmittingPhone] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (isMobile) setIsSidebarOpen(false);
    else setIsSidebarOpen(true);
  }, [isMobile]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        // Check if user is allowed to login (exists in users collection by email)
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', u.email));
        try {
          // Try to get doc by UID first
          let userDocSnap = await getDoc(doc(db, 'users', u.uid));
          let userDoc = userDocSnap.exists() ? userDocSnap : null;

          if (!userDoc) {
            // Try to get doc by Email (for pre-added users)
            userDocSnap = await getDoc(doc(db, 'users', u.email!.toLowerCase()));
            userDoc = userDocSnap.exists() ? userDocSnap : null;
          }
          
          if (!userDoc && u.email !== 'shomedesk@gmail.com') {
            // User not pre-added and not the master admin
            await logOut();
            alert('Access Denied: Your email has not been authorized by an administrator.');
            setUser(null);
            setProfile(null);
            return;
          }

          let userProfile: UserProfile;

          if (!userDoc && u.email === 'shomedesk@gmail.com') {
            // Master admin first login
            userProfile = {
              uid: u.uid,
              email: u.email!,
              displayName: u.displayName || 'Admin',
              photoURL: u.photoURL || '',
              role: 'admin',
              createdAt: new Date().toISOString(),
              lastActive: new Date().toISOString(),
              loginHistory: [new Date().toISOString()]
            };
            await setDoc(doc(db, 'users', u.uid), userProfile);
          } else {
            // User exists, update their profile with UID and login history
            const existingData = userDoc!.data() as UserProfile;
            const history = existingData.loginHistory || [];
            const newHistory = [new Date().toISOString(), ...history].slice(0, 10);
            
            userProfile = {
              ...existingData,
              uid: u.uid,
              displayName: u.displayName || existingData.displayName || 'User',
              photoURL: u.photoURL || existingData.photoURL || '',
              lastActive: new Date().toISOString(),
              loginHistory: newHistory
            };

            if (userDoc!.id !== u.uid) {
              // Delete the placeholder (email-based) doc and create a new one with UID
              await deleteDoc(doc(db, 'users', userDoc!.id));
              await setDoc(doc(db, 'users', u.uid), userProfile);
            } else {
              await updateDoc(doc(db, 'users', u.uid), {
                uid: u.uid,
                displayName: userProfile.displayName,
                photoURL: userProfile.photoURL,
                lastActive: userProfile.lastActive,
                loginHistory: userProfile.loginHistory
              });
            }
          }
          
          setUser(u);
          setProfile(userProfile);
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, 'users');
        }
      } else {
        setUser(null);
        setProfile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Listen for profile updates (like role changes)
  useEffect(() => {
    if (!user) return;
    const path = `users/${user.uid}`;
    const unsubscribe = onSnapshot(doc(db, path), (docSnap) => {
      if (docSnap.exists()) {
        const profileData = docSnap.data() as UserProfile;
        setProfile(profileData);

        // Check for daily briefing - DISABLED as per user request
        /*
        if (profileData.automationSettings?.dailyBriefing !== false) {
          const today = format(new Date(), 'yyyy-MM-dd');
          const lastBriefing = localStorage.getItem(`shomedesk_briefing_${user.uid}`);
          if (lastBriefing !== today) {
            setShowBriefing(true);
            localStorage.setItem(`shomedesk_briefing_${user.uid}`, today);
          }
        }
        */
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
    return () => unsubscribe();
  }, [user]);

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !phoneInput.trim()) return;
    setIsSubmittingPhone(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        phoneNumber: phoneInput.trim()
      });
      setProfile(prev => prev ? { ...prev, phoneNumber: phoneInput.trim() } : null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsSubmittingPhone(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-[#141414] border border-[#262626] rounded-2xl p-8 text-center"
        >
          <div className="w-16 h-16 bg-[#262626] rounded-2xl flex items-center justify-center mx-auto mb-6">
            <BrainCircuit className="w-8 h-8 text-[#00ff00]" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">ShomeDesk AI</h1>
          <p className="text-gray-400 mb-8">Your personalized, context-aware AI assistant. Sign in to access your knowledge base.</p>
          <button
            onClick={signIn}
            className="w-full bg-[#00ff00] text-black font-semibold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-[#00cc00] transition-colors"
          >
            <LogIn className="w-5 h-5" />
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  // Mandatory Phone Number Check
  if (profile && !profile.phoneNumber) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-[#141414] border border-[#262626] rounded-3xl p-10 text-center space-y-8"
        >
          <div className="w-20 h-20 bg-[#00ff00]/10 rounded-3xl flex items-center justify-center mx-auto border border-[#00ff00]/20">
            <Phone className="w-10 h-10 text-[#00ff00]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-black text-white uppercase tracking-tighter">Verification Required</h2>
            <p className="text-gray-400">Please provide your mobile number to continue. This is required for account security.</p>
          </div>
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            <div className="relative">
              <input
                type="tel"
                required
                placeholder="+1 (555) 000-0000"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full bg-black border border-[#333] rounded-2xl px-6 py-4 text-white focus:outline-none focus:border-[#00ff00] transition-colors"
              />
            </div>
            <button
              disabled={isSubmittingPhone}
              className="w-full bg-[#00ff00] text-black font-black py-4 rounded-2xl flex items-center justify-center gap-3 hover:shadow-[0_0_20px_rgba(0,255,0,0.3)] transition-all disabled:opacity-50"
            >
              {isSubmittingPhone ? 'Saving...' : 'Complete Setup'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const isSuperAdmin = user?.email === 'shomedesk@gmail.com';
  const isPrivileged = profile?.role === 'admin' || profile?.role === 'manager' || isSuperAdmin;

  return (
    <div className="flex h-screen bg-[#0a0a0a] text-white overflow-hidden">
      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {isMobile && isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <AnimatePresence mode="wait">
        {isSidebarOpen && (
          <motion.aside
            initial={isMobile ? { x: -300 } : false}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            className={cn(
              "w-72 bg-[#111] border-r border-[#222] flex flex-col z-[70]",
              isMobile ? "fixed inset-y-0 left-0" : "relative"
            )}
          >
            <div className="p-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BrainCircuit className="w-6 h-6 text-[#00ff00]" />
                <span className="font-bold text-lg tracking-tight">ShomeDesk AI</span>
              </div>
              <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden">
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
              <button
                onClick={() => { setActiveTab('home'); if (isMobile) setIsSidebarOpen(false); }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  activeTab === 'home' ? "bg-[#222] text-[#00ff00]" : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white"
                )}
              >
                <Home className="w-5 h-5" />
                <span className="font-medium">Home Hub</span>
              </button>
              <button
                onClick={() => { setActiveTab('chat'); if (isMobile) setIsSidebarOpen(false); }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  activeTab === 'chat' ? "bg-[#222] text-[#00ff00]" : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white"
                )}
              >
                <MessageSquare className="w-5 h-5" />
                <span className="font-medium">AI Chat</span>
              </button>
              <button
                onClick={() => { setActiveTab('knowledge'); if (isMobile) setIsSidebarOpen(false); }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  activeTab === 'knowledge' ? "bg-[#222] text-[#00ff00]" : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white"
                )}
              >
                <Database className="w-5 h-5" />
                <span className="font-medium">Knowledge Base</span>
              </button>
              
              {isPrivileged && (
                <button
                  onClick={() => { setActiveTab('admin'); if (isMobile) setIsSidebarOpen(false); }}
                  className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                    activeTab === 'admin' ? "bg-[#222] text-[#00ff00]" : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white"
                  )}
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span className="font-medium">Master Panel</span>
                </button>
              )}

              <button
                onClick={() => { setActiveTab('settings'); if (isMobile) setIsSidebarOpen(false); }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  activeTab === 'settings' ? "bg-[#222] text-[#00ff00]" : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white"
                )}
              >
                <Settings className="w-5 h-5" />
                <span className="font-medium">AI Settings</span>
              </button>
            </nav>

            <div className="p-4 border-t border-[#222]">
              <div className="flex items-center gap-3 p-3 bg-[#1a1a1a] rounded-xl mb-4">
                <img src={user.photoURL || ''} alt="" className="w-8 h-8 rounded-full border border-[#333]" />
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-sm font-medium truncate">{user.displayName}</p>
                  <p className="text-[10px] text-gray-500 truncate uppercase tracking-widest font-bold">{profile?.role}</p>
                </div>
              </div>
              <button
                onClick={logOut}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-400 hover:bg-red-400/10 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                <span className="font-medium">Sign Out</span>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative min-w-0 pb-20 lg:pb-0">
        <header className="h-16 border-b border-[#222] flex items-center px-4 md:px-6 gap-4 bg-[#0a0a0a]/80 backdrop-blur-md z-40">
          {!isSidebarOpen && !isMobile && (
            <button onClick={() => setIsSidebarOpen(true)} className="p-2 hover:bg-[#1a1a1a] rounded-lg">
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="flex-1">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">
              {activeTab === 'home' ? 'Workspace Hub' :
               activeTab === 'chat' ? 'AI Assistant' : 
               activeTab === 'knowledge' ? 'Knowledge Repository' : 
               activeTab === 'admin' ? 'Master Control' : 'AI Configuration'}
            </h2>
          </div>
          {isMobile && (
            <div className="flex items-center gap-2">
              <img src={user.photoURL || ''} alt="" className="w-7 h-7 rounded-full border border-[#333]" />
            </div>
          )}
        </header>
        <div className="flex-1 overflow-hidden relative">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      {isMobile && (
        <nav className="fixed bottom-0 left-0 right-0 h-20 bg-[#111]/90 backdrop-blur-xl border-t border-[#222] flex items-center justify-around px-2 z-[60] pb-safe">
          <button
            onClick={() => setActiveTab('home')}
            className={cn(
              "flex flex-col items-center gap-1 p-2 transition-all",
              activeTab === 'home' ? "text-[#00ff00]" : "text-gray-500"
            )}
          >
            <Home className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Home</span>
          </button>
          <button
            onClick={() => setActiveTab('chat')}
            className={cn(
              "flex flex-col items-center gap-1 p-2 transition-all",
              activeTab === 'chat' ? "text-[#00ff00]" : "text-gray-500"
            )}
          >
            <MessageSquare className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Chat</span>
          </button>
          <button
            onClick={() => setActiveTab('knowledge')}
            className={cn(
              "flex flex-col items-center gap-1 p-2 transition-all",
              activeTab === 'knowledge' ? "text-[#00ff00]" : "text-gray-500"
            )}
          >
            <Database className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Vault</span>
          </button>
          {isPrivileged && (
            <button
              onClick={() => setActiveTab('admin')}
              className={cn(
                "flex flex-col items-center gap-1 p-2 transition-all",
                activeTab === 'admin' ? "text-[#00ff00]" : "text-gray-500"
              )}
            >
              <ShieldCheck className="w-6 h-6" />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Admin</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('settings')}
            className={cn(
              "flex flex-col items-center gap-1 p-2 transition-all",
              activeTab === 'settings' ? "text-[#00ff00]" : "text-gray-500"
            )}
          >
            <Settings className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Config</span>
          </button>
        </nav>
      )}

      {/* Daily Briefing Overlay */}
      <AnimatePresence>
        {showBriefing && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <DailyBriefing onClose={() => setShowBriefing(false)} />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
