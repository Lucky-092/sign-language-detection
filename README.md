# SignVision — Real-Time Sign Language to Words

A browser-based real-time computer vision app that detects hand sign language through your webcam and translates it into words, sentences, and speech.

## Features
- **21-Point Real-Time Hand Tracking** powered by MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`) with glowing skeleton & bounding-box overlays.
- **3 Recognition Modes**:
  - **Words & Phrases**: Detects conversational sign language words (`HELLO`, `STOP`, `I LOVE YOU`, `GOOD`, `BAD`, `OKAY`, `PEACE`, `YES`, `NO`, `THANK YOU`, `WATER`, `WAIT`, `CALL ME`, `AWESOME`, plus two-hand signs `HELP` & `MORE`).
  - **ASL Letters (A–Z)**: Fingerspell any word with live autocomplete word suggestions and a `SPACE` gesture.
  - **Smart Auto**: Seamlessly combines custom signs, common words, and ASL letters.
- **Custom Sign Trainer**: Record 15 pose samples of *any* custom word or phrase directly from your camera using a normalized K-Nearest Neighbors (KNN) classifier stored locally in `localStorage`.
- **Word & Sentence Builder + Text-to-Speech**: Automatically speaks each signed word aloud (toggleable) or reads the entire translated sentence on demand.
- **Hold-to-Commit Stabilizer**: Sliding majority-vote filter + adjustable hold timer prevents jitter and accidental duplicate words.

## Quick Start

```bash
cd sign-language-vision
npm install
npm run dev
```

Open the local URL shown in your terminal (typically `http://localhost:5173`), click **Start Camera Detection**, allow webcam permission, and show a sign!

## Testing & Production Build

```bash
npm test
npm run build
```
