export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export type Handedness = 'Left' | 'Right';

export interface DetectedHand {
  landmarks: Landmark[];
  worldLandmarks?: Landmark[];
  handedness: Handedness;
  score: number;
}

export type RecognitionMode = 'words' | 'letters' | 'auto';

export type SignCategory = 'word' | 'letter' | 'custom' | 'action';

export interface RecognitionPrediction {
  label: string;
  category: SignCategory;
  confidence: number;
  hint?: string;
}

export interface CustomSignSample {
  id: string;
  label: string;
  features: number[];
  createdAt: number;
}

export interface CustomSignSummary {
  label: string;
  sampleCount: number;
  lastUpdated: number;
}

export interface TranscriptEntry {
  id: string;
  text: string;
  category: SignCategory;
  confidence: number;
  timestamp: number;
}

export interface SignGuideItem {
  label: string;
  category: 'word' | 'letter';
  emoji: string;
  fingers: string;
  howTo: string;
  twoHand?: boolean;
}
