import { systemPreferences, shell } from "electron";
import { checkAccessibilityPermission } from "./accessibility";
import { checkMicrophonePermission } from "./microphone";

export interface PermissionStatus {
  screen: boolean;
  accessibility: boolean;
  microphone: boolean;
}

/**
 * Check screen recording permission (macOS)
 */
export function checkScreenPermission(): boolean {
  if (process.platform === "darwin") {
    const status = systemPreferences.getMediaAccessStatus("screen");
    return status === "granted";
  }
  return true;
}

/**
 * Check all permissions
 */
export function checkAllPermissions(): PermissionStatus {
  return {
    screen: checkScreenPermission(),
    accessibility: checkAccessibilityPermission(),
    microphone: checkMicrophonePermission(),
  };
}

/**
 * Get detailed permission status
 */
export function getPermissionStatus(): PermissionStatus {
  return checkAllPermissions();
}

/**
 * Open system preferences to the privacy pane
 */
export async function openPrivacySettings(
  pane: "screen" | "accessibility" | "microphone"
): Promise<void> {
  if (process.platform !== "darwin") return;

  const paneMap: Record<string, string> = {
    screen: "Privacy_ScreenCapture",
    accessibility: "Privacy_Accessibility",
    microphone: "Privacy_Microphone",
  };

  await shell.openExternal(
    `x-apple.systempreferences:com.apple.preference.security?${paneMap[pane]}`
  );
}

/**
 * Check if all required permissions are granted
 */
export function hasAllPermissions(): boolean {
  const status = checkAllPermissions();
  return status.screen && status.accessibility && status.microphone;
}
