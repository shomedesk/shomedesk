import React, { useEffect, useState } from 'react';
import { 
  Sparkles, 
  Calendar, 
  CheckCircle2, 
  FileText, 
  Table, 
  Clock,
  ChevronRight,
  Loader2,
  X,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  limit, 
  orderBy,
  doc,
  getDoc
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { askAI } from '../lib/aiService';
import { UserProfile, GoogleDoc, Sheet, Task } from '../types';
import { format } from 'date-fns';

export default function DailyBriefing({ onClose }: { onClose: () => void }) {
  const [briefing, setBriefing] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [dataPoints, setDataPoints] = useState<{
    docs: number;
    sheets: number;
    tasks: number;
  }>({ docs: 0, sheets: 0, tasks: 0 });

  useEffect(() => {
    generateBriefing();
  }, []);

  const generateBriefing = async () => {
    setIsLoading(true);
    const user = auth.currentUser;
    if (!user) return;

    try {
      // 1. Gather context
      const docsSnap = await getDocs(query(collection(db, `users/${user.uid}/docs`), limit(5), orderBy('createdAt', 'desc')));
      const sheetsSnap = await getDocs(query(collection(db, `users/${user.uid}/sheets`), limit(5), orderBy('createdAt', 'desc')));
      const tasksSnap = await getDocs(query(collection(db, `users/${user.uid}/tasks`), where('completed', '==', false), limit(10)));

      const docs = docsSnap.docs.map(d => d.data() as GoogleDoc);
      const sheets = sheetsSnap.docs.map(d => d.data() as Sheet);
      const tasks = tasksSnap.docs.map(d => d.data() as Task);

      setDataPoints({
        docs: docs.length,
        sheets: sheets.length,
        tasks: tasks.length
      });

      // 2. Build prompt
      const prompt = `
        You are a high-performance executive assistant. Generate a concise "Daily Briefing" for the user based on their recent data.
        
        Recent Google Docs: ${docs.map(d => d.title).join(', ') || 'None'}
        Recent Sheets: ${sheets.map(s => s.title).join(', ') || 'None'}
        Pending Tasks: ${tasks.map(t => t.title).join(', ') || 'None'}
        
        Current Date: ${format(new Date(), 'PPPP')}
        
        Instructions:
        1. Start with a professional greeting.
        2. Summarize what they were working on recently.
        3. Highlight the most important tasks for today.
        4. Keep it under 150 words.
        5. Use a professional yet encouraging tone.
        6. Use Markdown formatting.
      `;

      // 3. Call AI
      const response = await askAI('gemini', prompt);

      setBriefing(response);
    } catch (error) {
      console.error("Failed to generate briefing", error);
      setBriefing("I couldn't generate your briefing right now. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-[#111] border border-[#222] rounded-[2.5rem] overflow-hidden shadow-2xl max-w-2xl w-full mx-4"
    >
      <div className="p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#00ff00]/10 rounded-xl flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-[#00ff00]" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Daily Briefing</h2>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em]">{format(new Date(), 'PPPP')}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-white/5 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-10 h-10 text-[#00ff00] animate-spin" />
            <p className="text-sm text-gray-500 font-bold uppercase tracking-widest animate-pulse">Analyzing your workspace...</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="prose prose-invert prose-sm max-w-none bg-[#0a0a0a] border border-[#222] p-6 rounded-3xl leading-relaxed">
              {briefing}
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-[#1a1a1a] rounded-2xl border border-[#222] text-center">
                <FileText className="w-5 h-5 text-blue-400 mx-auto mb-2" />
                <p className="text-lg font-bold">{dataPoints.docs}</p>
                <p className="text-[8px] text-gray-500 uppercase font-black">Docs</p>
              </div>
              <div className="p-4 bg-[#1a1a1a] rounded-2xl border border-[#222] text-center">
                <Table className="w-5 h-5 text-green-400 mx-auto mb-2" />
                <p className="text-lg font-bold">{dataPoints.sheets}</p>
                <p className="text-[8px] text-gray-500 uppercase font-black">Sheets</p>
              </div>
              <div className="p-4 bg-[#1a1a1a] rounded-2xl border border-[#222] text-center">
                <CheckCircle2 className="w-5 h-5 text-[#00ff00] mx-auto mb-2" />
                <p className="text-lg font-bold">{dataPoints.tasks}</p>
                <p className="text-[8px] text-gray-500 uppercase font-black">Tasks</p>
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={generateBriefing}
                className="flex-1 py-4 bg-[#1a1a1a] border border-[#222] text-white font-bold rounded-2xl hover:bg-[#222] transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
              <button 
                onClick={onClose}
                className="flex-[2] py-4 bg-[#00ff00] text-black font-bold rounded-2xl hover:bg-[#00cc00] transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(0,255,0,0.2)]"
              >
                Got it, let's work
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
