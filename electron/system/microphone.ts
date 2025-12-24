import { systemPreferences, shell } from "electron";

/**
 * Check if microphone permission is granted
 */
export function checkMicrophonePermission(): boolean {
  if (process.platform === "darwin") {
    const status = systemPreferences.getMediaAccessStatus("microphone");
    return status === "granted";
  }
  return true; // Assume granted on other platforms
}

/**
 * Request microphone permission
 */
export async function requestMicrophonePermission(): Promise<boolean> {
  if (process.platform === "darwin") {
    const status = systemPreferences.getMediaAccessStatus("microphone");

    if (status === "not-determined") {
      // This will trigger the system permission dialog
      const granted = await systemPreferences.askForMediaAccess("microphone");
      return granted;
    }

    if (status === "denied") {
      // Open System Preferences to allow user to grant permission
      await shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"
      );
      return false;
    }

    return status === "granted";
  }

  return true;
}

/**
 * Get current microphone permission status
 */
export function getMicrophoneStatus(): "granted" | "denied" | "not-determined" {
  if (process.platform === "darwin") {
    return systemPreferences.getMediaAccessStatus("microphone") as
      | "granted"
      | "denied"
      | "not-determined";
  }
  return "granted";
}
