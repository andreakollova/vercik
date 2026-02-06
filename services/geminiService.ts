
import { DailyDigest, DigestSection, PersonaType, LearningPack } from '../types';
import { getSystemInstructionContent, AVAILABLE_TOPICS } from '../constants';

export const generateDailyDigest = async (topicIds: string[], persona: PersonaType, isRegeneration?: boolean): Promise<DailyDigest> => {
  // Pripravíme URL adresy pre backend
  const selectedTopics = AVAILABLE_TOPICS.filter(t => topicIds.includes(t.id));
  const topicUrls = selectedTopics.map(t => ({ name: t.name, url: t.rssUrls[0] })); // Berieme prvý RSS link z každej témy

  const response = await fetch('/api/digest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicUrls,
      persona,
      instruction: getSystemInstructionContent(persona) + (isRegeneration ? " (Tento prehľad je regenerovaný, skús iné témy)" : "")
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error || "Chyba servera pri generovaní prehľadu.");
  }

  const json = await response.json();
  return {
    id: new Date().toISOString().split('T')[0],
    date: new Date().toISOString(),
    mainTitle: json.mainTitle,
    oneSentenceOverview: json.oneSentenceOverview,
    busyRead: json.busyRead,
    sections: (json.sections || []).map((s: any) => ({ ...s, tags: s.tags || ["Novinka"] })),
    sourceArticles: json.sourceArticles || [],
    createdAt: Date.now(),
    personaUsed: persona
  };
};

export const generateAdditionalSections = async (topicIds: string[], existingSections: DigestSection[], persona: PersonaType): Promise<DigestSection[]> => {
  const selectedTopics = AVAILABLE_TOPICS.filter(t => topicIds.includes(t.id));
  const topicUrls = selectedTopics.map(t => ({ name: t.name, url: t.rssUrls[0] }));

  const response = await fetch('/api/digest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicUrls,
      persona,
      instruction: `Vytvor 3 úplne nové sekcie správ, ktoré nie sú o: ${existingSections.map(s => s.title).join(', ')}. JSON format: {"sections": [...]}`
    })
  });

  if (!response.ok) throw new Error("Chyba pri generovaní ďalšieho obsahu.");
  const json = await response.json();
  return json.sections || [];
};

export const chatWithAi = async (message: string, section: DigestSection, onChunk: (text: string) => void) => {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      systemInstruction: `Si expert na tému: ${section.title}. Odpovedaj stručne slovensky.`
    })
  });

  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value));
  }
};

export const generateLearningPack = async (topic: string, persona: PersonaType): Promise<LearningPack> => {
    const response = await fetch('/api/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            topicUrls: [],
            persona,
            instruction: `Vytvor rýchlokurz na tému "${topic}" v slovenčine (JSON). Objekt: topic, definition, history, keyConcepts, futureOutlook, quizQuestion.`
        })
    });
    return await response.json();
};

export const explainTerm = async (term: string, persona: PersonaType): Promise<string> => {
  const res = await fetch('/api/digest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topicUrls: [], persona, instruction: `Vysvetli termín: ${term}. JSON: {"text": "vysvetlenie"}` })
  });
  const data = await res.json();
  return data.text || JSON.stringify(data);
};

export const summarizeUrl = async (url: string, persona: PersonaType): Promise<string> => {
  const res = await fetch('/api/digest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      topicUrls: [], 
      persona, 
      instruction: `Zhrň obsah URL: ${url}. JSON: {"text": "zhrnutie"}` 
    })
  });
  const data = await res.json();
  return data.text || "Nepodarilo sa spracovať odkaz.";
};
