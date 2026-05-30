export interface VideoSegment {
  id: string;
  start: number; // Start timestamp in seconds
  end: number;   // End timestamp in seconds
  type: string;  // e.g. "Smoking", "Vape", "Cigarette", "Exhaled Smoke"
  confidence: number; // confidence multiplier
  snippet?: string;
}

export type CompilerStatus = 'idle' | 'preparing' | 'processing' | 'recording' | 'completed' | 'failed';

export interface CompileState {
  status: CompilerStatus;
  progress: number; // Percentage 0 - 100
  segmentIndex: number;
  totalSegments: number;
  error?: string;
}
