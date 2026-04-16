import { useState, useRef, useEffect } from 'react';
import {
  Mic, Upload, FileAudio, Sparkles, ArrowRight, Workflow,
  Terminal, Code2, Cpu, CheckCircle2, FileText, Blocks, Zap, Activity, Key, LogOut
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { InteractiveBackground } from './components/InteractiveBackground';
import { useAuth } from '../components/auth/useAuth';
import { AuthForm } from '../components/auth/AuthForm';
import { supabase } from '../lib/supabase';

import mermaid from 'mermaid';

// Initialize mermaid
mermaid.initialize({ startOnLoad: true, theme: 'dark' });

function MermaidChart({ chart }: { chart: string }) {
  const chartRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (chartRef.current && chart) {
      mermaid.render('mermaid-chart', chart).then(({ svg }) => {
        if (chartRef.current) {
          chartRef.current.innerHTML = svg;
        }
      }).catch((e) => {
        console.error('Mermaid render error', e);
        if (chartRef.current) {
          chartRef.current.innerHTML = `<p class="text-red-400 text-sm">Failed to render flowchart. Raw data:<br/><pre class="mt-2 text-xs opacity-50">${chart}</pre></p>`;
        }
      });
    }
  }, [chart]);

  return <div ref={chartRef} className="w-full overflow-auto flex justify-center py-4" />;
}

// ─── Types ────────────────────────────────────────────────────────────────────

