import type { ArtworkConfig } from '../types/card';

export interface ArtworkPlacement {
  /** Source rectangle on natural image pixels */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Cropped & cover-scaled box width/height in card logical px */
  boxW: number;
  boxH: number;
  /** Full uncropped scaled image width/height in card logical px */
  fullImgW: number;
  fullImgH: number;
  /** Offset of full image inside the crop box (<= 0) */
  imgOffsetX: number;
  imgOffsetY: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Compute shared placement metrics so a cropped (or full) illustration covers the
 * target card canvas completely with zero black borders, matching DOM & Canvas 2D 1:1.
 */
export function computeArtworkPlacement(
  canvasW: number,
  canvasH: number,
  naturalW: number,
  naturalH: number,
  artwork: ArtworkConfig,
): ArtworkPlacement {
  const safeW = naturalW > 0 ? naturalW : canvasW;
  const safeH = naturalH > 0 ? naturalH : canvasH;
  const crop = artwork.crop;

  const cropX = crop ? clamp(crop.x, 0, 99) : 0;
  const cropY = crop ? clamp(crop.y, 0, 99) : 0;
  const cropW = crop ? clamp(crop.width, 1, 100 - cropX) : 100;
  const cropH = crop ? clamp(crop.height, 1, 100 - cropY) : 100;

  const sx = (cropX / 100) * safeW;
  const sy = (cropY / 100) * safeH;
  const sw = Math.max(1, (cropW / 100) * safeW);
  const sh = Math.max(1, (cropH / 100) * safeH);

  const coverScale = Math.max(canvasW / sw, canvasH / sh);
  const boxW = sw * coverScale;
  const boxH = sh * coverScale;

  return {
    sx,
    sy,
    sw,
    sh,
    boxW,
    boxH,
    fullImgW: safeW * coverScale,
    fullImgH: safeH * coverScale,
    imgOffsetX: -sx * coverScale,
    imgOffsetY: -sy * coverScale,
  };
}

/**
 * Draw artwork onto a 2D canvas already scaled by pixelRatio and clipped to card bounds.
 */
export function drawArtworkToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  artwork: ArtworkConfig,
): void {
  const natW = img.naturalWidth || img.width || canvasW;
  const natH = img.naturalHeight || img.height || canvasH;
  const placement = computeArtworkPlacement(canvasW, canvasH, natW, natH, artwork);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvasW / 2 + artwork.x, canvasH / 2 + artwork.y);
  ctx.rotate((artwork.rotation * Math.PI) / 180);
  ctx.scale(
    artwork.scale * (artwork.flipX ? -1 : 1),
    artwork.scale,
  );
  ctx.drawImage(
    img,
    placement.sx,
    placement.sy,
    placement.sw,
    placement.sh,
    -placement.boxW / 2,
    -placement.boxH / 2,
    placement.boxW,
    placement.boxH,
  );
  ctx.restore();
}
