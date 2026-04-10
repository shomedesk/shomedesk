export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'admin' | 'manager' | 'employee';
  createdAt: string;
  phoneNumber?: string;
  lastActive?: string;
  loginHistory?: string[];
  googleAccessToken?: string;
  isGmailConnected?: boolean;
  lastGmailConnect?: string;
  businessErpUrl?: string; // New: Business ERP Portal link
  localAiSettings?: {
    endpoint?: string;
    modelName?: string;
    isEnabled: boolean;
  };
  automationSettings?: {
    dailyBriefing: boolean;
    voiceMode: boolean;
    tasksEnabled: boolean;
    autoCategorization: boolean;
  };
  apiKeys?: {
    gemini?: string;
    claude?: string;
    openai?: string;
    meta?: string;
  };
}

export interface Gem {
  id: string;
  userId: string;
  title: string;
  content: string;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'model';
  content: string;
  provider?: string;
  createdAt: string;
  responses?: { provider: string; content: string }[];
}

export interface ToolLink {
  id: string;
  name: string;
  icon: string; // Lucide icon name OR Emoji
  tagline: string;
  url: string;
  category: string;
  color: string;
  createdAt: string;
  isQuickAccess?: boolean; // New: For the side-scrolling row
  openInNewTab?: boolean; // New: Option to open in new tab
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description?: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  createdAt: string;
}

export interface Sheet {
  id: string;
  userId: string;
  spreadsheetId: string;
  title: string;
  category: string;
  content: string; // Serialized sheet data
  updatedAt: string;
  createdAt: string;
}

export interface GoogleDoc {
  id: string;
  userId: string;
  documentId: string;
  title: string;
  category: string;
  content: string; // Serialized doc data
  updatedAt: string;
  createdAt: string;
}
