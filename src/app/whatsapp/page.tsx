"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Video,
  Square,
  Upload,
  FileText,
  FolderOpen,
  Loader2,
  Monitor,
  AlertTriangle,
} from "lucide-react";

type ScreenSource = {
  id: string;
  name: string;
  thumbnail: string;
  appIcon?: string;
};

type ReportPayload = {
  title?: string;
  generatedAt?: string;
  overallSummary?: string;
  channels?: Array<{
    name: string;
    status?: string;
    updates?: string[];
    asks?: string[];
    blockers?: string[];
    nextActions?: string[];
    confidence?: number;
  }>;
  markdown?: string;
};

const RECORDING_TYPES = [
  "video/webm; codecs=vp9",
  "video/webm; codecs=vp8",
  "video/webm",
];

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export default function WhatsAppStatusPage() {
  const router = useRouter();
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [channelList, setChannelList] = useState("");
  const [notes, setNotes] = useState("");
  const [fileName, setFileName] = useState("whatsapp-status.md");

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedSize, setRecordedSize] = useState(0);

  const [isProcessing, setIsProcessing] = useState(false);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [rawReport, setRawReport] = useState<string | null>(null);
  const [writeResult, setWriteResult] = useState<{ path: string; size: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!window.electronAPI) return;
    let active = true;
    window.electronAPI.screen.getSources().then((list) => {
      if (!active) return;
      setSources(list);
      const preferred = list.find((source) =>
        source.name.toLowerCase().includes("whatsapp")
      );
      setSelectedSourceId((current) => current || preferred?.id || list[0]?.id || "");
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [recordedUrl]);

  const recordingStatus = useMemo(() => {
    if (isProcessing) return "processing";
    if (isRecording) return "recording";
    if (recordedBlob) return "ready";
    return "idle";
  }, [isProcessing, isRecording, recordedBlob]);

  function stopTimer() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function resetRecording() {
    stopTimer();
    setRecordingSeconds(0);
    setRecordedBlob(null);
    setRecordedSize(0);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedUrl(null);
    setReport(null);
    setRawReport(null);
    setWriteResult(null);
  }

  async function startRecording() {
    if (!window.electronAPI || !selectedSourceId) return;

    setError(null);
    resetRecording();

    try {
      const constraints = {
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: selectedSourceId,
          },
        },
      } as any;

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      const mimeType = RECORDING_TYPES.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorderOptions = mimeType
        ? { mimeType, videoBitsPerSecond: 600_000 }
        : { videoBitsPerSecond: 600_000 };
      const recorder = new MediaRecorder(stream, recorderOptions);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType || "video/webm",
        });
        chunksRef.current = [];
        setRecordedBlob(blob);
        setRecordedSize(blob.size);
        setRecordedUrl(URL.createObjectURL(blob));
        setIsRecording(false);
        stopTimer();
        stream.getTracks().forEach((track) => track.stop());
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error(err);
      setError("Unable to start recording. Check screen permissions.");
      setIsRecording(false);
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  async function summarizeRecording() {
    if (!recordedBlob) return;
    setIsProcessing(true);
    setError(null);
    setReport(null);
    setRawReport(null);
    setWriteResult(null);

    try {
      const formData = new FormData();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const file = new File([recordedBlob], `whatsapp-${timestamp}.webm`, {
        type: recordedBlob.type || "video/webm",
      });
      formData.append("video", file);
      formData.append("channels", channelList.trim());
      formData.append("notes", notes.trim());

      const response = await fetch("/api/whatsapp/summarize", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(data.error || "Summarization failed");
      }

      if (data.report) {
        setReport(data.report);
      } else if (data.raw) {
        setRawReport(data.raw);
      } else {
        setRawReport(JSON.stringify(data, null, 2));
      }
    } catch (err) {
      console.error(err);
      setError(String(err));
    } finally {
      setIsProcessing(false);
    }
  }

  async function writeMarkdown() {
    if (!window.electronAPI) return;
    const markdown = report?.markdown || rawReport;
    if (!markdown) return;

    try {
      setError(null);
      const result = await window.electronAPI.files.writeMarkdown(fileName, markdown);
      setWriteResult(result);
    } catch (err) {
      console.error(err);
      setError("Failed to write markdown file.");
    }
  }

  async function revealFile() {
    if (!window.electronAPI || !writeResult?.path) return;
    try {
      await window.electronAPI.files.reveal(writeResult.path);
    } catch (err) {
      console.error(err);
    }
  }

  const markdownPreview = report?.markdown || rawReport || "";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50 app-drag">
        <div className="max-w-5xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4 app-no-drag">
            <Button variant="ghost" size="icon" onClick={() => router.push("/")}>
              <ArrowLeft className="size-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <h1 className="font-semibold truncate">WhatsApp Status</h1>
              <p className="text-sm text-muted-foreground truncate">
                Record a walkthrough and generate a markdown status report.
              </p>
            </div>
            <Badge variant={recordingStatus === "recording" ? "warning" : "default"}>
              {recordingStatus}
            </Badge>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {!window.electronAPI && (
          <Card className="border-warning/50 bg-warning/5">
            <CardContent className="py-5 flex items-center gap-3">
              <AlertTriangle className="size-5 text-warning" />
              <p className="text-sm text-muted-foreground">
                Screen recording requires the Electron app. Run in desktop mode to record.
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Video className="size-5" />
              Record Walkthrough
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-[1fr,220px]">
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium">Screen or Window</label>
                  <div className="mt-2">
                    <select
                      value={selectedSourceId}
                      onChange={(event) => setSelectedSourceId(event.target.value)}
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      {sources.map((source) => (
                        <option key={source.id} value={source.id}>
                          {source.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground">
                  Open WhatsApp and scroll through the channels you care about. Keep the
                  walkthrough under 90 seconds for best results.
                </div>
              </div>
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-dashed border-border p-4">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Timer</p>
                  <p className="text-2xl font-semibold">{formatDuration(recordingSeconds)}</p>
                  {recordedSize > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Size: {formatBytes(recordedSize)}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {!isRecording ? (
                    <Button
                      onClick={startRecording}
                      disabled={!window.electronAPI || !selectedSourceId || isProcessing}
                      className="flex-1"
                    >
                      <Video className="size-4 mr-2" />
                      Record
                    </Button>
                  ) : (
                    <Button variant="destructive" onClick={stopRecording} className="flex-1">
                      <Square className="size-4 mr-2" />
                      Stop
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Monitor className="size-5" />
              Context
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Channel list (optional)</label>
                <Textarea
                  value={channelList}
                  onChange={(event) => setChannelList(event.target.value)}
                  placeholder="One channel per line, e.g.:
Brand UGC
Creator Ops
Launch Updates"
                  className="min-h-[120px]"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Extra notes (optional)</label>
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="What should the summary emphasize?"
                  className="min-h-[120px]"
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-[1fr,220px]">
              <div className="space-y-2">
                <label className="text-sm font-medium">Output file name</label>
                <Input
                  value={fileName}
                  onChange={(event) => setFileName(event.target.value)}
                  placeholder="whatsapp-status.md"
                />
                <p className="text-xs text-muted-foreground">
                  Saved to your Documents/WhatsHappening folder.
                </p>
              </div>
              <div className="flex items-end">
                <Button
                  onClick={summarizeRecording}
                  disabled={!recordedBlob || isProcessing}
                  className="w-full"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-4 mr-2 animate-spin" />
                      Summarizing
                    </>
                  ) : (
                    <>
                      <Upload className="size-4 mr-2" />
                      Generate Status
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {recordedUrl && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Video className="size-5" />
                Recording Preview
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <video
                src={recordedUrl}
                controls
                className="w-full rounded-xl border border-border"
              />
              <div className="flex gap-2">
                <Button variant="outline" onClick={resetRecording}>
                  Record again
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
          </Card>
        )}

        {markdownPreview && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-5" />
                Status Report
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea value={markdownPreview} readOnly className="min-h-[220px]" />
              <div className="flex flex-wrap gap-2">
                <Button onClick={writeMarkdown} disabled={!window.electronAPI}>
                  Save Markdown
                </Button>
                {writeResult && (
                  <Button variant="outline" onClick={revealFile}>
                    <FolderOpen className="size-4 mr-2" />
                    Show in Folder
                  </Button>
                )}
                {writeResult && (
                  <span className="text-xs text-muted-foreground">
                    Saved: {writeResult.path} ({formatBytes(writeResult.size)})
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
