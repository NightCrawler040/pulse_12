import React, { useMemo, useState } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { X, Sparkles, Trophy, ExternalLink } from 'lucide-react';

interface TeamChristmasTreeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Pre-positioned coordinates on the 360x410 pine tree branches so ornaments look hand-decorated
const ORNAMENT_SLOTS = [
  { x: 180, y: 108 },
  { x: 154, y: 138 }, { x: 206, y: 140 },
  { x: 134, y: 172 }, { x: 180, y: 168 }, { x: 226, y: 174 },
  { x: 118, y: 208 }, { x: 158, y: 204 }, { x: 202, y: 206 }, { x: 242, y: 210 },
  { x: 102, y: 246 }, { x: 142, y: 242 }, { x: 182, y: 244 }, { x: 220, y: 242 }, { x: 258, y: 248 },
  { x: 88,  y: 286 }, { x: 128, y: 284 }, { x: 166, y: 282 }, { x: 204, y: 285 }, { x: 242, y: 283 }, { x: 274, y: 288 },
  { x: 76,  y: 326 }, { x: 114, y: 325 }, { x: 152, y: 324 }, { x: 190, y: 326 }, { x: 228, y: 324 }, { x: 262, y: 326 }, { x: 290, y: 328 }
];

const ORNAMENT_PALETTE = [
  '#fbbf24', // Gold
  '#38bdf8', // Ice Cyan
  '#f43f5e', // Ruby Red
  '#10b981', // Emerald
  '#a855f7', // Aurora Violet
  '#fb923c'  // Mandarin Orange
];

