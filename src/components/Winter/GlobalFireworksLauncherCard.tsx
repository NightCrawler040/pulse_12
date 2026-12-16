import React, { useState } from 'react';
import { apiService } from '../../services/api';
import { Sparkles, Send } from 'lucide-react';

export const GlobalFireworksLauncherCard: React.FC = () => {
  const [message, setMessage] = useState(
    'Коллеги ДКБ, спасибо за мощный год, высокий профессионализм и надёжную защиту периметра! С наступающим Новым 2027 годом! 🎄🥂'
  );
  const [launching, setLaunching] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleLaunch = async () => {
    if (!message.trim()) return;
    setLaunching(true);
    setFeedback(null);
    try {
      const res: any = await apiService.post('/api/settings/winter-fireworks', {
        message: message.trim()
      });
      if (res?.success) {
        setFeedback('🎆 Салют и праздничное поздравление запущены одновременно на экранах всех онлайн-сотрудников!');
        setTimeout(() => setFeedback(null), 6000);
      }
    } catch (err: any) {
      setFeedback(`Ошибка запуска: ${err?.message || 'Проверьте соединение'}`);
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div
      style={{
        marginBottom: '24px',
        padding: '18px 22px',
        borderRadius: '14px',
        background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.14), rgba(244, 63, 94, 0.12), rgba(56, 189, 248, 0.12))',
        border: '1px solid rgba(251, 191, 36, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '1.04rem', fontWeight: 800, color: 'hsl(var(--text-primary))', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} style={{ color: '#fbbf24' }} />
            <span>🎆 Общий новогодний салют на все экраны (Live Broadcast Socket.io)</span>
          </div>
          <div style={{ fontSize: '0.83rem', color: 'hsl(var(--text-secondary))', marginTop: '3px' }}>
            Мгновенно запускает праздничный фейерверк, перезвон колокольчиков и баннер с вашим поздравлением у всех сотрудников, у кого сейчас открыт Pulse.
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'stretch' }}>
        <input
          type="text"
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Текст новогоднего поздравления для команды..."
          style={{
            flex: '1 1 320px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(0,0,0,0.22)',
            border: '1px solid rgba(255,255,255,0.16)',
            color: 'hsl(var(--text-primary))',
            fontSize: '0.88rem',
            outline: 'none'
          }}
        />
        <button
          type="button"
          onClick={handleLaunch}
          disabled={launching || !message.trim()}
          style={{
            padding: '10px 20px',
            borderRadius: '10px',
            border: 'none',
            background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
            color: '#0f172a',
            fontWeight: 800,
            fontSize: '0.88rem',
            cursor: launching ? 'wait' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 6px 18px rgba(251, 191, 36, 0.28)'
          }}
        >
          <Send size={15} />
          <span>{launching ? 'Запуск...' : '🎆 Запустить салют на все экраны!'}</span>
        </button>
      </div>

      {feedback && (
        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fbbf24' }}>
          {feedback}
        </div>
      )}
    </div>
  );
};
