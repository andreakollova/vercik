
import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { DigestSection } from '../types';
import { chatWithAi } from '../services/geminiService';
import { SendIcon, XIcon, UserIcon, BotIcon } from './Icons';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

const ChatModal: React.FC<{ section: DigestSection; onClose: () => void }> = ({ section, onClose }) => {
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'model', text: `Ahoj! Zaujala ťa téma "${section.title}"?` }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { scrollRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userText = input;
    setInput('');
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', text: userText }]);
    setLoading(true);

    const botMsgId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: botMsgId, role: 'model', text: '' }]);

    try {
      await chatWithAi(userText, section, (chunk) => {
        setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, text: m.text + chunk } : m));
      });
    } catch (e) {
      setMessages(prev => [...prev, { id: 'err', role: 'model', text: 'Chyba spojenia.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 w-full max-w-md h-[80vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        <div className="p-4 border-b dark:border-slate-800 flex justify-between items-center">
          <h3 className="font-bold text-sm truncate">{section.title}</h3>
          <button onClick={onClose} className="p-2"><XIcon className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map(m => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`p-3 rounded-xl text-sm ${m.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                <ReactMarkdown>{m.text}</ReactMarkdown>
              </div>
            </div>
          ))}
          <div ref={scrollRef} />
        </div>
        <div className="p-4 border-t dark:border-slate-800 flex gap-2">
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} className="flex-1 bg-slate-100 dark:bg-slate-950 p-3 rounded-xl outline-none" placeholder="Opýtaj sa..." />
          <button onClick={handleSend} className="p-3 bg-indigo-600 text-white rounded-xl"><SendIcon className="w-5 h-5" /></button>
        </div>
      </div>
    </div>
  );
};

export default ChatModal;
