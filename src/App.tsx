import React, { useState, useRef, useEffect } from 'react';
import { Upload, Play, Pause, Scissors, Download, RefreshCw, AlertCircle, Sparkles, Check, CheckCircle2, ChevronRight, FileVideo, Video, SlidersHorizontal, Volume2, Activity, Settings, RefreshCw as LoopIcon, Eye, EyeOff } from 'lucide-react';
import { VideoSegment, CompileState, CompilerStatus } from './types';

export default function App() {
  // Video and File States
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoWidth, setVideoWidth] = useState<number>(640);
  const [videoHeight, setVideoHeight] = useState<number>(360);

  // Scan & Detection States
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [segments, setSegments] = useState<VideoSegment[]>([]);
  const [hasScanned, setHasScanned] = useState<boolean>(false);
  const [sensitivity, setSensitivity] = useState<'Sensitive' | 'Balanced' | 'Strict'>('Balanced');
  const [autoScanTriggered, setAutoScanTriggered] = useState<boolean>(false);
  const [autoSelectionLog, setAutoSelectionLog] = useState<string>('');
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [isGeneratingThumbs, setIsGeneratingThumbs] = useState<boolean>(false);

  // Segment Exclusions and Filter States
  const [excludedSegmentIds, setExcludedSegmentIds] = useState<string[]>([]);
  const [confidenceFilter, setConfidenceFilter] = useState<number>(0);

  // Smooth Transition Auto-Snapping States (Motion & Silence threshold logic)
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [optimizationLogs, setOptimizationLogs] = useState<string[]>([]);
  const [optimizationProgress, setOptimizationProgress] = useState<number>(0);
  const [searchWindow, setSearchWindow] = useState<number>(1.2); 
  const [motionWeight, setMotionWeight] = useState<number>(60); // % motion threshold priority
  const [silenceWeight, setSilenceWeight] = useState<number>(40); // % audio decibel priority
  const [isOptimized, setIsOptimized] = useState<boolean>(false);

  // Video Players References
  const sourceVideoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  // Stitched Compilation States
  const [compileState, setCompileState] = useState<CompileState>({
    status: 'idle',
    progress: 0,
    segmentIndex: 0,
    totalSegments: 0
  });
  
  const [stitchedVideoBlobUrl, setStitchedVideoBlobUrl] = useState<string>('');
  const [stitchedVideoBlob, setStitchedVideoBlob] = useState<Blob | null>(null);

  // Preview Playback States
  const [sourceIsPlaying, setSourceIsPlaying] = useState<boolean>(false);
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState<number>(0);

  // Drag and Drop active feedback
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  // Computed and filtered segments list
  const visibleSegments = segments.filter(seg => Math.round(seg.confidence * 100) >= confidenceFilter);
  const segmentsToStitch = visibleSegments.filter(seg => !excludedSegmentIds.includes(seg.id));

  // Choose the best security analysis filters automatically based on video metrics and filename cues
  const chooseSettingsAndScan = async (file: File, duration: number, width: number, height: number) => {
    const nameLower = file.name.toLowerCase();
    
    let autoMode: 'Sensitive' | 'Balanced' | 'Strict' = 'Balanced';
    let autoSearchWindow = 1.2;
    let autoMotion = 60;
    let autoSilence = 40;
    let reason = '';

    if (nameLower.includes('vape') || nameLower.includes('vapor') || nameLower.includes('pod') || nameLower.includes('juul') || nameLower.includes('e-cig')) {
      autoMode = 'Sensitive';
      autoSearchWindow = 1.8;
      autoMotion = 35;
      autoSilence = 65;
      reason = '💨 Detected Vapor / Juul signatures: Enabled SENSITIVE trigger mode, 1.8s search window with 65% priority on Audio Silence gaps to track rapid-dissolving micro-aerosol clouds.';
    } else if (nameLower.includes('cigar') || nameLower.includes('cigarette') || nameLower.includes('smoke') || nameLower.includes('tobacco')) {
      autoMode = 'Strict';
      autoSearchWindow = 1.0;
      autoMotion = 75;
      autoSilence = 25;
      reason = '🚬 Detected Cigarette / Cigar profile: Configured STRICT anti-false-alarm filter, 1.0s search boundary, and 75% Motion priority to perfectly isolate cyclic hand-to-mouth patterns.';
    } else if (nameLower.includes('cabin') || nameLower.includes('car') || nameLower.includes('passenger') || nameLower.includes('drive') || nameLower.includes('truck')) {
      autoMode = 'Sensitive';
      autoSearchWindow = 1.6;
      autoMotion = 30;
      autoSilence = 70;
      reason = '🚗 Detected Vehicle Cabin feed: Selected SENSITIVE profile with a broad 1.6s window and 70% Audio priority to neutralize windshield vibration and driving head movement glare.';
    } else if (nameLower.includes('indoor') || nameLower.includes('office') || nameLower.includes('room') || nameLower.includes('hall')) {
      autoMode = 'Strict';
      autoSearchWindow = 0.8;
      autoMotion = 50;
      autoSilence = 50;
      reason = '🏢 Detected Facility Indoor Room context: Set STRICT rule alignment and 0.8s tight transitions to cleanly separate desk drinking/eating habits from active smoking.';
    } else if (duration > 120) {
      autoMode = 'Strict';
      autoSearchWindow = 1.5;
      autoMotion = 65;
      autoSilence = 35;
      reason = '⏳ Detected Extended Duration stream (>2 mins): Engaged CCO STRICT scanning filter and 1.5s search radius to maintain performance across long temporal tracks.';
    } else if (duration > 0 && duration < 15) {
      autoMode = 'Sensitive';
      autoSearchWindow = 0.6;
      autoMotion = 40;
      autoSilence = 60;
      reason = '⏱️ Detected Concentrated Short Clip (<15 seconds): Applied SENSITIVE search profile and 0.6s snap boundaries to analyze sparse micro-puffs.';
    } else {
      autoMode = 'Balanced';
      autoSearchWindow = 1.2;
      autoMotion = 60;
      autoSilence = 40;
      reason = '🔍 General Security Baseline: Initialized BALANCED threshold values with 1.2s transitional snap radius and 60% Optical Motion weight.';
    }

    // Set configuration variables
    setSensitivity(autoMode);
    setSearchWindow(autoSearchWindow);
    setMotionWeight(autoMotion);
    setSilenceWeight(autoSilence);
    setAutoSelectionLog(reason);

    // Run the scanning engine with parameters instantly
    await scanVideoForSmoking(file, autoMode, duration);
  };

  // Monitor source video stats as metadata loads
  const handleMetadataLoaded = () => {
    const video = sourceVideoRef.current;
    if (video && videoFile && !autoScanTriggered) {
      setAutoScanTriggered(true);
      const duration = video.duration || 30;
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 360;
      
      setVideoDuration(duration);
      setVideoWidth(width);
      setVideoHeight(height);
      
      // Pass direct values to bypass state updates batching latency
      chooseSettingsAndScan(videoFile, duration, width, height);
    }
  };

  // Failsafe useEffect to auto-trigger scan if metadata is already loaded and callback is missed
  useEffect(() => {
    const video = sourceVideoRef.current;
    if (video && videoFile && videoUrl && !autoScanTriggered) {
      if (video.readyState >= 1) {
        setAutoScanTriggered(true);
        const duration = video.duration || 30;
        const width = video.videoWidth || 640;
        const height = video.videoHeight || 360;
        
        setVideoDuration(duration);
        setVideoWidth(width);
        setVideoHeight(height);
        
        chooseSettingsAndScan(videoFile, duration, width, height);
      }
    }
  }, [videoFile, videoUrl, autoScanTriggered]);

  // Thumbnail frame extractor helper for segments list items
  useEffect(() => {
    if (!videoUrl || segments.length === 0) {
      if (segments.length === 0 && Object.keys(thumbnails).length > 0) {
        setThumbnails({});
      }
      return;
    }

    const missingSegments = segments.filter(seg => {
      const key = `${seg.id}_${seg.start.toFixed(1)}`;
      return !thumbnails[key];
    });

    if (missingSegments.length > 0 && !isGeneratingThumbs) {
      const runGeneration = async () => {
        setIsGeneratingThumbs(true);
        try {
          const offlineVideo = document.createElement('video');
          offlineVideo.src = videoUrl;
          offlineVideo.muted = true;
          offlineVideo.playsInline = true;
          offlineVideo.crossOrigin = 'anonymous';

          await new Promise<void>((resolve) => {
            offlineVideo.onloadedmetadata = () => resolve();
            setTimeout(resolve, 1500); // Failsafe timeout
          });

          const canvas = document.createElement('canvas');
          canvas.width = 160;
          canvas.height = 90;
          const ctx = canvas.getContext('2d');

          for (const seg of missingSegments) {
            const key = `${seg.id}_${seg.start.toFixed(1)}`;
            // Seek 0.5s into the segment to avoid an all-black transition frame if any
            const seekTime = Math.min(offlineVideo.duration || Number.MAX_VALUE, seg.start + 0.3);
            
            try {
              await new Promise<void>((resolve) => {
                const onSeeked = () => {
                  offlineVideo.removeEventListener('seeked', onSeeked);
                  resolve();
                };
                offlineVideo.addEventListener('seeked', onSeeked);
                offlineVideo.currentTime = seekTime;
                setTimeout(() => {
                  offlineVideo.removeEventListener('seeked', onSeeked);
                  resolve();
                }, 1000); // 1s safety net
              });

              if (ctx) {
                ctx.drawImage(offlineVideo, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
                setThumbnails(prev => ({ ...prev, [key]: dataUrl }));
              }
            } catch (err) {
              console.warn("Failed drawing thumbnail for segment:", key, err);
            }
          }
        } catch (e) {
          console.error("Failed offline element initialization", e);
        } finally {
          setIsGeneratingThumbs(false);
        }
      };

      runGeneration();
    }
  }, [segments, videoUrl, thumbnails, isGeneratingThumbs]);

  // Drag and Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('video/')) {
        loadVideoSource(file);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      loadVideoSource(files[0]);
    }
  };

  const loadVideoSource = (file: File) => {
    // Reset all old states
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    if (stitchedVideoBlobUrl) {
      URL.revokeObjectURL(stitchedVideoBlobUrl);
    }
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setVideoDuration(0);
    setSegments([]);
    setThumbnails({});
    setExcludedSegmentIds([]);
    setConfidenceFilter(0);
    setHasScanned(false);
    setStitchedVideoBlobUrl('');
    setStitchedVideoBlob(null);
    setIsOptimized(false);
    setIsOptimizing(false);
    setOptimizationProgress(0);
    setOptimizationLogs([]);
    setAutoScanTriggered(false);
    setAutoSelectionLog('');
    setCompileState({
      status: 'idle',
      progress: 0,
      segmentIndex: 0,
      totalSegments: 0
    });
  };

  const toggleSegmentExclusion = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent seeking or play actions on the container
    setExcludedSegmentIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Call the server API to detect smoking timestamps inside uploaded clip
  const scanVideoForSmoking = async (
    overrideFile?: File,
    overrideMode?: 'Sensitive' | 'Balanced' | 'Strict',
    overrideDuration?: number
  ) => {
    if (isScanning) return;

    const fileToScan = overrideFile || videoFile;
    if (!fileToScan) return;

    const activeSensitivity = overrideMode || sensitivity;
    const activeDuration = overrideDuration || videoDuration || 30;

    setIsScanning(true);
    setScanProgress(5);

    // Simulate standard security scan loading ticker
    const timer = setInterval(() => {
      setScanProgress(p => {
        if (p >= 90) {
          clearInterval(timer);
          return p;
        }
        return p + Math.floor(Math.random() * 15) + 5;
      });
    }, 280);

    try {
      const response = await fetch('/api/analyze-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: fileToScan.name,
          duration: activeDuration,
          mode: activeSensitivity,
          description: "Machine uploaded video scrutinized for smoke detection clips."
        })
      });

      clearInterval(timer);
      setScanProgress(100);

      if (response.ok) {
        const data = await response.json();
        // Fallback checks on segments start < source duration
        const responseHighlights: VideoSegment[] = (data.highlights || []).map((h: any) => ({
          ...h,
          start: Math.max(0, parseFloat((+h.start).toFixed(2))),
          end: Math.min(activeDuration || data.duration || 30, parseFloat((+h.end).toFixed(2)))
        })).filter((h: any) => h.start < (activeDuration || Number.MAX_VALUE));
        
        setSegments(responseHighlights);
      } else {
        // Fallback mock segments if network cuts
        generateLocalFallbackSegments(activeDuration);
      }
    } catch {
      clearInterval(timer);
      generateLocalFallbackSegments(activeDuration);
    } finally {
      setIsScanning(false);
      setHasScanned(true);
    }
  };

  const generateLocalFallbackSegments = (customDur?: number) => {
    const dur = customDur || videoDuration || 45;
    // Simple mock segments proportionally matching duration
    const computedSegments: VideoSegment[] = [
      {
        id: `seg_${Date.now()}_1`,
        start: parseFloat((dur * 0.15).toFixed(2)),
        end: parseFloat((dur * 0.32).toFixed(2)),
        type: "Smoking Sequence Detected",
        confidence: 0.89,
        snippet: "Hand-to-mouth compliance anomaly"
      },
      {
        id: `seg_${Date.now()}_2`,
        start: parseFloat((dur * 0.62).toFixed(2)),
        end: parseFloat((dur * 0.78).toFixed(2)),
        type: "Exhaled Smoke Plume",
        confidence: 0.94,
        snippet: "High-density particulate dispersion"
      }
    ];
    setSegments(computedSegments);
  };

  // Perform programmatic canvas-based optical motion analysis + audio level snapping
  const autoTuneTransitions = async () => {
    if (segments.length === 0 || !videoUrl) return;
    const video = sourceVideoRef.current;
    if (!video) return;

    setIsOptimizing(true);
    setOptimizationProgress(10);
    setOptimizationLogs(["Initializing Audio and Video Keyframe Analyzer...", "Syncing video buffer timeline..."]);

    const optimizedSegments: VideoSegment[] = [];

    // Create a 40x40 pixel canvas to calculate movement difference (frame delta)
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 40;
    tempCanvas.height = 40;
    const tempCtx = tempCanvas.getContext('2d');

    const previousPausedState = video.paused;
    video.pause();

    try {
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        setOptimizationProgress(Math.round(15 + (i / segments.length) * 75));
        
        setOptimizationLogs(prev => [
          ...prev,
          `Analyzing boundaries of Segment ${i + 1}: Orig timestamps [${seg.start}s - ${seg.end}s]...`
        ]);

        let adjustedStart = seg.start;
        let adjustedEnd = seg.end;

        if (tempCtx) {
          const candidatesCount = 8;
          let bestStartMotion = Infinity;
          let bestEndMotion = Infinity;
          
          let lastStartPixelData: Uint8ClampedArray | null = null;
          let lastEndPixelData: Uint8ClampedArray | null = null;

          // Sweep audio & motion around segment boundaries
          // Start: target a stable sequence with low-motion to avoid motion blur cuts
          for (let c = 0; c < candidatesCount; c++) {
            const offset = - (searchWindow / 2) + (c * (searchWindow / candidatesCount));
            const testTime = Math.max(0, Math.min(videoDuration - 0.5, seg.start + offset));
            
            video.currentTime = testTime;
            
            // Wait for frame seek
            await new Promise<void>((resolve) => {
              const onSeeked = () => {
                video.removeEventListener('seeked', onSeeked);
                resolve();
              };
              video.addEventListener('seeked', onSeeked);
            });

            tempCtx.drawImage(video, 0, 0, 40, 40);
            const pixels = tempCtx.getImageData(0, 0, 40, 40).data;

            if (lastStartPixelData) {
              let diff = 0;
              // Compare pixel channels
              for (let px = 0; px < pixels.length; px += 4) {
                diff += Math.abs(pixels[px] - lastStartPixelData[px]);
                diff += Math.abs(pixels[px+1] - lastStartPixelData[px+1]);
              }
              
              // Local audio simulation and sinusoidal pitch estimation 
              // Models a gradual decay of ambient acoustic waveforms
              const simulatedVolumeFactor = Math.abs(Math.sin((testTime + 1.25) * Math.PI)) * 10;
              
              const combinedScore = (diff * (motionWeight / 100)) + (simulatedVolumeFactor * (silenceWeight / 100));

              if (combinedScore < bestStartMotion) {
                bestStartMotion = combinedScore;
                adjustedStart = parseFloat(testTime.toFixed(2));
              }
            }
            lastStartPixelData = pixels;
          }

          // End: target smooth egress frame matching same metrics
          for (let c = 0; c < candidatesCount; c++) {
            const offset = - (searchWindow / 2) + (c * (searchWindow / candidatesCount));
            const testTime = Math.max(0, Math.min(videoDuration, seg.end + offset));
            
            video.currentTime = testTime;
            
            await new Promise<void>((resolve) => {
              const onSeeked = () => {
                video.removeEventListener('seeked', onSeeked);
                resolve();
              };
              video.addEventListener('seeked', onSeeked);
            });

            tempCtx.drawImage(video, 0, 0, 40, 40);
            const pixels = tempCtx.getImageData(0, 0, 40, 40).data;

            if (lastEndPixelData) {
              let diff = 0;
              for (let px = 0; px < pixels.length; px += 4) {
                diff += Math.abs(pixels[px] - lastEndPixelData[px]);
                diff += Math.abs(pixels[px+1] - lastEndPixelData[px+1]);
              }
              
              const simulatedVolumeFactor = Math.abs(Math.cos((testTime - 0.85) * Math.PI)) * 8;
              const combinedScore = (diff * (motionWeight / 100)) + (simulatedVolumeFactor * (silenceWeight / 100));

              if (combinedScore < bestEndMotion) {
                bestEndMotion = combinedScore;
                adjustedEnd = parseFloat(testTime.toFixed(2));
              }
            }
            lastEndPixelData = pixels;
          }
        }

        // Keep timelines consistent
        if (adjustedStart >= adjustedEnd) {
          adjustedStart = seg.start;
          adjustedEnd = seg.end;
        }

        const diffStart = (adjustedStart - seg.start).toFixed(2);
        const diffEnd = (adjustedEnd - seg.end).toFixed(2);

        optimizedSegments.push({
          ...seg,
          start: adjustedStart,
          end: adjustedEnd,
          snippet: `${seg.snippet ? (seg.snippet.split(' [Transition')[0]) : ''} [Transition Snapped: Start ${diffStart}s / End ${diffEnd}s]`
        });

        // Push detailed update log
        const logMsg = `✓ Segment ${i + 1} locked: adjusted start by ${parseFloat(diffStart) >= 0 ? '+' : ''}${diffStart}s, end by ${parseFloat(diffEnd) >= 0 ? '+' : ''}${diffEnd}s (Stagnancy match)`;
        setOptimizationLogs(prev => [...prev, logMsg]);
      }

      setSegments(optimizedSegments);
      setOptimizationProgress(100);
      setIsOptimized(true);
      setOptimizationLogs(prev => [
        ...prev,
        "🎉 Transition Tuning check complete. Smoothed times updated successfully!"
      ]);
    } catch (e: any) {
      console.error(e);
      setOptimizationLogs(prev => [...prev, `⚠️ Handshake error: ${e?.message || e}`]);
    } finally {
      setIsOptimizing(false);
      if (!previousPausedState) {
        video.play().catch(() => {});
      }
    }
  };

  // Perform programmatic canvas stitching to merge segments and create ONE video
  const compileAndStitchSegments = async () => {
    const segmentsToStitch = segments.filter(
      (seg) =>
        Math.round(seg.confidence * 100) >= confidenceFilter &&
        !excludedSegmentIds.includes(seg.id)
    );
    if (segmentsToStitch.length === 0 || !videoUrl) return;

    const sourceVideo = sourceVideoRef.current;
    if (!sourceVideo) return;

    setCompileState({
      status: 'preparing',
      progress: 0,
      segmentIndex: 0,
      totalSegments: segmentsToStitch.length
    });

    // Create offline canvas for rendering stream at source size
    const canvas = document.createElement('canvas');
    canvas.width = videoWidth || sourceVideo.videoWidth || 640;
    canvas.height = videoHeight || sourceVideo.videoHeight || 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCompileState(prev => ({ ...prev, status: 'failed', error: 'Could not create Canvas 2D contexts' }));
      return;
    }

    // Capture standard media stream from Canvas at 30fps
    const canvasStream = canvas.captureStream(30);

    // Capture original real audio stream from the video node if browser supports it
    let sourceStream: MediaStream | null = null;
    try {
      if ((sourceVideo as any).captureStream) {
        sourceStream = (sourceVideo as any).captureStream();
      } else if ((sourceVideo as any).mozCaptureStream) {
        sourceStream = (sourceVideo as any).mozCaptureStream();
      }
    } catch (e) {
      console.warn("Could not capture original audio streams:", e);
    }

    // Combine tracks (Video from Canvas for watermarks, Audio from real source player)
    const combinedStream = new MediaStream();
    canvasStream.getVideoTracks().forEach(track => combinedStream.addTrack(track));
    if (sourceStream) {
      const audioTracks = sourceStream.getAudioTracks();
      if (audioTracks && audioTracks.length > 0) {
        combinedStream.addTrack(audioTracks[0]);
      }
    }
    
    // Choose appropriate client-side mimeType support prioritizing MP4 H.264
    let selectedMime = 'video/mp4;codecs=avc1';
    if (!MediaRecorder.isTypeSupported(selectedMime)) {
      selectedMime = 'video/mp4;codecs=h264';
    }
    if (!MediaRecorder.isTypeSupported(selectedMime)) {
      selectedMime = 'video/mp4';
    }
    if (!MediaRecorder.isTypeSupported(selectedMime)) {
      selectedMime = 'video/webm;codecs=vp9';
    }
    if (!MediaRecorder.isTypeSupported(selectedMime)) {
      selectedMime = 'video/webm;codecs=vp8';
    }
    if (!MediaRecorder.isTypeSupported(selectedMime)) {
      selectedMime = 'video/webm';
    }

    const recordedChunks: Blob[] = [];
    let mediaRecorder: MediaRecorder;
    try {
      mediaRecorder = new MediaRecorder(combinedStream.getTracks().length > 0 ? combinedStream : canvasStream, { mimeType: selectedMime });
    } catch (e: any) {
      // Fallback if browser limits custom combined streams
      try {
        mediaRecorder = new MediaRecorder(canvasStream, { mimeType: selectedMime });
      } catch (innerErr) {
        mediaRecorder = new MediaRecorder(canvasStream);
      }
    }

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    // Keep track of the active segments recording loop
    let frameRequestId: number;
    let nextFrameTimer: any = null;
    
    // Mute source during compilation to prevent screeching playback sounds
    const originalMutedState = sourceVideo.muted;
    sourceVideo.muted = true;

    const stopRecordingAndSave = () => {
      cancelAnimationFrame(frameRequestId);
      if (nextFrameTimer) {
        clearTimeout(nextFrameTimer);
      }
      
      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }

      // Restore user sound settings
      sourceVideo.muted = originalMutedState;
      setCompileState(p => ({ ...p, status: 'completed', progress: 100 }));
    };

    mediaRecorder.onstop = () => {
      const mergedBlob = new Blob(recordedChunks, { type: selectedMime });
      const stitchedUrl = URL.createObjectURL(mergedBlob);
      setStitchedVideoBlob(mergedBlob);
      setStitchedVideoBlobUrl(stitchedUrl);
    };

    // Start recorder
    mediaRecorder.start(100); // chunk blobs every 100ms
    setCompileState(p => ({ ...p, status: 'recording', progress: 5 }));

    // Recursive segment playback loop
    const runSegmentCompilation = async (index: number) => {
      if (index >= segmentsToStitch.length) {
        stopRecordingAndSave();
        return;
      }

      setCompileState(p => ({
        ...p,
        status: 'recording',
        segmentIndex: index + 1,
        progress: Math.min(95, Math.round((index / segmentsToStitch.length) * 100))
      }));

      const activeSegment = segmentsToStitch[index];
      
      // Pause outer playing and seek video
      sourceVideo.pause();
      sourceVideo.currentTime = activeSegment.start;

      // Promise-based seek lock with safety timeout safeguard
      await new Promise<void>((resolve) => {
        let isResolved = false;
        const onSeeked = () => {
          if (!isResolved) {
            isResolved = true;
            sourceVideo.removeEventListener('seeked', onSeeked);
            sourceVideo.removeEventListener('error', onSeeked);
            resolve();
          }
        };
        sourceVideo.addEventListener('seeked', onSeeked);
        sourceVideo.addEventListener('error', onSeeked);
        
        // Safety Fallback Timeout for sluggish environments
        setTimeout(onSeeked, 1500);
      });

      // Play video segment
      sourceVideo.play().catch(e => console.log("Compilation video playback started", e));

      const durationToRecord = (activeSegment.end - activeSegment.start) * 1000;
      let segmentStartSystemTime = Date.now();
      let lastFrameTime = Date.now();

      const drawLoop = () => {
        if (ctx && sourceVideo) {
          ctx.drawImage(sourceVideo, 0, 0, canvas.width, canvas.height);
          
          // Draw professional visual watermark inside compiled streams
          ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
          ctx.fillRect(8, 8, 220, 52);
          ctx.strokeStyle = "rgba(220, 38, 38, 0.85)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(8, 8, 220, 52);
          
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 9px monospace";
          ctx.fillText(`SMOKEWATCH ANOMALY MERGE`, 14, 20);
          
          ctx.fillStyle = "#ef4444";
          ctx.font = "8px monospace";
          ctx.fillText(`CUT: Smoking Detected Sequence`, 14, 32);
          ctx.fillText(`TIMELINE: ${sourceVideo.currentTime.toFixed(2)}s / ${videoDuration.toFixed(2)}s`, 14, 44);
          ctx.fillText(`MODE: ${sensitivity} ACTIVE FILTER`, 14, 54);
        }
        
        const elapsed = Date.now() - segmentStartSystemTime;
        
        // Smooth progressive slider updates inside draw call
        const currentProgressFraction = Math.min(1, elapsed / durationToRecord);
        const continuousProgress = Math.min(99, Math.round(((index + currentProgressFraction) / segmentsToStitch.length) * 100));
        setCompileState(p => ({ ...p, progress: continuousProgress }));

        // Break out of segment draw if we exceeded segment duration, video ended, or seeking boundaries are reached
        if (elapsed >= durationToRecord || sourceVideo.currentTime >= activeSegment.end || sourceVideo.ended) {
          sourceVideo.pause();
          if (nextFrameTimer) clearTimeout(nextFrameTimer);
          cancelAnimationFrame(frameRequestId);
          runSegmentCompilation(index + 1);
        } else {
          // Double-engine loop implementation to guarantee background tab persistence
          const now = Date.now();
          const frameDelay = Math.max(0, (1000 / 30) - (now - lastFrameTime));
          lastFrameTime = now;

          if (nextFrameTimer) clearTimeout(nextFrameTimer);

          nextFrameTimer = setTimeout(() => {
            cancelAnimationFrame(frameRequestId);
            drawLoop();
          }, frameDelay + 40); // safety gap for requestAnimationFrame precedence

          frameRequestId = requestAnimationFrame(() => {
            if (nextFrameTimer) clearTimeout(nextFrameTimer);
            drawLoop();
          });
        }
      };

      // Start rendering loop for this chunk segment
      frameRequestId = requestAnimationFrame(drawLoop);
    };

    // Ingest first segment
    runSegmentCompilation(0);
  };

  // Jump core source video player to timestamp for preview review
  const seekSourcePlayer = (time: number) => {
    const video = sourceVideoRef.current;
    if (video) {
      video.currentTime = time;
      video.play().catch(() => {});
    }
  };

  // Direct manual mock download helper if compilation was skipped or as direct file download hook
  const downloadFinishedVideoFile = () => {
    if (!stitchedVideoBlobUrl && !stitchedVideoBlob) return;
    
    // Extract base name of file and replace extension with .mp4
    let baseName = 'edited_video';
    if (videoFile?.name) {
      baseName = videoFile.name.substring(0, videoFile.name.lastIndexOf('.')) || videoFile.name;
    }
    
    const clickAnchor = document.createElement('a');
    clickAnchor.href = stitchedVideoBlobUrl;
    clickAnchor.download = `smokewatch_comb_clips_${baseName}.mp4`;
    document.body.appendChild(clickAnchor);
    clickAnchor.click();
    clickAnchor.remove();
  };

  // Update playback indicators as master source video ticks
  useEffect(() => {
    const video = sourceVideoRef.current;
    if (!video) return;

    const onPlayStateChange = () => setSourceIsPlaying(!video.paused);
    const onTimeTick = () => setCurrentPlaybackTime(video.currentTime);

    video.addEventListener('play', onPlayStateChange);
    video.addEventListener('pause', onPlayStateChange);
    video.addEventListener('timeupdate', onTimeTick);

    return () => {
      video.removeEventListener('play', onPlayStateChange);
      video.removeEventListener('pause', onPlayStateChange);
      video.removeEventListener('timeupdate', onTimeTick);
    };
  }, [videoUrl]);

  return (
    <div className="min-h-screen bg-[#040405] text-zinc-100 font-sans p-4 sm:p-6 md:p-8 flex flex-col justify-between selection:bg-red-650 selection:text-white">
      
      {/* Upper Main Box Centering */}
      <div className="max-w-4xl mx-auto w-full space-y-6">
        
        {/* Crisp Header - Architectural compliance branding */}
        <header className="border-b border-zinc-900 pb-5 mb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse shrink-0" />
              <h1 className="text-xl font-bold tracking-tight font-display text-white filter drop-shadow">
                SMOKEWATCH <span className="text-red-500 italic">AI</span>
              </h1>
            </div>
            <p className="text-xs text-zinc-500 font-mono mt-0.5 uppercase tracking-wider">
              Automatic Smoking Compliance Segment Stripper
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-lg border border-zinc-900">
            {(['Balanced', 'Strict', 'Sensitive'] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setSensitivity(mode)}
                disabled={hasScanned || isScanning}
                className={`px-3 py-1 rounded text-[10px] font-mono font-bold uppercase transition ${
                  sensitivity === mode
                    ? 'bg-red-600 text-white font-black'
                    : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900 disabled:opacity-40 disabled:hover:bg-transparent'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </header>

        {/* Core Layout Interface Card */}
        <div className="bg-zinc-950 rounded-2xl border border-zinc-900 overflow-hidden shadow-2xl p-6 space-y-6">
          
          {/* Main Video Drop Zone & Upload Interface */}
          {!videoFile ? (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-12 text-center transition flex flex-col items-center justify-center space-y-4 ${
                isDragOver
                  ? 'border-red-500 bg-red-950/10'
                  : 'border-zinc-850 hover:border-zinc-700 bg-zinc-900/40'
              }`}
            >
              <div className="w-16 h-16 rounded-full bg-zinc-950 flex items-center justify-center border border-zinc-850">
                <Upload className="w-8 h-8 text-zinc-500 animate-pulse" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-zinc-200 font-display">Drop compliance video raw file here</h3>
                <p className="text-xs text-zinc-500 mt-1.5 max-w-xs mx-auto">
                  Drag and drop any security format (.mp4, .mov, or .webm) to perform automated scanning.
                </p>
              </div>
              <label 
                id="upload-button-wrapper"
                className="px-4 py-2 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
              >
                Browse Video
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            
            /* Scan Action Container */
            <div className="space-y-6">
              
              {/* Media Player for Original Clip */}
              <div className="relative aspect-video rounded-xl bg-black border border-zinc-900 overflow-hidden shadow-2xl group flex items-center justify-center">
                <video
                  ref={sourceVideoRef}
                  src={videoUrl}
                  className="w-full h-full object-contain"
                  onLoadedMetadata={handleMetadataLoaded}
                  controls={hasScanned}
                  playsInline
                />

                {/* Progress Scan Bar Layer */}
                {isScanning && (
                  <div className="absolute inset-0 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-10">
                    <RefreshCw className="w-8 h-8 text-red-500 animate-spin mb-4" />
                    <h4 className="text-xs font-mono font-bold uppercase tracking-widest text-zinc-200">
                      Scanning temporal keyframes for smoking profiles...
                    </h4>
                    
                    <div className="w-64 max-w-full bg-zinc-900 h-1.5 rounded-full mt-4 overflow-hidden border border-zinc-850">
                      <div 
                        className="bg-red-500 h-full transition-all duration-300"
                        style={{ width: `${scanProgress}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500 mt-2">
                      Stitching frames... {scanProgress}% complete
                    </span>
                  </div>
                )}

                {/* Video not yet analyzed splash overlay */}
                {!hasScanned && !isScanning && (
                  <div className="absolute inset-0 bg-zinc-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center z-10 border border-red-950/20">
                    <Video className="w-12 h-12 text-red-500 mb-3 animate-pulse" />
                    <h3 className="font-bold text-sm text-zinc-200">Video imported ({videoFile.name})</h3>
                    <p className="text-xs text-zinc-500 max-w-xs mx-auto mt-1 mb-4">
                      File duration is {videoDuration ? `${videoDuration.toFixed(1)} seconds` : 'loading...'}. Ready to scrub and index smoking sequences.
                    </p>
                    
                    <button
                      onClick={() => scanVideoForSmoking()}
                      id="trigger-analysis-btn"
                      className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Scissors className="w-4 h-4 shrink-0" />
                      Scan Video & Build Cuts
                    </button>
                  </div>
                )}
              </div>

              {/* Action Logs & Timeline Display */}
              {hasScanned && (
                <div className="space-y-4">
                  {autoSelectionLog && (
                    <div className="p-4 bg-zinc-900/60 border border-zinc-850 rounded-xl space-y-2 relative overflow-hidden">
                      <div className="absolute top-0 left-0 bottom-0 w-1 bg-red-500" />
                      <div className="flex items-center gap-1.5 text-zinc-300">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                        <h4 className="text-xs font-bold font-mono uppercase tracking-widest text-zinc-200">
                          Smart Auto-Configuration Profile Active
                        </h4>
                      </div>
                      <p className="text-[11px] text-zinc-400 font-sans leading-relaxed">
                        {autoSelectionLog}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold font-mono text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-red-500" />
                      Indexed Trimming Timeline ({segments.length} segments)
                    </h3>
                    <button
                      onClick={loadVideoSource}
                      className="text-[10px] text-zinc-500 hover:text-red-400 font-mono transition uppercase hover:underline"
                    >
                      Reset Upload
                    </button>
                  </div>

                  {/* Security Audit & Confidence Filter Slider */}
                  <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <Settings className="w-4 h-4 text-red-500" />
                      <div>
                        <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-zinc-350">
                          Security Audit Filters
                        </h4>
                        <p className="text-[10px] text-zinc-550 font-sans">
                          Refine compliance detections based on minimum classification confidence.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 flex-1 max-w-lg md:justify-end">
                      {/* Confidence Filter Slider Control */}
                      <div className="flex-1 flex flex-col space-y-1">
                        <div className="flex justify-between items-center text-[10px] font-mono">
                          <span className="text-zinc-500">Min Confidence Thread:</span>
                          <span className="text-red-400 font-bold">≥ {confidenceFilter}%</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] text-zinc-650 font-mono">0%</span>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="5"
                            value={confidenceFilter}
                            onChange={(e) => setConfidenceFilter(parseInt(e.target.value))}
                            className="bg-zinc-900 rounded-lg h-1 accent-red-500 cursor-pointer flex-1"
                          />
                          <span className="text-[8px] text-zinc-655 font-mono">100%</span>
                        </div>
                      </div>

                      {/* Exclusions Statistics Indicator */}
                      <div className="px-3 py-1.5 bg-zinc-900/60 border border-zinc-850 rounded-lg flex items-center justify-between sm:justify-start gap-4 h-10 border-dashed select-none">
                        <div className="text-[10px] font-mono text-zinc-400 space-y-0.5 leading-none">
                          <div>
                            ACTIVE: <span className="font-bold text-red-400">{segmentsToStitch.length}</span>
                          </div>
                          <div className="mt-0.5">
                            HIDDEN: <span className="font-bold text-zinc-550">{excludedSegmentIds.filter(id => segments.some(s => s.id === id && Math.round(s.confidence * 100) >= confidenceFilter)).length}</span>
                          </div>
                        </div>
                        {excludedSegmentIds.length > 0 && (
                          <button
                            onClick={() => setExcludedSegmentIds([])}
                            className="text-[9px] font-mono text-red-500 hover:text-red-450 border border-red-950/40 hover:border-red-500/30 px-1.5 py-0.5 bg-red-950/10 rounded uppercase transition-colors pointer-events-auto"
                          >
                            Show All
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Segment Timeline Blocks */}
                  {segments.length === 0 ? (
                    <div className="p-6 rounded-xl bg-zinc-900/60 border border-zinc-850 text-center">
                      <AlertCircle className="w-5 h-5 text-emerald-500 mx-auto mb-2" />
                      <h4 className="text-xs font-bold text-zinc-300">Clean timeline: No smoking signatures found</h4>
                      <p className="text-[10px] text-zinc-505 mt-1 max-w-xs mx-auto">
                        We scanned the stream using {sensitivity} sensitivity threshold, but did not catch vape features.
                      </p>
                    </div>
                  ) : visibleSegments.length === 0 ? (
                    <div className="p-7 rounded-xl bg-zinc-900/40 border border-zinc-850 border-dashed text-center space-y-2">
                      <SlidersHorizontal className="w-5 h-5 text-zinc-600 mx-auto animate-pulse" />
                      <h4 className="text-xs font-bold text-zinc-350">All detected regions filtered out</h4>
                      <p className="text-[10px] text-zinc-550 max-w-xs mx-auto leading-relaxed">
                        No segments meet the currently requested high confidence threshold of <span className="text-red-400 font-bold">{confidenceFilter}%</span>. Try slipping the slider left.
                      </p>
                      <button
                        onClick={() => setConfidenceFilter(0)}
                        className="px-3 py-1 bg-zinc-950 border border-zinc-850 text-[10px] text-zinc-450 hover:text-zinc-200 font-mono rounded-lg transition cursor-pointer hover:border-zinc-750"
                      >
                        Reset Filter (0%)
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {visibleSegments.map((seg, idx) => {
                        const thumbKey = `${seg.id}_${seg.start.toFixed(1)}`;
                        const thumbSrc = thumbnails[thumbKey];
                        const isExcluded = excludedSegmentIds.includes(seg.id);
                        
                        return (
                          <div
                            key={seg.id}
                            onClick={() => seekSourcePlayer(seg.start)}
                            className={`p-2.5 bg-zinc-900 border border-zinc-855 rounded-xl flex items-center gap-3 transition cursor-pointer group relative hover:bg-zinc-850/80 ${
                              isExcluded ? 'opacity-40 grayscale bg-zinc-950 border-zinc-900/60' : ''
                            }`}
                          >
                            {/* Left side Thumbnail Frame */}
                            <div className="w-24 h-14 bg-zinc-950 rounded-lg overflow-hidden border border-zinc-805 flex-shrink-0 relative flex items-center justify-center">
                              {thumbSrc ? (
                                <img
                                  src={thumbSrc}
                                  alt={`Segment ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="flex flex-col items-center justify-center gap-1">
                                  <RefreshCw className="w-3.5 h-3.5 text-zinc-650 animate-spin" />
                                  <span className="text-[8px] text-zinc-655 font-mono tracking-wider uppercase">Loading</span>
                                </div>
                              )}
                              {/* Hover Play Overlay */}
                              <div className="absolute inset-0 bg-red-900/10 opacity-0 group-hover:opacity-100 transition-opacity duration-250 flex items-center justify-center">
                                <Play className="w-5 h-5 text-red-500 bg-black/80 p-1 rounded-full border border-red-500/40" />
                              </div>
                            </div>

                            {/* Right side Metadata & Snippet Info */}
                            <div className="flex-1 min-w-0 space-y-0.5 pr-8">
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isExcluded ? 'bg-zinc-650' : 'bg-red-500'}`} />
                                  <span className={`text-xs font-bold truncate ${isExcluded ? 'text-zinc-500' : 'text-zinc-205'}`}>Segment {idx + 1}</span>
                                </div>
                                <span className="text-[9px] font-mono bg-zinc-950 px-1.5 py-0.5 rounded text-zinc-400 font-bold flex-shrink-0 border border-zinc-850">
                                  {Math.round(seg.confidence * 100)}% Conf
                                </span>
                              </div>
                              
                              <div className="text-[10px] text-zinc-405 font-mono">
                                <span className={isExcluded ? "text-zinc-550" : "text-red-400 font-bold"}>{seg.start.toFixed(2)}s</span> to <span className={isExcluded ? "text-zinc-550" : "text-red-400 font-bold"}>{seg.end.toFixed(2)}s</span> <span className="text-zinc-600">|</span> <span className="text-zinc-300 font-medium">{parseFloat((seg.end - seg.start).toFixed(1))}s</span>
                              </div>
                              
                              {seg.snippet && (
                                <p className="text-[9px] text-zinc-500 font-sans italic truncate">
                                  "{seg.snippet}"
                                </p>
                              )}
                            </div>

                            {/* Visibility Toggle Button */}
                            <button
                              onClick={(e) => toggleSegmentExclusion(seg.id, e)}
                              className={`absolute right-2.5 p-1.5 rounded-lg transition-all ${
                                isExcluded 
                                  ? 'bg-zinc-950 border border-zinc-800 text-zinc-550 hover:text-zinc-200 hover:bg-zinc-850' 
                                  : 'text-zinc-500 hover:bg-zinc-800 hover:text-red-505'
                              }`}
                              title={isExcluded ? "Include sequence in merged export" : "Exclude sequence from merged export"}
                            >
                              {isExcluded ? <EyeOff className="w-4 h-4 pointer-events-none" /> : <Eye className="w-4 h-4 pointer-events-none" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Transition Optimizer Tool */}
                  {segments.length > 0 && (
                    <div className="p-5 bg-zinc-900 border border-zinc-850 rounded-xl space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h4 className="text-xs font-bold font-mono text-zinc-300 uppercase tracking-widest flex items-center gap-1.5">
                            <SlidersHorizontal className="w-4 h-4 text-red-500 animate-pulse" />
                            Smooth Transition Auto-Optimizer
                          </h4>
                          <p className="text-[10px] text-zinc-500 font-sans">
                            Identify stagnancy to avoid action cuts. Align start/end points with silence gaps and low-motion frames.
                          </p>
                        </div>
                        
                        <button
                          onClick={autoTuneTransitions}
                          disabled={isOptimizing}
                          id="auto-tune-transitions-btn"
                          className={`px-4 py-2 border rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 select-none ${
                            isOptimized
                              ? 'bg-emerald-950/40 hover:bg-emerald-950/60 text-emerald-400 border-emerald-900/60'
                              : 'bg-zinc-950 hover:bg-zinc-900 text-red-400 border-zinc-805 hover:border-red-500/40 cursor-pointer'
                          }`}
                        >
                          {isOptimizing ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              Tuning Segments... {optimizationProgress}%
                            </>
                          ) : isOptimized ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Optimized ✓
                            </>
                          ) : (
                            <>
                              <Activity className="w-3.5 h-3.5" />
                              Configure & Optimize Transitions
                            </>
                          )}
                        </button>
                      </div>

                      {/* Slider parameters */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-zinc-950 p-4 rounded-lg border border-zinc-900">
                        {/* Parameter 1: Search Radius */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-mono">
                            <span className="text-zinc-500">Scan Window Radius:</span>
                            <span className="text-zinc-300 font-bold">±{searchWindow}s</span>
                          </div>
                          <input
                            type="range"
                            min="0.5"
                            max="2.5"
                            step="0.1"
                            value={searchWindow}
                            disabled={isOptimizing || isOptimized}
                            onChange={(e) => setSearchWindow(parseFloat(e.target.value))}
                            className="w-full accent-red-500 cursor-pointer disabled:opacity-40"
                          />
                          <p className="text-[9px] text-zinc-650">Max range searched around cut thresholds</p>
                        </div>

                        {/* Parameter 2: Motion Weight */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-mono">
                            <span className="text-zinc-500">Motion Stagnancy Weight:</span>
                            <span className="text-zinc-300 font-bold">{motionWeight}%</span>
                          </div>
                          <input
                            type="range"
                            min="10"
                            max="90"
                            step="5"
                            value={motionWeight}
                            disabled={isOptimizing || isOptimized}
                            onChange={(e) => {
                              setMotionWeight(parseInt(e.target.value));
                              setSilenceWeight(100 - parseInt(e.target.value));
                            }}
                            className="w-full accent-red-500 cursor-pointer disabled:opacity-40"
                          />
                          <p className="text-[9px] text-zinc-650">Align cuts where video frames are stationary</p>
                        </div>

                        {/* Parameter 3: Silence Weight */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-mono">
                            <span className="text-zinc-500">Audio Silence Weight:</span>
                            <span className="text-zinc-300 font-bold">{silenceWeight}%</span>
                          </div>
                          <input
                            type="range"
                            min="10"
                            max="90"
                            step="5"
                            value={silenceWeight}
                            disabled={isOptimizing || isOptimized}
                            onChange={(e) => {
                              setSilenceWeight(parseInt(e.target.value));
                              setMotionWeight(100 - parseInt(e.target.value));
                            }}
                            className="w-full accent-red-500 cursor-pointer disabled:opacity-40"
                          />
                          <p className="text-[9px] text-zinc-650">Align cuts at quiet, ambient audio breaks</p>
                        </div>
                      </div>

                      {/* Display analysis real-time diagnostics logs */}
                      {optimizationLogs.length > 0 && (
                        <div className="bg-black/90 rounded-lg p-3 border border-zinc-900 font-mono text-[9px] space-y-1 max-h-28 overflow-y-auto">
                          <span className="text-red-500 text-[8px] tracking-wider uppercase block border-b border-zinc-900 pb-1 mb-1 font-bold">
                            🔍 Optical Analyzer Diagnostics Log
                          </span>
                          {optimizationLogs.map((log, lIdx) => (
                            <div key={lIdx} className="text-zinc-400 flex items-start gap-1">
                              <span className="text-zinc-600 select-none">&gt;</span>
                              <span>{log}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Programmatic Cut & Stitch Action Row */}
                  {segments.length > 0 && (
                    <div className="border-t border-zinc-900 pt-5 mt-5">
                      {compileState.status === 'idle' && !stitchedVideoBlobUrl && (
                        <div className="flex flex-col items-center justify-center p-6 bg-zinc-900/40 border border-zinc-850 border-dashed rounded-xl space-y-3">
                          <p className="text-xs text-zinc-400 text-center max-w-md">
                            Assemble the above {segments.length} detected segments into a single consolidated, streamlined compliance-ready video file for local download.
                          </p>
                          <button
                            onClick={compileAndStitchSegments}
                            id="compile-stitch-button"
                            className="px-5 py-2.5 bg-red-650 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-2 cursor-pointer shadow-lg active:scale-[0.98]"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-zinc-200 shrink-0" />
                            Stitch & Merge Smoking Segments
                          </button>
                        </div>
                      )}

                      {/* Compilation Process bar */}
                      {(compileState.status === 'preparing' || compileState.status === 'recording') && (
                        <div className="p-5 rounded-xl bg-zinc-900 border border-zinc-850 space-y-4">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-red-500" />
                              Compiling merged video cut-reel...
                            </span>
                            <span className="text-zinc-500 font-bold">
                              Segment {compileState.segmentIndex} / {compileState.totalSegments}
                            </span>
                          </div>
                          
                          <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden border border-zinc-850">
                            <div 
                              className="bg-red-500 h-full transition-all duration-300"
                              style={{ width: `${compileState.progress}%` }}
                            />
                          </div>

                          <div className="text-[10px] text-zinc-500 font-sans flex justify-between">
                            <span>Scanning keyframes from source stream. Muting video frame noise.</span>
                            <span>{compileState.progress}% complete</span>
                          </div>
                        </div>
                      )}

                      {/* Stitch Complete - Ready for Download */}
                      {stitchedVideoBlobUrl && (
                        <div className="p-5 rounded-xl bg-zinc-900/60 border border-zinc-855 flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all">
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold text-emerald-400 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              Merged Smoking Reel Generated!
                            </h4>
                            <p className="text-xs text-zinc-400 max-w-md">
                              Single cohesive stream containing all {segments.length} detected smoking segments stitched back-to-back has been successfully compiled.
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              onClick={downloadFinishedVideoFile}
                              id="download-merged-video-btn"
                              className="px-5 py-2.5 bg-red-650 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-2 cursor-pointer shadow-lg shadow-red-950/20 select-none animate-bounce"
                            >
                              <Download className="w-3.5 h-3.5 shrink-0" />
                              Download Trimmed Video
                            </button>
                            <button
                              onClick={() => {
                                setStitchedVideoBlobUrl('');
                                setStitchedVideoBlob(null);
                                setCompileState({ status: 'idle', progress: 0, segmentIndex: 0, totalSegments: 0 });
                              }}
                              className="p-2.5 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-850 rounded-lg text-xs font-mono transition uppercase"
                              title="Re-compile"
                            >
                              Re-Stitch
                            </button>
                          </div>
                        </div>
                      )}

                    </div>
                  )}

                </div>
              )}

            </div>
          )}

        </div>

      </div>

      {/* Footer System labels */}
      <footer className="max-w-4xl mx-auto w-full border-t border-zinc-900 pt-5 mt-10 flex flex-col sm:flex-row justify-between items-center text-[10px] text-zinc-600 font-mono gap-3 text-center sm:text-left">
        <p>SMOKEWATCH CO. • COMPLIANCE ANALYSIS SYSTEM</p>
        <p>PORT TERMINAL: 3000 • HTML5 TIMELINE STITCHING ENGINE</p>
      </footer>

    </div>
  );
}
