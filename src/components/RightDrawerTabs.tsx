import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CustomSignSummary, TranscriptEntry } from '../types/sign';
import { LETTER_SIGN_GUIDE, WORD_SIGN_GUIDE } from '../vision/signGuideData';

type TabKey = 'guide' | 'trainer' | 'history';

interface RightDrawerTabsProps {
  history: TranscriptEntry[];
  customSigns: CustomSignSummary[];
  cameraActive: boolean;
  handPresent: boolean;
  isRecordingCustom: boolean;
  recordingProgress: number; // 0..15
  onStartRecordCustom: (label: string) => void;
  onDeleteCustomSign: (label: string) => void;
  onSimulateSign: (label: string, category: 'word' | 'letter') => void;
}

export const RightDrawerTabs: React.FC<RightDrawerTabsProps> = ({
  history,
  customSigns,
  cameraActive,
  handPresent,
  isRecordingCustom,
  recordingProgress,
  onStartRecordCustom,
  onDeleteCustomSign,
  onSimulateSign,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('guide');
  const [guideFilter, setGuideFilter] = useState<'word' | 'letter'>('word');
  const [searchQuery, setSearchQuery] = useState('');
  const [newSignWord, setNewSignWord] = useState('');

  const filteredGuide = useMemo(() => {
    const base = guideFilter === 'word' ? WORD_SIGN_GUIDE : LETTER_SIGN_GUIDE;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.fingers.toLowerCase().includes(q) ||
        item.howTo.toLowerCase().includes(q)
    );
  }, [guideFilter, searchQuery]);

  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSignWord.trim().toUpperCase();
    if (!cleaned) return;
    onStartRecordCustom(cleaned);
  };

  return (
    <section className="panel-card drawer-card">
      <div className="tabs-header" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'guide'}
          className={`tab-btn ${activeTab === 'guide' ? 'active' : ''}`}
          onClick={() => setActiveTab('guide')}
        >
          <BookOpen size={15} />
          Sign Guide
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trainer'}
          className={`tab-btn ${activeTab === 'trainer' ? 'active' : ''}`}
          onClick={() => setActiveTab('trainer')}
        >
          <Sparkles size={15} />
          Train Custom
          {customSigns.length > 0 && <span className="tab-count">{customSigns.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          <Clock size={15} />
          Log
          {history.length > 0 && <span className="tab-count">{history.length}</span>}
        </button>
      </div>

      {/* TAB 1: SIGN GUIDE */}
      {activeTab === 'guide' && (
        <div className="tab-body">
          <div className="guide-controls">
            <div className="segmented-sm">
              <button
                type="button"
                className={guideFilter === 'word' ? 'active' : ''}
                onClick={() => setGuideFilter('word')}
              >
                Words ({WORD_SIGN_GUIDE.length})
              </button>
              <button
                type="button"
                className={guideFilter === 'letter' ? 'active' : ''}
                onClick={() => setGuideFilter('letter')}
              >
                A–Z ({LETTER_SIGN_GUIDE.length})
              </button>
            </div>

            <div className="search-wrap">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search signs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="guide-list">
            {filteredGuide.map((item) => (
              <div key={`${item.category}-${item.label}`} className="guide-item">
                <div className="guide-emoji">{item.emoji}</div>
                <div className="guide-content">
                  <div className="guide-title-row">
                    <strong>{item.label}</strong>
                    {item.twoHand && <span className="mini-tag">2 Hands</span>}
                    <button
                      type="button"
                      className="try-link"
                      onClick={() => onSimulateSign(item.label, item.category)}
                      title={`Insert "${item.label}" into transcript`}
                    >
                      + Insert
                    </button>
                  </div>
                  <div className="guide-fingers">{item.fingers}</div>
                  <div className="guide-howto">{item.howTo}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOM SIGN TRAINER */}
      {activeTab === 'trainer' && (
        <div className="tab-body">
          <div className="trainer-intro">
            Teach the vision model <strong>any custom word or phrase</strong> using your own hand pose.
            Recorded poses are saved locally in your browser.
          </div>

          <form className="trainer-form" onSubmit={handleRecordSubmit}>
            <input
              type="text"
              placeholder="Word or phrase (e.g. COFFEE, MY NAME)"
              value={newSignWord}
              maxLength={32}
              onChange={(e) => setNewSignWord(e.target.value)}
              disabled={isRecordingCustom}
            />
            <button
              type="submit"
              className="btn-primary"
              disabled={
                isRecordingCustom ||
                !newSignWord.trim() ||
                !cameraActive ||
                !handPresent
              }
            >
              <PlusCircle size={15} />
              {isRecordingCustom ? `Capturing (${recordingProgress}/15)` : 'Record Pose'}
            </button>
          </form>

          {!cameraActive && (
            <div className="trainer-hint">Start the camera first to record a custom hand sign.</div>
          )}
          {cameraActive && !handPresent && !isRecordingCustom && (
            <div className="trainer-hint">
              Hold your hand clearly inside the camera frame to enable recording.
            </div>
          )}
          {isRecordingCustom && (
            <div className="record-bar-wrap">
              <div
                className="record-bar-fill"
                style={{ width: `${(recordingProgress / 15) * 100}%` }}
              />
            </div>
          )}

          <div className="custom-list">
            {customSigns.length === 0 ? (
              <div className="empty-mini">
                No custom signs trained yet. Record 15 frames of a pose to recognize it live!
              </div>
            ) : (
              customSigns.map((sign) => (
                <div key={sign.label} className="custom-sign-row">
                  <div>
                    <div className="custom-sign-label">{sign.label}</div>
                    <div className="custom-sign-meta">{sign.sampleCount} pose samples saved</div>
                  </div>
                  <button
                    type="button"
                    className="icon-danger"
                    onClick={() => onDeleteCustomSign(sign.label)}
                    title={`Delete ${sign.label}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE DETECTION LOG */}
      {activeTab === 'history' && (
        <div className="tab-body">
          {history.length === 0 ? (
            <div className="empty-mini">
              Detected words and letters will appear here with timestamps &amp; confidence scores.
            </div>
          ) : (
            <div className="history-list">
              {history.map((entry) => (
                <div key={entry.id} className="history-row">
                  <div className="history-left">
                    <span className={`cat-dot cat-dot-${entry.category}`} />
                    <strong className="history-word">{entry.text}</strong>
                    <span className="history-cat">{entry.category}</span>
                  </div>
                  <div className="history-right">
                    <span className="history-conf">{Math.round(entry.confidence * 100)}%</span>
                    <span className="history-time">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
