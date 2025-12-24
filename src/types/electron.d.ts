// Type declarations for Electron API exposed via preload script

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

export interface ElectronAPI {
  screen: {
    getSources: () => Promise<ScreenSource[]>;
    capture: (sourceId?: string) => Promise<string>;
    captureWindow: (windowName: string) => Promise<string>;
    getDisplays: () => Promise<Display[]>;
  };
  accessibility: {
    click: (x: number, y: number) => Promise<{ success: boolean }>;
    doubleClick: (x: number, y: number) => Promise<{ success: boolean }>;
    rightClick: (x: number, y: number) => Promise<{ success: boolean }>;
    type: (text: string) => Promise<{ success: boolean }>;
    keyPress: (key: string, modifiers?: string[]) => Promise<{ success: boolean }>;
    scroll: (
      direction: "up" | "down" | "left" | "right",
      amount: number
    ) => Promise<{ success: boolean }>;
    moveMouse: (x: number, y: number) => Promise<{ success: boolean }>;
  };
  permissions: {
    check: () => Promise<PermissionStatus>;
    getStatus: () => Promise<PermissionStatus>;
    requestScreen: () => Promise<boolean>;
    requestAccessibility: () => Promise<boolean>;
    requestMicrophone: () => Promise<boolean>;
  };
  app: {
    getInfo: () => Promise<AppInfo>;
    openExternal: (url: string) => Promise<void>;
  };
  files: {
    writeMarkdown: (
      fileName: string | undefined,
      content: string
    ) => Promise<{ path: string; size: number }>;
    reveal: (filePath: string) => Promise<{ success: boolean }>;
  };
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
