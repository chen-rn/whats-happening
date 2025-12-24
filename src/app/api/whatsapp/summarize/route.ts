import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3-pro-preview";
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function buildPrompt(options: {
  channels?: string;
  notes?: string;
  generatedAt: string;
}) {
  const { channels, notes, generatedAt } = options;

  return `You analyze a screen recording walkthrough of WhatsApp channels and produce a status report.

Focus on: recent updates, decisions, deadlines, asks, blockers, next actions, and UGC-related changes.

Generated at: ${generatedAt}

Known channels (use these exact names if provided; include all even if empty):
${channels ? channels : "Not provided"}

Extra context from the user:
${notes ? notes : "None"}

Return ONLY valid JSON with this schema:
{
  "title": "Short report title",
  "generatedAt": "${generatedAt}",
  "overallSummary": "1-3 sentences",
  "channels": [
    {
      "name": "Channel name",
      "status": "Short status line",
      "updates": ["..."],
      "asks": ["..."],
      "blockers": ["..."],
      "nextActions": ["..."],
      "confidence": 0.0
    }
  ],
  "markdown": "# Title\\n...full markdown report..."
}

In markdown, include sections:
- Overview (overallSummary)
- Per-channel sections with Updates, Asks, Blockers, Next Actions, Confidence
If nothing is visible for a channel, say "No visible updates".
Keep the report concise.`;
}

function extractTextFromGemini(data: any) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.map((part: any) => part?.text || "").join("");
}

function tryParseJson(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const raw = fenced ? fenced[1] : text;
  return JSON.parse(raw);
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not set" },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const video = formData.get("video");
    const channels = (formData.get("channels") || "").toString().trim();
    const notes = (formData.get("notes") || "").toString().trim();

    if (!video || !(video instanceof File)) {
      return NextResponse.json(
        { error: "Missing video file" },
        { status: 400 }
      );
    }

    if (video.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "Video too large. Keep it under 25MB." },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await video.arrayBuffer());
    const prompt = buildPrompt({
      channels,
      notes,
      generatedAt: new Date().toISOString(),
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: video.type || "video/webm",
                    data: buffer.toString("base64"),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
          },
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json(
        {
          error: data?.error?.message || "Gemini request failed",
          details: data,
        },
        { status: 500 }
      );
    }

    const text = extractTextFromGemini(data);
    if (!text) {
      return NextResponse.json(
        { error: "Empty response from Gemini" },
        { status: 500 }
      );
    }

    try {
      const parsed = tryParseJson(text);
      return NextResponse.json({ success: true, report: parsed });
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          error: "Failed to parse JSON",
          raw: text,
        },
        { status: 200 }
      );
    }
  } catch (error) {
    console.error("WhatsApp summarize API error:", error);
    return NextResponse.json(
      { error: "Failed to summarize WhatsApp recording" },
      { status: 500 }
    );
  }
}
