import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// System prompt for the teaching assistant
const SYSTEM_PROMPT = `You are a helpful assistant that helps users set up tracking for their apps and websites. You can see their screen and control their computer.

Your goal is to understand what the user wants to track, and help them set it up step by step.

When the user shares a screenshot:
1. Describe what you see
2. Ask clarifying questions about what they want to track
3. If you need to interact with something, use the computer tools

Be conversational and friendly. Keep responses concise.`;

export async function POST(request: NextRequest) {
  try {
    const { messages } = await request.json();

    // Build the messages array for Claude
    const claudeMessages: Anthropic.MessageParam[] = messages.map(
      (msg: { role: string; content: string; screenshot?: string }) => {
        if (msg.screenshot) {
          // Message with screenshot
          return {
            role: msg.role as "user" | "assistant",
            content: [
              {
                type: "image" as const,
                source: {
                  type: "base64" as const,
                  media_type: "image/png" as const,
                  data: msg.screenshot.replace(/^data:image\/\w+;base64,/, ""),
                },
              },
              {
                type: "text" as const,
                text: msg.content || "Here's my screen",
              },
            ],
          };
        }
        return {
          role: msg.role as "user" | "assistant",
          content: msg.content,
        };
      }
    );

    // Call Claude with computer use tools (2025 version)
    // Using Sonnet 4.5 - #1 on OSWorld benchmark at 62.9%
    const response = await anthropic.beta.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 4096,
      betas: ["computer-use-2025-01-24"],
      system: SYSTEM_PROMPT,
      tools: [
        {
          type: "computer_20250124",
          name: "computer",
          display_width_px: 1920,
          display_height_px: 1080,
          display_number: 1,
        },
      ],
      messages: claudeMessages,
    });

    // Extract the response
    let textContent = "";
    let toolUse = null;

    for (const block of response.content) {
      if (block.type === "text") {
        textContent += block.text;
      } else if (block.type === "tool_use") {
        // Map the native computer use format to our internal format
        const input = block.input as any;
        toolUse = {
          id: block.id,
          name: block.name,
          input: {
            type: input.action,
            x: input.coordinate?.[0],
            y: input.coordinate?.[1],
            text: input.text,
            key: input.key,
            direction: input.coordinate?.[1] > 0 ? "down" : "up",
            amount: input.coordinate ? Math.abs(input.coordinate[1]) : undefined,
          },
        };
      }
    }

    return NextResponse.json({
      content: textContent,
      toolUse,
      stopReason: response.stop_reason,
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Failed to get response" },
      { status: 500 }
    );
  }
}
