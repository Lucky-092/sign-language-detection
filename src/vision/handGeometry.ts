import type { Handedness, Landmark } from '../types/sign';

export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

export const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
export type FingerCurl = 'extended' | 'half' | 'curled';

export interface FingerMetrics {
  curl: FingerCurl;
  angle: number; // PIP/IP angle in degrees (180 = straight)
  extensionRatio: number; // tip-to-wrist / mcp-to-wrist
}

export interface HandPoseAnalysis {
  scale: number;
  fingers: Record<FingerName, FingerMetrics>;
  extendedCount: number; // non-thumb extended fingers (0-4)
  allExtendedCount: number; // all 5 fingers
  // Normalized distances (divided by hand scale)
  thumbIndexTipDist: number;
  thumbMiddleTipDist: number;
  thumbRingTipDist: number;
  thumbPinkyTipDist: number;
  indexMiddleTipDist: number;
  middleRingTipDist: number;
  ringPinkyTipDist: number;
  thumbIndexMcpDist: number;
  thumbMiddlePipDist: number;
  // Directional vectors (image coords: +y is down, +x is right)
  handDirX: number; // wrist -> middle MCP normalized
  handDirY: number;
  thumbDirX: number; // thumb MCP -> thumb tip normalized
  thumbDirY: number;
  indexDirX: number; // index MCP -> index tip normalized
  indexDirY: number;
  // Derived pose flags
  handPointingUp: boolean;
  handPointingDown: boolean;
  handPointingSideways: boolean;
  thumbPointingUp: boolean;
  thumbPointingDown: boolean;
  thumbOutSideways: boolean;
  thumbAcrossPalm: boolean;
  fingersTogether: boolean;
  indexMiddleCrossed: boolean;
  palmCenter: Landmark;
}

export function dist2D(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function dist3D(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z - b.z) * 0.6;
  return Math.hypot(dx, dy, dz);
}

/**
 * Computes the angle ABC (in degrees) at vertex b.
 */
export function jointAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = (a.z - b.z) * 0.5;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = (c.z - b.z) * 0.5;

  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const mag1 = Math.hypot(v1x, v1y, v1z);
  const mag2 = Math.hypot(v2x, v2y, v2z);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function getHandScale(lm: Landmark[]): number {
  const palmLen = dist2D(lm[LM.WRIST], lm[LM.MIDDLE_MCP]);
  const palmWidth = dist2D(lm[LM.INDEX_MCP], lm[LM.PINKY_MCP]);
  return Math.max(0.03, (palmLen + palmWidth) * 0.5);
}

function classifyRegularFinger(
  lm: Landmark[],
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number
): FingerMetrics {
  const wrist = lm[LM.WRIST];
  const mcp = lm[mcpIdx];
  const pip = lm[pipIdx];
  const dip = lm[dipIdx];
  const tip = lm[tipIdx];

  const pipAngle = jointAngle(mcp, pip, dip);
  const dipAngle = jointAngle(pip, dip, tip);
  const avgAngle = pipAngle * 0.65 + dipAngle * 0.35;

  const dTipWrist = dist2D(tip, wrist);
  const dPipWrist = dist2D(pip, wrist);
  const dMcpWrist = Math.max(1e-4, dist2D(mcp, wrist));
  const extensionRatio = dTipWrist / dMcpWrist;

  let curl: FingerCurl;
  if (avgAngle >= 145 && dTipWrist > dPipWrist * 1.05 && extensionRatio > 1.45) {
    curl = 'extended';
  } else if (avgAngle <= 105 || dTipWrist < dPipWrist * 0.96 || extensionRatio < 1.15) {
    curl = 'curled';
  } else {
    curl = 'half';
  }

  return { curl, angle: avgAngle, extensionRatio };
}

