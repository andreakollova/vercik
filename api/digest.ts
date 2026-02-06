
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const config = {
  maxDuration: 60,
};

// Pomocná funkcia na sťahovanie a základné parsovanie RSS na serveri
async function fetchAndParseRSS(url: string, sourceName: string) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'DennoAI-Backend/1.0' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return [];
    const text = await res.text();
    
    // Jednoduché parsovanie pomocou regexu (spoľahlivé pre serverless bez veľkých knižníc)
    const items = text.split(/<item>|<entry>/).slice(1, 6); // Max 5 správ z jedného zdroja
    return items.map(item => {
      const title = item.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/)?.[1] || "";
      const description = item.match(/<description>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/description>|<summary>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/summary>/)?.[1] || "";
      const link = item.match(/<link>(.*?)<\/link>|<link.*?href="(.*?)"/)?.[1] || item.match(/<link.*?href="(.*?)"/)?.[2] || "";
      
      return {
        title: title.replace(/<[^>]*>?/gm, '').trim(),
        summary: description.replace(/<[^>]*>?/gm, '').substring(0, 300).trim(),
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
    // 1. Sťahujeme správy paralelne na serveri
    const rssPromises = topicUrls.map((t: any) => fetchAndParseRSS(t.url, t.name));
    const nestedArticles = await Promise.all(rssPromises);
    const allArticles = nestedArticles.flat();

    if (allArticles.length === 0) {
      return res.status(500).json({ error: "Nepodarilo sa stiahnuť žiadne správy z RSS zdrojov." });
    }

    // 2. Posielame správy do Gemini
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{ parts: [{ text: `Vytvor denný prehľad v slovenčine (JSON). Použi tieto články:\n${JSON.stringify(allArticles)}` }] }],
      config: {
        systemInstruction: instruction,
        temperature: 0.7,
        responseMimeType: "application/json"
      }
    });

    const result = JSON.parse(response.text);
    // Pridáme články do výsledku, aby ich mobil mohol zobraziť v zdrojoch
    return res.status(200).json({ ...result, sourceArticles: allArticles });
  } catch (error: any) {
    console.error("Backend Error:", error);
    return res.status(500).json({ error: error.message });
  }
}
