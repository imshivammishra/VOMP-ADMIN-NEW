// Developed by Builtify.

/**
 * Friendly error extraction from generated SDK ApiError-shaped errors.
 */
export function toErrorMessage(error: unknown, fallback: string): string {
  const message = extractProblemMessage(readErrorPayload(error));
  if (message) return message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function getProblemFieldErrors(error: unknown): Record<string, string[]> {
  const payload = readErrorPayload(error);
  if (!(payload && typeof payload === 'object')) {
    return {};
  }

  const raw = (payload as {
    errors?:
      | Record<string, string[] | undefined>
      | Array<{ key?: string; message?: string }>;
  }).errors;

  if (Array.isArray(raw)) {
    const grouped: Record<string, string[]> = {};
    for (const issue of raw) {
      const key = typeof issue?.key === 'string' ? issue.key.trim() : '';
      const message = typeof issue?.message === 'string' ? issue.message.trim() : '';
      if (!key || !message) continue;
      (grouped[key] ??= []).push(message);
    }
    return grouped;
  }

  const objectErrors = raw ?? {};
  return Object.fromEntries(
    Object.entries(objectErrors).filter((entry): entry is [string, string[]] => Array.isArray(entry[1])),
  );
}

function readErrorPayload(error: unknown): unknown {
  if (!(error && typeof error === 'object')) return null;

  if ('body' in error) {
    return (error as { body?: unknown }).body;
  }

  if ('response' in error) {
    return (error as { response?: unknown }).response;
  }

  return null;
}

function extractProblemMessage(payload: unknown): string | null {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    return trimmed || null;
  }

  if (!(payload && typeof payload === 'object')) return null;

  const body = payload as {
    message?: string | string[];
    title?: string;
    detail?: string;
  };

  if (typeof body.message === 'string' && body.message.trim()) {
    return body.message.trim();
  }

  if (Array.isArray(body.message)) {
    const combined = body.message
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .filter(Boolean)
      .join(', ');
    if (combined) return combined;
  }

  if (typeof body.detail === 'string' && body.detail.trim()) {
    return body.detail.trim();
  }

  if (typeof body.title === 'string' && body.title.trim()) {
    return body.title.trim();
  }

  return null;
}
