import type {
  CustomSignSample,
  DetectedHand,
  Landmark,
  RecognitionMode,
  RecognitionPrediction,
} from '../types/sign';
import {
  analyzeHandPose,
  dist2D,
  extractFeatureVector,
  LM,
  type HandPoseAnalysis,
} from './handGeometry';
import { classifyCustomSign } from './customKnn';

interface MotionSample {
  x: number;
  y: number;
  t: number;
}

export interface StabilizerState {
  currentCandidate: RecognitionPrediction | null;
  holdProgress: number; // 0..1
  committed: RecognitionPrediction | null;
}

/**
 * Tracks short wrist trajectory to identify subtle motion signs (wave, J, Z).
 */
export class MotionTracker {
  private history: MotionSample[] = [];
  private readonly maxAgeMs = 750;

  push(point: Landmark, now: number): void {
    this.history.push({ x: point.x, y: point.y, t: now });
    while (this.history.length > 0 && now - this.history[0].t > this.maxAgeMs) {
      this.history.shift();
    }
  }

  clear(): void {
    this.history = [];
  }

  getStats(): { spanX: number; spanY: number; reversalsX: number; speed: number } {
    if (this.history.length < 5) {
      return { spanX: 0, spanY: 0, reversalsX: 0, speed: 0 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let totalDist = 0;
    let reversalsX = 0;
    let prevDirX = 0;

    for (let i = 0; i < this.history.length; i++) {
      const p = this.history[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;

      if (i > 0) {
        const prev = this.history[i - 1];
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        totalDist += Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.012) {
          const dir = Math.sign(dx);
          if (prevDirX !== 0 && dir !== prevDirX) {
            reversalsX++;
          }
          prevDirX = dir;
        }
      }
    }

    const dtSec = Math.max(0.05, (this.history[this.history.length - 1].t - this.history[0].t) / 1000);
    return {
      spanX: maxX - minX,
      spanY: maxY - minY,
      reversalsX,
      speed: totalDist / dtSec,
    };
  }
}

/**
 * Classifies two-hand sign language words (HELP, MORE).
 */
function classifyTwoHandWord(hands: DetectedHand[]): RecognitionPrediction | null {
  if (hands.length < 2) return null;
  const h1 = analyzeHandPose(hands[0].landmarks);
  const h2 = analyzeHandPose(hands[1].landmarks);

  const avgScale = (h1.scale + h2.scale) * 0.5;
  const palmDist = dist2D(h1.palmCenter, h2.palmCenter) / avgScale;

  // HELP: One closed fist resting near/above one open flat palm
  const h1Open = h1.extendedCount === 4;
  const h2Open = h2.extendedCount === 4;
  const h1Fist = h1.extendedCount === 0;
  const h2Fist = h2.extendedCount === 0;

  if (((h1Open && h2Fist) || (h2Open && h1Fist)) && palmDist < 2.2) {
    return {
      label: 'HELP',
      category: 'word',
      confidence: 0.91,
      hint: 'Two-hand sign (fist + open palm)',
    };
  }

  // MORE: Both hands pinched/tapered with fingertips close together
  const h1Pinched =
    h1.thumbIndexTipDist < 0.65 &&
    h1.thumbMiddleTipDist < 0.72 &&
    h1.extendedCount <= 1;
  const h2Pinched =
    h2.thumbIndexTipDist < 0.65 &&
    h2.thumbMiddleTipDist < 0.72 &&
    h2.extendedCount <= 1;

  const tipGap =
    dist2D(hands[0].landmarks[LM.INDEX_TIP], hands[1].landmarks[LM.INDEX_TIP]) / avgScale;

  if (h1Pinched && h2Pinched && tipGap < 1.6) {
    return {
      label: 'MORE',
      category: 'word',
      confidence: 0.89,
      hint: 'Two-hand sign (pinched fingertips)',
    };
  }

  return null;
}

/**
 * Classifies common conversational sign language words from a single hand pose.
 */
export function classifyWordSign(
  lm: Landmark[],
  pose: HandPoseAnalysis,
  motionStats?: { spanX: number; spanY: number; reversalsX: number; speed: number }
): RecognitionPrediction | null {
  const { thumb, index, middle, ring, pinky } = pose.fingers;
  const iExt = index.curl === 'extended';
  const mExt = middle.curl === 'extended';
  const rExt = ring.curl === 'extended';
  const pExt = pinky.curl === 'extended';
  const tExt = thumb.curl === 'extended';

  const iCurled = index.curl === 'curled';
  const mCurled = middle.curl === 'curled';
  const rCurled = ring.curl === 'curled';
  const pCurled = pinky.curl === 'curled';

  // 1. OKAY: Thumb + Index touching in circle, Middle + Ring + Pinky extended
  if (
    pose.thumbIndexTipDist < 0.48 &&
    mExt &&
    rExt &&
    pExt &&
    !iExt
  ) {
    return { label: 'OKAY', category: 'word', confidence: 0.95, hint: 'Thumb & index circle' };
  }

  // 2. I LOVE YOU: Thumb + Index + Pinky extended, Middle & Ring curled
  if (tExt && iExt && pExt && mCurled && rCurled) {
    return { label: 'I LOVE YOU', category: 'word', confidence: 0.96, hint: 'ASL ILY handshape' };
  }

  // 3. AWESOME (Rock sign): Index + Pinky extended, Middle & Ring curled, Thumb tucked
  if (!tExt && iExt && pExt && mCurled && rCurled) {
    return { label: 'AWESOME', category: 'word', confidence: 0.92, hint: 'Index + pinky up' };
  }

  // 4. CALL ME (Shaka / Y): Thumb + Pinky extended, Index + Middle + Ring curled
  if (tExt && pExt && iCurled && mCurled && rCurled) {
    return { label: 'CALL ME', category: 'word', confidence: 0.94, hint: 'Thumb & pinky extended' };
  }

  // 5. WATER (ASL W): Index + Middle + Ring extended, Pinky curled
  if (iExt && mExt && rExt && pCurled) {
    return { label: 'WATER', category: 'word', confidence: 0.91, hint: 'ASL W handshape' };
  }

  // 6. PEACE: Index + Middle extended & spread in V, Ring + Pinky curled
  if (iExt && mExt && rCurled && pCurled && pose.indexMiddleTipDist >= 0.35 && pose.handPointingUp) {
    return { label: 'PEACE', category: 'word', confidence: 0.94, hint: 'V sign' };
  }

  // 7. WAIT: Single index finger pointing straight up
  if (iExt && mCurled && rCurled && pCurled && !tExt && pose.indexDirY < -0.6) {
    return { label: 'WAIT', category: 'word', confidence: 0.91, hint: 'Index pointing up' };
  }

  // 8. NO: Index & Middle half-bent/beak-pinched onto thumb tip, Ring & Pinky curled
  const beakShape =
    (index.curl === 'half' || middle.curl === 'half') &&
    index.angle > 82 &&
    middle.angle > 82 &&
    lm[LM.INDEX_TIP].y < lm[LM.INDEX_MCP].y + pose.scale * 0.12;

  if (
    !iExt &&
    !mExt &&
    rCurled &&
    pCurled &&
    beakShape &&
    pose.thumbIndexTipDist < 0.55 &&
    pose.thumbMiddleTipDist < 0.62
  ) {
    return { label: 'NO', category: 'word', confidence: 0.87, hint: 'Index & middle beak pinched to thumb' };
  }

  // 9. GOOD / BAD / YES (all 4 regular fingers curled into fist)
  if (iCurled && mCurled && rCurled && pCurled) {
    // GOOD: Thumbs up
    if (pose.thumbPointingUp && lm[LM.THUMB_TIP].y < lm[LM.INDEX_MCP].y - pose.scale * 0.28) {
      return { label: 'GOOD', category: 'word', confidence: 0.96, hint: 'Thumbs up' };
    }
    // BAD: Thumbs down
    if (pose.thumbPointingDown && lm[LM.THUMB_TIP].y > lm[LM.PINKY_MCP].y + pose.scale * 0.25) {
      return { label: 'BAD', category: 'word', confidence: 0.95, hint: 'Thumbs down' };
    }
    // YES: Closed vertical fist (thumb folded across)
    if (pose.handPointingUp && !pose.thumbPointingUp && !pose.thumbPointingDown) {
      return { label: 'YES', category: 'word', confidence: 0.88, hint: 'Closed fist (ASL S)' };
    }
  }

  // 10. Open hand signs: THANK YOU, HELLO, STOP
  if (iExt && mExt && rExt && pExt) {
    // THANK YOU: Flat open hand tilted horizontally (fingers pointing sideways)
    if (pose.handPointingSideways) {
      return { label: 'THANK YOU', category: 'word', confidence: 0.9, hint: 'Horizontal flat palm' };
    }

    const avgSpread =
      (pose.indexMiddleTipDist + pose.middleRingTipDist + pose.ringPinkyTipDist) / 3;
    const isWaving = (motionStats?.reversalsX ?? 0) >= 1 && (motionStats?.spanX ?? 0) > 0.08;

    // HELLO: All 5 fingers spread wide or waving
    if ((tExt && avgSpread > 0.36) || isWaving) {
      return {
        label: 'HELLO',
        category: 'word',
        confidence: isWaving ? 0.97 : 0.93,
        hint: isWaving ? 'Waving open hand' : 'Open 5-finger hand',
      };
    }

    // STOP: Vertical flat palm with 4 fingers pressed closely together
    if (pose.handPointingUp && avgSpread <= 0.36) {
      return { label: 'STOP', category: 'word', confidence: 0.92, hint: 'Flat palm, fingers together' };
    }
  }

  return null;
}

/**
 * Classifies ASL fingerspelling letters (A-Z) + SPACE action from hand landmarks.
 */
export function classifyLetterSign(
  lm: Landmark[],
  pose: HandPoseAnalysis,
  motionStats?: { spanX: number; spanY: number; reversalsX: number; speed: number }
): RecognitionPrediction | null {
  const { thumb, index, middle, ring, pinky } = pose.fingers;
  const iExt = index.curl === 'extended';
  const mExt = middle.curl === 'extended';
  const rExt = ring.curl === 'extended';
  const pExt = pinky.curl === 'extended';
  const tExt = thumb.curl === 'extended';

  const iCurled = index.curl === 'curled';
  const mCurled = middle.curl === 'curled';
  const rCurled = ring.curl === 'curled';
  const pCurled = pinky.curl === 'curled';

  // F: Thumb & Index touching in circle, Middle + Ring + Pinky extended
  if (pose.thumbIndexTipDist < 0.48 && mExt && rExt && pExt && !iExt) {
    return { label: 'F', category: 'letter', confidence: 0.95 };
  }

  // B: All 4 fingers extended upward tightly together, thumb tucked across palm
  if (iExt && mExt && rExt && pExt && !tExt && pose.handPointingUp) {
    return { label: 'B', category: 'letter', confidence: 0.94 };
  }

  // W: Index + Middle + Ring extended upward, Pinky curled
  if (iExt && mExt && rExt && pCurled && pose.handPointingUp) {
    return { label: 'W', category: 'letter', confidence: 0.93 };
  }

  // Y: Thumb + Pinky extended, middle three curled
  if (tExt && pExt && iCurled && mCurled && rCurled) {
    return { label: 'Y', category: 'letter', confidence: 0.95 };
  }

  // I / J: Only pinky extended
  if (!tExt && pExt && iCurled && mCurled && rCurled) {
    if ((motionStats?.spanY ?? 0) > 0.1 && (motionStats?.spanX ?? 0) > 0.06) {
      return { label: 'J', category: 'letter', confidence: 0.87, hint: 'Pinky scoop motion' };
    }
    return { label: 'I', category: 'letter', confidence: 0.94 };
  }

  // L: Index straight up + Thumb extended out sideways, other 3 curled
  if (iExt && tExt && mCurled && rCurled && pCurled && pose.indexDirY < -0.55) {
    return { label: 'L', category: 'letter', confidence: 0.96 };
  }

  // Q: Index + Thumb pointing downward
  if (iExt && mCurled && rCurled && pCurled && pose.indexDirY > 0.55) {
    return { label: 'Q', category: 'letter', confidence: 0.89 };
  }

  // G / SPACE: Index pointing sideways horizontally (single finger)
  if (iExt && mCurled && rCurled && pCurled && Math.abs(pose.indexDirX) > 0.72) {
    if (tExt) {
      return { label: 'SPACE', category: 'action', confidence: 0.88, hint: 'Insert word space' };
    }
    return { label: 'G', category: 'letter', confidence: 0.9 };
  }

  // H: Index + Middle pointing sideways horizontally
  if (iExt && mExt && rCurled && pCurled && Math.abs(pose.indexDirX) > 0.68) {
    return { label: 'H', category: 'letter', confidence: 0.91 };
  }

  // P: Index + Middle pointing downward
  if (iExt && mExt && rCurled && pCurled && pose.indexDirY > 0.52) {
    return { label: 'P', category: 'letter', confidence: 0.88 };
  }

  // R, U, V, K: Index + Middle extended upward, Ring + Pinky curled
  if (iExt && mExt && rCurled && pCurled && pose.handPointingUp) {
    if (pose.indexMiddleCrossed) {
      return { label: 'R', category: 'letter', confidence: 0.9 };
    }
    if (pose.indexMiddleTipDist < 0.34) {
      return { label: 'U', category: 'letter', confidence: 0.93 };
    }
    // K: thumb pushed upward between spread index and middle fingers
    const thumbUpBetween =
      lm[LM.THUMB_TIP].y < lm[LM.INDEX_MCP].y + pose.scale * 0.12 &&
      pose.thumbMiddlePipDist < 0.55;
    if (thumbUpBetween) {
      return { label: 'K', category: 'letter', confidence: 0.88 };
    }
    return { label: 'V', category: 'letter', confidence: 0.94 };
  }

  // D / Z: Single index finger pointing straight up, thumb tucked near middle finger
  if (iExt && mCurled && rCurled && pCurled && !tExt && pose.indexDirY < -0.58) {
    if ((motionStats?.reversalsX ?? 0) >= 1 && (motionStats?.spanX ?? 0) > 0.09) {
      return { label: 'Z', category: 'letter', confidence: 0.86, hint: 'Index zig-zag motion' };
    }
    return { label: 'D', category: 'letter', confidence: 0.92 };
  }

  // X: Index half-bent (hooked), middle + ring + pinky curled
  if (index.curl === 'half' && mCurled && rCurled && pCurled && pose.thumbIndexTipDist > 0.45) {
    return { label: 'X', category: 'letter', confidence: 0.88 };
  }

  // O vs C: All fingers curved/half-curled forming either a closed circle (O) or open cup (C)
  const curvedShape =
    index.curl !== 'extended' &&
    middle.curl !== 'extended' &&
    ring.curl !== 'extended' &&
    pinky.curl !== 'extended';

  if (curvedShape) {
    // O: Thumb tip touching index & middle tips
    if (
      pose.thumbIndexTipDist < 0.44 &&
      pose.thumbMiddleTipDist < 0.55 &&
      index.angle > 75 &&
      middle.angle > 75
    ) {
      return { label: 'O', category: 'letter', confidence: 0.91 };
    }

    // C: Curved cup with clear gap between thumb tip and index tip
    if (
      pose.thumbIndexTipDist >= 0.45 &&
      pose.thumbIndexTipDist <= 1.25 &&
      index.curl === 'half' &&
      middle.curl === 'half' &&
      ring.curl === 'half'
    ) {
      return { label: 'C', category: 'letter', confidence: 0.89 };
    }
  }

  // Closed-fist family: A, S, E, T, N, M
  if (iCurled && mCurled && rCurled && pCurled) {
    const thumbTip = lm[LM.THUMB_TIP];
    const indexMcp = lm[LM.INDEX_MCP];
    const indexPip = lm[LM.INDEX_PIP];
    const middlePip = lm[LM.MIDDLE_PIP];
    const ringPip = lm[LM.RING_PIP];

    // A: Thumb upright along the outside of the fist
    if (
      pose.thumbPointingUp ||
      (thumbTip.y < indexPip.y + pose.scale * 0.12 &&
        dist2D(thumbTip, indexMcp) / pose.scale < 0.65 &&
        !pose.thumbAcrossPalm)
    ) {
      return { label: 'A', category: 'letter', confidence: 0.91 };
    }

    // E: Fingertips tightly curled down right onto the low tucked thumb
    const tipsNearThumb =
      pose.thumbIndexTipDist < 0.42 &&
      pose.thumbMiddleTipDist < 0.46 &&
      pose.thumbRingTipDist < 0.52;
    if (tipsNearThumb) {
      return { label: 'E', category: 'letter', confidence: 0.86 };
    }

    // T: Thumb tip tucked right between index PIP and middle PIP
    if (
      dist2D(thumbTip, indexPip) / pose.scale < 0.42 &&
      dist2D(thumbTip, middlePip) / pose.scale < 0.45 &&
      thumbTip.y < lm[LM.INDEX_TIP].y
    ) {
      return { label: 'T', category: 'letter', confidence: 0.84 };
    }

    // M: Thumb tucked deep across near ring/pinky side
    if (dist2D(thumbTip, ringPip) / pose.scale < 0.46 && thumbTip.y > middlePip.y) {
      return { label: 'M', category: 'letter', confidence: 0.82 };
    }

    // N: Thumb tucked between middle and ring
    if (dist2D(thumbTip, middlePip) / pose.scale < 0.44 && thumbTip.y > indexPip.y) {
      return { label: 'N', category: 'letter', confidence: 0.82 };
    }

    // S: Standard closed fist with thumb folded across front
    return { label: 'S', category: 'letter', confidence: 0.88 };
  }

  return null;
}

/**
 * Top-level unified recognizer combining Custom KNN, Two-Hand Words, Words, and ASL Letters.
 */
export function recognizeSign(
  hands: DetectedHand[],
  mode: RecognitionMode,
  customSamples: CustomSignSample[],
  motionStats?: { spanX: number; spanY: number; reversalsX: number; speed: number }
): RecognitionPrediction | null {
  if (hands.length === 0) return null;

  const primary = hands[0];

  // Always check user-trained custom signs first if any exist (except strict letters mode if desired,
  // actually checking custom signs in 'words' and 'auto' gives instant custom-word support).
  if (customSamples.length > 0 && mode !== 'letters') {
    const features = extractFeatureVector(primary.landmarks, primary.handedness);
    const customPred = classifyCustomSign(features, customSamples);
    if (customPred) return customPred;
  }

  // Two-hand word detection (HELP, MORE)
  if (hands.length >= 2 && (mode === 'words' || mode === 'auto')) {
    const twoHand = classifyTwoHandWord(hands);
    if (twoHand) return twoHand;
  }

  const pose = analyzeHandPose(primary.landmarks);

  if (mode === 'words') {
    return classifyWordSign(primary.landmarks, pose, motionStats);
  }

  if (mode === 'letters') {
    return classifyLetterSign(primary.landmarks, pose, motionStats);
  }

  // Auto mode: prefer unambiguous word signs first, fall back to ASL letters
  const wordMatch = classifyWordSign(primary.landmarks, pose, motionStats);
  if (wordMatch && wordMatch.confidence >= 0.9) {
    return wordMatch;
  }
  return classifyLetterSign(primary.landmarks, pose, motionStats) ?? wordMatch;
}

/**
 * Temporal stabilizer with majority voting + hold-to-commit hysteresis
 * so shaky frames never spam duplicate words or letters.
 */
export class GestureStabilizer {
  private window: Array<RecognitionPrediction | null> = [];
  private readonly windowSize = 7;

  private activeLabel: string | null = null;
  private activeStartMs = 0;
  private lastCommittedLabel: string | null = null;
  private lastCommitMs = 0;
  private holdDurationMs = 850;
  private readonly repeatCooldownMs = 1500;

  setHoldDuration(ms: number): void {
    this.holdDurationMs = Math.max(300, Math.min(2500, ms));
  }

  reset(): void {
    this.window = [];
    this.activeLabel = null;
    this.activeStartMs = 0;
    this.lastCommittedLabel = null;
  }

  update(prediction: RecognitionPrediction | null, nowMs: number): StabilizerState {
    this.window.push(prediction);
    if (this.window.length > this.windowSize) {
      this.window.shift();
    }

    // Majority vote over the sliding window
    const counts = new Map<string, { count: number; best: RecognitionPrediction }>();
    for (const item of this.window) {
      if (!item) continue;
      const entry = counts.get(item.label);
      if (entry) {
        entry.count += 1;
        if (item.confidence > entry.best.confidence) {
          entry.best = item;
        }
      } else {
        counts.set(item.label, { count: 1, best: item });
      }
    }

    let majority: RecognitionPrediction | null = null;
    let bestCount = 0;
    for (const { count, best } of counts.values()) {
      if (count > bestCount) {
        bestCount = count;
        majority = best;
      }
    }

    // Require at least 4 matching frames out of 7 (or >50% when warming up)
    const minVotes = Math.min(4, Math.ceil(this.window.length * 0.6));
    if (!majority || bestCount < minVotes) {
      this.activeLabel = null;
      this.activeStartMs = 0;
      // Dropping hand / neutral pose clears lock so same sign can be signed again immediately
      if (bestCount === 0) {
        this.lastCommittedLabel = null;
      }
      return { currentCandidate: null, holdProgress: 0, committed: null };
    }

    if (majority.label !== this.activeLabel) {
      this.activeLabel = majority.label;
      this.activeStartMs = nowMs;
      if (majority.label !== this.lastCommittedLabel) {
        this.lastCommittedLabel = null;
      }
    }

    // Prevent rapid repeat if the user keeps holding the exact same sign after committing
    if (
      this.lastCommittedLabel === majority.label &&
      nowMs - this.lastCommitMs < this.repeatCooldownMs
    ) {
      return { currentCandidate: majority, holdProgress: 1, committed: null };
    }

    // If they kept holding past cooldown, restart the hold timer cleanly
    if (this.lastCommittedLabel === majority.label) {
      this.activeStartMs = nowMs;
      this.lastCommittedLabel = null;
    }

    const elapsed = nowMs - this.activeStartMs;
    const holdProgress = Math.min(1, Math.max(0, elapsed / this.holdDurationMs));

    if (elapsed >= this.holdDurationMs) {
      this.lastCommittedLabel = majority.label;
      this.lastCommitMs = nowMs;
      return {
        currentCandidate: majority,
        holdProgress: 1,
        committed: majority,
      };
    }

    return {
      currentCandidate: majority,
      holdProgress,
      committed: null,
    };
  }
}
