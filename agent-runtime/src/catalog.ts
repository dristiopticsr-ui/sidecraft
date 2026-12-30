export type BrevimoFeature = {
  name: string;
  purpose: string;
  path: string;
  keywords: readonly string[];
};

export const BREVIMO_FEATURES: readonly BrevimoFeature[] = [
  {
    name: "Filex AI",
    purpose: "General AI assistant for questions, explanations and file-related help.",
    path: "/ai",
    keywords: ["assistant", "chat", "question", "file", "explain"]
  },
  {
    name: "Creator Studio",
    purpose: "Create prompts, captions, scripts, hooks, titles and product copy.",
    path: "/creator",
    keywords: ["content", "caption", "script", "social", "marketing", "prompt"]
  },
  {
    name: "Flow Studio",
    purpose: "Turn an idea or prompt into a structured workflow.",
    path: "/flow",
    keywords: ["workflow", "flow", "steps", "process"]
  },
  {
    name: "Unmess AI",
    purpose: "Rewrite and clarify messy text.",
    path: "/unmess-ai",
    keywords: ["rewrite", "clean", "text", "grammar"]
  },
  {
    name: "X-Ray",
    purpose: "Inspect and analyse text.",
    path: "/xray",
    keywords: ["analyse", "analysis", "inspect", "text"]
  },
  {
    name: "Smart Compare",
    purpose: "Compare options against budget and priorities.",
    path: "/compare",
    keywords: ["compare", "comparison", "options", "budget"]
  },
  {
    name: "Photo-to-Excel",
    purpose: "Extract table-like information from an image into spreadsheet data.",
    path: "/tools/photo-to-excel",
    keywords: ["photo", "excel", "table", "spreadsheet", "image"]
  },
  {
    name: "Passport Photo Maker",
    purpose: "Prepare passport-style photos.",
    path: "/tools/passport-photo",
    keywords: ["passport", "photo", "id"]
  },
  {
    name: "PDF Toolkit",
    purpose: "Work with PDF files using private browser-side tools.",
    path: "/tools/pdf-toolkit",
    keywords: ["pdf", "merge", "split", "document"]
  },
  {
    name: "UPI QR Poster",
    purpose: "Create a UPI QR poster.",
    path: "/tools/upi-qr-poster",
    keywords: ["upi", "qr", "payment", "poster"]
  },
  {
    name: "Paper AI",
    purpose: "Create and work with paper-style writing.",
    path: "/paper-ai",
    keywords: ["paper", "writing", "typewriter", "document"]
  }
];

export function findBrevimoFeatures(query: string): BrevimoFeature[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return BREVIMO_FEATURES.slice(0, 6);

  const matches = BREVIMO_FEATURES.filter((feature) => {
    const searchable = [
      feature.name,
      feature.purpose,
      feature.path,
      ...feature.keywords
    ].join(" ").toLowerCase();

    return searchable.includes(normalized) ||
      normalized.split(/\s+/).some((part) => part.length > 2 && searchable.includes(part));
  });

  return matches.length ? matches : BREVIMO_FEATURES.slice(0, 6);
}