import type { DetectedHand, RecognitionPrediction } from '../types/sign';
import { HAND_CONNECTIONS } from './handGeometry';

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export interface RenderOverlayOptions {
  mirrored: boolean;
  showSkeleton: boolean;
  showBoundingBox: boolean;
  prediction: RecognitionPrediction | null;
  holdProgress: number;
}

export function renderHandOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: DetectedHand[],
  options: RenderOverlayOptions
): void {
  ctx.clearRect(0, 0, width, height);
  if (hands.length === 0) return;

  const mapX = (nx: number) => (options.mirrored ? (1 - nx) * width : nx * width);
  const mapY = (ny: number) => ny * height;

  hands.forEach((hand, handIndex) => {
    const lm = hand.landmarks;
    const isPrimary = handIndex === 0;
    const isLocked = isPrimary && options.prediction !== null && options.holdProgress >= 0.99;

    const primaryColor = isLocked
      ? '#10b981'
      : isPrimary
      ? '#22d3ee'
      : '#a78bfa';

    // Compute bounding box
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of lm) {
      const px = mapX(pt.x);
      const py = mapY(pt.y);
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const pad = 22;
    minX = Math.max(8, minX - pad);
    minY = Math.max(8, minY - pad);
    maxX = Math.min(width - 8, maxX + pad);
    maxY = Math.min(height - 8, maxY + pad);

    // Draw sleek corner brackets bounding box
    if (options.showBoundingBox) {
      const corner = Math.min(22, (maxX - minX) * 0.25, (maxY - minY) * 0.25);
      ctx.save();
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 10;

      ctx.beginPath();
      // Top-left
      ctx.moveTo(minX, minY + corner);
      ctx.lineTo(minX, minY);
      ctx.lineTo(minX + corner, minY);
      // Top-right
      ctx.moveTo(maxX - corner, minY);
      ctx.lineTo(maxX, minY);
      ctx.lineTo(maxX, minY + corner);
      // Bottom-right
      ctx.moveTo(maxX, maxY - corner);
      ctx.lineTo(maxX, maxY);
      ctx.lineTo(maxX - corner, maxY);
      // Bottom-left
      ctx.moveTo(minX + corner, maxY);
      ctx.lineTo(minX, maxY);
      ctx.lineTo(minX, maxY - corner);
      ctx.stroke();
      ctx.restore();

      // Floating tag above bounding box
      const tagText =
        isPrimary && options.prediction
          ? `${options.prediction.label} · ${Math.round(options.prediction.confidence * 100)}%`
          : `${hand.handedness} Hand`;

      ctx.save();
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const textWidth = ctx.measureText(tagText).width;
      const pillW = textWidth + 20;
      const pillH = 26;
      const pillX = Math.min(width - pillW - 8, Math.max(8, minX));
      const pillY = Math.max(8, minY - pillH - 8);

      ctx.fillStyle = 'rgba(9, 13, 22, 0.84)';
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 8);
      ctx.fill();
      ctx.stroke();

      // Progress underline inside pill when holding sign
      if (isPrimary && options.prediction && options.holdProgress > 0) {
        ctx.fillStyle = isLocked ? '#10b981' : '#22d3ee';
        ctx.fillRect(pillX + 2, pillY + pillH - 3, (pillW - 4) * options.holdProgress, 2.5);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, pillX + 10, pillY + pillH / 2 - 0.5);
      ctx.restore();
    }

    if (!options.showSkeleton) return;

    // Draw bone connections with subtle glow
    ctx.save();
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 8;

    ctx.beginPath();
    for (const [start, end] of HAND_CONNECTIONS) {
      ctx.moveTo(mapX(lm[start].x), mapY(lm[start].y));
      ctx.lineTo(mapX(lm[end].x), mapY(lm[end].y));
    }
    ctx.stroke();
    ctx.restore();

    // Draw 21 landmark joints
    for (let i = 0; i < lm.length; i++) {
      const px = mapX(lm[i].x);
      const py = mapY(lm[i].y);
      const isTip = FINGERTIP_INDICES.has(i);

      if (isTip) {
        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = isLocked
          ? 'rgba(16, 185, 129, 0.28)'
          : isPrimary
          ? 'rgba(34, 211, 238, 0.25)'
          : 'rgba(167, 139, 250, 0.25)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(px, py, isTip ? 4.4 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#ffffff' : primaryColor;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#090d16';
      ctx.stroke();
    }
  });
}
