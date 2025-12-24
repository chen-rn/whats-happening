import { desktopCapturer, screen } from "electron";

/**
 * Capture a screenshot of the entire screen or a specific source
 */
export async function captureScreen(sourceId?: string): Promise<string> {
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 1920, height: 1080 },
  });

  if (sourceId) {
    const source = sources.find((s) => s.id === sourceId);
    if (source) {
      return source.thumbnail.toDataURL();
    }
  }

  // Return primary display screenshot
  const primaryDisplay = screen.getPrimaryDisplay();
  const primarySource = sources.find((s) =>
    s.id.includes(`screen:${primaryDisplay.id}`)
  );

  if (primarySource) {
    return primarySource.thumbnail.toDataURL();
  }

  // Fallback to first screen
  if (sources.length > 0) {
    return sources[0].thumbnail.toDataURL();
  }

  throw new Error("No screen sources available");
}

/**
 * Capture a screenshot of a specific window by name
 */
export async function captureWindow(windowName: string): Promise<string> {
  const sources = await desktopCapturer.getSources({
    types: ["window"],
    thumbnailSize: { width: 1920, height: 1080 },
  });

  // Find window by name (case-insensitive partial match)
  const source = sources.find((s) =>
    s.name.toLowerCase().includes(windowName.toLowerCase())
  );

  if (source) {
    return source.thumbnail.toDataURL();
  }

  throw new Error(`Window "${windowName}" not found`);
}

/**
 * Get list of all available windows
 */
export async function getWindows(): Promise<
  Array<{ id: string; name: string; thumbnail: string }>
> {
  const sources = await desktopCapturer.getSources({
    types: ["window"],
    thumbnailSize: { width: 320, height: 180 },
  });

  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.toDataURL(),
  }));
}

/**
 * Get list of all screens/displays
 */
export async function getScreens(): Promise<
  Array<{ id: string; name: string; thumbnail: string }>
> {
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 320, height: 180 },
  });

  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.toDataURL(),
  }));
}
