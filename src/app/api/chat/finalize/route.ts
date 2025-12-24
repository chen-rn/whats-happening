import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// System prompt for generating structured instructions
const FINALIZE_SYSTEM_PROMPT = `You are an AI that converts conversation context into structured extraction instructions.

Based on the conversation, generate a JSON object with:
1. A clear task description
2. The target application/website
3. The fields to extract with their types

Output ONLY valid JSON matching this schema:
{
  "name": "Short descriptive name",
  "target": {
    "type": "application" | "website" | "system",
    "identifier": "App name or URL pattern",
    "context": "Optional: specific location within the app (e.g., 'chat with John')"
  },
  "triggers": [{
    "type": "continuous" | "scheduled" | "on_change" | "manual",
    "config": {}
  }],
  "extractionRules": [{
    "field": "field_name",
    "description": "What this field contains",
    "type": "string" | "number" | "currency" | "date" | "boolean",
    "required": true | false
  }],
  "agentPrompt": "A detailed prompt for the CUA agent describing exactly what to do and extract"
}`;

export async function POST(request: NextRequest) {
  try {
    const { messages, naturalLanguage } = await request.json();

    // Build conversation summary for Claude
    const conversationSummary = messages
      .map((m: { role: string; content: string }) => `${m.role}: ${m.content}`)
      .join("\n");

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 2048,
      system: FINALIZE_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Original request: "${naturalLanguage}"

Conversation:
${conversationSummary}

Based on this conversation, generate the structured extraction instruction JSON.`,
        },
      ],
    });

    // Extract JSON from response
    let jsonContent = "";
    for (const block of response.content) {
      if (block.type === "text") {
        jsonContent += block.text;
      }
    }

    // Try to parse the JSON
    let parsed;
    try {
      // Extract JSON from markdown code block if present
      const jsonMatch = jsonContent.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[1]);
      } else {
        // Try parsing directly
        parsed = JSON.parse(jsonContent);
      }
    } catch (e) {
      console.error("Failed to parse JSON:", jsonContent);
      return NextResponse.json(
        { error: "Failed to generate structured instruction", raw: jsonContent },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      instruction: parsed,
    });
  } catch (error) {
    console.error("Finalize API error:", error);
    return NextResponse.json(
      { error: "Failed to finalize instruction" },
      { status: 500 }
    );
  }
}
