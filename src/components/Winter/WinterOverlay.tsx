import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { getSocket } from '../../services/api';
import confetti from 'canvas-confetti';
import { X, Sparkles } from 'lucide-react';

const BULB_COLORS = [
  { bg: '#fbbf24', shadow: '0 2px 10px #fbbf24' }, // Warm Gold
  { bg: '#38bdf8', shadow: '0 2px 10px #38bdf8' }, // Ice Cyan
  { bg: '#10b981', shadow: '0 2px 10px #10b981' }, // Pine Emerald
  { bg: '#f43f5e', shadow: '0 2px 10px #f43f5e' }, // Festive Berry Red
  { bg: '#a855f7', shadow: '0 2px 10px #a855f7' }  // Aurora Violet
];

// Celesta / Christmas Bell pentatonic frequencies (Hz)
const CHIME_NOTES = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98 // G6
];

interface GlobalFireworksPayload {
  id: string;
  message: string;
  senderName: string;
  launchedAt: string;
}

interface IncomingWinterCard {
  id: string;
  toUserId: string;
  fromName: string;
  isSecretSanta: boolean;
  sticker: string;
  message: string;
  createdAt: string;
}

export const WinterOverlay: React.FC<{ localSnowPaused?: boolean; localSoundMuted?: boolean }> = ({
  localSnowPaused = false,
  localSoundMuted = false
}) => {
  const { globalSettings } = useTaskContext();
  const { currentUser } = useAuth();
  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;

  const [activeBulbId, setActiveBulbId] = useState<number | null>(null);
  const [fireworksBanner, setFireworksBanner] = useState<GlobalFireworksPayload | null>(null);
  const [incomingCard, setIncomingCard] = useState<IncomingWinterCard | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playBellNote = (bulbIndex: number) => {
    if (localSoundMuted) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const freq = CHIME_NOTES[bulbIndex % CHIME_NOTES.length];

      // Fundamental crystal sine + soft octave harmonic
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.68);
      osc2.stop(now + 0.68);
    } catch {
      // Ignore WebAudio restrictions before user interaction
    }
  };

  const handleBulbHover = (id: number) => {
    setActiveBulbId(id);
    playBellNote(id);
    setTimeout(() => {
      setActiveBulbId(prev => (prev === id ? null : prev));
    }, 380);
  };

  // Listen for Admin-triggered global fireworks & incoming Secret Santa postcards
  useEffect(() => {
    const socket = getSocket();

    const onGlobalFireworks = (payload: GlobalFireworksPayload) => {
      if (!payload) return;
      setFireworksBanner(payload);

      // Play festive arpeggio chime if sound not muted
      [0, 2, 3, 5, 7].forEach((noteIdx, i) => {
        setTimeout(() => playBellNote(noteIdx), i * 110);
      });

      // Multi-wave synchronized fireworks across the screen
      const end = Date.now() + 5500;
      const colors = ['#FBBF24', '#38BDF8', '#10B981', '#F43F5E', '#A855F7', '#FFFFFF'];

      const interval = setInterval(() => {
        if (Date.now() > end) {
          clearInterval(interval);
          return;
        }
        confetti({
          particleCount: 55,
          startVelocity: 35,
          spread: 360,
          ticks: 70,
          zIndex: 10050,
          shapes: ['star', 'circle'],
          origin: {
            x: 0.15 + Math.random() * 0.7,
            y: 0.15 + Math.random() * 0.45
          },
          colors
        });
      }, 420);
    };

    const onWinterCardReceived = (card: IncomingWinterCard) => {
      if (!card || !currentUser || card.toUserId !== currentUser.id) return;
      setIncomingCard(card);
      playBellNote(5);
      setTimeout(() => playBellNote(8), 140);
      confetti({
        particleCount: 95,
        spread: 90,
        origin: { y: 0.55 },
        zIndex: 10050,
        shapes: ['star', 'circle'],
        colors: ['#FBBF24', '#38BDF8', '#10B981', '#F43F5E', '#FFFFFF']
      });
      // Notify other open components (e.g. mailbox badge)
      window.dispatchEvent(new CustomEvent('pulse-winter-card-received', { detail: card }));
    };

    socket.on('winter_global_fireworks', onGlobalFireworks);
    socket.on('winter_card_received', onWinterCardReceived);

    return () => {
      socket.off('winter_global_fireworks', onGlobalFireworks);
      socket.off('winter_card_received', onWinterCardReceived);
    };
  }, [currentUser, localSoundMuted]);

  const snowflakes = useMemo(() => {
    const symbols = ['❄', '❅', '❆', '•'];
    return Array.from({ length: 34 }).map((_, idx) => {
      const left = ((idx * 29) % 98) + 1;
      const duration = 11 + (idx % 9) * 1.8;
      const delay = -((idx * 2.3) % 16);
      const size = idx % 4 === 3 ? 8 : 11 + (idx % 5) * 2.5;
      const opacity = 0.22 + (idx % 5) * 0.1;
      const drift = (idx % 2 === 0 ? 1 : -1) * (14 + (idx % 4) * 6);
      return {
        id: idx,
        char: symbols[idx % symbols.length],
        left: `${left}%`,
        duration: `${duration}s`,
        delay: `${delay}s`,
        size: `${size}px`,
        opacity,
        drift: `${drift}px`
      };
    });
  }, []);

  const bulbs = useMemo(() => {
    return Array.from({ length: 28 }).map((_, idx) => {
      const c = BULB_COLORS[idx % BULB_COLORS.length];
      return {
        id: idx,
        bg: c.bg,
        shadow: c.shadow,
        delay: `${(idx * 0.27) % 2.4}s`
      };
    });
  }, []);

  return (
    <>
      {isWinterActive && (
        <>
          {/* Interactive Musical Top Festive Garland */}
          <div className="winter-garland-bar" aria-hidden="true">
            <div className="winter-garland-wire" />
            {bulbs.map(b => {
              const isLit = activeBulbId === b.id;
              return (
                <div
                  key={b.id}
                  onMouseEnter={() => handleBulbHover(b.id)}
                  onClick={() => handleBulbHover(b.id)}
                  className="winter-garland-bulb"
                  title="Позвонить новогодней лампочкой 🔔"
                  style={{
                    pointerEvents: 'auto',
                    cursor: 'pointer',
                    backgroundColor: isLit ? '#ffffff' : b.bg,
                    boxShadow: isLit ? `0 0 16px 4px ${b.bg}, 0 0 26px #ffffff` : b.shadow,
                    transform: isLit ? 'scale(1.65) translateY(2px)' : 'scale(1)',
                    transition: 'transform 0.14s ease, box-shadow 0.14s ease, background-color 0.14s ease',
                    animationDelay: b.delay
                  }}
                />
              );
            })}
          </div>

          {/* Gentle Snowfall (pausable per user) */}
          {!localSnowPaused &&
            snowflakes.map(f => (
              <span
                key={f.id}
                className="winter-snowflake"
                aria-hidden="true"
                style={{
                  left: f.left,
                  fontSize: f.size,
                  opacity: f.opacity,
                  color: '#e0f2fe',
                  textShadow: '0 0 6px rgba(56, 189, 248, 0.45)',
                  animationDuration: f.duration,
                  animationDelay: f.delay,
                  ['--snow-drift' as any]: f.drift
                }}
              >
                {f.char}
              </span>
            ))}
        </>
      )}

      {/* Global Admin Fireworks Broadcast Banner */}
      {fireworksBanner && (
        <div
          className="modal-overlay"
          onClick={() => setFireworksBanner(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10040,
            background: 'rgba(4, 10, 22, 0.68)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '580px',
              width: '100%',
              padding: '34px 30px',
              borderRadius: '22px',
              background: 'linear-gradient(145deg, rgba(10, 25, 47, 0.96), rgba(12, 45, 38, 0.95))',
              border: '2px solid rgba(251, 191, 36, 0.65)',
              boxShadow: '0 24px 70px rgba(0,0,0,0.75), 0 0 40px rgba(251, 191, 36, 0.28)',
              textAlign: 'center',
              position: 'relative',
              color: '#f8fafc'
            }}
          >
            <button
              onClick={() => setFireworksBanner(null)}
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                color: '#cbd5e1',
                borderRadius: '50%',
                width: 32,
                height: 32,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <X size={16} />
            </button>
            <div style={{ fontSize: '3.4rem', marginBottom: '10px' }}>🎆🎄🥂</div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '999px',
                background: 'rgba(251, 191, 36, 0.18)',
                border: '1px solid rgba(251, 191, 36, 0.45)',
                color: '#fde68a',
                fontSize: '0.78rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                marginBottom: '14px'
              }}
            >
              <Sparkles size={13} /> Праздничное обращение • Pulse Winter 2027
            </div>
            <h2 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#fef3c7', marginBottom: '14px', lineHeight: 1.3 }}>
              С наступающим Новым 2027 годом!
            </h2>
            <p style={{ fontSize: '1.06rem', lineHeight: 1.65, color: '#e2e8f0', marginBottom: '20px', whiteSpace: 'pre-wrap' }}>
              {fireworksBanner.message}
            </p>
            <div style={{ fontSize: '0.85rem', color: '#7dd3fc', fontWeight: 600, marginBottom: '22px' }}>
              — {fireworksBanner.senderName}
            </div>
            <button
              type="button"
              onClick={() => setFireworksBanner(null)}
              style={{
                padding: '11px 28px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
                color: '#0f172a',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(251, 191, 36, 0.35)'
              }}
            >
              🥂 Ура! С наступающим!
            </button>
          </div>
        </div>
      )}

      {/* Live Incoming Secret Santa / Holiday Postcard Popup */}
      {incomingCard && (
        <div
          className="modal-overlay"
          onClick={() => setIncomingCard(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10045,
            background: 'rgba(4, 10, 22, 0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '30px 26px',
              borderRadius: '20px',
              background: 'linear-gradient(155deg, #0b192c, #112a32)',
              border: '2px solid rgba(56, 189, 248, 0.55)',
              boxShadow: '0 22px 60px rgba(0,0,0,0.7), 0 0 32px rgba(56, 189, 248, 0.25)',
              textAlign: 'center',
              color: '#f8fafc',
              position: 'relative'
            }}
          >
            <div style={{ fontSize: '3.6rem', marginBottom: '8px' }}>{incomingCard.sticker}</div>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
              💌 Вам пришла новогодняя открытка!
            </div>
            <h3 style={{ fontSize: '1.22rem', fontWeight: 800, color: '#f0f9ff', marginBottom: '14px' }}>
              От: {incomingCard.fromName}
            </h3>
            <div
              style={{
                padding: '16px 18px',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.12)',
                fontSize: '0.98rem',
                lineHeight: 1.6,
                color: '#e2e8f0',
                marginBottom: '20px',
                whiteSpace: 'pre-wrap'
              }}
            >
              «{incomingCard.message}»
            </div>
            <button
              type="button"
              onClick={() => setIncomingCard(null)}
              style={{
                padding: '10px 24px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #38bdf8, #10b981)',
                color: '#04131d',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              ✨ Спасибо! Сохранить в коллекцию
            </button>
          </div>
        </div>
      )}
    </>
  );
};
