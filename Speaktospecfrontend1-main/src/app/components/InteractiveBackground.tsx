import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  opacity: number;
  pulsePhase: number;
  colorShift: number;
}

export function InteractiveBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: -9999, y: -9999 });
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number>(0);
  const timeRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initParticles();
    };

    const initParticles = () => {
      const count = Math.min(Math.floor((window.innerWidth * window.innerHeight) / 10000), 120);
      particlesRef.current = Array.from({ length: count }, () => {
        const vx = (Math.random() - 0.5) * 0.35;
        const vy = (Math.random() - 0.5) * 0.35;
        return {
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          vx,
          vy,
          baseVx: vx,
          baseVy: vy,
          radius: Math.random() * 2.2 + 0.6,
          opacity: Math.random() * 0.45 + 0.25,
          pulsePhase: Math.random() * Math.PI * 2,
          colorShift: Math.random(),
        };
      });
    };

    resize();
    window.addEventListener('resize', resize);

    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', handleMouseMove);

    const handleMouseLeave = () => {
      mouseRef.current = { x: -9999, y: -9999 };
    };
    window.addEventListener('mouseleave', handleMouseLeave);

    const MAX_DIST = 160;
    const MOUSE_RADIUS = 220;

    const animate = () => {
      timeRef.current += 0.008;
      const t = timeRef.current;
      const { width, height } = canvas;

      ctx.clearRect(0, 0, width, height);

      const particles = particlesRef.current;
      const mouse = mouseRef.current;

      // Draw connections first (behind particles)
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < MAX_DIST) {
            const mi = Math.sqrt((mouse.x - particles[i].x) ** 2 + (mouse.y - particles[i].y) ** 2);
            const mj = Math.sqrt((mouse.x - particles[j].x) ** 2 + (mouse.y - particles[j].y) ** 2);
            const nearMouse = Math.min(mi, mj) < MOUSE_RADIUS;
            const alpha = (1 - dist / MAX_DIST) * (nearMouse ? 0.7 : 0.18);
            const lineWidth = nearMouse ? (1 - dist / MAX_DIST) * 1.5 : (1 - dist / MAX_DIST) * 0.6;

            const grad = ctx.createLinearGradient(
              particles[i].x, particles[i].y,
              particles[j].x, particles[j].y
            );
            
            if (nearMouse) {
              grad.addColorStop(0, `rgba(0, 240, 255, ${alpha})`);
              grad.addColorStop(0.5, `rgba(80, 255, 180, ${alpha * 0.8})`);
              grad.addColorStop(1, `rgba(0, 140, 255, ${alpha})`);
            } else {
              grad.addColorStop(0, `rgba(0, 200, 255, ${alpha})`);
              grad.addColorStop(1, `rgba(0, 255, 160, ${alpha})`);
            }

            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = grad;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
          }
        }
      }

      // Update & draw particles
      for (const p of particles) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const distToMouse = Math.sqrt(dx * dx + dy * dy);

        // Mouse attraction
        if (distToMouse < MOUSE_RADIUS && distToMouse > 1) {
          const force = ((MOUSE_RADIUS - distToMouse) / MOUSE_RADIUS) * 0.06;
          p.vx += (dx / distToMouse) * force;
          p.vy += (dy / distToMouse) * force;
        } else {
          // Drift back toward base velocity
          p.vx += (p.baseVx - p.vx) * 0.02;
          p.vy += (p.baseVy - p.vy) * 0.02;
        }

        // Speed cap + damping
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (speed > 2.5) {
          p.vx = (p.vx / speed) * 2.5;
          p.vy = (p.vy / speed) * 2.5;
        }
        p.vx *= 0.98;
        p.vy *= 0.98;

        p.x += p.vx;
        p.y += p.vy;

        // Wrap edges
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        const pulse = Math.sin(t * 1.8 + p.pulsePhase) * 0.35 + 0.75;
        const r = p.radius * pulse;

        const nearMouse = distToMouse < MOUSE_RADIUS;
        const mousePct = nearMouse ? 1 - distToMouse / MOUSE_RADIUS : 0;

        // Particle glow
        if (nearMouse && mousePct > 0.3) {
          const glowRadius = r * 6 * mousePct;
          const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius);
          glow.addColorStop(0, `rgba(0, 255, 200, ${0.25 * mousePct})`);
          glow.addColorStop(1, `rgba(0, 255, 200, 0)`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();
        }

        // Main dot
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);

        if (p.colorShift < 0.5) {
          ctx.fillStyle = `rgba(0, ${200 + mousePct * 55}, 255, ${p.opacity + mousePct * 0.3})`;
        } else {
          ctx.fillStyle = `rgba(0, 255, ${160 + mousePct * 80}, ${p.opacity + mousePct * 0.3})`;
        }
        ctx.fill();
      }

      // Draw mouse cursor aura
      if (mouse.x > 0 && mouse.x < width) {
        const cursorGrad = ctx.createRadialGradient(
          mouse.x, mouse.y, 0,
          mouse.x, mouse.y, MOUSE_RADIUS
        );
        cursorGrad.addColorStop(0, `rgba(0, 255, 200, 0.06)`);
        cursorGrad.addColorStop(0.4, `rgba(0, 180, 255, 0.03)`);
        cursorGrad.addColorStop(1, `rgba(0, 255, 200, 0)`);
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, MOUSE_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = cursorGrad;
        ctx.fill();

        // Inner bright ring
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(0, 255, 200, 0.6)`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" style={{ background: 'radial-gradient(ellipse at 20% 50%, #000814 0%, #000000 50%, #000510 100%)' }}>

      {/* Deep hex grid */}
      <div
        className="absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='104'%3E%3Cpath d='M30 2L58 18v36L30 70 2 54V18L30 2zM30 70l28 16v-32M30 70L2 86V54M58 18L30 34 2 18M30 2v32' fill='none' stroke='%2300ffcc' stroke-width='0.8' opacity='1'/%3E%3C/svg%3E")`,
        }}
      />

      {/* Scanline effect */}
      <div
        className="absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,255,200,0.8) 3px, rgba(0,255,200,0.8) 4px)',
        }}
      />

      {/* Canvas neural net */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Ambient corner glows */}
      <div className="absolute -top-32 -left-32 w-[500px] h-[500px] rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, rgba(0,200,255,0.15) 0%, transparent 70%)' }} />
      <div className="absolute -bottom-32 -right-32 w-[500px] h-[500px] rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, rgba(0,255,150,0.12) 0%, transparent 70%)' }} />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full opacity-10"
        style={{ background: 'radial-gradient(circle, rgba(0,100,255,0.1) 0%, transparent 70%)' }} />

      {/* Edge vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(0,0,0,0.6) 100%)',
        }}
      />

      {/* Horizontal data stream lines */}
      <DataStreams />
    </div>
  );
}

function DataStreams() {
  return (
    <div className="absolute inset-0 overflow-hidden opacity-[0.12]">
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className="absolute h-px"
          style={{
            top: `${15 + i * 14}%`,
            left: 0,
            right: 0,
            background: `linear-gradient(90deg, transparent 0%, rgba(0,255,200,0.8) ${20 + i * 10}%, transparent ${40 + i * 10}%)`,
            animation: `dataStream ${4 + i * 1.3}s linear infinite`,
            animationDelay: `${i * 0.7}s`,
          }}
        />
      ))}
      <style>{`
        @keyframes dataStream {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
