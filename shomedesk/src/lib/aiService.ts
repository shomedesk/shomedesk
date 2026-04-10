import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { db, auth, OperationType, handleFirestoreError } from "../firebase";
import { collection, getDocs, query, orderBy, limit, doc, getDoc } from "firebase/firestore";
import { Gem, Sheet, UserProfile } from "../types";

export type AIProvider = 'gemini' | 'claude' | 'openai' | 'meta' | 'local';

/**
 * Fetches knowledge context for a specific user.
 */
async function getKnowledgeContext(targetUserIds?: string | string[], maxChars: number = 20000): Promise<string> {
  const user = auth.currentUser;
  if (!user) return "";

  try {
    let context = "";

    if (targetUserIds === 'all') {
      // Fetch gems, sheets, and docs from all users (Admin/Manager only feature)
      // Limit users to top 10 to prevent massive context
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(10)));
      const allGems: Gem[] = [];
      const allSheets: Sheet[] = [];
      const allDocs: any[] = [];
      
      for (const userDoc of usersSnap.docs) {
        const gemsSnap = await getDocs(query(collection(db, `users/${userDoc.id}/gems`), limit(5)));
        allGems.push(...gemsSnap.docs.map(d => d.data() as Gem));

        const sheetsSnap = await getDocs(query(collection(db, `users/${userDoc.id}/sheets`), limit(2)));
        allSheets.push(...sheetsSnap.docs.map(d => d.data() as Sheet));

        const docsSnap = await getDocs(query(collection(db, `users/${userDoc.id}/docs`), limit(2)));
        allDocs.push(...docsSnap.docs.map(d => d.data() as any));
      }
      
      context += allGems.map(gem => `### ${gem.title} (User: ${gem.userId})\n${gem.content}`).join("\n\n");
      context += "\n\n" + allSheets.map(sheet => `### Google Sheet: ${sheet.title} (User: ${sheet.userId})\n${sheet.content}`).join("\n\n");
      context += "\n\n" + allDocs.map(doc => `### Google Doc: ${doc.title} (User: ${doc.userId})\n${doc.content}`).join("\n\n");
    } else if (Array.isArray(targetUserIds)) {
      const allGems: Gem[] = [];
      const allSheets: Sheet[] = [];
      const allDocs: any[] = [];
      // Limit to first 5 selected users to prevent context explosion
      for (const uid of targetUserIds.slice(0, 5)) {
        const gemsSnap = await getDocs(query(collection(db, `users/${uid}/gems`), limit(10)));
        allGems.push(...gemsSnap.docs.map(d => d.data() as Gem));

        const sheetsSnap = await getDocs(query(collection(db, `users/${uid}/sheets`), limit(5)));
        allSheets.push(...sheetsSnap.docs.map(d => d.data() as Sheet));

        const docsSnap = await getDocs(query(collection(db, `users/${uid}/docs`), limit(5)));
        allDocs.push(...docsSnap.docs.map(d => d.data() as any));
      }
      context += allGems.map(gem => `### ${gem.title} (User: ${gem.userId})\n${gem.content}`).join("\n\n");
      context += "\n\n" + allSheets.map(sheet => `### Google Sheet: ${sheet.title} (User: ${sheet.userId})\n${sheet.content}`).join("\n\n");
      context += "\n\n" + allDocs.map(doc => `### Google Doc: ${doc.title} (User: ${doc.userId})\n${doc.content}`).join("\n\n");
    } else {
      const uid = targetUserIds || user.uid;
      
      // Gems
      const gemsPath = `users/${uid}/gems`;
      const gemsQ = query(collection(db, gemsPath), orderBy("updatedAt", "desc"), limit(30));
      const gemsSnap = await getDocs(gemsQ);
      const gems = gemsSnap.docs.map(doc => doc.data() as Gem);
      context += gems.map(gem => `### ${gem.title} (${gem.category})\n${gem.content}`).join("\n\n");

      // Sheets
      const sheetsPath = `users/${uid}/sheets`;
      const sheetsQ = query(collection(db, sheetsPath), orderBy("updatedAt", "desc"), limit(10));
      const sheetsSnap = await getDocs(sheetsQ);
      const sheets = sheetsSnap.docs.map(doc => doc.data() as Sheet);
      context += "\n\n" + sheets.map(sheet => `### Google Sheet: ${sheet.title}\n${sheet.content}`).join("\n\n");

      // Docs
      const docsPath = `users/${uid}/docs`;
      const docsQ = query(collection(db, docsPath), orderBy("updatedAt", "desc"), limit(10));
      const docsSnap = await getDocs(docsQ);
      const docs = docsSnap.docs.map(doc => doc.data() as any);
      context += "\n\n" + docs.map(doc => `### Google Doc: ${doc.title}\n${doc.content}`).join("\n\n");
    }

    // Truncate context if it exceeds maxChars
    if (context.length > maxChars) {
      context = context.substring(0, maxChars) + "\n\n... [Context truncated due to size limits] ...";
    }

    return context.trim() || "No knowledge base or sheet data found.";
  } catch (error) {
    console.error("Knowledge Context Error:", error);
    return "";
  }
}

