/**
 * script.js - Air Drawing Holographic Web App
 * Handles MediaPipe tasks-vision, Canvas 3-layer rendering, gestures, and UI animations.
 */

// Show error if import fails
window.addEventListener('error', (e) => {
  const loaderP = document.querySelector('.loader p');
  if (loaderP) {
    loaderP.style.color = '#ff003c';
    loaderP.innerText = "MODULE IMPORT FAILED.";
    loaderP.innerHTML += `<br><span style="font-size:12px">${e.message}</span>`;
  }
});

import {
  HandLandmarker,
  FilesetResolver
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3";

// -- DOM Elements --
const loadingScreen = document.getElementById("loading");
const homeScreen = document.getElementById("home");
const appScreen = document.getElementById("app");
const btnDraw = document.getElementById("btn-draw");
const btnHud = document.getElementById("btn-hud");
const btnExit = document.getElementById("btn-exit");
const btnClear = document.getElementById("btn-clear");
const fpsCounter = document.getElementById("fps-counter");

const video = document.getElementById("webcam");
const uiCanvas = document.getElementById("uiCanvas");
const uiCtx = uiCanvas.getContext("2d");
const effectsCanvas = document.getElementById("effectsCanvas");
const efxCtx = effectsCanvas.getContext("2d");
const drawingCanvas = document.getElementById("drawingCanvas");
const drawCtx = drawingCanvas.getContext("2d");

// -- State --
let handLandmarker = null;
let runningMode = "VIDEO";
let activeMode = "NONE"; // 'DRAW' or 'HUD'
let lastVideoFrameTime = -1;
let isVideoReady = false;

// Drawing state
let isStroking = false;
let lastDrawPoint = null;

// Performance / FPS
let fps = 0;
let frameCount = 0;
let lastFpsTime = performance.now();

// Glow / Effect Animation config
let timeTick = 0;

// ==========================================
// 1. SCROLL REVEAL LOGIC
// ==========================================
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('show');
    }
  });
}, { threshold: 0.1 });
document.querySelectorAll('.glass-card').forEach(card => observer.observe(card));

// ==========================================
// 2. AI MODEL INITIALIZATION
// ==========================================
async function initMediaPipe() {
  try {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
    );
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task"
      },
      runningMode: runningMode,
      numHands: 2,
      minHandDetectionConfidence: 0.7,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    // Hide loading screen
    loadingScreen.style.opacity = '0';
    setTimeout(() => {
      loadingScreen.style.display = 'none';
      playUIAudio(); // Bonus: UI sound
    }, 500);

  } catch (error) {
    console.error("AI Init Failed:", error);
    // Display error directly on the loading screen so user isn't stuck
    const loaderP = document.querySelector('.loader p');
    loaderP.style.color = '#ff003c';
    loaderP.innerText = "ERROR LOADING AI MODEL. Check console.";
    loaderP.innerHTML += `<br><span style="font-size:12px">${error.message}</span>`;
  }
}
initMediaPipe();

// ==========================================
// 3. CAMERA SETUP
// ==========================================
async function startCamera(mode) {
  activeMode = mode;
  appScreen.classList.remove("hidden");
  homeScreen.classList.add("hidden");

  // Resize canvases
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    [uiCanvas, effectsCanvas, drawingCanvas].forEach(c => {
      c.width = w; c.height = h;
    });
  };
  window.addEventListener('resize', resize);
  resize();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: "user" }
    });
    video.srcObject = stream;
    video.addEventListener("loadeddata", () => {
      isVideoReady = true;
      predictWebcam();
    });
  } catch (err) {
    alert("Camera access denied or unavailable.");
  }
}

function stopCamera() {
  activeMode = "NONE";
  isVideoReady = false;
  if(video.srcObject) {
    video.srcObject.getTracks().forEach(track => track.stop());
  }
  appScreen.classList.add("hidden");
  homeScreen.classList.remove("hidden");
  clearCanvases();
}

