import React, { useState } from 'react';
import { Image as ImageIcon, Wand2, Download, X, Loader2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

interface ImageGeneratorProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ImageGenerator({ isOpen, onClose }: ImageGeneratorProps) {
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim() || isLoading) return;

    setIsLoading(true);
    setImageUrl(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: "1:1",
          },
        },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          const base64Data = part.inlineData.data;
          setImageUrl(`data:image/png;base64,${base64Data}`);
          break;
        }
      }
    } catch (error) {
      console.error('Image generation error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = () => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `shomedesk-ai-gen-${Date.now()}.png`;
    link.click();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-[#0a0a0a] border border-[#222] w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b border-[#222] flex items-center justify-between bg-gradient-to-r from-[#00ff00]/10 to-transparent shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#00ff00]/20 flex items-center justify-center">
                  <ImageIcon className="w-5 h-5 text-[#00ff00]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">AI Image Generator</h3>
                  <p className="text-xs text-gray-500 uppercase tracking-widest">Powered by Gemini Vision</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe the image you want to create..."
                    className="w-full h-32 bg-[#111] border border-[#222] rounded-2xl py-4 px-6 text-white focus:outline-none focus:border-[#00ff00] transition-all resize-none"
                  />
                  <button
                    onClick={handleGenerate}
                    disabled={!prompt.trim() || isLoading}
                    className="absolute bottom-4 right-4 flex items-center gap-2 bg-[#00ff00] text-black px-4 py-2 rounded-xl font-bold hover:bg-[#00cc00] disabled:opacity-50 transition-all shadow-[0_0_20px_rgba(0,255,0,0.2)]"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>{isLoading ? 'Generating...' : 'Generate'}</span>
                  </button>
                </div>

                <div className="aspect-square w-full max-w-md mx-auto bg-[#111] border border-[#222] rounded-3xl overflow-hidden relative group">
                  {imageUrl ? (
                    <>
                      <img src={imageUrl} alt="Generated" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button
                          onClick={handleDownload}
                          className="p-4 bg-white text-black rounded-full hover:scale-110 transition-transform shadow-xl"
                        >
                          <Download className="w-6 h-6" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
                      {isLoading ? (
                        <div className="space-y-4">
                          <div className="w-16 h-16 rounded-2xl bg-[#00ff00]/10 border border-[#00ff00]/20 flex items-center justify-center mx-auto">
                            <Loader2 className="w-8 h-8 text-[#00ff00] animate-spin" />
                          </div>
                          <p className="text-sm text-gray-500 animate-pulse">Creating your masterpiece...</p>
                        </div>
                      ) : (
                        <>
                          <ImageIcon className="w-12 h-12 text-gray-700" />
                          <p className="text-sm text-gray-500">Your generated image will appear here.</p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 bg-[#111] border-t border-[#222] flex items-center justify-center shrink-0">
              <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold flex items-center gap-2">
                <Sparkles className="w-3 h-3" />
                High-quality AI Image Generation
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
