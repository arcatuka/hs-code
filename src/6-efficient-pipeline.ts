// --- Polyfill for Node < 18 ---
import fetch from "node-fetch";
if (!global.fetch) {
  (global as any).fetch = fetch;
  (global as any).Headers = (fetch as any).Headers;
  (global as any).Request = (fetch as any).Request;
  (global as any).Response = (fetch as any).Response;
}
// ------------------------------

import { GoogleGenerativeAI, SchemaType, Schema } from "@google/generative-ai";
import * as dotenv from "dotenv";
dotenv.config();

// --- 1. THE "VERIFIED" DATABASE ---
// Imagine this is your SQL Database of past approved shipments.
const VERIFIED_DB = [
  {
    id: "hist_001",
    product_name: "Men's Cotton T-Shirt", // Exact string
    hs_code: "6109.10",
    desc: "T-shirts, singlets and other vests, knitted or crocheted: Of cotton",
  },
  {
    id: "hist_002",
    product_name: "Leather Handbag",
    hs_code: "4202.21",
    desc: "Handbags with outer surface of leather",
  },
  {
    id: "hist_003",
    product_name: "Ceramic Mug",
    hs_code: "6912.00",
    desc: "Ceramic tableware, kitchenware, other toilet articles",
  },
];

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || "");
const embeddingModel = genAI.getGenerativeModel({
  model: "gemini-1.5-flash-001",
});

// ✅ 2. THE GENERATION MODEL (Must be gemini-1.5-flash)
// This is used for Layer 3 (Reasoning)
const genModel = genAI.getGenerativeModel({
  model: "gemini-1.5-flash", // Use the alias
  generationConfig: {
    responseMimeType: "application/json", // Forces JSON output
    temperature: 0.1, // Low temperature for consistent classification
  },
});
// Helper: Cosine Similarity
function cosineSimilarity(vecA: number[], vecB: number[]) {
  const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
  const magA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  return dotProduct / (magA * magB);
}

// Helper: Get Vector
async function getVector(text: string) {
  const result = await embeddingModel.embedContent(text);
  return result.embedding.values;
}

export async function smartClassify(userInput: string) {
  console.log(`\n🚀 Processing: "${userInput}"`);

  // =========================================================
  // LAYER 1: EXACT MATCH (Zero Cost, Zero Latency)
  // =========================================================
  const exactMatch = VERIFIED_DB.find(
    (item) => item.product_name.toLowerCase() === userInput.toLowerCase()
  );

  if (exactMatch) {
    console.log("   ✅ HIT: Layer 1 (Exact Database Match)");
    console.log(`      -> Returning Cached Code: ${exactMatch.hs_code}`);
    return exactMatch.hs_code; // EXIT HERE! No AI used.
  }

  // =========================================================
  // LAYER 2: SEMANTIC SEARCH (Low Cost)
  // =========================================================
  console.log("   ⚠️ MISS: Layer 1. Trying Layer 2 (Vector Search)...");

  // A. Vectorize User Input
  const userVector = await getVector(userInput);

  // B. Vectorize DB (In production, these are pre-calculated!)
  const dbCandidates = await Promise.all(
    VERIFIED_DB.map(async (item) => ({
      ...item,
      vector: await getVector(item.desc + " " + item.product_name),
    }))
  );

  // C. Find Similarity
  const sorted = dbCandidates
    .map((item) => ({
      ...item,
      score: cosineSimilarity(userVector, item.vector),
    }))
    .sort((a, b) => b.score - a.score);

  const bestMatch = sorted[0];
  console.log(
    `      -> Best Semantic Match: "${
      bestMatch.product_name
    }" (Score: ${bestMatch.score.toFixed(4)})`
  );

  // D. THE THRESHOLD CHECK
  // If match is > 90% similar, we assume it's the same thing with a typo or synonym.
  if (bestMatch.score > 0.9) {
    console.log("   ✅ HIT: Layer 2 (High Confidence Semantic Match)");
    console.log("      -> Trusting DB context. Skipping GenAI.");
    console.log(`      -> Returning Code: ${bestMatch.hs_code}`);
    return bestMatch.hs_code; // EXIT HERE! Cheap embedding only.
  }

  // =========================================================
  // LAYER 3: GENERATIVE AI (Higher Cost)
  // =========================================================
  // If we reach here, the product is new or vague.
  console.log(
    "   ⚠️ MISS: Layer 2 (Score too low). Invoking Layer 3 (Gemini Agent)..."
  );

  const prompt = `
    Product: "${userInput}"
    Similar Historical Items:
    ${sorted
      .slice(0, 2)
      .map((i) => `- ${i.product_name} (${i.hs_code})`)
      .join("\n")}
    
    Task: The historical items are NOT good enough matches. 
    Analyze the product and assign the correct HS code based on your general knowledge.
    Return JSON: { "hs_code": "...", "reasoning": "..." }
  `;

  const result = await genModel.generateContent(prompt);
  const text = result.response.text();

  console.log("   🤖 AI RESULT:");
  console.log("      " + text);
}

// Run Demo
if (require.main === module) {
  (async () => {
    // 1. Exact Match (Fastest)
    await smartClassify("Men's Cotton T-Shirt");

    // 2. High Confidence Semantics (Fast)
    // "Mug made of ceramic" is not in DB, but "Ceramic Mug" is.
    // Score should be ~0.95 -> Skips Generative AI.
    await smartClassify("Mug made of ceramic");

    // 3. Low Confidence / New Item (Slowest)
    // "Live Lobster" is totally different from shirts/mugs.
    // Score will be low (< 0.5) -> Triggers Generative AI.
    await smartClassify("Live Lobster");
  })();
}
