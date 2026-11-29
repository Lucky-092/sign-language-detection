import React, { useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  Space,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getWordSuggestions } from '../vision/wordDictionary';
import { isSpeechSupported } from '../utils/speech';

interface TranscriptPanelProps {
  words: string[];
  currentSpelling: string;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onSpeakAll: () => void;
  onCommitSpelling: (word?: string) => void;
  onBackspace: () => void;
  onClearAll: () => void;
}

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  words,
  currentSpelling,
  autoSpeak,
  onToggleAutoSpeak,
  onSpeakAll,
  onCommitSpelling,
  onBackspace,
  onClearAll,
}) => {
  const [copied, setCopied] = useState(false);
  const suggestions = getWordSuggestions(currentSpelling, 6);
  const fullText = [...words, currentSpelling].filter(Boolean).join(' ');
  const speechAvailable = isSpeechSupported();

  const handleCopy = async () => {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <section className="panel-card transcript-card">
      <div className="panel-header">
        <div>
          <h3>Translated Words</h3>
          <p className="panel-sub">Detected signs assemble into words &amp; sentences here</p>
        </div>
        <div className="panel-actions">
          {speechAvailable && (
            <button
              type="button"
              className={`btn-pill ${autoSpeak ? 'active-emerald' : ''}`}
              onClick={onToggleAutoSpeak}
              title="Automatically speak each detected word aloud"
            >
              {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
              Auto-Speak
            </button>
          )}
        </div>
      </div>

      <div className="transcript-box" role="region" aria-live="polite" aria-label="Translated sign language text">
        {words.length === 0 && !currentSpelling ? (
          <div className="transcript-empty">
            Hold a sign in front of the camera (like 👋 <strong>HELLO</strong>, 👍{' '}
            <strong>GOOD</strong>, or 🤟 <strong>I LOVE YOU</strong>) to start translating into words.
          </div>
        ) : (
          <div className="transcript-flow">
            {words.map((word, idx) => (
              <span key={`${word}-${idx}`} className="word-token">
                {word}
              </span>
            ))}
            {currentSpelling && (
              <span className="spelling-token">
                {currentSpelling}
                <span className="cursor-blink" />
              </span>
            )}
          </div>
        )}
      </div>

      {/* Autocomplete Suggestions when fingerspelling */}
      {suggestions.length > 0 && (
        <div className="suggestions-bar">
          <span className="sugg-label">Suggestions:</span>
          <div className="sugg-list">
            {suggestions.map((word) => (
              <button
                key={word}
                type="button"
                className="sugg-chip"
                onClick={() => onCommitSpelling(word)}
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="transcript-toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => onCommitSpelling()}
            disabled={!currentSpelling}
            title="Finish current fingerspelled word and add space"
          >
            <Space size={14} />
            Space
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={onBackspace}
            disabled={words.length === 0 && !currentSpelling}
            title="Delete last letter or word"
          >
            <Delete size={14} />
            Delete
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={onClearAll}
            disabled={words.length === 0 && !currentSpelling}
            title="Clear transcript"
          >
            <Trash2 size={14} />
            Clear
          </button>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={handleCopy}
            disabled={!fullText}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {speechAvailable && (
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={onSpeakAll}
              disabled={!fullText}
            >
              <Volume2 size={14} />
              Speak
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