// ==========================================
// 4. MAIN RENDER PIPELINE
// ==========================================
async function predictWebcam() {
  if (!isVideoReady || activeMode === "NONE") return;

  // Calculate FPS
  const now = performance.now();
  frameCount++;
  if (now - lastFpsTime >= 1000) {
    fpsCounter.innerText = `FPS: ${frameCount}`;
    frameCount = 0;
    lastFpsTime = now;
  }
  timeTick += 0.05; // Drives rotation animations

  // Clear Dynamic Canvases
  uiCtx.clearRect(0, 0, uiCanvas.width, uiCanvas.height);
  efxCtx.clearRect(0, 0, effectsCanvas.width, effectsCanvas.height);

  // 1. Draw video background
  const cw = uiCanvas.width;
  const ch = uiCanvas.height;
  uiCtx.drawImage(video, 0, 0, cw, ch);
  // Darken video for "HUD" feel
  uiCtx.fillStyle = 'rgba(0,0,0,0.4)';
  uiCtx.fillRect(0, 0, cw, ch);

  // 2. Run MediaPipe Prediction
  let handResults = null;
  if (handLandmarker && video.currentTime !== lastVideoFrameTime) {
    lastVideoFrameTime = video.currentTime;
    handResults = handLandmarker.detectForVideo(video, performance.now());
  }

  // 3. Process Gestures & Render Effects
  if (handResults && handResults.landmarks.length > 0) {
    processHands(handResults);
  } else {
    // Reset drawing state if hands lost
    lastDrawPoint = null;
  }

  // Loop request
  window.requestAnimationFrame(predictWebcam);
}

// ==========================================
// 5. GESTURE & DRAWING LOGIC
// ==========================================
function processHands(results) {
  const cw = uiCanvas.width;
  const ch = uiCanvas.height;

  // Parse up to 2 hands
  let isErasing = false;
  let isDrawing = false;
  let palms = [];

  for (let i = 0; i < results.landmarks.length; i++) {
    const lms = results.landmarks[i];

    // Scale landmarks to pixel space
    const pts = lms.map(lp => ({ x: lp.x * cw, y: lp.y * ch }));
    const wrist = pts[0];
    const indexTip = pts[8];
    palms.push({ x: (pts[0].x + pts[9].x)/2, y: (pts[0].y + pts[9].y)/2 });

    // Finger logic (simple Y-coord comparison)
    const fingersUp = [
      pts[8].y < pts[6].y,   // Index
      pts[12].y < pts[10].y, // Middle
      pts[16].y < pts[14].y, // Ring
      pts[20].y < pts[18].y  // Pinky
    ];
    const upCount = fingersUp.filter(Boolean).length;

    // --- HUD Overlay Render ---
    if (activeMode === "HUD" || activeMode === "DRAW") {
      drawHudNodes(pts, wrist);
    }

    // --- Action Processing ---
    if (activeMode === "DRAW") {
      // Draw Mode: Only index up
      if (fingersUp[0] && upCount === 1) {
        isDrawing = true;
        drawStroke(indexTip);
      }
      // Erase Mode: Open palm
      else if (upCount >= 3) {
        isErasing = true;
        eraseStroke(palms[i]);
      }
    }
  }

  // Reset stroke if not drawing
  if (!isDrawing) lastDrawPoint = null;

  // --- Dual Hand "Energy Thread" ---
  if (palms.length === 2 && (activeMode === "HUD" || activeMode === "DRAW")) {
    drawEnergyThread(palms[0], palms[1]);
  }
}