function classifyThumb(lm: Landmark[], scale: number): FingerMetrics {
  const cmc = lm[LM.THUMB_CMC];
  const mcp = lm[LM.THUMB_MCP];
  const ip = lm[LM.THUMB_IP];
  const tip = lm[LM.THUMB_TIP];
  const pinkyMcp = lm[LM.PINKY_MCP];
  const indexMcp = lm[LM.INDEX_MCP];

  const ipAngle = jointAngle(mcp, ip, tip);
  const mcpAngle = jointAngle(cmc, mcp, ip);
  const avgAngle = ipAngle * 0.55 + mcpAngle * 0.45;

  const tipToPinky = dist2D(tip, pinkyMcp) / scale;
  const tipToIndex = dist2D(tip, indexMcp) / scale;
  const extensionRatio = dist2D(tip, cmc) / scale;

  let curl: FingerCurl;
  if (avgAngle >= 142 && extensionRatio > 0.95 && tipToPinky > 1.15 && tipToIndex > 0.52) {
    curl = 'extended';
  } else if (avgAngle < 120 || tipToPinky < 0.88 || extensionRatio < 0.78) {
    curl = 'curled';
  } else {
    curl = 'half';
  }

  return { curl, angle: avgAngle, extensionRatio };
}

export function analyzeHandPose(lm: Landmark[]): HandPoseAnalysis {
  const scale = getHandScale(lm);

  const thumb = classifyThumb(lm, scale);
  const index = classifyRegularFinger(lm, LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP);
  const middle = classifyRegularFinger(lm, LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP);
  const ring = classifyRegularFinger(lm, LM.RING_MCP, LM.RING_PIP, LM.RING_DIP, LM.RING_TIP);
  const pinky = classifyRegularFinger(lm, LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_DIP, LM.PINKY_TIP);

  const nonThumb = [index, middle, ring, pinky];
  const extendedCount = nonThumb.filter((f) => f.curl === 'extended').length;
  const allExtendedCount = extendedCount + (thumb.curl === 'extended' ? 1 : 0);

  const thumbIndexTipDist = dist2D(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / scale;
  const thumbMiddleTipDist = dist2D(lm[LM.THUMB_TIP], lm[LM.MIDDLE_TIP]) / scale;
  const thumbRingTipDist = dist2D(lm[LM.THUMB_TIP], lm[LM.RING_TIP]) / scale;
  const thumbPinkyTipDist = dist2D(lm[LM.THUMB_TIP], lm[LM.PINKY_TIP]) / scale;

  const indexMiddleTipDist = dist2D(lm[LM.INDEX_TIP], lm[LM.MIDDLE_TIP]) / scale;
  const middleRingTipDist = dist2D(lm[LM.MIDDLE_TIP], lm[LM.RING_TIP]) / scale;
  const ringPinkyTipDist = dist2D(lm[LM.RING_TIP], lm[LM.PINKY_TIP]) / scale;

  const thumbIndexMcpDist = dist2D(lm[LM.THUMB_TIP], lm[LM.INDEX_MCP]) / scale;
  const thumbMiddlePipDist = dist2D(lm[LM.THUMB_TIP], lm[LM.MIDDLE_PIP]) / scale;

  const hDx = lm[LM.MIDDLE_MCP].x - lm[LM.WRIST].x;
  const hDy = lm[LM.MIDDLE_MCP].y - lm[LM.WRIST].y;
  const hMag = Math.max(1e-5, Math.hypot(hDx, hDy));
  const handDirX = hDx / hMag;
  const handDirY = hDy / hMag;

  const tDx = lm[LM.THUMB_TIP].x - lm[LM.THUMB_MCP].x;
  const tDy = lm[LM.THUMB_TIP].y - lm[LM.THUMB_MCP].y;
  const tMag = Math.max(1e-5, Math.hypot(tDx, tDy));
  const thumbDirX = tDx / tMag;
  const thumbDirY = tDy / tMag;

  const iDx = lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x;
  const iDy = lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y;
  const iMag = Math.max(1e-5, Math.hypot(iDx, iDy));
  const indexDirX = iDx / iMag;
  const indexDirY = iDy / iMag;

  const handPointingUp = handDirY < -0.58;
  const handPointingDown = handDirY > 0.58;
  const handPointingSideways = Math.abs(handDirX) > 0.65;

  const thumbPointingUp = thumbDirY < -0.68 && dist2D(lm[LM.THUMB_TIP], lm[LM.THUMB_MCP]) / scale > 0.42;
  const thumbPointingDown = thumbDirY > 0.68 && dist2D(lm[LM.THUMB_TIP], lm[LM.THUMB_MCP]) / scale > 0.42;
  const thumbOutSideways = Math.abs(thumbDirX) > 0.65 && thumb.curl === 'extended';

  // Thumb tip tucked across the palm (close to middle/ring MCP/PIP area)
  const palmCenter: Landmark = {
    x: (lm[LM.WRIST].x + lm[LM.INDEX_MCP].x + lm[LM.MIDDLE_MCP].x + lm[LM.RING_MCP].x + lm[LM.PINKY_MCP].x) / 5,
    y: (lm[LM.WRIST].y + lm[LM.INDEX_MCP].y + lm[LM.MIDDLE_MCP].y + lm[LM.RING_MCP].y + lm[LM.PINKY_MCP].y) / 5,
    z: (lm[LM.WRIST].z + lm[LM.MIDDLE_MCP].z) / 2,
  };
  const thumbToPalm = dist2D(lm[LM.THUMB_TIP], palmCenter) / scale;
  const thumbAcrossPalm = thumbToPalm < 0.78 || thumbMiddlePipDist < 0.58;

  const fingersTogether = indexMiddleTipDist < 0.36 && middleRingTipDist < 0.38;

  // Check if index and middle tips cross horizontally relative to their MCPs (ASL 'R')
  const mcpSign = Math.sign(lm[LM.INDEX_MCP].x - lm[LM.MIDDLE_MCP].x);
  const tipSign = Math.sign(lm[LM.INDEX_TIP].x - lm[LM.MIDDLE_TIP].x);
  const indexMiddleCrossed =
    index.curl === 'extended' &&
    middle.curl === 'extended' &&
    indexMiddleTipDist < 0.34 &&
    mcpSign !== 0 &&
    tipSign === -mcpSign;

  return {
    scale,
    fingers: { thumb, index, middle, ring, pinky },
    extendedCount,
    allExtendedCount,
    thumbIndexTipDist,
    thumbMiddleTipDist,
    thumbRingTipDist,
    thumbPinkyTipDist,
    indexMiddleTipDist,
    middleRingTipDist,
    ringPinkyTipDist,
    thumbIndexMcpDist,
    thumbMiddlePipDist,
    handDirX,
    handDirY,
    thumbDirX,
    thumbDirY,
    indexDirX,
    indexDirY,
    handPointingUp,
    handPointingDown,
    handPointingSideways,
    thumbPointingUp,
    thumbPointingDown,
    thumbOutSideways,
    thumbAcrossPalm,
    fingersTogether,
    indexMiddleCrossed,
    palmCenter,
  };
}

/**
 * Extracts a translation-, scale-, and handedness-normalized feature vector
 * for custom sign KNN matching (63 landmark coords + 10 key distances = 73 dims).
 */
export function extractFeatureVector(lm: Landmark[], handedness: Handedness = 'Right'): number[] {
  const wrist = lm[LM.WRIST];
  const scale = getHandScale(lm);
  const mirrorX = handedness === 'Left' ? -1 : 1;

  const features: number[] = [];
  for (let i = 0; i < 21; i++) {
    features.push(((lm[i].x - wrist.x) * mirrorX) / scale);
    features.push((lm[i].y - wrist.y) / scale);
    features.push(((lm[i].z - wrist.z) * 0.5) / scale);
  }

  // Add salient pairwise tip distances to sharpen pose discrimination
  const pairs: Array<[number, number]> = [
    [LM.THUMB_TIP, LM.INDEX_TIP],
    [LM.THUMB_TIP, LM.MIDDLE_TIP],
    [LM.THUMB_TIP, LM.RING_TIP],
    [LM.THUMB_TIP, LM.PINKY_TIP],
    [LM.INDEX_TIP, LM.MIDDLE_TIP],
    [LM.MIDDLE_TIP, LM.RING_TIP],
    [LM.RING_TIP, LM.PINKY_TIP],
    [LM.INDEX_TIP, LM.WRIST],
    [LM.MIDDLE_TIP, LM.WRIST],
    [LM.PINKY_TIP, LM.WRIST],
  ];
  for (const [a, b] of pairs) {
    features.push(dist2D(lm[a], lm[b]) / scale);
  }

  return features;
}