export async function askAI(
  provider: AIProvider,
  prompt: string,
  history: { role: string; content: string }[] = [],
  targetUserIds?: string | string[],
  useInternet?: boolean
) {
  const user = auth.currentUser;
  if (!user) throw new Error("User not authenticated");

  const profileSnap = await getDoc(doc(db, `users/${user.uid}`));
  const profile = profileSnap.data() as UserProfile;
  
  // Groq (Meta) has very low TPM limits on free tier (12k tokens).
  // We limit context to ~8000 characters (approx 2000 tokens) for Meta.
  // For others, we allow more context.
  const maxChars = provider === 'meta' ? 8000 : 30000;
  const context = await getKnowledgeContext(targetUserIds, maxChars);

  const systemInstruction = `
    You are ShomeDesk AI.
    Answer based on this context:
    ${context}
    
    If not in context, use general knowledge but mention it.
    Be professional and analytical.
  `;

  const apiKeys = profile?.apiKeys || {};

  try {
    switch (provider) {
      case 'gemini': {
        const apiKey = apiKeys.gemini || process.env.GEMINI_API_KEY!;
        if (!apiKey) throw new Error("Gemini API Key missing. Please configure it in Settings.");
        const ai = new GoogleGenAI({ apiKey });
        
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [
            ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
            { role: "user", parts: [{ text: prompt }] }
          ],
          config: {
            temperature: 0.7,
            systemInstruction,
            tools: useInternet ? [{ googleSearch: {} }] : undefined,
          },
        });
        return response.text;
      }

      case 'openai': {
        if (!apiKeys.openai) throw new Error("OpenAI API Key missing in settings. Please add it to use this model.");
        const openai = new OpenAI({ apiKey: apiKeys.openai, dangerouslyAllowBrowser: true });
        const response = await openai.chat.completions.create({
          model: "gpt-4o",
          messages: [
            { role: "system", content: systemInstruction },
            ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.content } as any)),
            { role: "user", content: prompt }
          ],
        });
        return response.choices[0].message.content || "No response from OpenAI.";
      }

      case 'claude': {
        if (!apiKeys.claude) throw new Error("Claude API Key missing in settings. Please add it to use this model.");
        const anthropic = new Anthropic({ apiKey: apiKeys.claude, dangerouslyAllowBrowser: true });
        const response = await anthropic.messages.create({
          model: "claude-3-5-sonnet-20240620",
          max_tokens: 1024,
          system: systemInstruction,
          messages: [
            ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.content } as any)),
            { role: "user", content: prompt }
          ],
        });
        return response.content[0].type === 'text' ? response.content[0].text : "Unsupported response type from Claude.";
      }

      case 'meta': {
        // Smart (Meta/Llama via Groq)
        if (!apiKeys.meta) throw new Error("Smart (Groq) API Key missing in settings. Please add it to use this model.");
        const meta = new OpenAI({ 
          apiKey: apiKeys.meta, 
          baseURL: "https://api.groq.com/openai/v1",
          dangerouslyAllowBrowser: true 
        });
        const response = await meta.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemInstruction },
            ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.content } as any)),
            { role: "user", content: prompt }
          ],
        });
        return response.choices[0].message.content || "No response from Meta/Llama.";
      }

      case 'local': {
        const localSettings = profile?.localAiSettings;
        if (!localSettings?.isEnabled || !localSettings?.endpoint) {
          throw new Error("Local AI is not configured. Please enable it and provide an endpoint in Settings.");
        }
        
        // Ollama and other local providers often have OpenAI-compatible endpoints at /v1
        // We ensure the endpoint ends correctly or handle it
        let baseUrl = localSettings.endpoint;
        if (!baseUrl.endsWith('/v1')) {
          baseUrl = baseUrl.endsWith('/') ? `${baseUrl}v1` : `${baseUrl}/v1`;
        }

        const local = new OpenAI({ 
          apiKey: "ollama", // Ollama doesn't usually need a key but OpenAI SDK requires one
          baseURL: baseUrl,
          dangerouslyAllowBrowser: true 
        });

        const response = await local.chat.completions.create({
          model: localSettings.modelName || "llama3",
          messages: [
            { role: "system", content: systemInstruction },
            ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.content } as any)),
            { role: "user", content: prompt }
          ],
        });
        return response.choices[0].message.content || "No response from Local AI.";
      }

      default:
        return "Unsupported AI provider selected.";
    }
  } catch (err: any) {
    console.error(`AI Error (${provider}):`, err);
    return `Error from ${provider}: ${err.message}`;
  }
}
