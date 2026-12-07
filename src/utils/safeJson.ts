export async function safeParseJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status} with an empty response.`);
    }
    return {} as T;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (trimmed.startsWith('<')) {
      throw new Error(
        `Server returned an HTML page instead of JSON (HTTP ${res.status}). Please refresh or try again in a moment.`
      );
    }
    throw new Error(`Invalid JSON response from server (HTTP ${res.status}).`);
  }
}
