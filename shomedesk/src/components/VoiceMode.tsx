import React, { useState, useEffect, useCallback } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';

interface VoiceModeProps {
  onTranscript: (text: string) => void;
  isListening: boolean;
  setIsListening: (val: boolean) => void;
  isSpeaking: boolean;
  setIsSpeaking: (val: boolean) => void;
}

export default function VoiceMode({ 
  onTranscript, 
  isListening, 
  setIsListening,
  isSpeaking,
  setIsSpeaking
}: VoiceModeProps) {
  const [recognition, setRecognition] = useState<any>(null);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recog = new SpeechRecognition();
      recog.continuous = false;
      recog.interimResults = false;
      recog.lang = 'en-US';

      recog.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        onTranscript(transcript);
        setIsListening(false);
      };

      recog.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsListening(false);
      };

      recog.onend = () => {
        setIsListening(false);
      };

      setRecognition(recog);
    }
  }, [onTranscript, setIsListening]);

  const toggleListening = () => {
    if (isListening) {
      recognition?.stop();
    } else {
      recognition?.start();
      setIsListening(true);
    }
  };

  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggleListening}
        className={cn(
          "p-2.5 rounded-2xl transition-all border relative",
          isListening 
            ? "bg-red-500/10 border-red-500/30 text-red-500" 
            : "bg-[#111] border-[#222] text-gray-500 hover:text-gray-300"
        )}
        title={isListening ? "Stop Listening" : "Start Voice Input"}
      >
        {isListening ? (
          <>
            <MicOff className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full animate-ping" />
          </>
        ) : (
          <Mic className="w-4 h-4" />
        )}
      </button>

      {isSpeaking && (
        <button
          type="button"
          onClick={stopSpeaking}
          className="p-2.5 bg-[#00ff00]/10 border border-[#00ff00]/30 text-[#00ff00] rounded-2xl hover:bg-[#00ff00]/20 transition-all"
          title="Stop Speaking"
        >
          <VolumeX className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export const speak = (text: string, onEnd?: () => void) => {
  // Cancel any ongoing speech
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  
  utterance.onend = () => {
    if (onEnd) onEnd();
  };

  window.speechSynthesis.speak(utterance);
};
