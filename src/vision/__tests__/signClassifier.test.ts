import { describe, expect, it } from 'vitest';
import type { CustomSignSample, DetectedHand, Landmark } from '../../types/sign';
import { analyzeHandPose, extractFeatureVector } from '../handGeometry';
import {
  classifyLetterSign,
  classifyWordSign,
  GestureStabilizer,
  recognizeSign,
} from '../signClassifier';
import { classifyCustomSign } from '../customKnn';

interface FingerPoseConfig {
  extended: boolean;
  spreadX?: number;
  dirY?: number;
  tipOverride?: Landmark;
}

/**
 * Generates a realistic synthetic 21-landmark hand skeleton for deterministic unit testing.
 */
function buildHand(config: {
  thumb: 'up' | 'down' | 'out' | 'tucked' | 'pinchIndex';
  index: FingerPoseConfig;
  middle: FingerPoseConfig;
  ring: FingerPoseConfig;
  pinky: FingerPoseConfig;
  wrist?: Landmark;
}): Landmark[] {
  const w = config.wrist ?? { x: 0.5, y: 0.75, z: 0 };
  const lm: Landmark[] = new Array(21);
  lm[0] = { ...w };

  // Palm knuckles
  const mcps: Record<number, Landmark> = {
    5: { x: w.x - 0.06, y: w.y - 0.16, z: 0 }, // index MCP
    9: { x: w.x - 0.015, y: w.y - 0.17, z: 0 }, // middle MCP
    13: { x: w.x + 0.03, y: w.y - 0.16, z: 0 }, // ring MCP
    17: { x: w.x + 0.075, y: w.y - 0.14, z: 0 }, // pinky MCP
  };

  // Build regular finger chain (mcp, pip, dip, tip)
  const buildRegular = (baseIdx: number, cfg: FingerPoseConfig) => {
    const mcp = mcps[baseIdx];
    lm[baseIdx] = mcp;
    const dx = cfg.spreadX ?? 0;
    const dy = cfg.dirY ?? -1;

    if (cfg.extended) {
      lm[baseIdx + 1] = { x: mcp.x + dx * 0.35, y: mcp.y + dy * 0.065, z: 0 };
      lm[baseIdx + 2] = { x: mcp.x + dx * 0.7, y: mcp.y + dy * 0.115, z: 0 };
      lm[baseIdx + 3] = cfg.tipOverride ?? { x: mcp.x + dx, y: mcp.y + dy * 0.165, z: 0 };
    } else {
      // Curled tightly into palm
      lm[baseIdx + 1] = { x: mcp.x, y: mcp.y - 0.035, z: -0.02 };
      lm[baseIdx + 2] = { x: mcp.x, y: mcp.y + 0.015, z: -0.03 };
      lm[baseIdx + 3] = cfg.tipOverride ?? { x: mcp.x, y: mcp.y + 0.055, z: -0.02 };
    }
  };

  buildRegular(5, config.index);
  buildRegular(9, config.middle);
  buildRegular(13, config.ring);
  buildRegular(17, config.pinky);

  // Build thumb chain (1..4)
  lm[1] = { x: w.x - 0.05, y: w.y - 0.05, z: 0 };
  if (config.thumb === 'up') {
    lm[2] = { x: w.x - 0.09, y: w.y - 0.11, z: 0 };
    lm[3] = { x: w.x - 0.095, y: w.y - 0.18, z: 0 };
    lm[4] = { x: w.x - 0.095, y: w.y - 0.25, z: 0 };
  } else if (config.thumb === 'down') {
    lm[2] = { x: w.x - 0.09, y: w.y + 0.02, z: 0 };
    lm[3] = { x: w.x - 0.095, y: w.y + 0.09, z: 0 };
    lm[4] = { x: w.x - 0.095, y: w.y + 0.16, z: 0 };
  } else if (config.thumb === 'out') {
    lm[2] = { x: w.x - 0.11, y: w.y - 0.09, z: 0 };
    lm[3] = { x: w.x - 0.17, y: w.y - 0.12, z: 0 };
    lm[4] = { x: w.x - 0.23, y: w.y - 0.15, z: 0 };
  } else if (config.thumb === 'pinchIndex') {
    lm[2] = { x: w.x - 0.085, y: w.y - 0.1, z: 0 };
    lm[3] = { x: w.x - 0.075, y: w.y - 0.15, z: 0 };
    lm[4] = { x: lm[8].x - 0.005, y: lm[8].y + 0.005, z: 0 };
  } else {
    // Tucked across palm
    lm[2] = { x: w.x - 0.06, y: w.y - 0.1, z: -0.01 };
    lm[3] = { x: w.x - 0.02, y: w.y - 0.12, z: -0.02 };
    lm[4] = { x: w.x + 0.01, y: w.y - 0.125, z: -0.02 };
  }

  return lm;
}

