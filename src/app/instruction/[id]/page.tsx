"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { useState, useRef, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Send,
  Camera,
  Loader2,
  Bot,
  User,
  Image as ImageIcon,
  CheckCircle2,
  Play,
  Sparkles,
} from "lucide-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  screenshot?: string;
  timestamp: Date;
}

export default function InstructionPage() {
  const params = useParams();
  const router = useRouter();
  const instructionId = params.id as Id<"instructions">;

  const instruction = useQuery(api.instructions.get, { id: instructionId });
  const updateStatus = useMutation(api.instructions.updateStatus);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentScreenshot, setCurrentScreenshot] = useState<string | null>(null);
  const [isFinalized, setIsFinalized] = useState(false);
  const [structuredInstruction, setStructuredInstruction] = useState<any>(null);
  const [isRunningAgent, setIsRunningAgent] = useState(false);
  const [agentResult, setAgentResult] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const updateParsed = useMutation(api.instructions.updateParsed);

  // Initialize conversation when instruction loads
  useEffect(() => {
    if (instruction && messages.length === 0) {
      const initialMessage: Message = {
        id: "init",
        role: "assistant",
        content: `Hey! I'm here to help you set up tracking for:\n\n"${instruction.naturalLanguage}"\n\nLet's figure this out together. Can you open the app or website you want me to watch? Once it's visible on your screen, let me know and I'll take a screenshot to see what we're working with.`,
        timestamp: new Date(),
      };
      setMessages([initialMessage]);

      // Update status to teaching if still draft
      if (instruction.status === "draft") {
        updateStatus({ id: instructionId, status: "teaching" });
      }
    }
  }, [instruction, messages.length, instructionId, updateStatus]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function takeScreenshot() {
    if (!window.electronAPI) {
      // Fallback for browser testing
      setCurrentScreenshot(null);
      return null;
    }

    try {
      const screenshot = await window.electronAPI.screen.capture();
      setCurrentScreenshot(screenshot);
      return screenshot;
    } catch (error) {
      console.error("Failed to capture screenshot:", error);
      return null;
    }
  }

  async function handleSend() {
    if (!input.trim() && !currentScreenshot) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      screenshot: currentScreenshot || undefined,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const messageHistory = [...messages, userMessage];
    setInput("");
    setCurrentScreenshot(null);
    setIsLoading(true);

    try {
      // Call the AI API
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: messageHistory.map((m) => ({
            role: m.role,
            content: m.content,
            screenshot: m.screenshot,
          })),
        }),
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error);
      }

      // Handle tool use if the AI wants to do something
      if (data.toolUse) {
        await handleToolUse(data.toolUse);
      }

      // Add the assistant's response
      if (data.content) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.content,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
      }
    } catch (error) {
      console.error("Failed to get AI response:", error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Sorry, I had trouble processing that. Make sure your ANTHROPIC_API_KEY is set in .env.local",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleToolUse(toolUse: { id: string; name: string; input: any }) {
    if (!window.electronAPI) {
      console.log("Tool use requested but not in Electron:", toolUse);
      return;
    }

    const { input } = toolUse;

    try {
      switch (input.type) {
        case "screenshot":
          const screenshot = await window.electronAPI.screen.capture();
          // Add screenshot to conversation context
          const screenshotMsg: Message = {
            id: Date.now().toString(),
            role: "user",
            content: "[Screenshot taken]",
            screenshot,
            timestamp: new Date(),
          };
          setMessages((prev) => [...prev, screenshotMsg]);
          break;

        case "click":
          await window.electronAPI.accessibility.click(input.x, input.y);
          break;

        case "type":
          await window.electronAPI.accessibility.type(input.text);
          break;

        case "scroll":
          await window.electronAPI.accessibility.scroll(input.direction, input.amount || 3);
          break;

        case "key":
          await window.electronAPI.accessibility.keyPress(input.key);
          break;
      }
    } catch (error) {
      console.error("Tool execution failed:", error);
    }
  }

  async function handleTakeScreenshot() {
    const screenshot = await takeScreenshot();
    if (screenshot) {
      // Add the screenshot as a user message
      const screenshotMessage: Message = {
        id: Date.now().toString(),
        role: "user",
        content: "Here's my screen:",
        screenshot,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, screenshotMessage]);

      // Send to AI for analysis
      setIsLoading(true);
      try {
        const messageHistory = [...messages, screenshotMessage];
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: messageHistory.map((m) => ({
              role: m.role,
              content: m.content,
              screenshot: m.screenshot,
            })),
          }),
        });

        const data = await response.json();

        if (data.content) {
          const assistantMessage: Message = {
            id: (Date.now() + 1).toString(),
            role: "assistant",
            content: data.content,
            timestamp: new Date(),
          };
          setMessages((prev) => [...prev, assistantMessage]);
        }
      } catch (error) {
        console.error("Failed to analyze screenshot:", error);
      } finally {
        setIsLoading(false);
      }
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  async function handleFinalize() {
    if (messages.length < 2) return;

    setIsLoading(true);
    try {
      const response = await fetch("/api/chat/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          naturalLanguage: instruction?.naturalLanguage,
        }),
      });

      const data = await response.json();

      if (data.success && data.instruction) {
        setStructuredInstruction(data.instruction);
        setIsFinalized(true);

        // Save to Convex
        if (data.instruction.target && data.instruction.extractionRules) {
          await updateParsed({
            id: instructionId,
            parsed: {
              target: data.instruction.target,
              triggers: data.instruction.triggers || [{ type: "manual", config: {} }],
              extractionRules: data.instruction.extractionRules,
              actions: [],
            },
          });
        }

        // Update status to ready
        await updateStatus({ id: instructionId, status: "ready" });

        // Add success message
        const successMsg: Message = {
          id: Date.now().toString(),
          role: "assistant",
          content: `I've created a structured instruction for you. Here's what I understood:\n\n**${data.instruction.name}**\n\nTarget: ${data.instruction.target?.identifier}\nFields to extract: ${data.instruction.extractionRules?.map((r: any) => r.field).join(", ")}\n\nYou can now run the agent to extract data!`,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, successMsg]);
      } else {
        throw new Error(data.error || "Failed to finalize");
      }
    } catch (error) {
      console.error("Failed to finalize:", error);
      const errorMsg: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: "Sorry, I had trouble creating the structured instruction. Let's keep chatting to clarify what you need.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRunAgent() {
    if (!structuredInstruction) return;

    setIsRunningAgent(true);
    setAgentResult(null);

    try {
      const response = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: structuredInstruction.agentPrompt || structuredInstruction.name,
          schema: {
            fields: structuredInstruction.extractionRules,
          },
          instructionId: instructionId,
        }),
      });

      const data = await response.json();
      setAgentResult(data);

      // Add result message
      const resultMsg: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: data.success
          ? `Agent completed! Here's what I found:\n\n\`\`\`json\n${JSON.stringify(data.data, null, 2)}\n\`\`\``
          : `Agent encountered an issue: ${data.error}\n\nSteps taken: ${data.steps?.join(" -> ")}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, resultMsg]);
    } catch (error) {
      console.error("Agent run failed:", error);
      setAgentResult({ success: false, error: String(error) });
    } finally {
      setIsRunningAgent(false);
    }
  }

  if (!instruction) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50 app-drag">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4 app-no-drag">
            <Button variant="ghost" size="icon" onClick={() => router.push("/")}>
              <ArrowLeft className="size-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <h1 className="font-semibold truncate">
                {instruction.name || "Teaching Session"}
              </h1>
              <p className="text-sm text-muted-foreground truncate">
                {instruction.naturalLanguage}
              </p>
            </div>
            <Badge variant={instruction.status === "teaching" ? "warning" : "default"}>
              {instruction.status}
            </Badge>
          </div>
        </div>
      </header>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-6 py-6 space-y-6">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 ${message.role === "user" ? "justify-end" : ""}`}
            >
              {message.role === "assistant" && (
                <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Bot className="size-4 text-primary" />
                </div>
              )}
              <div
                className={`max-w-[80%] ${
                  message.role === "user"
                    ? "bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-3"
                    : "bg-card rounded-2xl rounded-bl-md px-4 py-3 notion-shadow"
                }`}
              >
                {message.screenshot && (
                  <div className="mb-3 rounded-xl overflow-hidden border border-border/50">
                    <img
                      src={message.screenshot}
                      alt="Screenshot"
                      className="w-full"
                    />
                  </div>
                )}
                <p className="whitespace-pre-wrap">{message.content}</p>
              </div>
              {message.role === "user" && (
                <div className="size-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
                  <User className="size-4" />
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-3">
              <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Bot className="size-4 text-primary" />
              </div>
              <div className="bg-card rounded-2xl rounded-bl-md px-4 py-3 notion-shadow">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Area */}
      <div className="border-t border-border bg-card/50 backdrop-blur-sm sticky bottom-0">
        <div className="max-w-4xl mx-auto px-6 py-4">
          {currentScreenshot && (
            <div className="mb-3 relative inline-block">
              <img
                src={currentScreenshot}
                alt="Screenshot to send"
                className="h-20 rounded-lg border border-border"
              />
              <button
                onClick={() => setCurrentScreenshot(null)}
                className="absolute -top-2 -right-2 size-6 rounded-full bg-destructive text-white flex items-center justify-center text-xs"
              >
                ×
              </button>
            </div>
          )}
          <div className="flex gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={handleTakeScreenshot}
              disabled={isLoading || isRunningAgent}
              title="Take screenshot"
            >
              <Camera className="size-5" />
            </Button>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              disabled={isLoading || isRunningAgent}
              className="flex-1"
            />
            <Button onClick={handleSend} disabled={isLoading || isRunningAgent || (!input.trim() && !currentScreenshot)}>
              <Send className="size-5" />
            </Button>
            {!isFinalized && messages.length >= 3 && (
              <Button
                variant="secondary"
                onClick={handleFinalize}
                disabled={isLoading || isRunningAgent}
                title="Finalize instruction"
              >
                <Sparkles className="size-4 mr-2" />
                Done Teaching
              </Button>
            )}
            {isFinalized && (
              <Button
                variant="default"
                onClick={handleRunAgent}
                disabled={isLoading || isRunningAgent}
                className="bg-green-600 hover:bg-green-700"
              >
                {isRunningAgent ? (
                  <>
                    <Loader2 className="size-4 mr-2 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Play className="size-4 mr-2" />
                    Run Agent
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
