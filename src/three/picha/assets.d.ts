import type { PichaAssets } from './picha';
export function loadPicha(options?: {
  signal?: AbortSignal;
  onProgress?: (share: number) => void;
}): Promise<PichaAssets>;
