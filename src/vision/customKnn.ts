import type { CustomSignSample, CustomSignSummary, RecognitionPrediction } from '../types/sign';

const STORAGE_KEY = 'signvision_custom_signs_v1';

export function loadCustomSigns(): CustomSignSample[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomSignSample =>
        item &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        Array.isArray(item.features)
    );
  } catch {
    return [];
  }
}

export function saveCustomSigns(samples: CustomSignSample[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(samples));
  } catch {
    // Ignore storage quota errors
  }
}

export function summarizeCustomSigns(samples: CustomSignSample[]): CustomSignSummary[] {
  const map = new Map<string, CustomSignSummary>();
  for (const s of samples) {
    const existing = map.get(s.label);
    if (existing) {
      existing.sampleCount += 1;
      existing.lastUpdated = Math.max(existing.lastUpdated, s.createdAt);
    } else {
      map.set(s.label, {
        label: s.label,
        sampleCount: 1,
        lastUpdated: s.createdAt,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.lastUpdated - a.lastUpdated);
}

function euclideanDistance(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum / Math.max(1, len));
}

/**
 * Classifies a feature vector against user-trained custom signs using distance-weighted KNN.
 * Returns null if the closest match is above the distance threshold.
 */
export function classifyCustomSign(
  features: number[],
  samples: CustomSignSample[],
  k = 5,
  maxDistance = 0.28
): RecognitionPrediction | null {
  if (samples.length === 0) return null;

  const scored = samples
    .map((sample) => ({
      label: sample.label,
      distance: euclideanDistance(features, sample.features),
    }))
    .sort((a, b) => a.distance - b.distance);

  if (scored[0].distance > maxDistance) {
    return null;
  }

  const neighbors = scored.slice(0, Math.min(k, scored.length));
  const weights = new Map<string, number>();
  let totalWeight = 0;

  for (const n of neighbors) {
    if (n.distance > maxDistance * 1.35) continue;
    const w = 1 / (n.distance + 0.02);
    weights.set(n.label, (weights.get(n.label) ?? 0) + w);
    totalWeight += w;
  }

  let bestLabel = '';
  let bestWeight = 0;
  for (const [label, weight] of weights.entries()) {
    if (weight > bestWeight) {
      bestWeight = weight;
      bestLabel = label;
    }
  }

  if (!bestLabel || totalWeight <= 0) return null;

  const voteRatio = bestWeight / totalWeight;
  const distScore = Math.max(0, 1 - scored[0].distance / maxDistance);
  const confidence = Math.min(0.99, Math.max(0.55, voteRatio * 0.55 + distScore * 0.45));

  if (confidence < 0.65) return null;

  return {
    label: bestLabel,
    category: 'custom',
    confidence,
    hint: 'Custom trained sign',
  };
}
