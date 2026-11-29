import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hand, Layers, ScanFace, Type } from 'lucide-react';
import type {
  CustomSignSample,
  DetectedHand,
  RecognitionMode,
  RecognitionPrediction,
  TranscriptEntry,
} from './types/sign';
import { HandVisionEngine } from './vision/handDetector';
import { extractFeatureVector, LM } from './vision/handGeometry';
import {
  GestureStabilizer,
  MotionTracker,
  recognizeSign,
} from './vision/signClassifier';
import { renderHandOverlay } from './vision/handRenderer';
import {
  loadCustomSigns,
  saveCustomSigns,
  summarizeCustomSigns,
} from './vision/customKnn';
import { speakText, stopSpeaking } from './utils/speech';
import { CameraStage } from './components/CameraStage';
import { TranscriptPanel } from './components/TranscriptPanel';
import { RightDrawerTabs } from './components/RightDrawerTabs';

const CUSTOM_SAMPLES_TARGET = 15;

export const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const engineRef = useRef<HandVisionEngine | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const stabilizerRef = useRef(new GestureStabilizer());
  const motionRef = useRef(new MotionTracker());

  // Mutable refs for latest state inside requestAnimationFrame loop
  const modeRef = useRef<RecognitionMode>('words');
  const mirroredRef = useRef(true);
  const showSkeletonRef = useRef(true);
  const showBoundingBoxRef = useRef(true);
  const customSamplesRef = useRef<CustomSignSample[]>([]);
  const autoSpeakRef = useRef(true);
  const recordingTargetRef = useRef<{ label: string; collected: CustomSignSample[] } | null>(null);

  // UI state
  const [mode, setMode] = useState<RecognitionMode>('words');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelStatus, setModelStatus] = useState('Idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [mirrored, setMirrored] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showBoundingBox, setShowBoundingBox] = useState(true);
  const [holdDurationMs, setHoldDurationMs] = useState(850);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const [fps, setFps] = useState(0);
  const [handsDetected, setHandsDetected] = useState(0);
  const [prediction, setPrediction] = useState<RecognitionPrediction | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [justCommittedLabel, setJustCommittedLabel] = useState<string | null>(null);

  const [words, setWords] = useState<string[]>([]);
  const [currentSpelling, setCurrentSpelling] = useState('');
  const [history, setHistory] = useState<TranscriptEntry[]>([]);
  const [customSamples, setCustomSamples] = useState<CustomSignSample[]>(() => loadCustomSigns());

  const [isRecordingCustom, setIsRecordingCustom] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);

  // Keep refs synchronized with React state
  useEffect(() => {
    modeRef.current = mode;
    stabilizerRef.current.reset();
    setPrediction(null);
    setHoldProgress(0);
  }, [mode]);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    showSkeletonRef.current = showSkeleton;
  }, [showSkeleton]);

  useEffect(() => {
    showBoundingBoxRef.current = showBoundingBox;
  }, [showBoundingBox]);

  useEffect(() => {
    stabilizerRef.current.setHoldDuration(holdDurationMs);
  }, [holdDurationMs]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    customSamplesRef.current = customSamples;
    saveCustomSigns(customSamples);
  }, [customSamples]);

  const customSignSummaries = useMemo(
    () => summarizeCustomSigns(customSamples),
    [customSamples]
  );

  const toastTimerRef = useRef<number | null>(null);
  const flashCommitToast = useCallback((label: string) => {
    setJustCommittedLabel(label);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setJustCommittedLabel(null);
    }, 1150);
  }, []);

  const commitDetectedSign = useCallback(
    (pred: RecognitionPrediction) => {
      flashCommitToast(pred.label);

      if (pred.category === 'action' && pred.label === 'SPACE') {
        setCurrentSpelling((prev) => {
          if (!prev) return '';
          setWords((w) => [...w, prev]);
          if (autoSpeakRef.current) speakText(prev);
          return '';
        });
        return;
      }

      if (pred.category === 'letter') {
        setCurrentSpelling((prev) => prev + pred.label);
      } else {
        // Word or Custom sign
        setCurrentSpelling((pending) => {
          if (pending) {
            setWords((w) => [...w, pending, pred.label]);
          } else {
            setWords((w) => [...w, pred.label]);
          }
          return '';
        });
        if (autoSpeakRef.current) {
          speakText(pred.label);
        }
      }

      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          text: pred.label,
          category: pred.category,
          confidence: pred.confidence,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 49),
      ]);
    },
    [flashCommitToast]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    stabilizerRef.current.reset();
    motionRef.current.clear();
    recordingTargetRef.current = null;
    setIsRecordingCustom(false);
    setRecordingProgress(0);
    setCameraActive(false);
    setCameraStarting(false);
    setHandsDetected(0);
    setPrediction(null);
    setHoldProgress(0);
    setFps(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      engineRef.current?.dispose();
      stopSpeaking();
    };
  }, [stopCamera]);

  const startDetectionLoop = useCallback(() => {
    let frameCount = 0;
    let lastFpsStamp = performance.now();
    let lastRecordSampleMs = 0;

    const tick = (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const engine = engineRef.current;

      if (!video || !canvas || !engine || !streamRef.current) return;

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        const hands: DetectedHand[] = engine.detectFrame(video, now);
        setHandsDetected(hands.length);

        // Update wrist motion tracker for dynamic signs
        if (hands.length > 0) {
          motionRef.current.push(hands[0].landmarks[LM.WRIST], now);
        } else {
          motionRef.current.clear();
        }

        // Handle custom pose sample recording burst
        const rec = recordingTargetRef.current;
        if (rec && hands.length > 0 && now - lastRecordSampleMs > 90) {
          lastRecordSampleMs = now;
          const features = extractFeatureVector(hands[0].landmarks, hands[0].handedness);
          rec.collected.push({
            id: `${Date.now()}-${rec.collected.length}`,
            label: rec.label,
            features,
            createdAt: Date.now(),
          });
          setRecordingProgress(rec.collected.length);

          if (rec.collected.length >= CUSTOM_SAMPLES_TARGET) {
            const finishedSamples = [...rec.collected];
            const finishedLabel = rec.label;
            recordingTargetRef.current = null;
            setIsRecordingCustom(false);
            setRecordingProgress(0);
            setCustomSamples((prev) => [...prev, ...finishedSamples]);
            flashCommitToast(`Trained "${finishedLabel}"`);
          }
        }

        // Run sign classification & temporal stabilizer
        const motionStats = motionRef.current.getStats();
        const rawPred = recognizeSign(
          hands,
          modeRef.current,
          customSamplesRef.current,
          motionStats
        );
        const stabilized = stabilizerRef.current.update(rawPred, now);

        setPrediction(stabilized.currentCandidate);
        setHoldProgress(stabilized.holdProgress);

        if (stabilized.committed && !recordingTargetRef.current) {
          commitDetectedSign(stabilized.committed);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderHandOverlay(ctx, canvas.width, canvas.height, hands, {
            mirrored: mirroredRef.current,
            showSkeleton: showSkeletonRef.current,
            showBoundingBox: showBoundingBoxRef.current,
            prediction: stabilized.currentCandidate,
            holdProgress: stabilized.holdProgress,
          });
        }
      }

      frameCount++;
      if (now - lastFpsStamp >= 600) {
        setFps(Math.round((frameCount * 1000) / (now - lastFpsStamp)));
        frameCount = 0;
        lastFpsStamp = now;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [commitDetectedSign, flashCommitToast]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraStarting(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'Your browser does not support webcam access (or page is not served over localhost/HTTPS).'
        );
      }

      // Initialize MediaPipe Hand Landmarker if not already ready
      if (!engineRef.current) {
        setModelLoading(true);
        const engine = new HandVisionEngine();
        await engine.init((status) => setModelStatus(status));
        engineRef.current = engine;
        setModelLoading(false);
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Video element unavailable.');

      video.srcObject = stream;
      await video.play();

      setCameraActive(true);
      setCameraStarting(false);
      startDetectionLoop();
    } catch (err) {
      setModelLoading(false);
      setCameraStarting(false);
      const message =
        err instanceof Error
          ? err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Please allow camera access in your browser address bar and try again.'
            : err.name === 'NotFoundError'
            ? 'No webcam was found on this device. You can still test translation using the quick sign buttons below.'
            : err.message
          : 'Could not start camera or vision model.';
      setCameraError(message);
    }
  }, [startDetectionLoop]);

  const handleCommitSpelling = useCallback((overrideWord?: string) => {
    setCurrentSpelling((prev) => {
      const finalWord = (overrideWord ?? prev).trim();
      if (!finalWord) return '';
      setWords((w) => [...w, finalWord]);
      if (autoSpeakRef.current) speakText(finalWord);
      return '';
    });
  }, []);

  const handleBackspace = useCallback(() => {
    if (currentSpelling.length > 0) {
      setCurrentSpelling((prev) => prev.slice(0, -1));
    } else {
      setWords((prev) => prev.slice(0, -1));
    }
  }, [currentSpelling]);

  const handleClearAll = useCallback(() => {
    setWords([]);
    setCurrentSpelling('');
    stopSpeaking();
  }, []);

  const handleSpeakAll = useCallback(() => {
    const full = [...words, currentSpelling].filter(Boolean).join(' ');
    if (full) speakText(full);
  }, [words, currentSpelling]);

  const handleStartRecordCustom = useCallback((label: string) => {
    recordingTargetRef.current = { label, collected: [] };
    setIsRecordingCustom(true);
    setRecordingProgress(0);
  }, []);

  const handleDeleteCustomSign = useCallback((label: string) => {
    setCustomSamples((prev) => prev.filter((s) => s.label !== label));
  }, []);

  const handleSimulateSign = useCallback(
    (label: string, category: 'word' | 'letter') => {
      commitDetectedSign({
        label,
        category,
        confidence: 0.99,
        hint: 'Inserted manually',
      });
    },
    [commitDetectedSign]
  );

  return (
    <div className="app-shell">
      {/* Top Navigation / Mode Switcher */}
      <header className="top-bar">
        <div className="brand">
          <div className="brand-mark">
            <ScanFace size={20} />
          </div>
          <div>
            <h1>SignVision</h1>
            <span className="brand-tagline">Real-Time Sign Language to Words</span>
          </div>
        </div>

        <nav className="mode-switch" aria-label="Recognition Mode">
          <button
            type="button"
            className={`mode-btn ${mode === 'words' ? 'active' : ''}`}
            onClick={() => setMode('words')}
          >
            <Hand size={15} />
            Words &amp; Phrases
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === 'letters' ? 'active' : ''}`}
            onClick={() => setMode('letters')}
          >
            <Type size={15} />
            ASL Letters (A–Z)
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === 'auto' ? 'active' : ''}`}
            onClick={() => setMode('auto')}
          >
            <Layers size={15} />
            Smart Auto
          </button>
        </nav>
      </header>

      {/* Main 2-Column Workspace */}
      <main className="workspace-grid">
        <CameraStage
          videoRef={videoRef}
          canvasRef={canvasRef}
          cameraActive={cameraActive}
          cameraStarting={cameraStarting}
          modelLoading={modelLoading}
          modelStatus={modelStatus}
          cameraError={cameraError}
          mirrored={mirrored}
          showSkeleton={showSkeleton}
          showBoundingBox={showBoundingBox}
          holdDurationMs={holdDurationMs}
          fps={fps}
          handsDetected={handsDetected}
          prediction={prediction}
          holdProgress={holdProgress}
          justCommittedLabel={justCommittedLabel}
          onStartCamera={startCamera}
          onStopCamera={stopCamera}
          onToggleMirror={() => setMirrored((m) => !m)}
          onToggleSkeleton={() => setShowSkeleton((s) => !s)}
          onToggleBoundingBox={() => setShowBoundingBox((b) => !b)}
          onHoldDurationChange={setHoldDurationMs}
          onSimulateSign={handleSimulateSign}
        />

        <aside className="right-column">
          <TranscriptPanel
            words={words}
            currentSpelling={currentSpelling}
            autoSpeak={autoSpeak}
            onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
            onSpeakAll={handleSpeakAll}
            onCommitSpelling={handleCommitSpelling}
            onBackspace={handleBackspace}
            onClearAll={handleClearAll}
          />

          <RightDrawerTabs
            history={history}
            customSigns={customSignSummaries}
            cameraActive={cameraActive}
            handPresent={handsDetected > 0}
            isRecordingCustom={isRecordingCustom}
            recordingProgress={recordingProgress}
            onStartRecordCustom={handleStartRecordCustom}
            onDeleteCustomSign={handleDeleteCustomSign}
            onSimulateSign={handleSimulateSign}
          />
        </aside>
      </main>
    </div>
  );
};

export default App;
