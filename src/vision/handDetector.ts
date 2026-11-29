import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { DetectedHand, Handedness } from '../types/sign';

const LOCAL_WASM_ROOT = '/mediapipe/wasm';
const CDN_WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';

const LOCAL_MODEL_URL = '/models/hand_landmarker.task';
const CDN_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

export class HandVisionEngine {
  private landmarker: HandLandmarker | null = null;
  private lastTimestamp = -1;

  async init(onStatus?: (msg: string) => void): Promise<void> {
    if (this.landmarker) return;

    onStatus?.('Loading MediaPipe vision runtime...');
    const hasLocalWasm = await assetExists(`${LOCAL_WASM_ROOT}/vision_wasm_internal.wasm`);
    const wasmRoot = hasLocalWasm ? LOCAL_WASM_ROOT : CDN_WASM_ROOT;
    const vision = await FilesetResolver.forVisionTasks(wasmRoot);

    onStatus?.('Loading 21-point hand landmark model...');
    const hasLocalModel = await assetExists(LOCAL_MODEL_URL);
    const modelAssetPath = hasLocalModel ? LOCAL_MODEL_URL : CDN_MODEL_URL;

    // Prefer GPU delegate, gracefully fall back to CPU if WebGL/GPU fails
    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    } catch {
      onStatus?.('Initializing CPU hand tracking fallback...');
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    }

    onStatus?.('Vision model ready');
  }

  detectFrame(video: HTMLVideoElement, timestampMs: number): DetectedHand[] {
    if (!this.landmarker || video.readyState < 2) return [];
    // MediaPipe requires strictly increasing timestamps in VIDEO mode
    const ts = timestampMs > this.lastTimestamp ? timestampMs : this.lastTimestamp + 1;
    this.lastTimestamp = ts;

    const result = this.landmarker.detectForVideo(video, ts);
    if (!result.landmarks || result.landmarks.length === 0) return [];

    return result.landmarks.map((landmarks, idx) => {
      const cat = result.handednesses?.[idx]?.[0];
      const rawName = cat?.categoryName ?? 'Right';
      const handedness: Handedness = rawName === 'Left' ? 'Left' : 'Right';
      return {
        landmarks,
        worldLandmarks: result.worldLandmarks?.[idx],
        handedness,
        score: cat?.score ?? 0.9,
      };
    });
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
