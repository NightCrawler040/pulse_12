import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { X, Sparkles, RefreshCw } from 'lucide-react';

interface CyberGiftModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CYBER_FORTUNES_2027 = [
  '🛡️ В 2027 году ни один 0-day эксплойт не посмеет прилететь в твою смену и перед выходными!',
  '🚀 Все твои интеграции, вебхуки и Docker-контейнеры в 2027 будут подниматься с первого раза и без единого 404!',
  '🍊 В новом году тебя ждут чистые логи без критических алертов, зелёные пайплайны и заслуженная премия!',
  '❄️ Твой киберщит в 2027 году будет крепче арктического льда — ни один фишинг и вредонос не пройдёт!',
  '🏆 Аудиторы и проверки в 2027 будут ставить твоим системам «Образцово» с первой минуты демонстрации!',
  '⚡ Каждая сложная задача на 13 Story Points в 2027 году будет решаться за одну чашку горячего кофе!',
  '💎 В 2027 году количество False Positive уязвимостей стремится к нулю, а уважение коллег — к бесконечности!',
  '🎄 Пусть в 2027 году FortiGate банит угрозы быстрее скорости света, а пятничные вечера всегда будут спокойными!',
  '🥂 В новом году тебя ждёт мощный профессиональный апгрейд, крутые проекты в ДКБ и идеальный work-life баланс!',
  '🌟 Ни одного падения прод-сервера и ни одного ночного инцидента в праздники — официально заверено Кибер-Сантой 2027!',
  '🔐 Все сертификаты, токены и пароли в 2027 году будут обновляться вовремя и без сюрпризов!',
  '🔥 Твои идеи в 2027 году станут главными флагманами развития и автоматизации всего департамента!'
];

export const CyberGiftModal: React.FC<CyberGiftModalProps> = ({ isOpen, onClose }) => {
  const todayKey = `pulse_fortune_${new Date().toISOString().slice(0, 10)}`;
  const [unwrapped, setUnwrapped] = useState<boolean>(() => !!localStorage.getItem(todayKey));
  const [fortune, setFortune] = useState<string>(() => {
    return localStorage.getItem(todayKey) || CYBER_FORTUNES_2027[Math.floor(Math.random() * CYBER_FORTUNES_2027.length)];
  });

  if (!isOpen) return null;

  const handleUnwrap = () => {
    const picked = CYBER_FORTUNES_2027[Math.floor(Math.random() * CYBER_FORTUNES_2027.length)];
    setFortune(picked);
    setUnwrapped(true);
    localStorage.setItem(todayKey, picked);
    confetti({
      particleCount: 85,
      spread: 80,
      origin: { y: 0.58 },
      zIndex: 10050,
      shapes: ['star', 'circle'],
      colors: ['#FBBF24', '#38BDF8', '#10B981', '#F43F5E', '#FFFFFF']
    });
  };

  const handleAnother = () => {
    const others = CYBER_FORTUNES_2027.filter(f => f !== fortune);
    const picked = others[Math.floor(Math.random() * others.length)] || CYBER_FORTUNES_2027[0];
    setFortune(picked);
    localStorage.setItem(todayKey, picked);
    confetti({
      particleCount: 40,
      spread: 60,
      origin: { y: 0.6 },
      zIndex: 10050,
      colors: ['#FBBF24', '#38BDF8', '#FFFFFF']
    });
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10025,
        background: 'rgba(3, 9, 20, 0.75)',
        backdropFilter: 'blur(7px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '470px',
          width: '100%',
          borderRadius: '22px',
          padding: '32px 26px',
          background: 'linear-gradient(155deg, #09172a, #102a27)',
          border: '1.5px solid rgba(251, 191, 36, 0.5)',
          boxShadow: '0 24px 65px rgba(0,0,0,0.75), 0 0 35px rgba(251, 191, 36, 0.18)',
          textAlign: 'center',
          color: '#f8fafc',
          position: 'relative'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            width: 32,
            height: 32,
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(255,255,255,0.08)',
            color: '#cbd5e1',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X size={16} />
        </button>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: '999px',
            background: 'rgba(251, 191, 36, 0.16)',
            border: '1px solid rgba(251, 191, 36, 0.35)',
            color: '#fde68a',
            fontSize: '0.74rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: '12px'
          }}
        >
          <Sparkles size={13} /> Новогоднее Кибер-Предсказание 2027
        </div>

        {!unwrapped ? (
          <>
            <div
              onClick={handleUnwrap}
              title="Нажмите, чтобы распаковать подарок!"
              style={{
                fontSize: '5rem',
                margin: '12px 0',
                cursor: 'pointer',
                userSelect: 'none',
                filter: 'drop-shadow(0 8px 20px rgba(251, 191, 36, 0.4))',
                transition: 'transform 0.2s ease'
              }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.12) rotate(-5deg)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1) rotate(0deg)')}
            >
              🎁
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fef3c7', marginBottom: '10px' }}>
              Твой персональный подарок от Кибер-Санты
            </h3>
            <p style={{ fontSize: '0.9rem', color: '#94a3b8', marginBottom: '22px', lineHeight: 1.5 }}>
              Нажми на коробку, чтобы распаковать предсказание и заряд удачи для команды ДКБ на 2027 год!
            </p>
            <button
              type="button"
              onClick={handleUnwrap}
              style={{
                padding: '11px 26px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
                color: '#0f172a',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: 'pointer',
                boxShadow: '0 8px 22px rgba(251, 191, 36, 0.32)'
              }}
            >
              ✨ Распаковать подарок
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: '3.2rem', margin: '6px 0 10px' }}>🥠✨</div>
            <h3 style={{ fontSize: '1.18rem', fontWeight: 800, color: '#fef3c7', marginBottom: '14px' }}>
              Послание на 2027 год:
            </h3>
            <div
              style={{
                padding: '18px 20px',
                borderRadius: '16px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                fontSize: '1.02rem',
                lineHeight: 1.6,
                fontWeight: 600,
                color: '#f0f9ff',
                marginBottom: '20px'
              }}
            >
              {fortune}
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleAnother}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  background: 'rgba(56, 189, 248, 0.14)',
                  color: '#7dd3fc',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <RefreshCw size={14} /> Ещё пожелание
              </button>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #38bdf8)',
                  color: '#04131d',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  cursor: 'pointer'
                }}
              >
                🎄 Да будет так!
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
