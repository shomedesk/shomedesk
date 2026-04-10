import React, { useState, useEffect } from 'react';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { UserProfile } from '../types';
import { Save, Key, Shield, Brain, Cpu, Globe, Zap, Rocket, Loader2, Settings as SettingsIcon } from 'lucide-react';
import { motion } from 'motion/react';

const PROVIDERS = [
  { id: 'gemini', label: 'Answer (Gemini)', icon: Brain, color: 'text-blue-400' },
  { id: 'claude', label: 'Analyse (Claude)', icon: Cpu, color: 'text-orange-400' },
  { id: 'openai', label: 'Fast Reply (ChatGPT)', icon: Zap, color: 'text-green-400' },
  { id: 'meta', label: 'Smart (Meta/Llama)', icon: Globe, color: 'text-purple-400' },
];

export default function Settings() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [apiKeys, setApiKeys] = useState({
    gemini: '',
    claude: '',
    openai: '',
    meta: '',
  });
  const [localAi, setLocalAi] = useState({
    endpoint: '',
    modelName: '',
    isEnabled: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const path = `users/${user.uid}`;
    const unsubscribe = onSnapshot(doc(db, path), (snap) => {
      if (snap.exists()) {
        const p = snap.data() as UserProfile;
        setProfile(p);
        setApiKeys({
          gemini: p.apiKeys?.gemini || '',
          claude: p.apiKeys?.claude || '',
          openai: p.apiKeys?.openai || '',
          meta: p.apiKeys?.meta || '',
        });
        setLocalAi({
          endpoint: p.localAiSettings?.endpoint || '',
          modelName: p.localAiSettings?.modelName || 'llama3',
          isEnabled: p.localAiSettings?.isEnabled || false,
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });

    return () => unsubscribe();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    
    // Managers cannot update API keys according to user request
    if (profile.role === 'manager') {
      setMessage({ type: 'error', text: 'Managers are restricted from modifying API keys.' });
      return;
    }

    setIsSaving(true);
    setMessage(null);

    try {
      await updateDoc(doc(db, `users/${profile.uid}`), {
        apiKeys: apiKeys,
        localAiSettings: localAi
      });
      setMessage({ type: 'success', text: 'Settings updated successfully!' });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
      setMessage({ type: 'error', text: 'Failed to update settings.' });
    } finally {
      setIsSaving(false);
    }
  };

  if (!profile) return null;

  const isRestricted = profile.role === 'manager';

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8 overflow-y-auto h-full">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white flex items-center gap-3">
            <SettingsIcon className="w-8 h-8 text-[#00ff00]" />
            Settings
          </h2>
          <p className="text-gray-400 mt-1">Manage your AI configurations and profile</p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-[#1a1a1a] border border-[#333] rounded-xl">
          <Shield className="w-4 h-4 text-[#00ff00]" />
          <span className="text-xs font-bold text-[#00ff00] uppercase tracking-widest">{profile.role}</span>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Profile Card */}
          <div className="bg-[#111] border border-[#222] p-6 rounded-3xl space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-gray-400" />
              Profile Information
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 bg-[#1a1a1a] rounded-2xl border border-[#262626]">
                <img src={profile.photoURL} alt="" className="w-12 h-12 rounded-full" />
                <div>
                  <p className="text-sm font-bold text-white">{profile.displayName}</p>
                  <p className="text-xs text-gray-500">{profile.email}</p>
                  {profile.phoneNumber && (
                    <p className="text-[#00ff00] text-[10px] font-mono mt-1">{profile.phoneNumber}</p>
                  )}
                </div>
              </div>
              <div className="p-4 bg-[#1a1a1a] rounded-2xl border border-[#262626]">
                <p className="text-[10px] font-bold text-gray-600 uppercase tracking-widest mb-1">Account Role</p>
                <p className="text-sm text-gray-300 capitalize">{profile.role}</p>
              </div>
            </div>
          </div>

          {/* API Keys Card */}
          <div className="bg-[#111] border border-[#222] p-6 rounded-3xl space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Brain className="w-5 h-5 text-gray-400" />
              AI Provider Keys
            </h3>
            <p className="text-xs text-gray-500">
              {isRestricted 
                ? "Managers cannot modify API keys. Please contact the administrator." 
                : "Add your own API keys to use specific AI models. Gemini will fallback to system default if empty."}
            </p>
            
            <div className="space-y-4">
              {PROVIDERS.map(p => (
                <div key={`settings-provider-${p.id}`} className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
                    <p.icon className={cn("w-3 h-3", p.color)} />
                    {profile.role === 'admin' ? `${p.label} (${p.id === 'openai' ? 'ChatGPT' : p.id.charAt(0).toUpperCase() + p.id.slice(1)})` : p.label.split(' (')[0]}
                  </label>
                  <input
                    type="password"
                    disabled={isRestricted}
                    value={(apiKeys as any)[p.id]}
                    onChange={(e) => setApiKeys({ ...apiKeys, [p.id]: e.target.value })}
                    placeholder={`Enter ${p.id} API key...`}
                    className="w-full bg-[#1a1a1a] border border-[#262626] rounded-xl py-2.5 px-4 text-sm focus:outline-none focus:border-[#00ff00] transition-all disabled:opacity-50"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Local AI Card */}
          <div className="bg-[#111] border border-[#222] p-6 rounded-3xl space-y-4 md:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Rocket className="w-5 h-5 text-pink-400" />
                Local AI / Custom Endpoint
              </h3>
              <button
                type="button"
                onClick={() => setLocalAi({ ...localAi, isEnabled: !localAi.isEnabled })}
                className={`px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all ${localAi.isEnabled ? 'bg-pink-500/20 text-pink-400 border border-pink-500/30' : 'bg-gray-800 text-gray-500 border border-gray-700'}`}
              >
                {localAi.isEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Connect to your local Ollama or any OpenAI-compatible custom endpoint. 
              Use tools like <span className="text-blue-400">ngrok</span> to create a public tunnel to your local machine.
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Endpoint URL (e.g. ngrok URL)</label>
                <input
                  type="text"
                  value={localAi.endpoint}
                  onChange={(e) => setLocalAi({ ...localAi, endpoint: e.target.value })}
                  placeholder="https://your-tunnel.ngrok-free.app"
                  className="w-full bg-[#1a1a1a] border border-[#262626] rounded-xl py-2.5 px-4 text-sm focus:outline-none focus:border-pink-500 transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Model Name</label>
                <input
                  type="text"
                  value={localAi.modelName}
                  onChange={(e) => setLocalAi({ ...localAi, modelName: e.target.value })}
                  placeholder="llama3, mistral, etc."
                  className="w-full bg-[#1a1a1a] border border-[#262626] rounded-xl py-2.5 px-4 text-sm focus:outline-none focus:border-pink-500 transition-all"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4">
          {message && (
            <motion.p
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={`text-sm font-medium ${message.type === 'success' ? 'text-[#00ff00]' : 'text-red-400'}`}
            >
              {message.text}
            </motion.p>
          )}
          <button
            type="submit"
            disabled={isSaving || isRestricted}
            className="flex items-center gap-2 px-8 py-3 bg-[#00ff00] text-black font-bold rounded-2xl hover:bg-[#00cc00] transition-all disabled:opacity-50 ml-auto"
          >
            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Save Changes
          </button>
        </div>
      </form>

      {/* Info Box */}
      <div className="bg-[#00ff00]/5 border border-[#00ff00]/10 p-6 rounded-3xl">
        <h4 className="text-sm font-bold text-[#00ff00] uppercase tracking-widest mb-2">Security Notice</h4>
        <p className="text-xs text-gray-400 leading-relaxed">
          Your API keys are stored securely in your private profile. They are used only to authenticate your requests to the respective AI providers. 
          If you leave a key blank, the system will attempt to use the default configuration if available.
        </p>
      </div>
    </div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