type InputMode = 'voice' | 'upload' | 'text';
type ProcessingState = 'idle' | 'processing' | 'complete';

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
  const [result, setResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  const { session, loading: authLoading } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const handleVoiceRecord = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const file = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
          setUploadedFile(file);
        };

        mediaRecorder.start();
        setIsRecording(true);
      } catch (err) {
        console.error('Error accessing microphone:', err);
        alert('Could not access microphone.');
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setUploadedFile(file);
  };

  const handleProcess = async () => {
    if (!session) {
      alert("Please log in first.");
      return;
    }
    if (!apiKey) {
      setIsApiKeyModalOpen(true);
      return;
    }

    setProcessingState('processing');
    setProcessingStep(0);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('input_type', inputMode?.toUpperCase() || 'TEXT');
      
      if (inputMode === 'text') {
        formData.append('text_input', textInput);
      } else if (uploadedFile) {
        formData.append('file', uploadedFile);
      } else if (inputMode === 'voice' && audioChunksRef.current.length > 0) {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], 'recording.webm', { type: 'audio/webm' });
        formData.append('file', file);
      }

      setProcessingStep(1);

      const response = await fetch('http://localhost:8000/api/v1/plans/generate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'x-api-key': apiKey
        },
        body: formData
      });

      setProcessingStep(2);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to generate plan');
      }

      setProcessingStep(3);
      const data = await response.json();
      
      // Map backend response back to frontend expectations
      setResult({
        id: data.id,
        summary: data.overview,
        flowchart_raw: data.flowchart_mermaid,
        techStack: data.tech_stack.map((item: any) => ({
          layer: item.type || 'Tech',
          tech: item.name,
          rationale: item.reasoning
        })),
        engineeringPlan: data.engineering_plan || [
          { phase: '01', title: 'Architecture Plan', description: "No execution plan provided by backend.", estimatedDays: 5 }
        ],
        agentPrompt: data.agent_prompt
      });
      setProcessingState('complete');

    } catch (err: any) {
      console.error(err);
      alert("Error: " + err.message);
      setProcessingState('idle');
      setProcessingStep(0);
    }
  };

  const handleCopyPrompt = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.agentPrompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const canProcess =
    (inputMode === 'voice' && audioChunksRef.current.length > 0 && !isRecording) ||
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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  if (authLoading) {
    return <div className="min-h-screen text-white bg-black flex items-center justify-center">Loading...</div>;
  }

  if (!session) {
    return (
      <div className={`min-h-screen text-white ${FONT_SANS} relative overflow-x-hidden`} style={{ background: '#000000' }}>
        <InteractiveBackground />
        <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-16">
          <AuthForm />
        </main>
      </div>
    );
  }

  return (
    <div className={`min-h-screen text-white ${FONT_SANS} relative overflow-x-hidden`} style={{ background: '#000000' }}>
      <InteractiveBackground />

      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-16">
        <div className="absolute top-4 right-4 flex items-center gap-4">
          <button 
            onClick={() => setIsApiKeyModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-cyan-500/30 hover:border-cyan-400 bg-black/50 text-sm transition-colors"
          >
            <Key className="w-4 h-4 text-cyan-400" />
            {apiKey ? 'API Key Set' : 'Set API Key'}
          </button>
          <button 
            onClick={() => supabase.auth.signOut()}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-red-500/30 hover:border-red-400 bg-black/50 text-sm text-red-400 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        {isApiKeyModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#000812] border border-cyan-500/30 p-8 rounded-3xl w-full max-w-md shadow-2xl">
              <h3 className="text-xl font-bold mb-4 text-white">Enter Groq API Key</h3>
              <p className="text-sm text-gray-400 mb-6">Your key is stored locally and sent securely to the backend for processing. We do not save it.</p>
              <input 
                type="password" 
                value={apiKey} 
                onChange={(e) => setApiKey(e.target.value)} 
                placeholder="gsk_..." 
                className="w-full px-4 py-3 rounded-xl bg-black/50 border border-cyan-500/30 text-white mb-6 outline-none focus:border-cyan-400"
              />
              <div className="flex gap-4">
                <button onClick={() => setIsApiKeyModalOpen(false)} className="flex-1 py-3 rounded-xl border border-gray-600 text-gray-300 hover:bg-white/5">Cancel</button>
                <button onClick={() => setIsApiKeyModalOpen(false)} className="flex-1 py-3 rounded-xl text-black font-semibold" style={{ background: 'linear-gradient(135deg, #00ffcc 0%, #00aaff 100%)' }}>Save Key</button>
              </div>
            </div>
          </div>
        )}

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
                  { id: 'voice', icon: Mic, title: 'Live Record', desc: 'Stream your thoughts in real-time', accent: '#00ffcc', accentBorder: 'rgba(0,255,200,0.2)', accentHoverBg: 'rgba(0,255,200,0.07)', glowColor: 'rgba(0,255,200,0.12)', tag: 'STT · LIVE' },
                  { id: 'upload', icon: Upload, title: 'Upload Audio', desc: 'Drop in a pre-recorded memo', accent: '#00aaff', accentBorder: 'rgba(0,170,255,0.2)', accentHoverBg: 'rgba(0,170,255,0.07)', glowColor: 'rgba(0,170,255,0.12)', tag: 'MP3 · WAV · M4A' },
                  { id: 'text', icon: Sparkles, title: 'Type It Out', desc: 'Paste your raw unstructured ideas', accent: '#88ffaa', accentBorder: 'rgba(100,255,150,0.2)', accentHoverBg: 'rgba(100,255,150,0.07)', glowColor: 'rgba(100,255,150,0.12)', tag: 'TEXT · PASTE' },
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
                    {!isRecording && audioChunksRef.current.length > 0 && (
                      <p className="text-sm mt-4 text-green-400">Recording saved. Ready to process.</p>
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
                    { size: 0, dur: 6, color: '#00ffcc', dir: 1 },
                    { size: 4, dur: 9, color: '#00aaff', dir: -1 },
                    { size: 8, dur: 12, color: '#88ffaa', dir: 1 },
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

          {/* ── Results ── */}
          <AnimatePresence mode="wait">
            {processingState === 'complete' && result && (
              <motion.div
                initial="hidden"
                animate="show"
                variants={containerVariants}
                className="w-full max-w-6xl space-y-6 py-8"
              >
                {/* Header */}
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
                      <MermaidChart chart={result.flowchart_raw} />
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
