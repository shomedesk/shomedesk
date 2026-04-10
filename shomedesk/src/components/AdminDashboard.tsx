import React, { useState, useEffect } from 'react';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc, getDocs, orderBy, setDoc, where } from 'firebase/firestore';
import { UserProfile, Gem, ToolLink } from '../types';
import { Users, Trash2, Shield, ShieldCheck, Database, Search, ChevronRight, ChevronDown, MessageSquare, UserCheck, UserCog, UserMinus, Plus, X, Clock, Mail, Phone, Link as LinkIcon, ExternalLink, Tag, Briefcase, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

export default function AdminDashboard() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userGems, setUserGems] = useState<Gem[]>([]);
  const [toolLinks, setToolLinks] = useState<ToolLink[]>([]);
  const [search, setSearch] = useState('');
  const [isLoadingGems, setIsLoadingGems] = useState(false);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [activeTab, setActiveTab] = useState<'users' | 'tools' | 'settings' | 'integrations'>('users');
  const [isGmailConnected, setIsGmailConnected] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [confirmDeleteTool, setConfirmDeleteTool] = useState<string | null>(null);

  // New user form
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'manager' | 'employee'>('employee');
  const [newUserDisplayName, setNewUserDisplayName] = useState('');

  // Business Settings
  const [businessErpUrl, setBusinessErpUrl] = useState('');

  // New Tool form
  const [isAddingTool, setIsAddingTool] = useState(false);
  const [newTool, setNewTool] = useState({
    name: '',
    url: '',
    tagline: '',
    category: '',
    icon: '🚀',
    color: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    isQuickAccess: false,
    openInNewTab: true
  });

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    // Fetch current user's profile to check role
    const fetchProfile = async () => {
      const docSnap = await getDocs(query(collection(db, 'users'), where('uid', '==', user.uid)));
      if (!docSnap.empty) {
        const profile = docSnap.docs[0].data() as UserProfile;
        setCurrentUserProfile(profile);
        setBusinessErpUrl(profile.businessErpUrl || '');
        setIsGmailConnected(!!profile.isGmailConnected);
      }
    };
    fetchProfile();

    const usersPath = 'users';
    const usersQ = query(collection(db, usersPath));
    const unsubscribeUsers = onSnapshot(usersQ, (snapshot) => {
      const u = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as UserProfile & { id: string }));
      setUsers(u);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, usersPath);
    });

    const toolsPath = 'toolLinks';
    const toolsQ = query(collection(db, toolsPath), orderBy('createdAt', 'desc'));
    const unsubscribeTools = onSnapshot(toolsQ, (snapshot) => {
      const t = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ToolLink));
      setToolLinks(t);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, toolsPath);
    });

    return () => {
      unsubscribeUsers();
      unsubscribeTools();
    };
  }, []);

  const showStatus = (text: string, type: 'success' | 'error' = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleSaveBusinessSettings = async () => {
    const user = auth.currentUser;
    if (!user) return;
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, path), { businessErpUrl });
      showStatus('Business settings updated!');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
      showStatus('Failed to update settings', 'error');
    }
  };

  const handleConnectGmail = async () => {
    const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/gmail.send');
    provider.addScope('https://www.googleapis.com/auth/gmail.readonly');
    provider.setCustomParameters({
      prompt: 'consent',
      access_type: 'offline'
    });

    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken;
      
      if (token && auth.currentUser) {
        const path = `users/${auth.currentUser.uid}`;
        await updateDoc(doc(db, path), {
          googleAccessToken: token,
          isGmailConnected: true,
          lastGmailConnect: new Date().toISOString()
        });
        setIsGmailConnected(true);
        showStatus('Gmail connected successfully!');
      }
    } catch (error) {
      console.error('Error connecting Gmail:', error);
      showStatus('Failed to connect Gmail', 'error');
    }
  };

  const handleAddTool = async () => {
    if (!newTool.name || !newTool.url || !newTool.category) return;
    const path = 'toolLinks';
    try {
      const id = crypto.randomUUID();
      await setDoc(doc(db, path, id), {
        ...newTool,
        id,
        createdAt: new Date().toISOString()
      });
      setIsAddingTool(false);
      setNewTool({
        name: '',
        url: '',
        tagline: '',
        category: '',
        icon: '🚀',
        color: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
        isQuickAccess: false,
        openInNewTab: true
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteTool = async (id: string) => {
    const path = `toolLinks/${id}`;
    try {
      await deleteDoc(doc(db, path));
      setConfirmDeleteTool(null);
      showStatus('Tool link deleted');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
      showStatus('Failed to delete tool', 'error');
    }
  };

  const fetchUserGems = async (userId: string) => {
    if (!userId) {
      setUserGems([]);
      return;
    }
    setIsLoadingGems(true);
    const path = `users/${userId}/gems`;
    try {
      const q = query(collection(db, path), orderBy('updatedAt', 'desc'));
      const snapshot = await getDocs(q);
      const gems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Gem));
      setUserGems(gems);
    } catch (error) {
      // If user hasn't logged in yet, they might not have a gems collection or it might fail
      setUserGems([]);
    } finally {
      setIsLoadingGems(false);
    }
  };

  const updateRole = async (userId: string, newRole: 'admin' | 'manager' | 'employee') => {
    const userToUpdate = users.find(u => (u as any).id === userId || u.uid === userId || u.email === userId);
    
    if (currentUserProfile?.role === 'manager' && newRole === 'admin' && !isSuperAdmin) {
      showStatus('Managers cannot assign Admin roles', 'error');
      return;
    }

    // Prevent removing the last admin
    if (userToUpdate?.role === 'admin' && newRole !== 'admin') {
      const adminCount = users.filter(u => u.role === 'admin').length;
      if (adminCount <= 1) {
        showStatus('Cannot remove the last administrator', 'error');
        return;
      }
    }

    const path = `users/${userId}`;
    try {
      await updateDoc(doc(db, path), { role: newRole });
      showStatus(`Role updated to ${newRole}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
      showStatus('Failed to update role', 'error');
    }
  };

  const deleteUser = async (userId: string) => {
    const userToDelete = users.find(u => (u as any).id === userId || u.uid === userId || u.email === userId);
    if (userToDelete?.role === 'admin') {
      const adminCount = users.filter(u => u.role === 'admin').length;
      if (adminCount <= 1) {
        showStatus('Cannot delete the last administrator', 'error');
        return;
      }
    }

    const docId = (userToDelete as any).id || userId;
    try {
      await deleteDoc(doc(db, 'users', docId));
      if (selectedUser?.email === userToDelete?.email) setSelectedUser(null);
      setConfirmDeleteUser(null);
      showStatus('User profile deleted');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'users');
      showStatus('Failed to delete user', 'error');
    }
  };

  const handleAddUser = async () => {
    if (!newUserEmail.trim()) return;
    
    // Check if user already exists
    if (users.some(u => u.email.toLowerCase() === newUserEmail.toLowerCase())) {
      alert('User with this email already exists.');
      return;
    }

    try {
      const newUser: Partial<UserProfile> = {
        email: newUserEmail.toLowerCase(),
        role: newUserRole,
        displayName: newUserDisplayName || newUserEmail.split('@')[0],
        createdAt: new Date().toISOString(),
        uid: '' // Will be filled on first login
      };
      
      // Use email as doc ID for pre-added users
      await setDoc(doc(db, 'users', newUserEmail.toLowerCase()), newUser);
      
      setNewUserEmail('');
      setNewUserDisplayName('');
      setIsAddingUser(false);
      showStatus('User authorized successfully');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'users');
      showStatus('Failed to authorize user', 'error');
    }
  };

  const isSuperAdmin = auth.currentUser?.email === 'shomedesk@gmail.com';
  const isMasterAdmin = currentUserProfile?.role === 'admin' || isSuperAdmin;

  const filteredUsers = users.filter(u => {
    // Managers cannot see Admins (unless they are Super Admin)
    if (currentUserProfile?.role === 'manager' && u.role === 'admin' && !isSuperAdmin) return false;
    
    return u.email.toLowerCase().includes(search.toLowerCase()) || 
           u.displayName.toLowerCase().includes(search.toLowerCase());
  });

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin': return <ShieldCheck className="w-4 h-4 text-[#00ff00]" />;
      case 'manager': return <UserCog className="w-4 h-4 text-blue-400" />;
      default: return <Users className="w-4 h-4 text-gray-500" />;
    }
  };

  return (
    <div className="h-full flex flex-col p-4 md:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-[#00ff00]" />
            Master Control Panel
            {isSuperAdmin && <span className="text-[10px] bg-[#00ff00]/20 text-[#00ff00] px-2 py-0.5 rounded-full border border-[#00ff00]/30 ml-2">Super Admin</span>}
          </h1>
          <div className="flex gap-4 mt-2">
            <button 
              onClick={() => setActiveTab('users')}
              className={cn(
                "text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-lg transition-all",
                activeTab === 'users' ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
              )}
            >
              Users
            </button>
            <button 
              onClick={() => setActiveTab('tools')}
              className={cn(
                "text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-lg transition-all",
                activeTab === 'tools' ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
              )}
            >
              Tool Hub Links
            </button>
            <button 
              onClick={() => setActiveTab('settings')}
              className={cn(
                "text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-lg transition-all",
                activeTab === 'settings' ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
              )}
            >
              Business Settings
            </button>
            <button 
              onClick={() => setActiveTab('integrations')}
              className={cn(
                "text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-lg transition-all",
                activeTab === 'integrations' ? "bg-[#00ff00] text-black" : "bg-[#1a1a1a] text-gray-400 hover:text-white"
              )}
            >
              Integrations
            </button>
          </div>
        </div>
        {activeTab === 'users' && (
          <button
            onClick={() => setIsAddingUser(true)}
            className="flex items-center justify-center gap-2 bg-[#00ff00] text-black font-bold px-6 py-3 rounded-xl hover:bg-[#00cc00] transition-all"
          >
            <Plus className="w-5 h-5" />
            Authorize User
          </button>
        )}
        {activeTab === 'tools' && (
          <button
            onClick={() => setIsAddingTool(true)}
            className="flex items-center justify-center gap-2 bg-[#00ff00] text-black font-bold px-6 py-3 rounded-xl hover:bg-[#00cc00] transition-all"
          >
            <Plus className="w-5 h-5" />
            Add Tool Link
          </button>
        )}
      </div>

      {activeTab === 'users' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1 min-h-0">
          {/* User List */}
          <div className="lg:col-span-5 flex flex-col bg-[#111] border border-[#222] rounded-2xl overflow-hidden min-h-0">
            <div className="p-4 border-b border-[#222]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-[#00ff00]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1 no-scrollbar">
              <AnimatePresence mode="popLayout">
                {isAddingUser && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-4 bg-[#1a1a1a] border border-[#00ff00]/30 rounded-xl mb-2 space-y-3"
                  >
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-bold text-[#00ff00] uppercase">Authorize New User</h4>
                      <button onClick={() => setIsAddingUser(false)}><X className="w-4 h-4 text-gray-500" /></button>
                    </div>
                    <input
                      type="email"
                      placeholder="User Email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="w-full bg-[#0a0a0a] border border-[#222] rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-[#00ff00]"
                    />
                    <input
                      type="text"
                      placeholder="Display Name (Optional)"
                      value={newUserDisplayName}
                      onChange={(e) => setNewUserDisplayName(e.target.value)}
                      className="w-full bg-[#0a0a0a] border border-[#222] rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-[#00ff00]"
                    />
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as any)}
                      className="w-full bg-[#0a0a0a] border border-[#222] rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-[#00ff00]"
                    >
                      <option value="employee">Employee</option>
                      <option value="manager">Manager</option>
                      {isMasterAdmin && <option value="admin">Admin</option>}
                    </select>
                    <button
                      onClick={handleAddUser}
                      className="w-full bg-[#00ff00] text-black font-bold py-2 rounded-lg text-sm hover:bg-[#00cc00]"
                    >
                      Add User
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {filteredUsers.map(user => (
                <button
                  key={user.email}
                  onClick={() => {
                    setSelectedUser(user);
                    fetchUserGems(user.uid);
                  }}
                  className={cn(
                    "w-full flex items-center gap-4 p-4 rounded-xl transition-all text-left",
                    selectedUser?.email === user.email ? "bg-[#222] border border-[#333]" : "hover:bg-[#1a1a1a] border border-transparent"
                  )}
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-12 h-12 rounded-full border border-[#333]" />
                  ) : (
                    <div className="w-12 h-12 rounded-full border border-[#333] bg-[#222] flex items-center justify-center">
                      <Users className="w-6 h-6 text-gray-600" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-base font-bold truncate">{user.displayName}</p>
                    <p className="text-xs text-gray-500 truncate">{user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {getRoleIcon(user.role)}
                    <ChevronRight className="w-4 h-4 text-gray-700" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* User Details & Knowledge Base */}
          <div className="lg:col-span-7 flex flex-col bg-[#111] border border-[#222] rounded-2xl overflow-hidden min-h-0">
            {selectedUser ? (
              <div className="flex flex-col h-full">
                <div className="p-6 border-b border-[#222] bg-[#1a1a1a]/50">
                  <div className="flex items-start justify-between">
                    <div className="flex gap-4">
                      {selectedUser.photoURL ? (
                        <img src={selectedUser.photoURL} alt="" className="w-16 h-16 rounded-2xl border border-[#333]" />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl border border-[#333] bg-[#222] flex items-center justify-center">
                          <Users className="w-8 h-8 text-gray-600" />
                        </div>
                      )}
                      <div>
                        <h2 className="text-xl font-bold">{selectedUser.displayName}</h2>
                        <p className="text-gray-400 text-sm">{selectedUser.email}</p>
                        {selectedUser.phoneNumber && (
                          <p className="text-[#00ff00] text-xs font-mono mt-1 flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {selectedUser.phoneNumber}
                          </p>
                        )}
                        <div className="flex gap-2 mt-2">
                          <select
                            value={selectedUser.role}
                            onChange={(e) => updateRole((selectedUser as any).id || selectedUser.uid || selectedUser.email, e.target.value as any)}
                            className="bg-[#222] border border-[#333] rounded-lg text-[10px] font-bold uppercase tracking-wider py-1 px-2 focus:outline-none focus:border-[#00ff00]"
                          >
                            <option value="employee">Employee</option>
                            <option value="manager">Manager</option>
                            {isMasterAdmin && <option value="admin">Admin</option>}
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {confirmDeleteUser === (selectedUser.uid || selectedUser.email) ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-red-400 uppercase">Confirm?</span>
                          <button
                            onClick={() => deleteUser((selectedUser as any).id || selectedUser.uid || selectedUser.email)}
                            className="p-2 bg-red-500 text-white rounded-xl transition-colors"
                          >
                            <CheckCircle2 className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteUser(null)}
                            className="p-2 bg-[#222] text-gray-400 rounded-xl transition-colors"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteUser(selectedUser.uid || selectedUser.email)}
                          className="p-2 bg-red-400/10 hover:bg-red-400/20 rounded-xl transition-colors text-red-400"
                          title="Delete User Profile"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 no-scrollbar space-y-8">
                  {/* Activity Stats */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-[#0a0a0a] border border-[#222] p-4 rounded-2xl">
                      <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mb-1">Last Active</p>
                      <p className="text-sm font-semibold text-white">
                        {selectedUser.lastActive ? format(new Date(selectedUser.lastActive), 'PPp') : 'Never'}
                      </p>
                    </div>
                    <div className="bg-[#0a0a0a] border border-[#222] p-4 rounded-2xl">
                      <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mb-1">Joined</p>
                      <p className="text-sm font-semibold text-white">
                        {selectedUser.createdAt ? format(new Date(selectedUser.createdAt), 'PP') : 'Unknown'}
                      </p>
                    </div>
                  </div>

                  {/* Login History (Admin Only) */}
                  {isMasterAdmin && selectedUser.loginHistory && selectedUser.loginHistory.length > 0 && (
                    <div>
                      <h3 className="font-bold text-gray-400 uppercase text-xs tracking-widest flex items-center gap-2 mb-4">
                        <Clock className="w-4 h-4" />
                        Recent Login Activity
                      </h3>
                      <div className="bg-[#0a0a0a] border border-[#222] rounded-xl overflow-hidden">
                        {selectedUser.loginHistory.map((login, idx) => (
                          <div key={idx} className="flex items-center justify-between p-3 border-b border-[#222] last:border-0">
                            <span className="text-xs text-gray-400">{format(new Date(login), 'PPP')}</span>
                            <span className="text-xs text-gray-600">{format(new Date(login), 'pp')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-bold text-gray-400 uppercase text-xs tracking-widest flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        User Knowledge Base
                      </h3>
                      <span className="text-xs text-gray-600">{userGems.length} Gems</span>
                    </div>

                    {isLoadingGems ? (
                      <div className="flex justify-center py-12">
                        <div className="w-8 h-8 border-2 border-[#00ff00] border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : userGems.length > 0 ? (
                      <div className="space-y-3">
                        {userGems.map(gem => (
                          <div key={gem.id} className="p-4 bg-[#0a0a0a] border border-[#222] rounded-xl">
                            <h4 className="font-bold text-sm mb-1">{gem.title}</h4>
                            <p className="text-xs text-gray-500 line-clamp-2">{gem.content}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 opacity-30">
                        <Database className="w-12 h-12 mx-auto mb-2" />
                        <p className="text-sm">No knowledge data found for this user.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-12 opacity-30">
                <Users className="w-16 h-16 mb-4" />
                <h3 className="text-xl font-bold">Select a user</h3>
                <p className="text-sm max-w-xs">Select a user from the list to manage their profile and view their internal knowledge base.</p>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'integrations' ? (
        <div className="flex-1 flex flex-col bg-[#111] border border-[#222] rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-[#222]">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#00ff00]" />
              Automation Integrations
            </h3>
          </div>
          <div className="p-6 space-y-8 max-w-2xl">
            <div className="bg-[#0a0a0a] border border-[#222] p-6 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-[#1a1a1a] rounded-xl flex items-center justify-center">
                  <Mail className={cn("w-6 h-6", isGmailConnected ? "text-[#00ff00]" : "text-gray-600")} />
                </div>
                <div>
                  <h4 className="font-bold text-white">Gmail Automation</h4>
                  <p className="text-xs text-gray-500">Connect your Gmail to allow AI to draft and send emails.</p>
                </div>
              </div>
              <button
                onClick={handleConnectGmail}
                className={cn(
                  "px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all",
                  isGmailConnected 
                    ? "bg-[#00ff00]/10 text-[#00ff00] border border-[#00ff00]/30" 
                    : "bg-[#00ff00] text-black hover:bg-[#00cc00]"
                )}
              >
                {isGmailConnected ? 'Connected' : 'Connect Gmail'}
              </button>
            </div>

            <div className="bg-[#0a0a0a] border border-[#222] p-6 rounded-2xl opacity-50">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-[#1a1a1a] rounded-xl flex items-center justify-center">
                  <Database className="w-6 h-6 text-gray-600" />
                </div>
                <div>
                  <h4 className="font-bold text-white">Google Drive</h4>
                  <p className="text-xs text-gray-500">Coming Soon: Sync your documents for deeper analysis.</p>
                </div>
              </div>
              <button disabled className="px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#1a1a1a] text-gray-600 border border-[#222]">
                Locked
              </button>
            </div>
          </div>
        </div>
      ) : activeTab === 'settings' ? (
        <div className="flex-1 flex flex-col bg-[#111] border border-[#222] rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-[#222]">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-[#00ff00]" />
              Business Settings
            </h3>
          </div>
          <div className="p-6 space-y-6 max-w-2xl">
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Business ERP Portal Link</label>
              <div className="flex gap-3">
                <input
                  type="url"
                  placeholder="https://erp.yourbusiness.com"
                  value={businessErpUrl}
                  onChange={(e) => setBusinessErpUrl(e.target.value)}
                  className="flex-1 bg-[#0a0a0a] border border-[#222] rounded-xl py-3 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                />
                <button
                  onClick={handleSaveBusinessSettings}
                  className="bg-[#00ff00] text-black font-bold px-6 py-3 rounded-xl hover:bg-[#00cc00] transition-all"
                >
                  Save
                </button>
              </div>
              <p className="text-[10px] text-gray-600 italic">This link will be prominently displayed on the Home Hub for all team members.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col bg-[#111] border border-[#222] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#222] flex justify-between items-center">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <LinkIcon className="w-5 h-5 text-[#00ff00]" />
              Manage Hub Tools
            </h3>
            <span className="text-xs text-gray-500">{toolLinks.length} Active Links</span>
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <AnimatePresence>
              {isAddingTool && (
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="p-6 bg-[#1a1a1a] border border-[#00ff00]/30 rounded-2xl space-y-4"
                >
                  <div className="flex justify-between items-center">
                    <h4 className="text-sm font-bold text-[#00ff00] uppercase">Add New Tool Link</h4>
                    <button onClick={() => setIsAddingTool(false)}><X className="w-5 h-5 text-gray-500" /></button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">Tool Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Canva"
                        value={newTool.name}
                        onChange={(e) => setNewTool({...newTool, name: e.target.value})}
                        className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">Category</label>
                      <input
                        type="text"
                        placeholder="e.g. Design, Productivity"
                        value={newTool.category}
                        onChange={(e) => setNewTool({...newTool, category: e.target.value})}
                        className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">URL</label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={newTool.url}
                        onChange={(e) => setNewTool({...newTool, url: e.target.value})}
                        className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">Tagline</label>
                      <input
                        type="text"
                        placeholder="Short description"
                        value={newTool.tagline}
                        onChange={(e) => setNewTool({...newTool, tagline: e.target.value})}
                        className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">Icon (Emoji)</label>
                      <input
                        type="text"
                        placeholder="e.g. 🚀"
                        value={newTool.icon}
                        onChange={(e) => setNewTool({...newTool, icon: e.target.value})}
                        className="w-full bg-[#0a0a0a] border border-[#222] rounded-xl py-2 px-4 text-sm focus:outline-none focus:border-[#00ff00]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-6 pt-4">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="isQuickAccess"
                          checked={newTool.isQuickAccess}
                          onChange={(e) => setNewTool({...newTool, isQuickAccess: e.target.checked})}
                          className="w-4 h-4 accent-[#00ff00]"
                        />
                        <label htmlFor="isQuickAccess" className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                          Quick Access Row
                        </label>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="openInNewTab"
                          checked={newTool.openInNewTab}
                          onChange={(e) => setNewTool({...newTool, openInNewTab: e.target.checked})}
                          className="w-4 h-4 accent-[#00ff00]"
                        />
                        <label htmlFor="openInNewTab" className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                          Open in New Tab
                        </label>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleAddTool}
                    className="w-full bg-[#00ff00] text-black font-bold py-3 rounded-xl hover:bg-[#00cc00] transition-all"
                  >
                    Save Tool Link
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {toolLinks.map(tool => (
                <div key={tool.id} className="p-4 bg-[#0a0a0a] border border-[#222] rounded-2xl group hover:border-[#00ff00]/30 transition-all">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#1a1a1a] rounded-lg flex items-center justify-center text-xl">
                        {tool.icon.length <= 2 ? tool.icon : <ExternalLink className="w-4 h-4 text-[#00ff00]" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-white text-sm">{tool.name}</h4>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">{tool.category}</span>
                          {tool.isQuickAccess && (
                            <span className="text-[8px] bg-[#00ff00]/10 text-[#00ff00] px-1 rounded uppercase font-black">Quick</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {confirmDeleteTool === tool.id ? (
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => deleteTool(tool.id)}
                          className="p-1.5 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={() => setConfirmDeleteTool(null)}
                          className="p-1.5 bg-[#222] text-gray-400 rounded-lg hover:bg-[#333] transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => setConfirmDeleteTool(tool.id)}
                        className="p-2 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-400/10 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mb-4 line-clamp-1">{tool.tagline}</p>
                  <a 
                    href={tool.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-[10px] text-[#00ff00] hover:underline flex items-center gap-1"
                  >
                    {tool.url}
                    <ExternalLink className="w-2 h-2" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Status Message Toast */}
      <AnimatePresence>
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={cn(
              "fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-2xl font-bold text-sm shadow-2xl flex items-center gap-3 border",
              statusMessage.type === 'success' ? "bg-[#00ff00] text-black border-[#00ff00]" : "bg-red-500 text-white border-red-600"
            )}
          >
            {statusMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            {statusMessage.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
