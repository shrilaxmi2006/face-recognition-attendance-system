import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
import { Camera, CameraOff, RefreshCw, AlertCircle } from 'lucide-react';

export const CameraFeed = forwardRef(({ onFrame, isScanning = false, showOverlay = true, boxes = [] }, ref) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  
  const [stream, setStream] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [facingMode, setFacingMode] = useState('user');

  // Start webcam
  const startCamera = async () => {
    setCameraError(null);
    try {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        setStream(mediaStream);
      }
    } catch (err) {
      console.warn("Camera access failed or unavailable:", err);
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access in browser settings.'
          : err.name === 'NotFoundError'
          ? 'No camera device detected on this system.'
          : `Webcam error: ${err.message}`
      );
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [facingMode]);

  const handleVideoLoaded = () => {
    setIsReady(true);
    if (videoRef.current) {
      videoRef.current.play().catch((e) => console.log("Play interrupted", e));
    }
  };

  // Draw detection bounding boxes on overlay canvas
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !isReady) return;

    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (boxes && boxes.length > 0) {
      boxes.forEach((box) => {
        const [x, y, w, h] = box;
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);

        // Corner accents
        const cornerLength = 14;
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 4;
        
        // Top-left
        ctx.beginPath();
        ctx.moveTo(x, y + cornerLength);
        ctx.lineTo(x, y);
        ctx.lineTo(x + cornerLength, y);
        ctx.stroke();

        // Top-right
        ctx.beginPath();
        ctx.moveTo(x + w - cornerLength, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + cornerLength);
        ctx.stroke();

        // Bottom-left
        ctx.beginPath();
        ctx.moveTo(x, y + h - cornerLength);
        ctx.lineTo(x, y + h);
        ctx.lineTo(x + cornerLength, y + h);
        ctx.stroke();

        // Bottom-right
        ctx.beginPath();
        ctx.moveTo(x + w - cornerLength, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x + w, y + h - cornerLength);
        ctx.stroke();
      });
    }
  }, [boxes, isReady]);

  // Expose captureFrame method to parent components
  useImperativeHandle(ref, () => ({
    captureFrame: () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        return null;
      }
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      if (width === 0 || height === 0) return null;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0); // Explicitly reset transform matrix
      // Mirror if user facing so captured frame matches preview
      if (facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
      return canvas.toDataURL('image/jpeg', 0.92);
    },
    switchCamera: () => {
      setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
    },
    restart: () => {
      startCamera();
    },
    isReady: isReady && !cameraError,
  }));

  return (
    <div className="relative w-full aspect-video bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl flex items-center justify-center">
      {/* Video Element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={handleVideoLoaded}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          isReady && !cameraError ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
      />

      {/* Overlay Canvas for Bounding Boxes */}
      {showOverlay && (
        <canvas
          ref={overlayCanvasRef}
          className={`absolute inset-0 w-full h-full pointer-events-none ${
            facingMode === 'user' ? '-scale-x-100' : ''
          }`}
        />
      )}

      {/* Hidden processing canvas */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Scanner Laser Animation */}
      {isScanning && !cameraError && (
        <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_#22d3ee] animate-scanline pointer-events-none" />
      )}

      {/* Live Target Center Reticle */}
      {isReady && !cameraError && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-56 h-64 border-2 border-dashed border-blue-500/40 rounded-3xl relative">
            <span className="absolute -top-6 inset-x-0 text-center text-[10px] uppercase font-bold tracking-widest text-blue-400/80">
              Center Face Here
            </span>
          </div>
        </div>
      )}

      {/* Camera Error / Fallback State */}
      {cameraError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 backdrop-blur-md">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mb-3">
            <CameraOff className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-semibold text-white">Camera Unavailable</h4>
          <p className="text-xs text-slate-400 max-w-sm mt-1 mb-4 leading-relaxed">{cameraError}</p>
          <div className="flex gap-2">
            <button
              onClick={startCamera}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-2 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
            </button>
          </div>
        </div>
      )}

      {/* Loading state before camera warms up */}
      {!isReady && !cameraError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-xs text-slate-400 font-medium">Initializing camera sensor...</p>
        </div>
      )}
    </div>
  );
});

CameraFeed.displayName = 'CameraFeed';
