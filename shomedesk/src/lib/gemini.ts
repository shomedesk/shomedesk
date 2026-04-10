import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { db, auth, OperationType, handleFirestoreError } from "../firebase";
import { collection, getDocs, query, orderBy, limit, doc, getDoc } from "firebase/firestore";
import { Gem, UserProfile } from "../types";

/**
 * Fetches knowledge context.
 * If targetUserId is provided, it fetches context for that specific user.
 * If not, it fetches context for the current user.
 */
async function getKnowledgeContext(targetUserId?: string): Promise<string> {
  const user = auth.currentUser;
  if (!user) return "";

  const uid = targetUserId || user.uid;
  const path = `users/${uid}/gems`;
  try {
    const q = query(collection(db, path), orderBy("updatedAt", "desc"), limit(50));
    const snapshot = await getDocs(q);
    const gems = snapshot.docs.map(doc => doc.data() as Gem);
    
    if (gems.length === 0) return "No specific knowledge base data found.";

    return gems.map(gem => `### ${gem.title} (${gem.category})\n${gem.content}`).join("\n\n");
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return "";
  }
}

export async function askShomeDesk(prompt: string, history: { role: string; content: string }[] = [], targetUserId?: string) {
  const user = auth.currentUser;
  if (!user) throw new Error("User not authenticated");

  // Fetch user profile to check for custom API keys
  const profilePath = `users/${user.uid}`;
  const profileSnap = await getDoc(doc(db, profilePath));
  const profile = profileSnap.data() as UserProfile;

  // Use custom key if available, otherwise use system key
  const apiKey = profile?.apiKeys?.gemini || process.env.GEMINI_API_KEY!;
  const ai = new GoogleGenAI({ apiKey });

  const context = await getKnowledgeContext(targetUserId);
  
  const systemInstruction = `
    You are ShomeDesk AI, a highly intelligent and personalized assistant.
    Your primary goal is to answer questions based on the user's internal database (Knowledge Base/Gems).
    
    USER KNOWLEDGE BASE CONTEXT:
    ${context}
    
    INSTRUCTIONS:
    1. Use the provided context to answer questions accurately.
    2. If the answer is in the context, prioritize that information.
    3. If the information is NOT in the context, use your general knowledge but mention that it's not from the internal database.
    4. Be professional, analytical, and concise.
    5. Use Markdown for formatting.
  `;

  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
      { role: "user", parts: [{ text: prompt }] }
    ],
    config: {
      systemInstruction,
      temperature: 0.7,
    },
  });

  return response.text;
}
