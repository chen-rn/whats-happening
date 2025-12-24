import { systemPreferences, shell } from "electron";
import { keyboard, mouse, Button, Key } from "@nut-tree-fork/nut-js";

// Configure nut.js
mouse.config.autoDelayMs = 50;
keyboard.config.autoDelayMs = 50;

/**
 * Check if accessibility permission is granted (macOS)
 */
export function checkAccessibilityPermission(): boolean {
  if (process.platform === "darwin") {
    return systemPreferences.isTrustedAccessibilityClient(false);
  }
  return true; // Assume granted on other platforms
}

/**
 * Request accessibility permission (opens System Preferences on macOS)
 */
export async function requestAccessibilityPermission(): Promise<boolean> {
  if (process.platform === "darwin") {
    const isTrusted = systemPreferences.isTrustedAccessibilityClient(true);
    if (!isTrusted) {
      // Open System Preferences to accessibility pane
      await shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
      );
    }
    return isTrusted;
  }
  return true;
}

interface ClickOptions {
  button?: "left" | "right" | "middle";
  clickCount?: number;
}

/**
 * Simulate a mouse click at the given coordinates
 */
export async function simulateClick(
  x: number,
  y: number,
  options: ClickOptions = {}
): Promise<{ success: boolean; error?: string }> {
  try {
    const button =
      options.button === "right"
        ? Button.RIGHT
        : options.button === "middle"
          ? Button.MIDDLE
          : Button.LEFT;

    await mouse.setPosition({ x, y });

    if (options.clickCount === 2) {
      await mouse.doubleClick(button);
    } else {
      await mouse.click(button);
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Simulate typing text
 */
export async function simulateType(
  text: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await keyboard.type(text);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Simulate a key press with optional modifiers
 */
export async function simulateKeyPress(
  key: string,
  modifiers?: string[]
): Promise<{ success: boolean; error?: string }> {
  try {
    // Map common key names to nut.js Key enum
    const keyMap: Record<string, Key> = {
      enter: Key.Enter,
      return: Key.Enter,
      tab: Key.Tab,
      escape: Key.Escape,
      esc: Key.Escape,
      backspace: Key.Backspace,
      delete: Key.Delete,
      space: Key.Space,
      up: Key.Up,
      down: Key.Down,
      left: Key.Left,
      right: Key.Right,
      home: Key.Home,
      end: Key.End,
      pageup: Key.PageUp,
      pagedown: Key.PageDown,
      // Add more as needed
    };

    const modifierMap: Record<string, Key> = {
      ctrl: Key.LeftControl,
      control: Key.LeftControl,
      cmd: Key.LeftSuper,
      command: Key.LeftSuper,
      meta: Key.LeftSuper,
      alt: Key.LeftAlt,
      option: Key.LeftAlt,
      shift: Key.LeftShift,
    };

    const targetKey = keyMap[key.toLowerCase()] || key;
    const modifierKeys = (modifiers || []).map(
      (m) => modifierMap[m.toLowerCase()]
    );

    if (modifierKeys.length > 0) {
      // Press with modifiers
      for (const mod of modifierKeys) {
        await keyboard.pressKey(mod);
      }
      await keyboard.type(String(targetKey));
      for (const mod of modifierKeys.reverse()) {
        await keyboard.releaseKey(mod);
      }
    } else {
      await keyboard.type(String(targetKey));
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Simulate scrolling
 */
export async function simulateScroll(
  direction: "up" | "down" | "left" | "right",
  amount: number
): Promise<{ success: boolean; error?: string }> {
  try {
    switch (direction) {
      case "up":
        await mouse.scrollUp(amount);
        break;
      case "down":
        await mouse.scrollDown(amount);
        break;
      case "left":
        await mouse.scrollLeft(amount);
        break;
      case "right":
        await mouse.scrollRight(amount);
        break;
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
