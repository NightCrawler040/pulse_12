import React, { useState, useEffect } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { apiService } from '../../services/api';
import confetti from 'canvas-confetti';
import { X, Send, MailOpen, Sparkles } from 'lucide-react';

interface WinterCardItem {
  id: string;
  toUserId: string;
  fromName: string;
  isSecretSanta: boolean;
  sticker: string;
  message: string;
  createdAt: string;
}

interface SecretSantaModalProps {
  isOpen: boolean;
  initialRecipientId?: string | null;
  initialTab?: 'send' | 'inbox';
  onClose: () => void;
}

const STICKERS = [
  { icon: '🍊', label: 'Мандарины' },
  { icon: '🛡️', label: 'Киберщит' },
  { icon: '🏆', label: 'Герой года' },
  { icon: '🎄', label: 'Ёлочка' },
  { icon: '🥂', label: 'За 2027!' },
  { icon: '🚀', label: 'Ракета' },
  { icon: '❄️', label: 'Хладнокровие' },
  { icon: '🎁', label: 'Подарок' }
];

const QUICK_WISHES = [
  'Спасибо за надёжное плечо и крутую командную работу в этом году! С наступающим 2027! 🎄',
  'Пусть в 2027 году все инциденты обходят стороной, а проекты взлетают с первого раза! 🚀',
  'Желаю крепкого здоровья, спокойных смен, ярких побед и новогоднего настроения! 🍊🥂',
  'Спасибо за помощь с задачами и высокий профессионализм! Крутого Нового года! 🏆'
];

