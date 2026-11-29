import React from 'react';
import {
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Hand,
  Loader2,
  Sparkles,
  Square,
  Timer,
} from 'lucide-react';
import type { RecognitionPrediction } from '../types/sign';

interface CameraStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  cameraActive: boolean;
  cameraStarting: boolean;
  modelLoading: boolean;
  modelStatus: string;
  cameraError: string | null;
  mirrored: boolean;
  showSkeleton: boolean;
  showBoundingBox: boolean;
  holdDurationMs: number;
  fps: number;
  handsDetected: number;
  prediction: RecognitionPrediction | null;
  holdProgress: number;
  justCommittedLabel: string | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onToggleMirror: () => void;
  onToggleSkeleton: () => void;
  onToggleBoundingBox: () => void;
  onHoldDurationChange: (ms: number) => void;
  onSimulateSign: (label: string, category: 'word' | 'letter') => void;
}

const QUICK_SIM_SIGNS: Array<{ label: string; emoji: string }> = [
  { label: 'HELLO', emoji: '👋' },
  { label: 'THANK YOU', emoji: '🙏' },
  { label: 'YES', emoji: '✊' },
  { label: 'GOOD', emoji: '👍' },
  { label: 'I LOVE YOU', emoji: '🤟' },
  { label: 'HELP', emoji: '🤝' },
];

export const CameraStage: React.FC<CameraStageProps> = ({
  videoRef,
  canvasRef,
  cameraActive,
  cameraStarting,
  modelLoading,
  modelStatus,
  cameraError,
  mirrored,
  showSkeleton,
  showBoundingBox,
  holdDurationMs,
  fps,
  handsDetected,
  prediction,
  holdProgress,
  justCommittedLabel,
  onStartCamera,
  onStopCamera,
  onToggleMirror,
  onToggleSkeleton,
  onToggleBoundingBox,
  onHoldDurationChange,
  onSimulateSign,
}) => {
  const ringCircumference = 2 * Math.PI * 19;
  const ringOffset = ringCircumference * (1 - holdProgress);

  return (
    <section className="stage-card">
      <div className="viewport-shell">
        <video
          ref={videoRef}
          className={`camera-video ${mirrored ? 'mirrored' : ''} ${cameraActive ? 'visible' : ''}`}
          playsInline
          muted
        />
        <canvas ref={canvasRef} className="overlay-canvas" />

        {/* Top-left telemetry badges */}
        <div className="hud-top-left">
          <div className={`status-pill ${cameraActive ? 'live' : ''}`}>
            <span className="status-dot" />
            {cameraActive ? 'LIVE VISION' : 'CAMERA STANDBY'}
          </div>
          {cameraActive && (
            <>
              <div className="metric-pill">{fps} FPS</div>
              <div className="metric-pill">
                <Hand size={13} />
                {handsDetected} {handsDetected === 1 ? 'Hand' : 'Hands'}
              </div>
            </>
          )}
        </div>

        {/* Live Detection HUD Pill (bottom-left of viewport) */}
        {cameraActive && prediction && (
          <div className={`live-prediction-hud ${holdProgress >= 0.99 ? 'locked' : ''}`}>
            <div className="ring-wrap" aria-hidden="true">
              <svg width="46" height="46" viewBox="0 0 46 46">
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke={holdProgress >= 0.99 ? '#10b981' : '#22d3ee'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 23 23)"
                />
              </svg>
              <span className="ring-pct">{Math.round(holdProgress * 100)}%</span>
            </div>
            <div className="pred-info">
              <div className="pred-meta">
                <span className={`cat-badge cat-${prediction.category}`}>
                  {prediction.category === 'custom'
                    ? 'CUSTOM'
                    : prediction.category === 'letter'
                    ? 'ASL LETTER'
                    : 'WORD SIGN'}
                </span>
                <span className="conf-text">{Math.round(prediction.confidence * 100)}% match</span>
              </div>
              <div className="pred-label">{prediction.label}</div>
              {prediction.hint && <div className="pred-hint">{prediction.hint}</div>}
            </div>
          </div>
        )}

        {/* Brief committed toast flash */}
        {justCommittedLabel && (
          <div className="commit-toast">
            <Sparkles size={15} />
            Added <strong>{justCommittedLabel}</strong>
          </div>
        )}

        {/* Standby / Loading / Error overlay */}
        {!cameraActive && (
          <div className="standby-overlay">
            <div className="standby-card">
              <div className="standby-icon">
                {modelLoading || cameraStarting ? (
                  <Loader2 size={34} className="spin" />
                ) : (
                  <Camera size={34} />
                )}
              </div>
              <h2>
                {modelLoading
                  ? 'Preparing Hand Vision Model'
                  : cameraStarting
                  ? 'Connecting to Camera...'
                  : 'Real-Time Sign Language Vision'}
              </h2>
              <p>
                {cameraError
                  ? cameraError
                  : modelLoading
                  ? modelStatus
                  : 'Allow webcam access to track 21 3D hand landmarks and translate sign language into words & speech locally in your browser.'}
              </p>

              <button
                type="button"
                className="btn-primary btn-lg"
                onClick={onStartCamera}
                disabled={cameraStarting}
              >
                {cameraStarting ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    Starting Camera...
                  </>
                ) : (
                  <>
                    <Camera size={18} />
                    Start Camera Detection
                  </>
                )}
              </button>

              <div className="sim-divider">
                <span>No webcam handy? Test word pipeline:</span>
              </div>
              <div className="sim-chips">
                {QUICK_SIM_SIGNS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="sim-chip"
                    onClick={() => onSimulateSign(s.label, 'word')}
                  >
                    <span>{s.emoji}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Camera Control Dock */}
      <div className="control-dock">
        <div className="dock-left">
          {cameraActive ? (
            <button type="button" className="btn-danger" onClick={onStopCamera}>
              <CameraOff size={16} />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={onStartCamera}
              disabled={cameraStarting}
            >
              <Camera size={16} />
              Start Camera
            </button>
          )}

          <button
            type="button"
            className={`btn-ghost ${mirrored ? 'active' : ''}`}
            onClick={onToggleMirror}
            title="Flip camera horizontally"
          >
            <FlipHorizontal2 size={15} />
            Mirror
          </button>

          <button
            type="button"
            className={`btn-ghost ${showSkeleton ? 'active' : ''}`}
            onClick={onToggleSkeleton}
            title="Toggle 21-point hand skeleton overlay"
          >
            {showSkeleton ? <Eye size={15} /> : <EyeOff size={15} />}
            Skeleton
          </button>

          <button
            type="button"
            className={`btn-ghost ${showBoundingBox ? 'active' : ''}`}
            onClick={onToggleBoundingBox}
            title="Toggle hand tracking bounding box"
          >
            <Square size={14} />
            Box
          </button>
        </div>

        <div className="dock-right">
          <label className="hold-slider" title="How long to hold a sign before adding it">
            <Timer size={14} />
            <span>Hold: {(holdDurationMs / 1000).toFixed(1)}s</span>
            <input
              type="range"
              min={400}
              max={1800}
              step={100}
              value={holdDurationMs}
              onChange={(e) => onHoldDurationChange(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
    </section>
  );
};
