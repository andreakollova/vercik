
import React, { useState, useEffect } from 'react';
import { DailyDigest, AppTab, DigestSection } from '../types';
import { getDigestById, saveDigest, getSelectedTopicIds, getUserProfile, deleteDigest, isInsightSaved, saveInsight, removeInsight } from '../services/storageService';
import { generateDailyDigest, generateAdditionalSections, explainTerm } from '../services/geminiService';
import DigestCard from '../components/DigestCard';
import ChatModal from '../components/ChatModal';
import { SnakeGame } from '../components/SnakeGame'; 
import { SparklesIcon } from '../components/Icons';
import { PERSONA_UI_DATA } from '../constants';

interface DigestPageProps {
  changeTab: (tab: AppTab) => void;
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  onProfileUpdate?: () => void;
  validateAccess?: (action: () => void) => void;
  resetTrigger?: number;
}

const DigestPage: React.FC<DigestPageProps> = ({ changeTab, autoStart, onAutoStartConsumed, onProfileUpdate, validateAccess, resetTrigger }) => {
  const [digest, setDigest] = useState<DailyDigest | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<string>('');
  const [hasGeneratedToday, setHasGeneratedToday] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeChatSection, setActiveChatSection] = useState<DigestSection | null>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [profile, setProfile] = useState(getUserProfile());
  const [fadeProp, setFadeProp] = useState('opacity-100 translate-y-0');
  const [encyclopediaTerm, setEncyclopediaTerm] = useState<string | null>(null);
  const [encyclopediaContent, setEncyclopediaContent] = useState<string | null>(null);
  const [lastSave, setLastSave] = useState(0);

  useEffect(() => {
    const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
            const now = new Date();
            if (now.toDateString() !== currentDate.toDateString()) {
                setCurrentDate(now);
                const todayId = now.toISOString().split('T')[0];
                const existing = getDigestById(todayId);
                setDigest(existing || null);
            }
        }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [currentDate]);

  useEffect(() => {
    const todayId = new Date().toISOString().split('T')[0];
    const existing = getDigestById(todayId);
    if (existing) {
      if (!autoStart) setDigest(existing);
      setHasGeneratedToday(true);
    }
    setProfile(getUserProfile());
  }, [lastSave]);

  useEffect(() => {
    if (resetTrigger && resetTrigger > 0) {
        setDigest(null);
        setLoading(false);
        setError(null);
    }
  }, [resetTrigger]);

  useEffect(() => {
    if (!loading) return;
    const messages = ["Pripravujem spojenie so serverom...", "Sťahujem najnovšie články...", "Analýza obsahu prebieha...", "Finalizujem váš prehľad..."];
    let i = 0;
    setLoadingStep(messages[0]);
    const interval = setInterval(() => {
      setFadeProp('opacity-0');
      setTimeout(() => {
        i = (i + 1) % messages.length;
        setLoadingStep(messages[i]);
        setFadeProp('opacity-100');
      }, 500);
    }, 4000);
    return () => clearInterval(interval);
  }, [loading]);

  const handleGenerate = async () => {
    const topics = getSelectedTopicIds();
    if (topics.length === 0) { changeTab(AppTab.SETTINGS); return; }
    
    setLoading(true);
    setError(null);
    try {
      const isRegeneration = hasGeneratedToday;
      const newDigest = await generateDailyDigest(topics, profile.selectedPersona, isRegeneration);
      saveDigest(newDigest);
      setDigest(newDigest);
      setHasGeneratedToday(true);
      onProfileUpdate && onProfileUpdate();
    } catch (err: any) {
      setError(err.message || "Nepodarilo sa vytvoriť prehľad. Skontrolujte pripojenie.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateMore = async () => {
    const topics = getSelectedTopicIds();
    if (!digest || loadingMore) return;
    setLoadingMore(true);
    try {
      const newSections = await generateAdditionalSections(topics, digest.sections, profile.selectedPersona);
      if (newSections.length > 0) {
        const updatedDigest = { ...digest, sections: [...digest.sections, ...newSections] };
        saveDigest(updatedDigest);
        setDigest(updatedDigest);
      }
    } catch (e: any) { alert("Nepodarilo sa načítať ďalšie témy."); } finally { setLoadingMore(false); }
  };

  const handleReset = () => { if (digest) { deleteDigest(digest.id); setDigest(null); } };

  const handleToggleSave = (section: DigestSection) => {
    if (!digest) return;
    const id = `${digest.id}-${section.title.substring(0, 10).replace(/\s+/g, '')}`;
    if (isInsightSaved(section.title, digest.id)) removeInsight(id);
    else saveInsight(section, digest.id, digest.date);
    setLastSave(Date.now());
  };

  const handleTagClick = async (tag: string) => {
    setEncyclopediaTerm(tag);
    setEncyclopediaContent(null);
    try {
      const text = await explainTerm(tag, profile.selectedPersona);
      setEncyclopediaContent(text);
    } catch (e) { setEncyclopediaContent("Nepodarilo sa získať vysvetlenie."); }
  };

  useEffect(() => {
    if (autoStart) {
        handleGenerate();
        if (onAutoStartConsumed) onAutoStartConsumed();
    }
  }, [autoStart]);

  const formattedDate = currentDate.toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'long' });

  if (loading) {
    return (
      <div className="absolute inset-0 flex items-center justify-center w-full overflow-hidden bg-white dark:bg-slate-950">
        <SnakeGame />
        <div className="relative z-10 flex flex-col items-center p-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-3xl shadow-2xl border border-white/20">
            <div className="w-12 h-12 border-4 border-[#6466f1] rounded-full border-t-transparent animate-spin mb-4"></div>
            <p className={`text-xs font-bold text-slate-500 transition-opacity duration-500 ${fadeProp}`}>{loadingStep}</p>
        </div>
      </div>
    );
  }

  if (!digest) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 text-center animate-in fade-in duration-700">
        <span className="text-[10px] font-bold text-[#6466f1] uppercase tracking-widest mb-2">{formattedDate}</span>
        <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-2">Denno</h1>
        <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-[240px]">Váš inteligentný sprievodca správami je pripravený.</p>
        {error && <div className="mb-6 p-4 bg-red-50 text-red-600 text-xs rounded-xl border border-red-100">{error}</div>}
        <button onClick={handleGenerate} className="w-full max-w-sm bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold py-5 rounded-2xl shadow-xl flex items-center justify-center gap-3 active:scale-95 transition-all">
          <SparklesIcon className="w-5 h-5 text-indigo-400" />
          Vygenerovať môj prehľad
        </button>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in duration-500 min-h-full pb-32">
      <div className="px-6 py-8 space-y-8">
          <div className="flex flex-col gap-1">
             <p className="text-[10px] font-bold text-[#6466f1] uppercase tracking-widest">{formattedDate}</p>
             <h1 className="text-3xl font-black text-slate-900 dark:text-white leading-none">{digest.mainTitle}</h1>
          </div>
          <div className="bg-indigo-600 rounded-2xl p-6 text-white shadow-lg shadow-indigo-500/20">
              <p className="text-lg font-medium leading-relaxed italic opacity-90">"{digest.oneSentenceOverview}"</p>
          </div>
          <div className="space-y-6">
              {digest.sections.map((section, index) => (
                  <DigestCard key={index} section={section} index={index} onAskMore={(s) => setActiveChatSection(s)} onTagClick={handleTagClick} onToggleSave={handleToggleSave} isSaved={isInsightSaved(section.title, digest.id)} />
              ))}
          </div>
          <div className="flex flex-col gap-4">
              <button onClick={handleGenerateMore} disabled={loadingMore} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#6466f1] font-bold py-4 rounded-xl shadow-sm disabled:opacity-50">
                  {loadingMore ? "Načítavam..." : "Načítať ďalšie témy"}
              </button>
              <button onClick={handleReset} className="w-full py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Vymazať tento prehľad</button>
          </div>
      </div>
      {activeChatSection && <ChatModal section={activeChatSection} onClose={() => setActiveChatSection(null)} />}
    </div>
  );
};

export default DigestPage;