function drawStroke(pt) {
  if (!lastDrawPoint) {
    lastDrawPoint = pt;
    return;
  }
  drawCtx.beginPath();
  drawCtx.moveTo(lastDrawPoint.x, lastDrawPoint.y);
  drawCtx.lineTo(pt.x, pt.y);

  // Neon Cyan Glow
  drawCtx.strokeStyle = '#00f3ff';
  drawCtx.lineWidth = 4;
  drawCtx.lineCap = "round";
  drawCtx.shadowColor = '#00f3ff';
  drawCtx.shadowBlur = 15;
  drawCtx.stroke();
  drawCtx.closePath();

  lastDrawPoint = pt;
}

function eraseStroke(pt) {
  // GlobalCompositeOperation clears pixels
  drawCtx.save();
  drawCtx.globalCompositeOperation = "destination-out";
  drawCtx.beginPath();
  drawCtx.arc(pt.x, pt.y, 60, 0, Math.PI * 2);
  drawCtx.fill();
  drawCtx.restore();

  // Draw erase indicator on Effects Canvas (red circle)
  efxCtx.beginPath();
  efxCtx.arc(pt.x, pt.y, 60, 0, Math.PI * 2);
  efxCtx.strokeStyle = 'rgba(255, 0, 60, 0.5)';
  efxCtx.lineWidth = 2;
  efxCtx.setLineDash([5, 10]);
  efxCtx.stroke();
  efxCtx.setLineDash([]);
}

function clearCanvases() {
  drawCtx.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
}

// ==========================================
// 6. IRON MAN HUD & EFFECTS RENDERING
// ==========================================
function drawHudNodes(pts, wrist) {
  // Orange Iron Man glow style
  efxCtx.shadowColor = '#ff7b00';
  efxCtx.shadowBlur = 10;

  // Rotating Ring at Wrist
  efxCtx.save();
  efxCtx.translate(wrist.x, wrist.y);
  efxCtx.rotate(timeTick);
  efxCtx.beginPath();
  efxCtx.arc(0, 0, 40, 0, Math.PI * 1.5);
  efxCtx.strokeStyle = '#ff7b00';
  efxCtx.lineWidth = 3;
  efxCtx.stroke();
  efxCtx.restore();

  // Dots at fingertips
  [8, 12, 16, 20, 4].forEach(id => {
    efxCtx.beginPath();
    efxCtx.arc(pts[id].x, pts[id].y, 4, 0, Math.PI * 2);
    efxCtx.fillStyle = '#00f3ff';
    efxCtx.shadowColor = '#00f3ff';
    efxCtx.fill();
  });
}

function drawEnergyThread(p1, p2) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);

  // Thickness based on distance (closer = thicker)
  const maxDist = window.innerWidth / 2;
  const thickness = Math.max(1, 15 - (dist / maxDist) * 10);
  const opacity = Math.max(0.1, 1 - (dist / maxDist));

  // Base lightning beam
  efxCtx.beginPath();
  efxCtx.moveTo(p1.x, p1.y);

  // Add jaggedness to middle of line
  const midX = (p1.x + p2.x) / 2 + (Math.random() - 0.5) * 40;
  const midY = (p1.y + p2.y) / 2 + (Math.random() - 0.5) * 40;

  efxCtx.lineTo(midX, midY);
  efxCtx.lineTo(p2.x, p2.y);

  efxCtx.shadowColor = '#00f3ff';
  efxCtx.shadowBlur = 20;
  efxCtx.strokeStyle = `rgba(0, 243, 255, ${opacity})`;
  efxCtx.lineWidth = thickness;
  efxCtx.stroke();
}

// ==========================================
// 7. EVENT LISTENERS
// ==========================================
btnDraw.addEventListener("click", () => startCamera("DRAW"));
btnHud.addEventListener("click", () => startCamera("HUD"));
btnExit.addEventListener("click", stopCamera);
btnClear.addEventListener("click", clearCanvases);

// Keyboard abort
window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === 'q') stopCamera();
  if (e.key.toLowerCase() === 'c') clearCanvases();
});

// UI Sound Synthesis (Soft Sci-fi ping)
function playUIAudio() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.05);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch (e) { /* ignore audio error */ }
}
