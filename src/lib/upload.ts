// Developed by Builtify.

export interface PresignedUploadTarget {
  url: string;
  requiredHeaders?: Record<string, string>;
}

export const MEDIA_UPLOAD_CONCURRENCY = 4;

// Keep uploads moving in small batches so admin multi-image uploads are fast
// without flooding presign/finalize/attach with unbounded parallel requests.
export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  task: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const maxConcurrency = Math.max(1, Math.min(concurrency, items.length));
  let nextIndex = 0;

  const takeNextIndex = (): number | null => {
    if (nextIndex >= items.length) {
      return null;
    }

    const currentIndex = nextIndex;
    nextIndex += 1;
    return currentIndex;
  };

  const worker = async (): Promise<void> => {
    while (true) {
      const currentIndex = takeNextIndex();
      if (currentIndex === null) {
        return;
      }

      await task(items[currentIndex]!, currentIndex);
    }
  };

  await Promise.all(Array.from({ length: maxConcurrency }, () => worker()));
}

export async function uploadToPresignedUrl(
  file: File,
  target: PresignedUploadTarget,
): Promise<void> {
  const response = await fetch(target.url, {
    method: 'PUT',
    headers: target.requiredHeaders,
    body: file,
  });

  if (!response.ok) {
    throw new Error('Upload failed before processing finished.');
  }
}
