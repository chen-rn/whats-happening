import { app, shell } from "electron";
import * as fs from "fs/promises";
import * as path from "path";

export interface MarkdownWriteResult {
  path: string;
  size: number;
}

function normalizeFileName(fileName?: string) {
  const fallback = "whatsapp-status.md";
  const baseName = path.basename((fileName || fallback).trim() || fallback);
  const withExtension = baseName.toLowerCase().endsWith(".md")
    ? baseName
    : `${baseName}.md`;
  return withExtension;
}

export async function writeMarkdownReport(
  fileName: string | undefined,
  content: string
): Promise<MarkdownWriteResult> {
  const documentsDir = app.getPath("documents");
  const targetDir = path.join(documentsDir, "WhatsHappening");
  await fs.mkdir(targetDir, { recursive: true });

  const safeName = normalizeFileName(fileName);
  const filePath = path.join(targetDir, safeName);
  await fs.writeFile(filePath, content, "utf8");

  const stats = await fs.stat(filePath);
  return { path: filePath, size: stats.size };
}

export async function revealFile(filePath: string) {
  await shell.showItemInFolder(filePath);
  return { success: true };
}
