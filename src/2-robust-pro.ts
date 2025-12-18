/**
 * ✅ DEMO: ROBUST ENGINEERING APPROACH
 * ----------------------------------
 * Features:
 * 1. JSON Schema Enforcement: Guarantees valid data for your database.
 * 2. System Instructions: Sets the persona to "Customs Broker".
 * 3. Chain of Thought: Forces the AI to explain 'reasoning' before deciding.
 * 4. Token Optimized: Short user prompts, strict schema.
 */
import fetch from "node-fetch";
if (!global.fetch) {
  (global as any).fetch = fetch;
  (global as any).Headers = (fetch as any).Headers;
  (global as any).Request = (fetch as any).Request;
  (global as any).Response = (fetch as any).Response;
}
import { GoogleGenerativeAI, SchemaType, Schema } from "@google/generative-ai";
import * as dotenv from "dotenv";
dotenv.config();

// 1. Define the exact shape of data we want back
const responseSchema: Schema = {
  description: "HS Code classification result",
  type: SchemaType.OBJECT,
  properties: {
    hs_code: {
      type: SchemaType.STRING,
      description: "The 6-digit Harmonized System code (e.g., 0901.21)",
      nullable: false,
    },
    classification_name: {
      type: SchemaType.STRING,
      description: "Official heading name",
      nullable: false,
    },
    reasoning: {
      type: SchemaType.STRING,
      description: "Brief logic based on material/function/state",
      nullable: false,
    },
    confidence: {
      type: SchemaType.STRING,
      format: "enum",
      description: "Confidence level of classification",
      enum: ["high", "medium", "low"],
      nullable: false,
    },
  },
  required: ["hs_code", "classification_name", "reasoning", "confidence"],
};

// 2. The Expert System Prompt
const SYSTEM_PROMPT = `
You are an expert International Customs Broker using the 2022 Harmonized System.
Rules:
1. Analyze material, function, and state.
2. If vague, mark confidence as 'low'.
3. Follow General Rules of Interpretation (GRI).
`;

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || "");

async function getHSCodeProfessional(product: string) {
  const model = genAI.getGenerativeModel({
    model: "gemini-flash-latest", // Faster, cheaper
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: responseSchema,
      temperature: 0.1, // Low temperature = more deterministic/factual
    },
  });

  console.log(`\n--- Analyzing (Professional): "${product}" ---`);

  try {
    const result = await model.generateContent(`Classify: ${product}`);

    // Guaranteed to be valid JSON
    const data = JSON.parse(result.response.text());

    // Output clean object
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Classification failed:", error);
  }
}

// Run Examples
(async () => {
  await getHSCodeProfessional("Leather Handbag"); // High confidence
  await getHSCodeProfessional("Weird blue widget thing"); // Low confidence
})();
