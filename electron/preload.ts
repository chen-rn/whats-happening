import { contextBridge, ipcRenderer } from "electron";

// Types for the exposed API
export interface ScreenSource {
  id: string;
  name: string;
  thumbnail: string;
  appIcon?: string;
}

export interface Display {
  id: number;
  bounds: { x: number; y: number; width: number; height: number };
  size: { width: number; height: number };
  scaleFactor: number;
}

export interface PermissionStatus {
  screen: boolean;
  accessibility: boolean;
  microphone: boolean;
}

export interface AppInfo {
  version: string;
  name: string;
  platform: string;
  arch: string;
}

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld("electronAPI", {
  // Screen capture
  screen: {
    getSources: (): Promise<ScreenSource[]> =>
      ipcRenderer.invoke("screen:getSources"),
    capture: (sourceId?: string): Promise<string> =>
      ipcRenderer.invoke("screen:capture", sourceId),
    captureWindow: (windowName: string): Promise<string> =>
      ipcRenderer.invoke("screen:captureWindow", windowName),
    getDisplays: (): Promise<Display[]> =>
      ipcRenderer.invoke("screen:getDisplays"),
  },

  // Accessibility (click, type, scroll)
  accessibility: {
    click: (x: number, y: number): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:click", x, y),
    doubleClick: (x: number, y: number): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:doubleClick", x, y),
    rightClick: (x: number, y: number): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:rightClick", x, y),
    type: (text: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:type", text),
    keyPress: (
      key: string,
      modifiers?: string[]
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:keyPress", key, modifiers),
    scroll: (
      direction: "up" | "down" | "left" | "right",
      amount: number
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:scroll", direction, amount),
    moveMouse: (x: number, y: number): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("accessibility:moveMouse", x, y),
  },

  // Permissions
  permissions: {
    check: (): Promise<PermissionStatus> =>
      ipcRenderer.invoke("permissions:check"),
    getStatus: (): Promise<PermissionStatus> =>
      ipcRenderer.invoke("permissions:getStatus"),
    requestScreen: (): Promise<boolean> =>
      ipcRenderer.invoke("permissions:requestScreen"),
    requestAccessibility: (): Promise<boolean> =>
      ipcRenderer.invoke("permissions:requestAccessibility"),
    requestMicrophone: (): Promise<boolean> =>
      ipcRenderer.invoke("permissions:requestMicrophone"),
  },

  // App info
  app: {
    getInfo: (): Promise<AppInfo> => ipcRenderer.invoke("app:getInfo"),
    openExternal: (url: string): Promise<void> =>
      ipcRenderer.invoke("app:openExternal", url),
  },

  // File output
  files: {
    writeMarkdown: (
      fileName: string | undefined,
      content: string
    ): Promise<{ path: string; size: number }> =>
      ipcRenderer.invoke("files:writeMarkdown", fileName, content),
    reveal: (filePath: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke("files:reveal", filePath),
  },
});

// Type declaration is in src/types/electron.d.ts
