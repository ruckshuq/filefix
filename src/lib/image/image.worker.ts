/// <reference lib="webworker" />
import { processImage, type ImageOps } from './core';
import type { Detected } from '../files';

interface Req { id: number; file: Blob; fmt: Detected; ops: ImageOps }

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, file, fmt, ops } = e.data;
  try {
    const result = await processImage(file, fmt, ops);
    (self as unknown as Worker).postMessage({ id, ok: true, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
