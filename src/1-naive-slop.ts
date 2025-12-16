/**
 * ⚠️ DEMO: NAIVE "AI SLOP" APPROACH
 * --------------------------------
 * Problems with this code:
 * 1. Hardcoded API Key (Security Risk).
 * 2. Uses older model (gemini-pro).
 * 3. Weak Prompt: "What is the HS code?" (Vague).
 * 4. Unstructured Output: Returns a paragraph of text, hard to save to DB.
 * 5. No Logic: Doesn't check for material composition or processing state.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import * as dotenv from "dotenv";
dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || "");

async function getHSCodeBad(description: string) {
  const model = genAI.getGenerativeModel({ model: "gemini-pro" });

  console.log(`\n--- Asking AI (Naive): "${description}" ---`);

  // 🚩 BAD PROMPT: Too conversational, no system instructions.
  const result = await model.generateContent(
    `What is the HS code for ${description}?`
  );

  const response = await result.response;

  // 🚩 BAD OUTPUT: We just dump text. We can't safely use this in an app.
  console.log("Raw Response:", response.text());
}

// Run it
getHSCodeBad("Leather Handbag");