export const TeamChristmasTreeModal: React.FC<TeamChristmasTreeModalProps> = ({ isOpen, onClose }) => {
  const { tasks, users, findings, setActiveTaskModalId } = useTaskContext();
  const [selectedOrnamentIdx, setSelectedOrnamentIdx] = useState<number>(0);

  const doneTasks = useMemo(() => {
    return (tasks || [])
      .filter(t => t.status === 'done')
      .slice()
      .reverse();
  }, [tasks]);

  const totalTasksCount = Math.max(1, (tasks || []).length);
  const completionPct = Math.round((doneTasks.length / totalTasksCount) * 100);
  const totalDoneSP = useMemo(() => doneTasks.reduce((s, t) => s + (t.storyPoints || 0), 0), [doneTasks]);
  const resolvedFindingsCount = useMemo(
    () => (findings || []).filter(f => f.status === 'promoted' || f.status === 'resolved').length,
    [findings]
  );

  const decoratedOrnaments = useMemo(() => {
    return doneTasks.slice(0, ORNAMENT_SLOTS.length).map((task, idx) => {
      const slot = ORNAMENT_SLOTS[idx];
      const user = users.find(u => u.id === task.assigneeId);
      const initial = ((user?.name || task.creatorName || 'P')[0] || 'P').toUpperCase();
      const color = ORNAMENT_PALETTE[idx % ORNAMENT_PALETTE.length];
      return {
        idx,
        task,
        user,
        initial,
        color,
        x: slot.x,
        y: slot.y
      };
    });
  }, [doneTasks, users]);

  if (!isOpen) return null;

  const activeOrnament = decoratedOrnaments[selectedOrnamentIdx] || decoratedOrnaments[0] || null;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10020,
        background: 'rgba(3, 9, 20, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '780px',
          width: '100%',
          borderRadius: '22px',
          background: 'linear-gradient(155deg, #071324 0%, #0b2421 60%, #09172a 100%)',
          border: '1px solid rgba(56, 189, 248, 0.38)',
          boxShadow: '0 28px 80px rgba(0,0,0,0.8), 0 0 40px rgba(16, 185, 129, 0.18)',
          padding: '24px 28px',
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
            width: 34,
            height: 34,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: '#e2e8f0',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X size={17} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <Sparkles size={20} style={{ color: '#fbbf24' }} />
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#fef3c7', margin: 0 }}>
            🎄 Интерактивная Командная Ёлка ДКБ
          </h2>
        </div>
        <p style={{ fontSize: '0.86rem', color: '#94a3b8', margin: '0 0 18px 0' }}>
          Каждая закрытая задача зажигает на ёлке именной новогодний шар сотрудника. Нажмите на любой шар, чтобы посмотреть достижение!
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '20px', alignItems: 'center' }}>
          {/* SVG Interactive Pine Tree */}
          <div
            style={{
              background: 'radial-gradient(circle at 50% 45%, rgba(16, 185, 129, 0.16), rgba(7, 19, 36, 0.6) 72%)',
              borderRadius: '18px',
              border: '1px solid rgba(255,255,255,0.08)',
              padding: '10px',
              display: 'flex',
              justifyContent: 'center'
            }}
          >
            <svg viewBox="0 0 360 400" style={{ width: '100%', maxWidth: '340px', height: 'auto' }}>
              <defs>
                <linearGradient id="pineTier1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#065f46" />
                </linearGradient>
                <linearGradient id="pineTier2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="100%" stopColor="#064e3b" />
                </linearGradient>
                <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Snowy Ground */}
              <ellipse cx="180" cy="378" rx="135" ry="14" fill="rgba(224, 242, 254, 0.22)" />

              {/* Tree Trunk */}
              <rect x="162" y="340" width="36" height="36" rx="5" fill="#78350f" />

              {/* Pine Tiers (bottom to top) */}
              <polygon points="180,210 48,348 312,348" fill="url(#pineTier2)" stroke="rgba(167,243,208,0.22)" strokeWidth="1.5" />
              <polygon points="180,150 72,288 288,288" fill="url(#pineTier1)" stroke="rgba(167,243,208,0.25)" strokeWidth="1.5" />
              <polygon points="180,98 98,222 262,222" fill="url(#pineTier2)" stroke="rgba(167,243,208,0.28)" strokeWidth="1.5" />
              <polygon points="180,58 124,158 236,158" fill="url(#pineTier1)" stroke="rgba(224,242,254,0.35)" strokeWidth="1.5" />

              {/* Golden Tinsel Garland Curves */}
              <path d="M132,145 Q180,168 228,145" stroke="rgba(251,191,36,0.45)" strokeWidth="2" strokeDasharray="4 4" fill="none" />
              <path d="M106,208 Q180,236 254,208" stroke="rgba(56,189,248,0.45)" strokeWidth="2" strokeDasharray="4 4" fill="none" />
              <path d="M82,274 Q180,306 278,274" stroke="rgba(251,191,36,0.45)" strokeWidth="2" strokeDasharray="4 4" fill="none" />
              <path d="M60,334 Q180,362 300,334" stroke="rgba(56,189,248,0.45)" strokeWidth="2" strokeDasharray="4 4" fill="none" />

              {/* Gifts under the tree */}
              <g transform="translate(88, 348)">
                <rect width="30" height="24" rx="4" fill="#e11d48" />
                <rect x="13" width="4" height="24" fill="#fbbf24" />
                <rect y="10" width="30" height="4" fill="#fbbf24" />
              </g>
              <g transform="translate(238, 350)">
                <rect width="34" height="22" rx="4" fill="#0284c7" />
                <rect x="15" width="4" height="22" fill="#fde047" />
                <rect y="9" width="34" height="4" fill="#fde047" />
              </g>

              {/* Top Star Halo & Star */}
              <circle cx="180" cy="48" r="34" fill="url(#starGlow)" />
              <polygon
                points="180,20 187,39 207,39 191,51 197,70 180,58 163,70 169,51 153,39 173,39"
                fill="#fbbf24"
                stroke="#fef08a"
                strokeWidth="1.5"
              />

              {/* Task Ornaments */}
              {decoratedOrnaments.map(orn => {
                const isSelected = activeOrnament?.idx === orn.idx;
                return (
                  <g
                    key={orn.task.id}
                    onClick={() => setSelectedOrnamentIdx(orn.idx)}
                    onMouseEnter={() => setSelectedOrnamentIdx(orn.idx)}
                    style={{ cursor: 'pointer' }}
                  >
                    {isSelected && (
                      <circle
                        cx={orn.x}
                        cy={orn.y}
                        r={16}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2"
                        opacity="0.85"
                      />
                    )}
                    <circle
                      cx={orn.x}
                      cy={orn.y}
                      r={isSelected ? 12.5 : 10.5}
                      fill={orn.color}
                      stroke="rgba(255,255,255,0.75)"
                      strokeWidth="1.3"
                    />
                    <circle cx={orn.x - 3} cy={orn.y - 3} r={2.5} fill="rgba(255,255,255,0.55)" />
                    <text
                      x={orn.x}
                      y={orn.y + 3.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="800"
                      fill="#0f172a"
                    >
                      {orn.initial}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right Panel: Stats & Selected Ornament Inspector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(251, 191, 36, 0.12)', border: '1px solid rgba(251, 191, 36, 0.3)' }}>
                <div style={{ fontSize: '0.74rem', color: '#fde68a', fontWeight: 700 }}>⭐ Звезда прогресса</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#fbbf24' }}>{completionPct}%</div>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>Завершено задач: {doneTasks.length}</div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                <div style={{ fontSize: '0.74rem', color: '#bae6fd', fontWeight: 700 }}>🎁 Вклад команды</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#38bdf8' }}>{totalDoneSP} SP</div>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>Устранено ИБ-находок: {resolvedFindingsCount}</div>
              </div>
            </div>

            {activeOrnament ? (
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: '14px',
                  background: 'rgba(255,255,255,0.05)',
                  border: `1px solid ${activeOrnament.color}`
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span
                    style={{
                      fontFamily: 'monospace',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      background: 'rgba(255,255,255,0.1)',
                      color: activeOrnament.color
                    }}
                  >
                    🔮 Шар #{activeOrnament.idx + 1} • {activeOrnament.task.id}
                  </span>
                  {activeOrnament.task.storyPoints > 0 && (
                    <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#fbbf24' }}>
                      +{activeOrnament.task.storyPoints} SP
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#f8fafc', marginBottom: '8px', lineHeight: 1.4 }}>
                  {activeOrnament.task.title}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginBottom: '12px' }}>
                  Герой задачи:{' '}
                  <strong style={{ color: '#e2e8f0' }}>
                    {activeOrnament.user?.name || activeOrnament.task.creatorName || 'Команда ДКБ'}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTaskModalId(activeOrnament.task.id);
                    onClose();
                  }}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    background: 'rgba(56, 189, 248, 0.15)',
                    color: '#7dd3fc',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <ExternalLink size={13} /> Открыть карточку задачи
                </button>
              </div>
            ) : (
              <div style={{ padding: '20px', borderRadius: '14px', background: 'rgba(255,255,255,0.04)', textAlign: 'center', color: '#94a3b8' }}>
                <Trophy size={26} style={{ color: '#fbbf24', marginBottom: '8px' }} />
                <div>Перетащите первую задачу в «Готово», чтобы повесить первый именной шар на ёлку ДКБ!</div>
              </div>
            )}

            <div style={{ fontSize: '0.77rem', color: '#64748b', lineHeight: 1.45 }}>
              💡 На ёлке отображаются последние {ORNAMENT_SLOTS.length} закрытых задач пространства (всего игрушек в коллекции: {doneTasks.length}).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
