import { useState, useRef, useCallback } from 'react';
import {
  Mic, Upload, FileAudio, Sparkles, ArrowRight, Workflow,
  Terminal, Code2, Cpu, CheckCircle2, FileText, Blocks, Zap, Activity, AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { InteractiveBackground } from './components/InteractiveBackground';
import {
  generateSpecification,
  transcribeLiveAudio,
  transcribeFile,
  type SpecificationResult,
  type ApiError,
} from '../services/api';

// ─── Mock result used when VITE_API_BASE_URL is not set ──────────────────────
const MOCK_RESULT: SpecificationResult = {
  id: 'mock-session-001',
  transcript: 'User wants a real-time speech-to-text analytics dashboard with auth.',
  summary: 'A full-stack web application providing real-time transcription, analytics visualisation and secure user authentication.',
  flowchart: {
    nodes: [
      { id: 'input',   label: 'Input Layer',    sublabel: 'Voice / Text Stream', type: 'input'   },
      { id: 'proc',    label: 'Processing',     sublabel: 'LLM Synthesizer',     type: 'process' },
      { id: 'storage', label: 'Data Layer',     sublabel: 'Vector Store DB',     type: 'storage' },
    ],
    edges: [
      { from: 'input',   to: 'proc'    },
      { from: 'proc',    to: 'storage' },
    ],
  },
  techStack: [
    { layer: 'Frontend',        tech: 'React, Vite, Tailwind CSS, Motion',             rationale: 'Best-in-class DX and animation.' },
    { layer: 'Backend Core',    tech: 'Node.js, Express, Socket.io',                   rationale: 'Real-time WebSocket support.' },
    { layer: 'Database / Auth', tech: 'Supabase (PostgreSQL + Edge Functions + Auth)', rationale: 'Serverless, instant auth, great DX.' },
  ],
  engineeringPlan: [
    { phase: '01', title: 'Foundation',   description: 'Setup repo, configure routing, Supabase auth integration.', estimatedDays: 2 },
    { phase: '02', title: 'API Gateway',  description: 'Build Edge Functions to securely proxy AI inference calls.', estimatedDays: 3 },
    { phase: '03', title: 'Core UI',      description: 'Develop React components with Tailwind & Motion.',           estimatedDays: 4 },
    { phase: '04', title: 'Refinement',   description: 'Connect real-time streams, handle edge-case errors.',        estimatedDays: 2 },
  ],
  agentPrompt: `System Context:
You are an expert full-stack developer. Build a web application that implements a real-time speech-to-text analytics dashboard.

Requirements:
• Secure OAuth authentication via Supabase
• WebSocket integration for live transcription stream
• Interactive visual graphs (Recharts)
• Responsive design (Tailwind CSS)
• Edge Function middleware for AI API proxying

Stack: React + Vite + Tailwind, Supabase (auth + DB + Edge Functions), OpenAI Whisper (STT), GPT-4o (generation)

/* Generated from user input — connect backend to replace this mock */`,
  generatedAt: new Date().toISOString(),
};

// ─── Types ────────────────────────────────────────────────────────────────────

type InputMode = 'voice' | 'upload' | 'text';
type ProcessingState = 'idle' | 'processing' | 'complete' | 'error';

const FONT_SANS = "font-['Space_Grotesk']";
const FONT_MONO = "font-['JetBrains_Mono']";

const STEPS = [
  'Transcribing unstructured audio...',
  'Extracting architectural entities...',
  'Mapping system workflow...',
  'Synthesizing technical specification...',
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function App() {
  const [inputMode, setInputMode] = useState<InputMode | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [processingState, setProcessingState] = useState<ProcessingState>('idle');
  const [processingStep, setProcessingStep] = useState(0);
  const [result, setResult] = useState<SpecificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // ── Voice recording ──────────────────────────────────────────────────────

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setError('Microphone access denied. Please allow microphone permissions and try again.');
    }
  }, []);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
  }, []);

  const handleVoiceRecord = () => {
    if (isRecording) stopRecording();
    else startRecording();
  };

  // ── File upload ──────────────────────────────────────────────────────────

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setUploadedFile(file);
  };

  // ── Processing ───────────────────────────────────────────────────────────

  const isMockMode = !import.meta.env.VITE_API_BASE_URL;

  const handleProcess = useCallback(async () => {
    setProcessingState('processing');
    setProcessingStep(0);
    setError(null);

    try {
      if (isMockMode) {
        for (let i = 0; i < STEPS.length; i++) {
          await new Promise((r) => setTimeout(r, 1200));
          setProcessingStep(i + 1);
        }
        await new Promise((r) => setTimeout(r, 400));
        setResult(MOCK_RESULT);
        setProcessingState('complete');
        return;
      }

      setProcessingStep(1);

      let transcript: string;
      if (inputMode === 'text') {
        transcript = textInput;
      } else if (inputMode === 'upload' && uploadedFile) {
        const res = await transcribeFile(uploadedFile);
        transcript = res.transcript;
      } else {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const res = await transcribeLiveAudio(blob);
        transcript = res.transcript;
      }

      setProcessingStep(2);
      await new Promise((r) => setTimeout(r, 300));

      setProcessingStep(3);
      const spec = await generateSpecification(transcript);

      setProcessingStep(4);
      await new Promise((r) => setTimeout(r, 300));

      setResult(spec);
      setProcessingState('complete');
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.message ?? 'An unexpected error occurred. Please try again.');
      setProcessingState('error');
    }
  }, [inputMode, textInput, uploadedFile, isMockMode]);

  // ── Copy prompt ──────────────────────────────────────────────────────────

  const handleCopyPrompt = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.agentPrompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // ── Derived ──────────────────────────────────────────────────────────────

  const canProcess =
    (inputMode === 'voice' && isRecording) ||
    (inputMode === 'upload' && uploadedFile !== null) ||
    (inputMode === 'text' && textInput.trim().length > 10);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.15 } },
  };
  const itemVariants = {
    hidden: { opacity: 0, y: 24 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 280, damping: 22 } },
  };

  const resetAll = () => {
    setInputMode(null);
    setIsRecording(false);
    setTextInput('');
    setUploadedFile(null);
    setProcessingState('idle');
    setProcessingStep(0);
    setResult(null);
    setError(null);
    audioChunksRef.current = [];
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className={`min-h-screen text-white ${FONT_SANS} relative overflow-x-hidden`} style={{ background: '#000000' }}>
      <InteractiveBackground />

      {isMockMode && (
        <div
          className={`fixed top-0 left-0 right-0 z-50 text-center py-2 text-xs uppercase tracking-widest ${FONT_MONO}`}
          style={{ background: 'rgba(255,180,0,0.08)', borderBottom: '1px solid rgba(255,180,0,0.2)', color: 'rgba(255,200,60,0.8)' }}
        >
          ⚠ DEMO MODE — Set <span className="px-1 py-0.5 rounded" style={{ background: 'rgba(255,180,0,0.12)', color: '#ffcc33' }}>VITE_API_BASE_URL</span> in .env to connect to your backend
        </div>
      )}

      <main className={`relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-16 ${isMockMode ? 'pt-24' : 'pt-16'}`}>
        <div className="w-full max-w-5xl mx-auto flex flex-col items-center">

          {/* ── Header ── */}
          <motion.div
            initial={{ y: -30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.9, ease: 'easeOut' }}
            className="text-center mb-16 relative"
          >
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-32 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse, rgba(0,255,200,0.12) 0%, transparent 70%)' }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4 }}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-6 border text-xs uppercase tracking-[0.2em] ${FONT_MONO}`}
              style={{ background: 'rgba(0,255,200,0.05)', borderColor: 'rgba(0,255,200,0.25)', color: 'rgba(0,255,200,0.9)' }}
            >
              <Activity className="w-3 h-3" />
              AI Architecture Engine · v2.0
            </motion.div>

            <h1 className="text-6xl sm:text-7xl md:text-8xl tracking-tighter mb-6 relative" style={{ fontWeight: 800, lineHeight: '1' }}>
              <span style={{
                background: 'linear-gradient(135deg, #00fff0 0%, #00aaff 35%, #00ffaa 65%, #00e0ff 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                filter: 'drop-shadow(0 0 40px rgba(0,255,200,0.3))',
              }}>
                SPEAK-TO-SPEC
              </span>
            </h1>

            <p className="text-xl sm:text-2xl max-w-2xl mx-auto leading-relaxed" style={{ color: 'rgba(160,220,255,0.6)', fontWeight: 300 }}>
              Transform messy brain dumps into battle-ready architecture.
              Speak your idea — we engineer the plan.
            </p>
          </motion.div>

          {/* ── Mode Selector ── */}
          <AnimatePresence mode="wait">
            {!inputMode && (
              <motion.div
                key="mode-selector"
                variants={containerVariants}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0, y: -20, transition: { duration: 0.2 } }}
                className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full max-w-4xl"
              >
                {([
                  { id: 'voice',  icon: Mic,      title: 'Live Record',   desc: 'Stream your thoughts in real-time',    accent: '#00ffcc', accentBorder: 'rgba(0,255,200,0.2)',   accentHoverBg: 'rgba(0,255,200,0.07)',   glowColor: 'rgba(0,255,200,0.12)',   tag: 'STT · LIVE'      },
                  { id: 'upload', icon: Upload,    title: 'Upload Audio',  desc: 'Drop in a pre-recorded memo',          accent: '#00aaff', accentBorder: 'rgba(0,170,255,0.2)',   accentHoverBg: 'rgba(0,170,255,0.07)',   glowColor: 'rgba(0,170,255,0.12)',   tag: 'MP3 · WAV · M4A' },
                  { id: 'text',   icon: Sparkles,  title: 'Type It Out',   desc: 'Paste your raw unstructured ideas',    accent: '#88ffaa', accentBorder: 'rgba(100,255,150,0.2)', accentHoverBg: 'rgba(100,255,150,0.07)', glowColor: 'rgba(100,255,150,0.12)', tag: 'TEXT · PASTE'    },
                ] as const).map((mode) => (
                  <motion.button
                    key={mode.id}
                    variants={itemVariants}
                    whileHover={{ scale: 1.03, translateY: -8 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setInputMode(mode.id as InputMode)}
                    className="group relative p-8 rounded-3xl text-left overflow-hidden transition-all duration-300"
                    style={{ background: 'rgba(0,8,20,0.85)', border: `1px solid ${mode.accentBorder}`, backdropFilter: 'blur(20px)' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = mode.accentHoverBg; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(0,8,20,0.85)'; }}
                  >
                    <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                      style={{ background: `radial-gradient(circle, ${mode.glowColor} 0%, transparent 70%)` }} />
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-6 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3"
                      style={{ background: mode.accentHoverBg, border: `1px solid ${mode.accentBorder}`, boxShadow: `0 0 20px ${mode.glowColor}`, color: mode.accent }}>
                      <mode.icon className="w-7 h-7" />
                    </div>
                    <div className={`text-[10px] uppercase tracking-[0.18em] mb-3 ${FONT_MONO}`} style={{ color: mode.accent + 'aa' }}>{mode.tag}</div>
                    <h3 className="text-2xl mb-2" style={{ fontWeight: 600, color: 'rgba(220,245,255,0.95)' }}>{mode.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'rgba(120,180,220,0.6)' }}>{mode.desc}</p>
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                      style={{ background: `linear-gradient(90deg, transparent, ${mode.accent}, transparent)` }} />
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Active Input Interface ── */}
          <AnimatePresence mode="wait">
            {inputMode && processingState === 'idle' && (
              <motion.div
                key="active-input"
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -20 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className="w-full max-w-4xl rounded-[2rem] p-8 sm:p-12 relative overflow-hidden"
                style={{ background: 'rgba(0,8,18,0.92)', border: '1px solid rgba(0,220,255,0.15)', backdropFilter: 'blur(30px)', boxShadow: '0 0 60px rgba(0,200,255,0.05), inset 0 1px 0 rgba(0,255,200,0.08)' }}
              >
                <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full pointer-events-none opacity-40"
                  style={{ background: inputMode === 'voice' ? 'radial-gradient(circle, rgba(0,255,200,0.15) 0%, transparent 70%)' : inputMode === 'upload' ? 'radial-gradient(circle, rgba(0,170,255,0.15) 0%, transparent 70%)' : 'radial-gradient(circle, rgba(100,255,150,0.15) 0%, transparent 70%)' }} />

                {/* Voice */}
                {inputMode === 'voice' && (
                  <div className="flex flex-col items-center justify-center py-12 relative z-10">
                    <div className="relative mb-8">
                      {isRecording && [1, 2, 3].map((i) => (
                        <motion.div key={i}
                          animate={{ scale: [1, 1.8 + i * 0.3], opacity: [0.4, 0] }}
                          transition={{ duration: 2, repeat: Infinity, delay: i * 0.4, ease: 'easeOut' }}
                          className="absolute inset-0 rounded-full"
                          style={{ border: '1px solid rgba(255,60,80,0.6)' }}
                        />
                      ))}
                      <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                        onClick={handleVoiceRecord}
                        className="relative w-40 h-40 rounded-full flex items-center justify-center transition-all duration-500"
                        style={isRecording
                          ? { background: 'rgba(255,30,60,0.12)', border: '2px solid rgba(255,60,80,0.5)', boxShadow: '0 0 60px rgba(255,30,60,0.3)' }
                          : { background: 'rgba(0,255,200,0.06)', border: '2px solid rgba(0,255,200,0.3)', boxShadow: '0 0 40px rgba(0,255,200,0.1)' }}
                      >
                        <Mic className="w-16 h-16" style={{ color: isRecording ? '#ff4060' : '#00ffcc' }} />
                      </motion.button>
                    </div>
                    <h3 className="text-2xl mb-2" style={{ fontWeight: 600, color: isRecording ? '#ff8090' : '#00ffcc' }}>
                      {isRecording ? 'Listening actively...' : 'Ready to capture'}
                    </h3>
                    <p className="text-sm" style={{ color: 'rgba(120,180,220,0.6)' }}>
                      {isRecording ? 'Speak clearly. Tap to stop.' : 'Click the microphone to begin your brain dump.'}
                    </p>
                    {isRecording && (
                      <motion.div className="mt-6 flex items-center gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        {[...Array(12)].map((_, i) => (
                          <motion.div key={i}
                            animate={{ scaleY: [0.3, 1, 0.3] }}
                            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.07, ease: 'easeInOut' }}
                            className="w-1 rounded-full"
                            style={{ height: 28, background: 'linear-gradient(to top, #ff4060, #ff80a0)', originY: 0.5 }}
                          />
                        ))}
                      </motion.div>
                    )}
                  </div>
                )}

                {/* Upload */}
                {inputMode === 'upload' && (
                  <div className="py-8 relative z-10">
                    <input ref={fileInputRef} type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
                    <div onClick={() => fileInputRef.current?.click()}
                      className="group w-full p-16 rounded-3xl flex flex-col items-center text-center cursor-pointer transition-all duration-300"
                      style={{ border: `2px dashed ${uploadedFile ? 'rgba(0,170,255,0.5)' : 'rgba(0,170,255,0.2)'}`, background: uploadedFile ? 'rgba(0,170,255,0.05)' : 'rgba(0,8,20,0.5)' }}
                    >
                      <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform"
                        style={{ background: 'rgba(0,170,255,0.08)', border: '1px solid rgba(0,170,255,0.25)', boxShadow: '0 0 30px rgba(0,170,255,0.1)' }}>
                        <FileAudio className="w-10 h-10" style={{ color: '#00aaff' }} />
                      </div>
                      <h3 className="text-2xl mb-2" style={{ fontWeight: 600 }}>{uploadedFile ? uploadedFile.name : 'Drop your audio file here'}</h3>
                      <p style={{ color: 'rgba(120,180,220,0.6)' }}>{uploadedFile ? '✓ File ready for processing' : 'Supports MP3, WAV, M4A up to 50MB'}</p>
                    </div>
                  </div>
                )}

                {/* Text */}
                {inputMode === 'text' && (
                  <div className="py-4 relative z-10">
                    <textarea
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Paste your raw, unstructured ideas, meeting notes, or random thoughts here..."
                      className={`w-full h-[22rem] rounded-[1.5rem] p-8 resize-none focus:outline-none transition-all ${FONT_MONO} text-lg`}
                      style={{ background: 'rgba(0,5,15,0.8)', border: '1px solid rgba(100,255,150,0.15)', color: 'rgba(200,240,220,0.9)', caretColor: '#00ffaa' }}
                      onFocus={(e) => { e.target.style.borderColor = 'rgba(100,255,150,0.4)'; e.target.style.boxShadow = '0 0 30px rgba(100,255,150,0.07)'; }}
                      onBlur={(e) => { e.target.style.borderColor = 'rgba(100,255,150,0.15)'; e.target.style.boxShadow = 'none'; }}
                    />
                    <div className="flex justify-between mt-3 px-2">
                      <p className={`text-xs uppercase tracking-widest ${FONT_MONO}`} style={{ color: 'rgba(100,255,150,0.5)' }}>
                        <Terminal className="inline w-3.5 h-3.5 mr-2" />Raw Input Stream
                      </p>
                      <p className={`text-xs ${FONT_MONO}`} style={{ color: 'rgba(100,255,150,0.4)' }}>{textInput.length} chars</p>
                    </div>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-col sm:flex-row items-center gap-4 mt-8 pt-8 relative z-10" style={{ borderTop: '1px solid rgba(0,200,255,0.1)' }}>
                  <button onClick={resetAll}
                    className="w-full sm:w-auto px-6 py-4 rounded-xl transition-all"
                    style={{ color: 'rgba(120,180,220,0.6)' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgba(0,220,255,0.9)'; (e.currentTarget as HTMLElement).style.background = 'rgba(0,200,255,0.05)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgba(120,180,220,0.6)'; (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    ← Switch Input Mode
                  </button>
                  <motion.button
                    whileHover={{ scale: canProcess ? 1.02 : 1 }}
                    whileTap={{ scale: canProcess ? 0.97 : 1 }}
                    onClick={handleProcess}
                    disabled={!canProcess}
                    className="flex-1 w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 rounded-xl group transition-all"
                    style={canProcess
                      ? { background: 'linear-gradient(135deg, rgba(0,255,200,0.15) 0%, rgba(0,160,255,0.15) 100%)', border: '1px solid rgba(0,255,200,0.4)', color: '#00ffcc', boxShadow: '0 0 30px rgba(0,255,200,0.12)', fontWeight: 700 }
                      : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: 'rgba(120,150,170,0.5)', cursor: 'not-allowed', fontWeight: 700 }}
                  >
                    Generate Specification
                    <ArrowRight className={`w-5 h-5 transition-transform ${canProcess ? 'group-hover:translate-x-1' : ''}`} />
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Processing ── */}
          <AnimatePresence mode="wait">
            {processingState === 'processing' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="w-full max-w-2xl text-center py-20"
              >
                <div className="relative w-36 h-36 mx-auto mb-14">
                  {[
                    { size: 0, dur: 6,  color: '#00ffcc', dir: 1  },
                    { size: 4, dur: 9,  color: '#00aaff', dir: -1 },
                    { size: 8, dur: 12, color: '#88ffaa', dir: 1  },
                  ].map((ring, i) => (
                    <motion.div key={i}
                      animate={{ rotate: ring.dir === 1 ? 360 : -360 }}
                      transition={{ duration: ring.dur, repeat: Infinity, ease: 'linear' }}
                      className="absolute rounded-full"
                      style={{ inset: ring.size, border: '1px solid transparent', borderTopColor: ring.color, borderRightColor: ring.color + '44' }}
                    />
                  ))}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Zap className="w-8 h-8" style={{ color: '#00ffcc' }} />
                  </div>
                </div>
                <div className="space-y-5">
                  {STEPS.map((text, idx) => {
                    const active = processingStep > idx;
                    const current = processingStep === idx;
                    const colors = ['#00ffcc', '#00aaff', '#88ffaa', '#00e0ff'];
                    return (
                      <motion.div key={idx}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: active || current ? 1 : 0.2, x: 0 }}
                        className="flex items-center justify-center gap-4 text-lg sm:text-xl"
                      >
                        {active ? (
                          <CheckCircle2 className="w-5 h-5" style={{ color: '#00ffaa' }} />
                        ) : current ? (
                          <motion.div animate={{ rotate: 360 }} transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                            className="w-5 h-5 rounded-full" style={{ border: `1px solid ${colors[idx]}44`, borderTopColor: colors[idx] }} />
                        ) : (
                          <div className="w-2 h-2 rounded-full" style={{ background: 'rgba(80,120,140,0.4)' }} />
                        )}
                        <span style={{ color: active || current ? colors[idx] : 'rgba(80,120,140,0.5)' }}>{text}</span>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Error State ── */}
          <AnimatePresence mode="wait">
            {processingState === 'error' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-lg text-center py-16"
              >
                <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
                  style={{ background: 'rgba(255,60,80,0.08)', border: '1px solid rgba(255,60,80,0.3)' }}>
                  <AlertCircle className="w-10 h-10" style={{ color: '#ff4060' }} />
                </div>
                <h3 className="text-2xl mb-3" style={{ fontWeight: 600, color: '#ff8090' }}>Processing Failed</h3>
                <p className="mb-8 text-sm leading-relaxed" style={{ color: 'rgba(200,150,160,0.7)' }}>{error}</p>
                <button onClick={resetAll}
                  className="px-8 py-3 rounded-xl transition-all"
                  style={{ background: 'rgba(255,60,80,0.08)', border: '1px solid rgba(255,60,80,0.3)', color: '#ff8090' }}>
                  Try Again
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Results ── */}
          <AnimatePresence mode="wait">
            {processingState === 'complete' && result && (
              <motion.div
                initial="hidden"
                animate="show"
                variants={containerVariants}
                className="w-full max-w-6xl space-y-6 py-8"
              >
                <motion.div variants={itemVariants} className="flex justify-between items-end pb-8"
                  style={{ borderBottom: '1px solid rgba(0,220,255,0.1)' }}>
                  <div>
                    <div className={`text-xs uppercase tracking-[0.2em] mb-3 ${FONT_MONO}`} style={{ color: '#00ffcc88' }}>◆ Output Ready · Session {result.id}</div>
                    <h2 className="text-4xl sm:text-5xl mb-3" style={{ fontWeight: 700 }}>
                      Architecture{' '}
                      <span style={{ background: 'linear-gradient(90deg, #00ffcc, #00aaff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>Generated</span>
                    </h2>
                    <p style={{ color: 'rgba(120,180,220,0.6)' }}>{result.summary}</p>
                  </div>
                  <button onClick={resetAll}
                    className="hidden sm:flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all text-xs uppercase tracking-widest"
                    style={{ background: 'rgba(0,220,255,0.05)', border: '1px solid rgba(0,220,255,0.15)', color: 'rgba(0,220,255,0.7)' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(0,220,255,0.1)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(0,220,255,0.05)'; }}>
                    ↺ Start Over
                  </button>
                </motion.div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                  {/* Flowchart */}
                  <ResultCard variants={itemVariants} span="full" accentColor="#00ffaa" glowColor="rgba(0,255,170,0.08)">
                    <CardHeader icon={Workflow} title="System Flowchart" accentColor="#00ffaa" bg="rgba(0,255,170,0.07)" border="rgba(0,255,170,0.2)" large />
                    <div className="rounded-2xl p-6 sm:p-10 relative" style={{ background: 'rgba(0,5,12,0.7)', border: '1px solid rgba(0,255,170,0.08)' }}>
                      <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-0">
                        {result.flowchart.nodes.map((node, i) => {
                          const nodeColors: Record<string, string> = { input: '#888', process: '#00ffcc', output: '#88ffaa', storage: '#00aaff' };
                          const c = nodeColors[node.type] ?? '#888';
                          return (
                            <>
                              {i > 0 && (
                                <div key={`edge-${i}`}>
                                  <ArrowRight className="hidden md:block mx-4" style={{ color: 'rgba(0,220,255,0.3)' }} />
                                  <div className="md:hidden h-8 w-px mx-auto" style={{ background: 'rgba(0,220,255,0.2)' }} />
                                </div>
                              )}
                              <div key={node.id} className="px-6 py-4 rounded-xl text-center w-full md:w-auto flex-shrink-0"
                                style={{ background: c + '0d', border: `1px solid ${c}33` }}>
                                <p className={`text-xs mb-1 ${FONT_MONO}`} style={{ color: c + '88' }}>{node.label}</p>
                                <p style={{ color: c, fontWeight: 600 }}>{node.sublabel}</p>
                              </div>
                            </>
                          );
                        })}
                      </div>
                    </div>
                  </ResultCard>

                  {/* Tech Stack */}
                  <ResultCard variants={itemVariants} span="half" accentColor="#00aaff" glowColor="rgba(0,170,255,0.08)">
                    <CardHeader icon={Blocks} title="Tech Stack" accentColor="#00aaff" bg="rgba(0,170,255,0.07)" border="rgba(0,170,255,0.2)" />
                    <div className="space-y-3">
                      {result.techStack.map((stack, i) => {
                        const icons = [Code2, Cpu, Zap, Blocks];
                        const colors = ['#00ffcc', '#00aaff', '#88ffaa', '#aa88ff'];
                        const Icon = icons[i % icons.length];
                        const color = colors[i % colors.length];
                        return (
                          <div key={i} className="flex items-start gap-4 p-4 rounded-xl" style={{ background: 'rgba(0,5,15,0.6)', border: '1px solid rgba(0,200,255,0.06)' }}>
                            <Icon className="w-5 h-5 mt-0.5 flex-shrink-0" style={{ color: color + 'aa' }} />
                            <div>
                              <p className="text-xs mb-1 uppercase tracking-widest" style={{ color: 'rgba(120,180,220,0.5)' }}>{stack.layer}</p>
                              <p className={FONT_MONO} style={{ color }}>{stack.tech}</p>
                              {stack.rationale && <p className="text-xs mt-1" style={{ color: 'rgba(120,160,200,0.45)' }}>{stack.rationale}</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ResultCard>

                  {/* AI Agent Prompt */}
                  <ResultCard variants={itemVariants} span="half" accentColor="#aa88ff" glowColor="rgba(170,120,255,0.08)">
                    <CardHeader icon={Terminal} title="AI Agent Prompt" accentColor="#aa88ff" bg="rgba(170,120,255,0.07)" border="rgba(170,120,255,0.2)" />
                    <div className="relative">
                      <button onClick={handleCopyPrompt}
                        className={`absolute right-3 top-3 px-3 py-1.5 rounded-md text-xs z-10 transition-all ${FONT_MONO}`}
                        style={{ background: copied ? 'rgba(0,255,170,0.15)' : 'rgba(170,120,255,0.1)', border: `1px solid ${copied ? 'rgba(0,255,170,0.4)' : 'rgba(170,120,255,0.25)'}`, color: copied ? '#00ffaa' : '#aa88ff' }}>
                        {copied ? '✓ COPIED' : 'COPY'}
                      </button>
                      <div className={`rounded-xl p-6 h-56 overflow-y-auto text-sm leading-relaxed custom-scrollbar whitespace-pre-wrap ${FONT_MONO}`}
                        style={{ background: 'rgba(0,3,10,0.8)', border: '1px solid rgba(170,120,255,0.1)', color: 'rgba(200,180,240,0.8)' }}>
                        {result.agentPrompt}
                      </div>
                    </div>
                  </ResultCard>

                  {/* Engineering Plan */}
                  <ResultCard variants={itemVariants} span="full" accentColor="#00e0ff" glowColor="rgba(0,220,255,0.06)">
                    <CardHeader icon={FileText} title="Engineering Execution Plan" accentColor="#00e0ff" bg="rgba(0,220,255,0.07)" border="rgba(0,220,255,0.2)" large />
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                      {result.engineeringPlan.map((step, idx) => {
                        const colors = ['#00ffcc', '#00aaff', '#88ffaa', '#aa88ff'];
                        const c = colors[idx % colors.length];
                        return (
                          <div key={idx} className="rounded-2xl p-6 relative transition-all"
                            style={{ background: 'rgba(0,5,15,0.7)', border: `1px solid ${c}15` }}
                            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = c + '40'; }}
                            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = c + '15'; }}>
                            <span className={`absolute top-4 right-4 text-3xl ${FONT_MONO}`} style={{ color: c + '12', fontWeight: 900 }}>{step.phase}</span>
                            <div className="w-1.5 h-8 rounded-full mb-4" style={{ background: `linear-gradient(to bottom, ${c}, transparent)` }} />
                            <div className="flex items-center gap-2 mb-2">
                              <h4 style={{ color: c, fontWeight: 600 }}>{step.title}</h4>
                              {step.estimatedDays && (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded ${FONT_MONO}`} style={{ background: c + '12', color: c + '88' }}>~{step.estimatedDays}d</span>
                              )}
                            </div>
                            <p className="text-sm leading-relaxed" style={{ color: 'rgba(120,160,200,0.6)' }}>{step.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  </ResultCard>
                </div>

                {result.transcript && (
                  <motion.div variants={itemVariants} className="rounded-2xl p-6 overflow-hidden"
                    style={{ background: 'rgba(0,5,12,0.7)', border: '1px solid rgba(0,200,255,0.06)' }}>
                    <p className={`text-xs uppercase tracking-widest mb-3 ${FONT_MONO}`} style={{ color: 'rgba(0,200,255,0.4)' }}>▸ Raw Transcript</p>
                    <p className={`text-sm leading-relaxed ${FONT_MONO}`} style={{ color: 'rgba(120,180,220,0.5)' }}>{result.transcript}</p>
                  </motion.div>
                )}

                <motion.button variants={itemVariants} onClick={resetAll}
                  className="sm:hidden w-full flex items-center justify-center gap-2 px-6 py-4 mt-4 rounded-xl transition-all"
                  style={{ background: 'rgba(0,220,255,0.05)', border: '1px solid rgba(0,220,255,0.15)', color: 'rgba(0,220,255,0.7)' }}>
                  ↺ Start New Session
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </main>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0,0,0,0.3); }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,200,255,0.2); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(0,200,255,0.4); }
        textarea::placeholder { color: rgba(60,100,120,0.5); }
      `}} />
    </div>
  );
}

// ─── Reusable result card components ─────────────────────────────────────────

interface ResultCardProps {
  children: React.ReactNode;
  variants: object;
  span: 'full' | 'half';
  accentColor: string;
  glowColor: string;
}

function ResultCard({ children, variants, span, accentColor, glowColor }: ResultCardProps) {
  return (
    <motion.div variants={variants}
      className={`relative rounded-[2rem] p-8 overflow-hidden group ${span === 'full' ? 'col-span-1 lg:col-span-2' : ''}`}
      style={{ background: 'rgba(0,6,16,0.9)', border: `1px solid ${accentColor}15`, backdropFilter: 'blur(20px)' }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = accentColor + '30'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = accentColor + '15'; }}
    >
      <div className="absolute top-0 right-0 w-72 h-72 rounded-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-700"
        style={{ background: `radial-gradient(circle, ${glowColor} 0%, transparent 70%)` }} />
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}

interface CardHeaderProps {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  title: string;
  accentColor: string;
  bg: string;
  border: string;
  large?: boolean;
}

function CardHeader({ icon: Icon, title, accentColor, bg, border, large }: CardHeaderProps) {
  const FM = "font-['JetBrains_Mono']";
  return (
    <div className="flex items-center gap-4 mb-8">
      <div className={`${large ? 'w-14 h-14 rounded-2xl' : 'w-12 h-12 rounded-xl'} flex items-center justify-center flex-shrink-0`}
        style={{ background: bg, border: `1px solid ${border}`, boxShadow: `0 0 20px ${accentColor}18` }}>
        <Icon className={large ? 'w-7 h-7' : 'w-6 h-6'} style={{ color: accentColor }} />
      </div>
      <h3 className={large ? 'text-3xl' : 'text-2xl'} style={{ fontWeight: 600, color: 'rgba(220,240,255,0.95)' }}>{title}</h3>
      <div className="ml-auto hidden sm:block">
        <div className={`text-[10px] uppercase tracking-[0.18em] ${FM}`} style={{ color: accentColor + '60' }}>● LIVE</div>
      </div>
    </div>
  );
}
