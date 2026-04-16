import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { motion } from 'framer-motion';

export function AuthForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage('Check your email for the confirmation link (or you can just log in now if confirmations are disabled).');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-md mx-auto p-8 rounded-3xl"
      style={{
        background: 'rgba(0,8,18,0.92)',
        border: '1px solid rgba(0,220,255,0.15)',
        backdropFilter: 'blur(30px)',
      }}
    >
      <h2 className="text-2xl font-bold mb-6 text-center text-white">
        {isLogin ? 'Sign In to Speak-to-Spec' : 'Create an Account'}
      </h2>
      <form onSubmit={handleAuth} className="flex flex-col gap-4">
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="px-4 py-3 rounded-xl bg-black/50 border border-cyan-500/30 text-white outline-none focus:border-cyan-400 transition-colors"
          required
        />
        <input
          type="password"
          placeholder="Password (min 6 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="px-4 py-3 rounded-xl bg-black/50 border border-cyan-500/30 text-white outline-none focus:border-cyan-400 transition-colors"
          required
          minLength={6}
        />
        <button
          type="submit"
          disabled={loading}
          className="mt-4 py-3 rounded-xl font-semibold text-black transition-all hover:scale-[1.02] active:scale-[0.98]"
          style={{ background: 'linear-gradient(135deg, #00ffcc 0%, #00aaff 100%)' }}
        >
          {loading ? 'Processing...' : isLogin ? 'Sign In' : 'Sign Up'}
        </button>
      </form>
      {message && <p className="mt-4 text-center text-sm text-green-400">{message}</p>}
      {error && <p className="mt-4 text-center text-sm text-red-400">{error}</p>}
      <button
        onClick={() => {
          setIsLogin(!isLogin);
          setError('');
          setMessage('');
        }}
        className="mt-6 text-sm text-cyan-400/80 hover:text-cyan-400 transition-colors w-full text-center"
      >
        {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
      </button>
    </motion.div>
  );
}