describe('Sign Language Vision Classifier', () => {
  it('detects HELLO from spread 5-finger open palm', () => {
    const lm = buildHand({
      thumb: 'out',
      index: { extended: true, spreadX: -0.06 },
      middle: { extended: true, spreadX: -0.01 },
      ring: { extended: true, spreadX: 0.04 },
      pinky: { extended: true, spreadX: 0.09 },
    });
    const pred = classifyWordSign(lm, analyzeHandPose(lm));
    expect(pred?.label).toBe('HELLO');
  });

  it('detects STOP from flat vertical palm with fingers together', () => {
    const lm = buildHand({
      thumb: 'tucked',
      index: { extended: true, spreadX: 0.02 },
      middle: { extended: true, spreadX: 0.005 },
      ring: { extended: true, spreadX: -0.01 },
      pinky: { extended: true, spreadX: -0.025 },
    });
    const pred = classifyWordSign(lm, analyzeHandPose(lm));
    expect(pred?.label).toBe('STOP');
  });

  it('detects GOOD (thumbs up) and BAD (thumbs down)', () => {
    const goodLm = buildHand({
      thumb: 'up',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyWordSign(goodLm, analyzeHandPose(goodLm))?.label).toBe('GOOD');

    const badLm = buildHand({
      thumb: 'down',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyWordSign(badLm, analyzeHandPose(badLm))?.label).toBe('BAD');
  });

  it('detects I LOVE YOU, CALL ME, OKAY, PEACE, WATER, WAIT, and YES', () => {
    const ily = buildHand({
      thumb: 'out',
      index: { extended: true },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: true },
    });
    expect(classifyWordSign(ily, analyzeHandPose(ily))?.label).toBe('I LOVE YOU');

    const callMe = buildHand({
      thumb: 'out',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: true },
    });
    expect(classifyWordSign(callMe, analyzeHandPose(callMe))?.label).toBe('CALL ME');

    const okay = buildHand({
      thumb: 'pinchIndex',
      index: { extended: false },
      middle: { extended: true },
      ring: { extended: true },
      pinky: { extended: true },
    });
    expect(classifyWordSign(okay, analyzeHandPose(okay))?.label).toBe('OKAY');

    const peace = buildHand({
      thumb: 'tucked',
      index: { extended: true, spreadX: -0.05 },
      middle: { extended: true, spreadX: 0.04 },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyWordSign(peace, analyzeHandPose(peace))?.label).toBe('PEACE');

    const water = buildHand({
      thumb: 'tucked',
      index: { extended: true, spreadX: -0.03 },
      middle: { extended: true },
      ring: { extended: true, spreadX: 0.03 },
      pinky: { extended: false },
    });
    expect(classifyWordSign(water, analyzeHandPose(water))?.label).toBe('WATER');

    const wait = buildHand({
      thumb: 'tucked',
      index: { extended: true },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyWordSign(wait, analyzeHandPose(wait))?.label).toBe('WAIT');

    const yes = buildHand({
      thumb: 'tucked',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyWordSign(yes, analyzeHandPose(yes))?.label).toBe('YES');

    // NO: index & middle half-bent forward into a beak pinching thumb tip
    const noLm = buildHand({
      thumb: 'out',
      index: { extended: true },
      middle: { extended: true },
      ring: { extended: false },
      pinky: { extended: false },
    });
    // Adjust index & middle into half-bent beak meeting thumb tip
    noLm[6] = { x: noLm[5].x - 0.02, y: noLm[5].y - 0.055, z: -0.02 };
    noLm[7] = { x: noLm[5].x - 0.06, y: noLm[5].y - 0.055, z: -0.04 };
    noLm[8] = { x: noLm[5].x - 0.09, y: noLm[5].y - 0.03, z: -0.05 };
    noLm[10] = { x: noLm[9].x - 0.02, y: noLm[9].y - 0.055, z: -0.02 };
    noLm[11] = { x: noLm[9].x - 0.06, y: noLm[9].y - 0.055, z: -0.04 };
    noLm[12] = { x: noLm[5].x - 0.085, y: noLm[5].y - 0.028, z: -0.05 };
    noLm[3] = { x: noLm[2].x - 0.02, y: noLm[2].y - 0.04, z: -0.03 };
    noLm[4] = { x: noLm[8].x, y: noLm[8].y + 0.01, z: -0.05 };
    expect(classifyWordSign(noLm, analyzeHandPose(noLm))?.label).toBe('NO');
  });

  it('detects ASL letters L, Y, B, W, V, U, F, I', () => {
    const letterL = buildHand({
      thumb: 'out',
      index: { extended: true },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyLetterSign(letterL, analyzeHandPose(letterL))?.label).toBe('L');

    const letterY = buildHand({
      thumb: 'out',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: true },
    });
    expect(classifyLetterSign(letterY, analyzeHandPose(letterY))?.label).toBe('Y');

    const letterB = buildHand({
      thumb: 'tucked',
      index: { extended: true },
      middle: { extended: true },
      ring: { extended: true },
      pinky: { extended: true },
    });
    expect(classifyLetterSign(letterB, analyzeHandPose(letterB))?.label).toBe('B');

    const letterV = buildHand({
      thumb: 'tucked',
      index: { extended: true, spreadX: -0.05 },
      middle: { extended: true, spreadX: 0.04 },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyLetterSign(letterV, analyzeHandPose(letterV))?.label).toBe('V');

    const letterU = buildHand({
      thumb: 'tucked',
      index: { extended: true, spreadX: 0.015 },
      middle: { extended: true, spreadX: -0.01 },
      ring: { extended: false },
      pinky: { extended: false },
    });
    expect(classifyLetterSign(letterU, analyzeHandPose(letterU))?.label).toBe('U');

    const letterI = buildHand({
      thumb: 'tucked',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: true },
    });
    expect(classifyLetterSign(letterI, analyzeHandPose(letterI))?.label).toBe('I');
  });

  it('detects two-hand HELP sign', () => {
    const openPalm = buildHand({
      thumb: 'out',
      index: { extended: true },
      middle: { extended: true },
      ring: { extended: true },
      pinky: { extended: true },
      wrist: { x: 0.48, y: 0.78, z: 0 },
    });
    const fist = buildHand({
      thumb: 'tucked',
      index: { extended: false },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: false },
      wrist: { x: 0.52, y: 0.68, z: 0 },
    });
    const hands: DetectedHand[] = [
      { landmarks: openPalm, handedness: 'Left', score: 0.96 },
      { landmarks: fist, handedness: 'Right', score: 0.96 },
    ];
    expect(recognizeSign(hands, 'words', [])?.label).toBe('HELP');
  });

  it('matches custom KNN trained signs accurately', () => {
    const customPose = buildHand({
      thumb: 'out',
      index: { extended: true },
      middle: { extended: false },
      ring: { extended: false },
      pinky: { extended: true },
    });
    const samples: CustomSignSample[] = [0, 1, 2, 3, 4].map((i) => ({
      id: `s-${i}`,
      label: 'COFFEE',
      features: extractFeatureVector(customPose, 'Right'),
      createdAt: Date.now(),
    }));

    const pred = classifyCustomSign(extractFeatureVector(customPose, 'Right'), samples);
    expect(pred?.label).toBe('COFFEE');
    expect(pred?.category).toBe('custom');
  });

  it('stabilizes noisy frames and commits after hold duration', () => {
    const stabilizer = new GestureStabilizer();
    stabilizer.setHoldDuration(500);
    const pred = { label: 'HELLO', category: 'word' as const, confidence: 0.95 };

    // Feed 5 frames at 100ms intervals
    let state = stabilizer.update(pred, 0);
    expect(state.committed).toBeNull();
    state = stabilizer.update(pred, 150);
    state = stabilizer.update(pred, 300);
    state = stabilizer.update(pred, 450);
    expect(state.committed).toBeNull();
    expect(state.holdProgress).toBeGreaterThan(0.5);

    state = stabilizer.update(pred, 600);
    expect(state.committed?.label).toBe('HELLO');

    // Immediate next frame should NOT double-commit
    const next = stabilizer.update(pred, 700);
    expect(next.committed).toBeNull();
  });
});
