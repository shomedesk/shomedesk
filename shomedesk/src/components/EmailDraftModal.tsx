import React, { useState } from 'react';
import { Mail, Copy, Check, X, Send, Loader2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';

interface EmailDraftModalProps {
  isOpen: boolean;
  onClose: () => void;
  content: string;
  profile: UserProfile | null;
}

export default function EmailDraftModal({ isOpen, onClose, content, profile }: EmailDraftModalProps) {
  const [subject, setSubject] = useState('Draft from ShomeDesk AI');
  const [recipient, setRecipient] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleCopy = () => {
    navigator.clipboard.writeText(`Subject: ${subject}\n\n${content}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenClient = () => {
    const mailtoUrl = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(content)}`;
    window.location.href = mailtoUrl;
  };

  const handleSendViaGmail = async () => {
    if (!profile?.googleAccessToken) {
      setStatus({ type: 'error', message: 'Gmail not connected. Please connect in Admin Dashboard.' });
      return;
    }

    if (!recipient.trim()) {
      setStatus({ type: 'error', message: 'Please enter a recipient email.' });
      return;
    }

    setIsSending(true);
    setStatus(null);

    try {
      // Construct RFC822 message with CRLF line endings for better compatibility
      const utf8Subject = `=?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`;
      const message = [
        `To: ${recipient}`,
        `Subject: ${utf8Subject}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        content,
      ].join('\r\n');

      const base64EncodedEmail = btoa(unescape(encodeURIComponent(message)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${profile.googleAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          raw: base64EncodedEmail,
        }),
      });

      if (response.status === 401) {
        throw new Error('Gmail session expired. Please go to Admin Dashboard and click "Connected" to refresh your Gmail connection.');
      }

      if (!response.ok) {
        const errorData = await response.json();
        const errorMessage = errorData.error?.message || '';
        
        if (errorMessage.includes('Gmail API has not been used')) {
          throw new Error('Gmail API is disabled. Please enable it here: https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=617032853110');
        }
        
        throw new Error(errorMessage || 'Failed to send email');
      }

      setStatus({ type: 'success', message: 'Email sent successfully via Gmail!' });
      
      // Keep showing the success state for 3 seconds before closing
      setTimeout(() => {
        onClose();
        // Reset state for next time after modal animation finishes
        setTimeout(() => {
          setStatus(null);
          setRecipient('');
        }, 500);
      }, 3000);
    } catch (error: any) {
      console.error('Error sending email:', error);
      setStatus({ type: 'error', message: error.message || 'Failed to send email.' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-[#0a0a0a] border border-[#222] w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-[#222] flex items-center justify-between bg-gradient-to-r from-[#00ff00]/10 to-transparent">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#00ff00]/20 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-[#00ff00]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">AI Email Draft</h3>
                  <p className="text-xs text-gray-500 uppercase tracking-widest">
                    {profile?.isGmailConnected ? 'Direct Gmail Sending Enabled' : 'Ready to send'}
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 relative">
              <AnimatePresence>
                {status?.type === 'success' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-10 bg-[#0a0a0a] flex flex-col items-center justify-center text-center p-6"
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', damping: 12 }}
                      className="w-20 h-20 bg-[#00ff00]/20 rounded-full flex items-center justify-center mb-4"
                    >
                      <Check className="w-10 h-10 text-[#00ff00]" />
                    </motion.div>
                    <h4 className="text-xl font-bold text-white mb-2">Email Sent!</h4>
                    <p className="text-sm text-gray-500">Your message has been delivered via Gmail.</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {status?.type === 'error' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="p-3 rounded-xl flex items-center gap-3 text-xs font-bold uppercase tracking-widest border bg-red-500/10 border-red-500/30 text-red-500"
                >
                  <AlertCircle className="w-4 h-4" />
                  {status.message}
                </motion.div>
              )}

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Recipient</label>
                <input
                  type="email"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="example@email.com"
                  className="w-full bg-[#111] border border-[#222] rounded-xl py-3 px-4 text-white focus:outline-none focus:border-[#00ff00] transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-[#111] border border-[#222] rounded-xl py-3 px-4 text-white focus:outline-none focus:border-[#00ff00] transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Body</label>
                <textarea
                  value={content}
                  readOnly
                  className="w-full h-64 bg-[#111] border border-[#222] rounded-xl py-3 px-4 text-white focus:outline-none resize-none font-mono text-sm"
                />
              </div>
            </div>

            <div className="p-6 bg-[#111] border-t border-[#222] flex items-center justify-between gap-4">
              <button
                onClick={handleCopy}
                className="flex items-center gap-2 px-6 py-3 rounded-xl border border-[#222] text-gray-400 hover:text-white hover:border-gray-600 transition-all"
              >
                {copied ? <Check className="w-4 h-4 text-[#00ff00]" /> : <Copy className="w-4 h-4" />}
                <span className="text-sm font-medium">{copied ? 'Copied!' : 'Copy Draft'}</span>
              </button>
              
              <div className="flex-1 flex gap-2">
                <button
                  onClick={handleOpenClient}
                  className="flex-1 flex items-center justify-center gap-2 bg-[#1a1a1a] border border-[#333] text-white px-4 py-3 rounded-xl font-bold hover:bg-[#222] transition-all"
                >
                  <Mail className="w-4 h-4" />
                  <span className="text-xs uppercase tracking-widest">Client</span>
                </button>

                <button
                  onClick={handleSendViaGmail}
                  disabled={isSending}
                  className="flex-[2] flex items-center justify-center gap-2 bg-[#00ff00] text-black px-6 py-3 rounded-xl font-bold hover:bg-[#00cc00] transition-all shadow-[0_0_20px_rgba(0,255,0,0.2)] disabled:opacity-50"
                >
                  {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span className="text-xs uppercase tracking-widest">{isSending ? 'Sending...' : 'Send via Gmail'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