export const SecretSantaModal: React.FC<SecretSantaModalProps> = ({
  isOpen,
  initialRecipientId = null,
  initialTab = 'send',
  onClose
}) => {
  const { users } = useTaskContext();
  const { currentUser } = useAuth();

  const colleagues = users.filter(
    u => u.id !== 'usr-1' && u.login?.toLowerCase() !== 'admin' && u.id !== currentUser?.id
  );

  const [tab, setTab] = useState<'send' | 'inbox'>(initialTab);
  const [recipientId, setRecipientId] = useState<string>('');
  const [sticker, setSticker] = useState<string>('🍊');
  const [message, setMessage] = useState<string>('');
  const [isSecretSanta, setIsSecretSanta] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [myCards, setMyCards] = useState<WinterCardItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    if (initialRecipientId) {
      setRecipientId(initialRecipientId);
    } else if (!recipientId && colleagues.length > 0) {
      setRecipientId(colleagues[0].id);
    }
    setSentNotice(null);

    apiService
      .get('/api/settings/winter-social')
      .then((res: any) => {
        if (res?.success && Array.isArray(res.myCards)) {
          setMyCards(res.myCards);
        }
      })
      .catch(() => {});
  }, [isOpen, initialRecipientId, initialTab]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !message.trim()) return;
    setSending(true);
    try {
      const res: any = await apiService.post('/api/settings/winter-card', {
        toUserId: recipientId,
        sticker,
        message: message.trim(),
        isSecretSanta
      });
      if (res?.success) {
        confetti({
          particleCount: 65,
          spread: 75,
          origin: { y: 0.6 },
          zIndex: 10050,
          colors: ['#FBBF24', '#38BDF8', '#10B981', '#F43F5E']
        });
        const targetName = users.find(u => u.id === recipientId)?.name || 'коллеге';
        setSentNotice(`🎁 Открытка мгновенно доставлена для ${targetName}!`);
        setMessage('');
      }
    } catch (err: any) {
      alert(err?.message || 'Не удалось отправить открытку');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10030,
        background: 'rgba(3, 9, 20, 0.76)',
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
          maxWidth: '540px',
          width: '100%',
          borderRadius: '22px',
          padding: '26px 26px',
          background: 'linear-gradient(155deg, #09172a, #0e2729)',
          border: '1.5px solid rgba(56, 189, 248, 0.45)',
          boxShadow: '0 26px 70px rgba(0,0,0,0.8)',
          color: '#f8fafc',
          position: 'relative'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
          <Sparkles size={19} style={{ color: '#fbbf24' }} />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fef3c7', margin: 0 }}>
            🎅 Тайный Санта и Новогодние Открытки
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
          <button
            type="button"
            onClick={() => setTab('send')}
            style={{
              flex: 1,
              padding: '9px 12px',
              borderRadius: '10px',
              border: tab === 'send' ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
              background: tab === 'send' ? 'rgba(251, 191, 36, 0.18)' : 'rgba(255,255,255,0.04)',
              color: tab === 'send' ? '#fde68a' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Send size={14} /> Отправить открытку
          </button>
          <button
            type="button"
            onClick={() => setTab('inbox')}
            style={{
              flex: 1,
              padding: '9px 12px',
              borderRadius: '10px',
              border: tab === 'inbox' ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
              background: tab === 'inbox' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.04)',
              color: tab === 'inbox' ? '#bae6fd' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <MailOpen size={14} /> Мои открытки ({myCards.length})
          </button>
        </div>

        {tab === 'send' ? (
          <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {sentNotice && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.18)',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  color: '#6ee7b7',
                  fontSize: '0.86rem',
                  fontWeight: 700
                }}
              >
                {sentNotice}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94a3b8', marginBottom: '5px', fontWeight: 700 }}>
                Кому отправить поздравление:
              </label>
              <select
                value={recipientId}
                onChange={e => setRecipientId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  color: '#f8fafc',
                  fontSize: '0.9rem',
                  outline: 'none'
                }}
              >
                {colleagues.map(c => (
                  <option key={c.id} value={c.id} style={{ background: '#0f172a', color: '#f8fafc' }}>
                    {c.name} ({c.role || c.department || 'Сотрудник'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 700 }}>
                Выберите праздничный стикер:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {STICKERS.map(s => (
                  <button
                    key={s.icon}
                    type="button"
                    onClick={() => setSticker(s.icon)}
                    style={{
                      padding: '8px 6px',
                      borderRadius: '10px',
                      border: sticker === s.icon ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.08)',
                      background: sticker === s.icon ? 'rgba(251, 191, 36, 0.18)' : 'rgba(255,255,255,0.04)',
                      color: '#f8fafc',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px'
                    }}
                  >
                    <span style={{ fontSize: '1.35rem' }}>{s.icon}</span>
                    <span style={{ fontSize: '0.68rem', color: '#cbd5e1' }}>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94a3b8', marginBottom: '5px', fontWeight: 700 }}>
                Пожелание (или выберите готовый шаблон ниже):
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Напишите пару тёплых новогодних слов коллеге..."
                required
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  color: '#f8fafc',
                  fontSize: '0.88rem',
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                {QUICK_WISHES.map((w, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setMessage(w)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      border: '1px solid rgba(56, 189, 248, 0.28)',
                      background: 'rgba(56, 189, 248, 0.1)',
                      color: '#bae6fd',
                      fontSize: '0.71rem',
                      cursor: 'pointer'
                    }}
                  >
                    ✨ Шаблон #{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                cursor: 'pointer',
                fontSize: '0.85rem'
              }}
            >
              <input
                type="checkbox"
                checked={isSecretSanta}
                onChange={e => setIsSecretSanta(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              <span>
                <strong>🎅 Режим «Тайный Санта»</strong> — отправить анонимно (без указания вашего имени)
              </span>
            </label>

            <button
              type="submit"
              disabled={sending || !message.trim() || !recipientId}
              style={{
                padding: '11px 20px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
                color: '#0f172a',
                fontWeight: 800,
                fontSize: '0.94rem',
                cursor: sending ? 'wait' : 'pointer',
                opacity: sending || !message.trim() ? 0.65 : 1
              }}
            >
              {sending ? 'Отправка открытки...' : '🎁 Отправить новогоднюю открытку с салютом'}
            </button>
          </form>
        ) : (
          <div style={{ maxHeight: '360px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {myCards.length === 0 ? (
              <div style={{ padding: '34px 16px', textAlign: 'center', color: '#94a3b8' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>💌</div>
                <div>Пока у вас нет полученных открыток. Отправьте первую коллеге и запустите волну поздравлений!</div>
              </div>
            ) : (
              myCards.map(c => (
                <div
                  key={c.id}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '14px',
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start'
                  }}
                >
                  <div style={{ fontSize: '2rem', lineHeight: 1 }}>{c.sticker}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '0.88rem', color: '#fde68a' }}>{c.fromName}</strong>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {new Date(c.createdAt).toLocaleString('ru-RU')}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.88rem', color: '#e2e8f0', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                      {c.message}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
