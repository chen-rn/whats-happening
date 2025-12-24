import {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  systemPreferences,
  screen,
} from "electron";
import * as path from "path";
import { captureScreen, captureWindow } from "./system/screen";
import {
  checkAccessibilityPermission,
  requestAccessibilityPermission,
  simulateClick,
  simulateType,
  simulateScroll,
  simulateKeyPress,
} from "./system/accessibility";
import {
  checkMicrophonePermission,
  requestMicrophonePermission,
} from "./system/microphone";
import { checkAllPermissions, getPermissionStatus } from "./system/permissions";
import { revealFile, writeMarkdownReport } from "./system/files";

let mainWindow: BrowserWindow | null = null;

// Check if running in dev mode - if out/index.html doesn't exist, we're in dev
const isDev = !require("fs").existsSync(
  require("path").join(__dirname, "../out/index.html")
);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    backgroundColor: "#FAF8F5", // Notion-like cream background
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load the app
  if (isDev) {
    mainWindow.loadURL("http://localhost:3000");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../out/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// App lifecycle
app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// ============================================
// IPC Handlers - Screen Capture
// ============================================

ipcMain.handle("screen:getSources", async () => {
  const sources = await desktopCapturer.getSources({
    types: ["window", "screen"],
    thumbnailSize: { width: 1920, height: 1080 },
  });
  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.toDataURL(),
    appIcon: source.appIcon?.toDataURL(),
  }));
});

ipcMain.handle("screen:capture", async (_event, sourceId?: string) => {
  return captureScreen(sourceId);
});

ipcMain.handle("screen:captureWindow", async (_event, windowName: string) => {
  return captureWindow(windowName);
});

ipcMain.handle("screen:getDisplays", async () => {
  const displays = screen.getAllDisplays();
  return displays.map((display) => ({
    id: display.id,
    bounds: display.bounds,
    size: display.size,
    scaleFactor: display.scaleFactor,
  }));
});

// ============================================
// IPC Handlers - Accessibility (Click, Type, etc.)
// ============================================

ipcMain.handle("accessibility:click", async (_event, x: number, y: number) => {
  return simulateClick(x, y);
});

ipcMain.handle(
  "accessibility:doubleClick",
  async (_event, x: number, y: number) => {
    return simulateClick(x, y, { clickCount: 2 });
  }
);

ipcMain.handle(
  "accessibility:rightClick",
  async (_event, x: number, y: number) => {
    return simulateClick(x, y, { button: "right" });
  }
);

ipcMain.handle("accessibility:type", async (_event, text: string) => {
  return simulateType(text);
});

ipcMain.handle(
  "accessibility:keyPress",
  async (_event, key: string, modifiers?: string[]) => {
    return simulateKeyPress(key, modifiers);
  }
);

ipcMain.handle(
  "accessibility:scroll",
  async (
    _event,
    direction: "up" | "down" | "left" | "right",
    amount: number
  ) => {
    return simulateScroll(direction, amount);
  }
);

ipcMain.handle("accessibility:moveMouse", async (_event, x: number, y: number) => {
  // Move mouse without clicking
  const { mouse } = await import("@nut-tree-fork/nut-js");
  await mouse.setPosition({ x, y });
  return { success: true };
});

// ============================================
// IPC Handlers - Permissions
// ============================================

ipcMain.handle("permissions:check", async () => {
  return checkAllPermissions();
});

ipcMain.handle("permissions:getStatus", async () => {
  return getPermissionStatus();
});

ipcMain.handle("permissions:requestScreen", async () => {
  // On macOS, need to prompt user to enable in System Preferences
  if (process.platform === "darwin") {
    const status = systemPreferences.getMediaAccessStatus("screen");
    if (status !== "granted") {
      // Open System Preferences
      const { shell } = await import("electron");
      shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
      );
    }
    return status === "granted";
  }
  return true;
});

ipcMain.handle("permissions:requestAccessibility", async () => {
  return requestAccessibilityPermission();
});

ipcMain.handle("permissions:requestMicrophone", async () => {
  return requestMicrophonePermission();
});

// ============================================
// IPC Handlers - App Info
// ============================================

ipcMain.handle("app:getInfo", async () => {
  return {
    version: app.getVersion(),
    name: app.getName(),
    platform: process.platform,
    arch: process.arch,
  };
});

ipcMain.handle("app:openExternal", async (_event, url: string) => {
  const { shell } = await import("electron");
  await shell.openExternal(url);
});

// ============================================
// IPC Handlers - File Output
// ============================================

ipcMain.handle(
  "files:writeMarkdown",
  async (_event, fileName: string | undefined, content: string) => {
    return writeMarkdownReport(fileName, content);
  }
);

ipcMain.handle("files:reveal", async (_event, filePath: string) => {
  return revealFile(filePath);
});
