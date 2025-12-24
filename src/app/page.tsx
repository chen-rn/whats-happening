"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Zap,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Shield,
  Mic,
  Monitor,
  MousePointer,
  MessageSquare,
} from "lucide-react";

interface PermissionStatus {
  screen: boolean;
  accessibility: boolean;
  microphone: boolean;
}

export default function Home() {
  const router = useRouter();
  const instructions = useQuery(api.instructions.list);
  const verificationStats = useQuery(api.verification.getStats, {});
  const createInstruction = useMutation(api.instructions.create);
  const [newInstruction, setNewInstruction] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [permissions, setPermissions] = useState<PermissionStatus | null>(null);
  const [showPermissions, setShowPermissions] = useState(false);

  // Check permissions on mount
  useEffect(() => {
    async function checkPermissions() {
      if (typeof window !== "undefined" && window.electronAPI) {
        const status = await window.electronAPI.permissions.check();
        setPermissions(status);
        // Show permissions panel if any are missing
        if (!status.screen || !status.accessibility || !status.microphone) {
          setShowPermissions(true);
        }
      }
    }
    checkPermissions();
  }, []);

  async function handleCreate() {
    if (!newInstruction.trim()) return;
    setIsCreating(true);
    try {
      await createInstruction({ naturalLanguage: newInstruction.trim() });
      setNewInstruction("");
    } finally {
      setIsCreating(false);
    }
  }

  async function requestPermission(type: "screen" | "accessibility" | "microphone") {
    if (!window.electronAPI) return;

    if (type === "screen") {
      await window.electronAPI.permissions.requestScreen();
    } else if (type === "accessibility") {
      await window.electronAPI.permissions.requestAccessibility();
    } else {
      await window.electronAPI.permissions.requestMicrophone();
    }

    // Recheck permissions
    const status = await window.electronAPI.permissions.check();
    setPermissions(status);
  }

  const statusColors: Record<string, "default" | "success" | "warning" | "destructive"> = {
    draft: "default",
    parsing: "warning",
    teaching: "warning",
    ready: "success",
    active: "success",
    paused: "default",
    error: "destructive",
  };

  const allPermissionsGranted = permissions?.screen && permissions?.accessibility && permissions?.microphone;

  return (
    <div className="min-h-screen">
      {/* Header - draggable area for Electron */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50 app-drag">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 app-no-drag">
              <div className="size-10 rounded-xl bg-primary flex items-center justify-center">
                <Zap className="size-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-lg font-semibold">What&apos;s Happening</h1>
                <p className="text-sm text-muted-foreground">
                  Your personal AI watcher
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 app-no-drag">
              {permissions && !allPermissionsGranted && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPermissions(!showPermissions)}
                  className="gap-1.5"
                >
                  <Shield className="size-4" />
                  Setup
                </Button>
              )}
              {verificationStats && verificationStats.pending > 0 && (
                <Badge variant="warning" className="gap-1.5">
                  <Eye className="size-3" />
                  {verificationStats.pending} to verify
                </Badge>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Permissions Setup */}
        {showPermissions && permissions && !allPermissionsGranted && (
          <Card className="border-warning/50 bg-warning/5">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-warning">
                  <Shield className="size-5" />
                  Grant Permissions to Get Started
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPermissions(false)}
                >
                  Skip for now
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                What&apos;s Happening needs these permissions to see your screen and help you track things.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-center justify-between p-4 rounded-xl bg-background border">
                  <div className="flex items-center gap-3">
                    <Monitor className="size-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Screen Recording</p>
                      <p className="text-xs text-muted-foreground">See your screen</p>
                    </div>
                  </div>
                  {permissions.screen ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : (
                    <Button size="sm" onClick={() => requestPermission("screen")}>
                      Grant
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-background border">
                  <div className="flex items-center gap-3">
                    <MousePointer className="size-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Accessibility</p>
                      <p className="text-xs text-muted-foreground">Click & type</p>
                    </div>
                  </div>
                  {permissions.accessibility ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : (
                    <Button size="sm" onClick={() => requestPermission("accessibility")}>
                      Grant
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-background border">
                  <div className="flex items-center gap-3">
                    <Mic className="size-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Microphone</p>
                      <p className="text-xs text-muted-foreground">Voice commands</p>
                    </div>
                  </div>
                  {permissions.microphone ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : (
                    <Button size="sm" onClick={() => requestPermission("microphone")}>
                      Grant
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* New Instruction */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="size-5" />
              What do you want to track?
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              placeholder="Tell me what you want to watch... e.g., 'Watch my WhatsApp for prices from John' or 'Check Hacker News every morning for AI news'"
              value={newInstruction}
              onChange={(e) => setNewInstruction(e.target.value)}
              className="min-h-[100px]"
            />
            <Button
              onClick={handleCreate}
              disabled={!newInstruction.trim() || isCreating}
            >
              {isCreating ? "Creating..." : "Start Tracking"}
            </Button>
          </CardContent>
        </Card>

        {/* WhatsApp Status */}
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="size-5 text-primary" />
              WhatsApp Status Report
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="text-sm text-muted-foreground">
              Record a walkthrough of your WhatsApp channels and generate a concise
              markdown status update.
            </div>
            <Button onClick={() => router.push("/whatsapp")}>
              Create Status
            </Button>
          </CardContent>
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Eye className="size-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-semibold">
                    {instructions?.filter((i) => i.status === "active").length || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">Active</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-warning/10 flex items-center justify-center">
                  <Clock className="size-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-semibold">
                    {verificationStats?.pending || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">To Verify</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-success/10 flex items-center justify-center">
                  <CheckCircle2 className="size-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-semibold">
                    {verificationStats?.approved || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">Verified</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-secondary flex items-center justify-center">
                  <AlertCircle className="size-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-semibold">
                    {instructions?.length || 0}
                  </p>
                  <p className="text-sm text-muted-foreground">Total</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Instructions List */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Your Instructions</h2>
          {instructions?.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="size-16 rounded-2xl bg-muted mx-auto mb-4 flex items-center justify-center">
                  <Zap className="size-8 text-muted-foreground" />
                </div>
                <h3 className="font-medium mb-1">No instructions yet</h3>
                <p className="text-sm text-muted-foreground">
                  Tell me what you want to track and I&apos;ll help you set it up.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {instructions?.map((instruction) => (
                <Card
                  key={instruction._id}
                  className="hover:notion-shadow-lg transition-shadow cursor-pointer"
                >
                  <CardContent className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">
                          {instruction.name || instruction.naturalLanguage}
                        </p>
                        {instruction.name && (
                          <p className="text-sm text-muted-foreground truncate mt-0.5">
                            {instruction.naturalLanguage}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          <Badge variant={statusColors[instruction.status]}>
                            {instruction.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {instruction.runCount} runs
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push(`/instruction/${instruction._id}`)}
                      >
                        View
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
