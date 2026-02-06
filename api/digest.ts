
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });

export const config = {
  maxDuration: 60,
};

async function fetchAndParseRSS(url: string, sourceName: string) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'DennoAI-Vercel/1.0' },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return [];
    const text = await res.text();
    
    const items = text.split(/<item>|<entry>/).slice(1, 10);
    return items.map(item => {
      const titleMatch = item.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      const descMatch = item.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>|<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/);
      const linkMatch = item.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>|<link.*?href="([\s\S]*?)"/);
      
      const title = titleMatch ? titleMatch[1] : "";
      const description = descMatch ? (descMatch[1] || descMatch[2] || "") : "";
      const link = linkMatch ? (linkMatch[1] || linkMatch[2] || "") : "";
      
      return {
        title: title.replace(/<[^>]*>?/gm, '').trim(),
        summary: description.replace(/<[^>]*>?/gm, '').substring(0, 400).trim(),
        link: link.trim(),
        source: sourceName
      };
    }).filter(a => a.title.length > 5);
  } catch (e) {
    return [];
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { topicUrls, persona, instruction } = req.body;

  try {
    const rssPromises = topicUrls.map((t: any) => fetchAndParseRSS(t.url, t.name));
    const nestedArticles = await Promise.all(rssPromises);
    const allArticles = nestedArticles.flat().slice(0, 30);

    if (allArticles.length === 0) {
      return res.status(500).json({ error: "Nepodarilo sa stiahnuť správy z RSS." });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{ parts: [{ text: `Vytvor denný prehľad dňa v slovenčine (JSON).
      POUŽI TIETO ČLÁNKY: ${JSON.stringify(allArticles)}` }] }],
      config: {
        systemInstruction: instruction,
        temperature: 0.7,
        responseMimeType: "application/json"
      }
    });

    let result;
    try {
      result = JSON.parse(response.text);
    } catch (e) {
      // Fallback pre prípad, že Gemini nevráti čistý JSON
      const cleanText = response.text.substring(response.text.indexOf('{'), response.text.lastIndexOf('}') + 1);
      result = JSON.parse(cleanText);
    }

    return res.status(200).json({ ...result, sourceArticles: allArticles });
  } catch (error: any) {
    console.error("Critical API Error:", error);
    return res.status(500).json({ error: "AI servis momentálne nie je dostupný. Skúste neskôr." });
  }
}
