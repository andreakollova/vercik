
import { Article } from '../types';
import { AVAILABLE_TOPICS } from '../constants';
import { CapacitorHttp } from '@capacitor/core';

export const fetchTextWithFallback = async (url: string): Promise<string | null> => {
  try {
    // Na iPhone používame natívny bridge (obchádza CORS/ATS)
    const response = await CapacitorHttp.get({
      url,
      headers: { 'Accept': 'application/xml, text/xml, */*' }
    });
    if (response.status === 200) return response.data;
    return null;
  } catch (e) {
    // Fallback na serverový proxy (Vercel by tu mohol mať vlastný endpoint ak treba)
    try {
      const res = await fetch(`https://corsproxy.io/?${encodeURIComponent(url)}`);
      return res.ok ? await res.text() : null;
    } catch {
      return null;
    }
  }
};

const parseXML = (xmlText: string, sourceName: string): Article[] => {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "text/xml");
  const items = Array.from(xmlDoc.querySelectorAll("item, entry"));
  
  return items.slice(0, 8).map(node => ({
    title: node.querySelector("title")?.textContent?.trim() || "",
    summary: (node.querySelector("description, summary")?.textContent || "").replace(/<[^>]*>?/gm, '').substring(0, 250),
    link: node.querySelector("link")?.textContent || node.querySelector("link")?.getAttribute("href") || "",
    published: new Date().toISOString(),
    source: sourceName
  })).filter(a => a.title);
};

export const fetchArticlesForTopics = async (topicIds: string[]): Promise<Article[]> => {
  const allArticles: Article[] = [];
  const selectedTopics = AVAILABLE_TOPICS.filter(t => topicIds.includes(t.id));

  for (const topic of selectedTopics) {
    for (const url of topic.rssUrls.slice(0, 2)) {
      const content = await fetchTextWithFallback(url);
      if (content) allArticles.push(...parseXML(content, topic.name));
    }
  }
  return Array.from(new Map(allArticles.map(item => [item.title, item])).values());
};
