// The industries offered wherever one is chosen: a company, a project, the ones a person is interested in. The one list; the app
// imports this same file. An industry stays free text, so anything typed or saved before is kept as it is; `also` only lets an older
// or shorter way to write one ("Health", "IT Services") count as the same.
const LIST = [
  ["Consumer goods", "consumer and goods", "consumer", "fmcg", "cpg", "food and beverage", "food"], ["Retail", "e-commerce", "ecommerce", "online retail"],
  ["Banking and finance", "finance", "financial services", "banking", "fintech", "investment", "payments"], ["Insurance", "insurtech"],
  ["Healthcare", "health", "health care", "healthtech", "medical", "hospitals"], ["Pharma", "pharmaceuticals", "pharmaceutical", "biotech", "life sciences"],
  ["Education", "edtech", "e-learning", "higher education"], ["Manufacturing", "industrial", "engineering and manufacturing"],
  ["Logistics", "supply chain", "transport", "transportation", "shipping", "logistics and supply chain"], ["Energy", "utilities", "oil and gas", "renewables", "power"],
  ["Telecom", "telecommunications", "telco"], ["Media", "entertainment", "media and entertainment", "publishing", "advertising", "gaming"],
  ["Travel", "hospitality", "tourism", "airlines", "travel and hospitality"], ["Public sector", "government", "defence", "defense"],
  ["Real estate", "property", "construction", "proptech"], ["Software", "it services", "information technology", "it", "technology", "tech", "saas", "software and it"],
  ["Agriculture", "farming", "agritech"], ["Automotive", "automobile", "cars"], ["Non-profit", "nonprofit", "ngo", "charity"], ["Other"],
];
export const INDUSTRIES = LIST.map(([name]) => name);
const plain = (text) => text.toLowerCase().replace(/&/g, " and ").replace(/\s+/g, " ").trim();
const BY = new Map(LIST.flatMap(([name, ...also]) => [plain(name), ...also].map((w) => [w, name])));
/** The name in the list for this text, or the text itself when the list has none like it. */
export const industryOf = (text) => (typeof text === "string" && text.trim() ? BY.get(plain(text)) || text.trim() : "");
