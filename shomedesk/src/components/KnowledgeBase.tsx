import React, { useState, useEffect } from 'react';
import { auth, db, OperationType, handleFirestoreError, googleProvider } from '../firebase';
import { collection, addDoc, query, orderBy, onSnapshot, deleteDoc, doc, updateDoc, setDoc, getDoc } from 'firebase/firestore';
import { Gem, Sheet, GoogleDoc, UserProfile } from '../types';
import { Plus, Search, Trash2, Edit3, Save, X, BookOpen, Tag, Clock, Database, FileSpreadsheet, RefreshCw, Link2, ExternalLink, FileText, Wand2, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow } from 'date-fns';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { askAI } from '../lib/aiService';

export default function KnowledgeBase() {
  const [activeTab, setActiveTab] = useState<'gems' | 'sheets' | 'docs'>('gems');
  const [gems, setGems] = useState<Gem[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [docs, setDocs] = useState<GoogleDoc[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [isCategorizing, setIsCategorizing] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('General');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [documentId, setDocumentId] = useState('');

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    // Gems listener
    const gemsPath = `users/${user.uid}/gems`;
    const gemsQ = query(collection(db, gemsPath), orderBy('updatedAt', 'desc'));
    const unsubscribeGems = onSnapshot(gemsQ, (snapshot) => {
      setGems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Gem)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, gemsPath));

    // Sheets listener
    const sheetsPath = `users/${user.uid}/sheets`;
    const sheetsQ = query(collection(db, sheetsPath), orderBy('updatedAt', 'desc'));
    const unsubscribeSheets = onSnapshot(sheetsQ, (snapshot) => {
      setSheets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sheet)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, sheetsPath));

    // Docs listener
    const docsPath = `users/${user.uid}/docs`;
    const docsQ = query(collection(db, docsPath), orderBy('updatedAt', 'desc'));
    const unsubscribeDocs = onSnapshot(docsQ, (snapshot) => {
      setDocs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GoogleDoc)));
    }, (error) => handleFirestoreError(error, OperationType.LIST, docsPath));

    return () => {
      unsubscribeGems();
      unsubscribeSheets();
      unsubscribeDocs();
    };
  }, []);

  const handleConnectGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential && credential.accessToken) {
        const user = auth.currentUser;
        if (user) {
          await updateDoc(doc(db, 'users', user.uid), {
            googleAccessToken: credential.accessToken,
            updatedAt: new Date().toISOString()
          });
          alert('Successfully connected to Google Services!');
        }
      }
    } catch (error) {
      console.error('Error connecting to Google Services:', error);
    }
  };

  const fetchSheetData = async (id: string, token: string) => {
    try {
      // First get all sheet names
      const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties.title`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (!metaRes.ok) {
        throw new Error(`Failed to fetch sheet metadata: ${metaRes.status}`);
      }
      
      const metaData = await metaRes.json();
      const sheetNames = metaData.sheets.map((s: any) => s.properties.title);
      
      let allContent = "";
      for (const name of sheetNames) {
        const valuesRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/'${name}'!A1:Z200`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (valuesRes.ok) {
          const data = await valuesRes.json();
          if (data.values) {
            allContent += `\n\n### Tab: ${name}\n` + data.values.map((row: any) => row.join(' | ')).join('\n');
          }
        }
      }

      return allContent.trim() || "No data found in sheet.";
    } catch (error) {
      console.error('Error fetching sheet:', error);
      return null;
    }
  };

  const syncSheet = async (sheet: Sheet) => {
    const user = auth.currentUser;
    if (!user) return;
    setIsSyncing(sheet.id);

    try {
      // Get fresh profile for token
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      const profile = userSnap.data() as UserProfile;
      if (profile?.googleAccessToken) {
        const content = await fetchSheetData(sheet.spreadsheetId, profile.googleAccessToken);
        if (content) {
          await updateDoc(doc(db, `users/${user.uid}/sheets`, sheet.id), {
            content,
            updatedAt: new Date().toISOString()
          });
        }
      } else {
        alert('Please connect your Google account first.');
      }
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      setIsSyncing(null);
    }
  };

  const fetchDocData = async (id: string, token: string) => {
    try {
      const response = await fetch(`https://docs.googleapis.com/v1/documents/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch doc data: ${response.status}`);
      }
      const data = await response.json();
      let text = '';
      data.body.content.forEach((item: any) => {
        if (item.paragraph) {
          item.paragraph.elements.forEach((element: any) => {
            if (element.textRun) {
              text += element.textRun.content;
            }
          });
        }
      });
      return text;
    } catch (error) {
      console.error('Error fetching doc:', error);
      return null;
    }
  };

  const syncDoc = async (googleDoc: GoogleDoc) => {
    const user = auth.currentUser;
    if (!user) return;
    setIsSyncing(googleDoc.id);

    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      const profile = userSnap.data() as UserProfile;
      if (profile?.googleAccessToken) {
        const content = await fetchDocData(googleDoc.documentId, profile.googleAccessToken);
        if (content) {
          await updateDoc(doc(db, `users/${user.uid}/docs`, googleDoc.id), {
            content,
            updatedAt: new Date().toISOString()
          });
        }
      } else {
        alert('Please connect your Google account first.');
      }
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      setIsSyncing(null);
    }
  };

  const handleSaveSheet = async () => {
    if (!title.trim() || !spreadsheetId.trim() || isSaving) return;
    const user = auth.currentUser;
    if (!user) return;

    setIsSaving(true);
    const path = `users/${user.uid}/sheets`;
    const data = {
      userId: user.uid,
      title,
      category: category || 'Sheet',
      spreadsheetId: spreadsheetId.includes('/d/') ? spreadsheetId.split('/d/')[1].split('/')[0] : spreadsheetId.trim(),
      content: '',
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    try {
      const docRef = await addDoc(collection(db, path), data);
      // Sync immediately
      await syncSheet({ id: docRef.id, ...data } as Sheet);
      resetForm();
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSheet = async (id: string) => {
    const user = auth.currentUser;
    if (!user) return;
    const path = `users/${user.uid}/sheets`;
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveDoc = async () => {
    if (!title.trim() || !documentId.trim() || isSaving) return;
    const user = auth.currentUser;
    if (!user) return;

    setIsSaving(true);
    const path = `users/${user.uid}/docs`;
    const data = {
      userId: user.uid,
      title,
      category: category || 'Doc',
      documentId: documentId.includes('/d/') ? documentId.split('/d/')[1].split('/')[0] : documentId.trim(),
      content: '',
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    try {
      const docRef = await addDoc(collection(db, path), data);
      await syncDoc({ id: docRef.id, ...data } as GoogleDoc);
      resetForm();
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const user = auth.currentUser;
    if (!user) return;
    const path = `users/${user.uid}/docs`;
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) return;
    const user = auth.currentUser;
    if (!user) return;

    const path = `users/${user.uid}/gems`;
    const data = {
      userId: user.uid,
      title,
      content,
      category,
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, path, editingId), data);
      } else {
        await addDoc(collection(db, path), {
          ...data,
          createdAt: new Date().toISOString()
        });
      }
      resetForm();
    } catch (error) {
      handleFirestoreError(error, editingId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleDelete = async (id: string) => {
    const user = auth.currentUser;
    if (!user) return;
    const path = `users/${user.uid}/gems`;
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleAutoCategorize = async () => {
    if (!auth.currentUser || isCategorizing) return;
    
    setIsCategorizing(true);
    const userId = auth.currentUser.uid;

    try {
      const itemsToCategorize = activeTab === 'gems' ? gems : activeTab === 'sheets' ? sheets : docs;
      
      for (const item of itemsToCategorize) {
        // Only categorize if it's 'General', 'Sheet', 'Doc' or empty
        const currentCat = item.category || (activeTab === 'sheets' ? 'Sheet' : activeTab === 'docs' ? 'Doc' : 'General');
        if (['General', 'Sheet', 'Doc', ''].includes(currentCat)) {
          const contentToAnalyze = (item as any).content || (item as any).title;
          const prompt = `Analyze this content and suggest a single-word category (e.g., Work, Personal, Tech, Finance, Health, Legal, HR). Content: ${(item as any).title} ${contentToAnalyze}`;
          const category = await askAI('gemini', prompt);
          const cleanCategory = category.trim().split(' ')[0].replace(/[^a-zA-Z]/g, '');
          
          if (cleanCategory) {
            const path = `users/${userId}/${activeTab}/${item.id}`;
            await updateDoc(doc(db, path), { category: cleanCategory, updatedAt: new Date().toISOString() });
          }
        }
      }
    } catch (error) {
      console.error('Auto-categorization error:', error);
    } finally {
      setIsCategorizing(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setContent('');
    setCategory('General');
    setSpreadsheetId('');
    setIsAdding(false);
    setEditingId(null);
  };

  const startEdit = (gem: Gem) => {
    setTitle(gem.title);
    setContent(gem.content);
    setCategory(gem.category);
    setEditingId(gem.id);
    setIsAdding(true);
  };

  const categories = ['All', ...new Set([
    ...gems.map(g => g.category),
    ...sheets.map(s => s.category || 'Sheet'),
    ...docs.map(d => d.category || 'Doc')
  ])];

  const filteredGems = gems.filter(g => 
    (selectedCategory === 'All' || g.category === selectedCategory) &&
    (g.title.toLowerCase().includes(search.toLowerCase()) || 
     g.content.toLowerCase().includes(search.toLowerCase()) ||
     g.category.toLowerCase().includes(search.toLowerCase()))
  );

  const filteredSheets = sheets.filter(s => 
    (selectedCategory === 'All' || s.category === selectedCategory || (selectedCategory === 'Sheet' && !s.category)) &&
    (s.title.toLowerCase().includes(search.toLowerCase()) ||
     s.spreadsheetId.toLowerCase().includes(search.toLowerCase()))
  );

  const filteredDocs = docs.filter(d => 
    (selectedCategory === 'All' || d.category === selectedCategory || (selectedCategory === 'Doc' && !d.category)) &&
    (d.title.toLowerCase().includes(search.toLowerCase()) ||
     d.documentId.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="h-full flex flex-col p-6 max-w-6xl mx-auto w-full overflow-y-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-[#00ff00]" />
            Knowledge Repository
          </h1>
          <p className="text-gray-500 text-sm">Store data, documents, and sheets for ShomeDesk AI to learn from.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleConnectGoogle}
            className="flex items-center justify-center gap-2 bg-[#1a1a1a] border border-[#262626] text-white font-bold px-6 py-3 rounded-xl hover:border-[#00ff00] transition-all"
          >
            <RefreshCw className="w-5 h-5 text-[#00ff00]" />
            Connect Google Services
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center justify-center gap-2 bg-[#00ff00] text-black font-bold px-6 py-3 rounded-xl hover:bg-[#00cc00] transition-all"
          >
            <Plus className="w-5 h-5" />
            Add {activeTab === 'gems' ? 'Data' : activeTab === 'sheets' ? 'Sheet' : 'Doc'}
          </button>
        </div>
      </div>

      {activeTab === 'sheets' && (
        <div className="mb-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-xs text-yellow-200/80 leading-relaxed">
          <p className="font-bold mb-1">⚠️ Troubleshooting 403 Errors:</p>
          <p>If you see a "403 Forbidden" error, ensure that:</p>
          <ul className="list-disc ml-4 mt-1 space-y-1">
            <li>The <strong>Google Sheets API</strong> is enabled in your Google Cloud Console.</li>
            <li>The spreadsheet is shared with <strong>"Anyone with the link"</strong> or explicitly with your account.</li>
            <li>You have clicked <strong>"Connect Sheets"</strong> above to grant the necessary permissions.</li>
          </ul>
        </div>
      )}

      <div className="flex gap-4 mb-8 border-b border-[#262626] overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('gems')}
          className={`pb-4 px-2 font-bold transition-all relative whitespace-nowrap ${activeTab === 'gems' ? 'text-[#00ff00]' : 'text-gray-500 hover:text-white'}`}
        >
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" />
            Knowledge Gems
          </div>
          {activeTab === 'gems' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff00]" />}
        </button>
        <button
          onClick={() => setActiveTab('sheets')}
          className={`pb-4 px-2 font-bold transition-all relative whitespace-nowrap ${activeTab === 'sheets' ? 'text-[#00ff00]' : 'text-gray-500 hover:text-white'}`}
        >
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            Google Sheets
          </div>
          {activeTab === 'sheets' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff00]" />}
        </button>
        <button
          onClick={() => setActiveTab('docs')}
          className={`pb-4 px-2 font-bold transition-all relative whitespace-nowrap ${activeTab === 'docs' ? 'text-[#00ff00]' : 'text-gray-500 hover:text-white'}`}
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Google Docs
          </div>
          {activeTab === 'docs' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff00]" />}
        </button>
      </div>

      <div className="relative mb-8">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
        <input
          type="text"
          placeholder={`Search your ${activeTab === 'gems' ? 'knowledge base' : activeTab === 'sheets' ? 'linked sheets' : 'linked docs'}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-[#141414] border border-[#262626] rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:border-[#00ff00] transition-all"
        />
      </div>

      {activeTab === 'gems' && (
        <div className="flex flex-wrap gap-2 mb-6">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                selectedCategory === cat 
                  ? 'bg-[#00ff00] text-black' 
                  : 'bg-[#1a1a1a] text-gray-400 hover:text-white border border-[#262626]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-2 space-y-4">
        <AnimatePresence mode="popLayout">
          {isAdding && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#1a1a1a] border border-[#00ff00]/30 rounded-2xl p-6 shadow-2xl shadow-[#00ff00]/5"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold text-[#00ff00]">
                  {activeTab === 'gems' 
                    ? (editingId ? 'Edit Data' : 'New Knowledge Entry')
                    : activeTab === 'sheets' ? 'Link Google Sheet' : 'Link Google Doc'
                  }
                </h3>
                <button onClick={resetForm} className="p-2 hover:bg-[#262626] rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              {activeTab === 'gems' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Title</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Project X Documentation"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Category</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      >
                        <option>General</option>
                        <option>Project</option>
                        <option>Technical</option>
                        <option>Personal</option>
                        <option>Business</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Content</label>
                    <textarea
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Paste or type the detailed information here..."
                      rows={6}
                      className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-3 px-4 focus:outline-none focus:border-[#00ff00] resize-none"
                    />
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={resetForm} className="px-6 py-2 text-gray-400 hover:text-white font-medium">Cancel</button>
                    <button
                      onClick={handleSave}
                      disabled={isSaving}
                      className="bg-[#00ff00] text-black font-bold px-8 py-2 rounded-lg hover:bg-[#00cc00] flex items-center gap-2 disabled:opacity-50"
                    >
                      {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {editingId ? 'Update Data' : 'Save Data'}
                    </button>
                  </div>
                </div>
              ) : activeTab === 'sheets' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Sheet Name</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Sales Data 2024"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Category</label>
                      <input
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="e.g., Sales, Finance"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Google Sheet URL or ID</label>
                    <div className="relative">
                      <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                      <input
                        type="text"
                        value={spreadsheetId}
                        onChange={(e) => setSpreadsheetId(e.target.value)}
                        placeholder="Paste the URL from your browser address bar"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 pl-10 pr-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <p className="text-[10px] text-gray-500">Make sure you have connected your Google account using the button above.</p>
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={resetForm} className="px-6 py-2 text-gray-400 hover:text-white font-medium">Cancel</button>
                    <button
                      onClick={handleSaveSheet}
                      disabled={isSaving}
                      className="bg-[#00ff00] text-black font-bold px-8 py-2 rounded-lg hover:bg-[#00cc00] flex items-center gap-2 disabled:opacity-50"
                    >
                      {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Link Sheet
                    </button>
                  </div>
                </div>
              ) : activeTab === 'docs' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Document Name</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Company Policy"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase">Category</label>
                      <input
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="e.g., HR, Legal"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 px-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Google Doc URL or ID</label>
                    <div className="relative">
                      <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                      <input
                        type="text"
                        value={documentId}
                        onChange={(e) => setDocumentId(e.target.value)}
                        placeholder="Paste the URL from your browser address bar"
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg py-2 pl-10 pr-4 focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={resetForm} className="px-6 py-2 text-gray-400 hover:text-white font-medium">Cancel</button>
                    <button
                      onClick={handleSaveDoc}
                      disabled={isSaving}
                      className="bg-[#00ff00] text-black font-bold px-8 py-2 rounded-lg hover:bg-[#00cc00] flex items-center gap-2 disabled:opacity-50"
                    >
                      {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Link Doc
                    </button>
                  </div>
                </div>
              ) : null}
            </motion.div>
          )}

          {activeTab === 'gems' ? (
            filteredGems.map((gem) => (
              <motion.div
                layout
                key={gem.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="group bg-[#141414] border border-[#262626] rounded-xl p-5 hover:border-[#333] transition-all"
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="space-y-1">
                    <h3 className="text-lg font-semibold text-white group-hover:text-[#00ff00] transition-colors">{gem.title}</h3>
                    <div className="flex items-center gap-4 text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                      <span className="flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        {gem.category}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDistanceToNow(new Date(gem.updatedAt))} ago
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(gem)} className="p-2 hover:bg-[#262626] rounded-lg text-gray-400 hover:text-white">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(gem.id)} className="p-2 hover:bg-red-400/10 rounded-lg text-gray-400 hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-gray-400 text-sm line-clamp-3 leading-relaxed">{gem.content}</p>
              </motion.div>
            ))
          ) : activeTab === 'sheets' ? (
            filteredSheets.map((sheet) => (
              <motion.div
                layout
                key={sheet.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="group bg-[#141414] border border-[#262626] rounded-xl p-5 hover:border-[#333] transition-all"
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-green-500/10 rounded-xl flex items-center justify-center">
                      <FileSpreadsheet className="w-6 h-6 text-green-500" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-semibold text-white group-hover:text-[#00ff00] transition-colors">{sheet.title}</h3>
                      <div className="flex items-center gap-4 text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                        <span className="flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          {sheet.category || 'Sheet'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Last synced: {formatDistanceToNow(new Date(sheet.updatedAt))} ago
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => syncSheet(sheet)} 
                      disabled={isSyncing === sheet.id}
                      className={`p-2 hover:bg-[#262626] rounded-lg text-gray-400 hover:text-white ${isSyncing === sheet.id ? 'animate-spin' : ''}`}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <a 
                      href={`https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-2 hover:bg-[#262626] rounded-lg text-gray-400 hover:text-white"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button onClick={() => handleDeleteSheet(sheet.id)} className="p-2 hover:bg-red-400/10 rounded-lg text-gray-400 hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 p-3 bg-[#0a0a0a] rounded-lg border border-[#262626]">
                  <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Spreadsheet ID</p>
                  <code className="text-xs text-[#00ff00]">{sheet.spreadsheetId}</code>
                </div>
              </motion.div>
            ))
          ) : (
            filteredDocs.map((googleDoc) => (
              <motion.div
                layout
                key={googleDoc.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="group bg-[#141414] border border-[#262626] rounded-xl p-5 hover:border-[#333] transition-all"
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center">
                      <FileText className="w-6 h-6 text-blue-500" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-semibold text-white group-hover:text-[#00ff00] transition-colors">{googleDoc.title}</h3>
                      <div className="flex items-center gap-4 text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                        <span className="flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          {googleDoc.category || 'Doc'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Last synced: {formatDistanceToNow(new Date(googleDoc.updatedAt))} ago
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => syncDoc(googleDoc)} 
                      disabled={isSyncing === googleDoc.id}
                      className={`p-2 hover:bg-[#262626] rounded-lg text-gray-400 hover:text-white ${isSyncing === googleDoc.id ? 'animate-spin' : ''}`}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <a 
                      href={`https://docs.google.com/documents/d/${googleDoc.documentId}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-2 hover:bg-[#262626] rounded-lg text-gray-400 hover:text-white"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button onClick={() => handleDeleteDoc(googleDoc.id)} className="p-2 hover:bg-red-400/10 rounded-lg text-gray-400 hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 p-3 bg-[#0a0a0a] rounded-lg border border-[#262626]">
                  <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Document ID</p>
                  <code className="text-xs text-blue-400">{googleDoc.documentId}</code>
                </div>
              </motion.div>
            ))
          )}
        </AnimatePresence>

        {((activeTab === 'gems' && filteredGems.length === 0) || (activeTab === 'sheets' && filteredSheets.length === 0) || (activeTab === 'docs' && filteredDocs.length === 0)) && !isAdding && (
          <div className="text-center py-20 opacity-30">
            {activeTab === 'gems' ? <Database className="w-16 h-16 mx-auto mb-4" /> : activeTab === 'sheets' ? <FileSpreadsheet className="w-16 h-16 mx-auto mb-4" /> : <FileText className="w-16 h-16 mx-auto mb-4" />}
            <p className="text-xl font-medium">No {activeTab === 'gems' ? 'gems' : activeTab === 'sheets' ? 'sheets' : 'docs'} found</p>
            <p className="text-sm">Start adding {activeTab === 'gems' ? 'knowledge' : activeTab === 'sheets' ? 'Google Sheets' : 'Google Docs'} to train your AI.</p>
          </div>
        )}
      </div>
    </div>
  );
}
