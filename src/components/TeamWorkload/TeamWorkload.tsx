import React, { useState, useEffect } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { apiService, getSocket } from '../../services/api';
import { Mail, Briefcase, Clock, AlertTriangle, ShieldCheck, Moon, FileText, Gift } from 'lucide-react';
import { SantaHat } from '../Winter/SantaHat';
import { SecretSantaModal } from '../Winter/SecretSantaModal';
import './TeamWorkload.css';

export const TeamWorkload: React.FC = () => {
  const { users, groups, tasks, setFilters, setViewMode, onlineUserIds, globalSettings } = useTaskContext();
  const { currentUser, isManagerOrAdmin } = useAuth();
  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;
  const employees = users.filter(u => u.id !== 'usr-1' && u.login?.toLowerCase() !== 'admin');

  const [winterMoods, setWinterMoods] = useState<Record<string, { emoji: string; text: string }>>({});
  const [myCardsCount, setMyCardsCount] = useState<number>(0);
  const [santaModalState, setSantaModalState] = useState<{ open: boolean; recipientId: string | null; tab: 'send' | 'inbox' }>({
    open: false,
    recipientId: null,
    tab: 'send'
  });

  useEffect(() => {
    apiService
      .get('/api/settings/winter-social')
      .then((res: any) => {
        if (res?.success) {
          if (res.winterMoods) setWinterMoods(res.winterMoods);
          if (Array.isArray(res.myCards)) setMyCardsCount(res.myCards.length);
        }
      })
      .catch(() => {});

    const socket = getSocket();
    const onMoods = (moods: any) => {
      if (moods && typeof moods === 'object') setWinterMoods(moods);
    };
    const onNewCard = () => setMyCardsCount(c => c + 1);

    socket.on('winter_moods_updated', onMoods);
    window.addEventListener('pulse-winter-card-received', onNewCard);
    return () => {
      socket.off('winter_moods_updated', onMoods);
      window.removeEventListener('pulse-winter-card-received', onNewCard);
    };
  }, []);

  const handleSelectUser = (userId: string) => {
    setFilters(prev => ({ ...prev, assigneeId: userId }));
    setViewMode('board');
  };

  return (
    <div className="workload-container animate-fade-in">
      <div className="workload-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h2 className="workload-title">Команда корпорации ({employees.length} сотрудников)</h2>
          <p className="workload-subtitle">
            Отслеживайте распределение задач и загруженность специалистов в реальном времени. Нажмите на карточку, чтобы перейти к задачам сотрудника.
          </p>
        </div>

        {isWinterActive && currentUser && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSantaModalState({ open: true, recipientId: null, tab: 'send' })}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1px solid rgba(251, 191, 36, 0.45)',
                background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.18), rgba(244, 63, 94, 0.16))',
                color: '#fde68a',
                fontWeight: 800,
                fontSize: '0.86rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px'
              }}
            >
              <Gift size={16} />
              <span>🎅 Тайный Санта (отправить открытку)</span>
            </button>
            <button
              type="button"
              onClick={() => setSantaModalState({ open: true, recipientId: null, tab: 'inbox' })}
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#bae6fd',
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: 'pointer'
              }}
            >
              💌 Мои открытки ({myCardsCount})
            </button>
          </div>
        )}
      </div>

      {groups && groups.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'hsl(var(--text-main))', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🏢 Сформированные команды ({groups.length})</span>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
            {groups.map(grp => {
              const members = employees.filter(e => grp.memberIds.includes(e.id));
              return (
                <div key={grp.id} style={{ background: 'hsl(var(--bg-card))', border: '1px solid hsl(var(--border-color))', borderRadius: '12px', padding: '14px', borderLeft: `4px solid ${grp.color || '#3b82f6'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'hsl(var(--text-main))' }}>{grp.name}</span>
                    <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px', background: 'rgba(59,132,246,0.1)', color: grp.color || '#3b82f6', fontWeight: 600 }}>
                      {members.length} чел.
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {members.map(m => (
                      <span key={m.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', background: 'hsl(var(--bg-secondary))', padding: '3px 8px', borderRadius: '6px' }}>
                        {m.name}
                      </span>
                    ))}
                    {members.length === 0 && (
                      <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Участники не добавлены</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="workload-grid">
        {employees.map(user => {
          const isUserOnline = onlineUserIds.includes(user.id);
          const uMood = winterMoods[user.id];
          const userTasks = tasks.filter(t => t.assigneeId === user.id || (t.assigneeGroupId && groups?.some(g => g.id === t.assigneeGroupId && g.memberIds?.includes(user.id))));
          const inProgressTasks = userTasks.filter(t => t.status === 'in-progress');
          const reviewTasks = userTasks.filter(t => t.status === 'review');
          const doneTasks = userTasks.filter(t => t.status === 'done');
          
          const totalSP = userTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          const activeSP = inProgressTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          const loggedHours = Number(userTasks.reduce((sum, t) => sum + (t.loggedHours || 0), 0).toFixed(1));
          const estHours = Number(userTasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0).toFixed(1));

          let statusBadge = { label: 'Оптимально', class: 'status-optimal', icon: <ShieldCheck size={14} /> };
          if (activeSP > 8 || inProgressTasks.length >= 3) {
            statusBadge = { label: '🔥 Перегружен', class: 'status-overload', icon: <AlertTriangle size={14} /> };
          } else if (userTasks.length === 0 || (inProgressTasks.length === 0 && reviewTasks.length === 0)) {
            statusBadge = { label: '💤 Свободен', class: 'status-idle', icon: <Moon size={14} /> };
          }

          return (
            <div 
              key={user.id} 
              className="employee-card glass-panel"
              onClick={() => handleSelectUser(user.id)}
            >
              {/* Card top */}
              <div className="emp-top" style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <div
                  className={`emp-avatar-wrap ${isWinterActive && isUserOnline ? 'winter-avatar-online' : ''}`}
                  title={isUserOnline ? 'Сейчас в сети (Online ❄️)' : undefined}
                  style={{ position: 'relative', width: '48px', height: '48px', borderRadius: '50%', flexShrink: 0 }}
                >
                  {isWinterActive && isUserOnline && <SantaHat size={24} style={{ top: -11, right: -6 }} />}
                  {user.avatar ? (
                    <img src={user.avatar} alt="" className="emp-avatar" style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '50%' }} />
                  ) : (
                    <div className="emp-avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#e2e8f0', color: '#64748b', borderRadius: '50%', width: '48px', height: '48px', fontSize: '1.2rem', fontWeight: 600 }}>
                      {((user.name || user.login || '?')[0]).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="emp-info" style={{ flexGrow: 1 }}>
                  <h3 className="emp-name">{user.name}</h3>
                  <span className="emp-role">
                    <Briefcase size={13} /> {user.role}
                  </span>
                  <span className="emp-dept">{user.department}</span>
                  {isWinterActive && uMood && (
                    <div
                      style={{
                        marginTop: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '2px 9px',
                        borderRadius: '999px',
                        background: 'rgba(251, 191, 36, 0.14)',
                        border: '1px solid rgba(251, 191, 36, 0.35)',
                        color: '#fde68a',
                        fontSize: '0.73rem',
                        fontWeight: 700
                      }}
                    >
                      <span>{uMood.emoji}</span>
                      <span>{uMood.text}</span>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {isWinterActive && currentUser && currentUser.id !== user.id && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSantaModalState({ open: true, recipientId: user.id, tab: 'send' });
                      }}
                      title="Отправить новогоднюю открытку коллеге (можно анонимно)"
                      style={{
                        background: 'rgba(251, 191, 36, 0.14)',
                        border: '1px solid rgba(251, 191, 36, 0.35)',
                        cursor: 'pointer',
                        padding: '7px 9px',
                        borderRadius: '8px',
                        color: '#fbbf24',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        gap: '4px'
                      }}
                    >
                      <Gift size={14} />
                    </button>
                  )}
                  {(isManagerOrAdmin || currentUser?.id === user.id) && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        apiService.downloadPdf(`/api/reports/pdf?sprintId=all&userId=${user.id}`, `report-${user.login || user.id}.pdf`);
                      }}
                      title="Скачать отчет"
                      style={{ background: 'rgba(59,132,246,0.1)', border: 'none', cursor: 'pointer', padding: '8px', borderRadius: '8px', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: '0.2s' }}
                      onMouseOver={(e) => e.currentTarget.style.background = 'rgba(59,132,246,0.2)'}
                      onMouseOut={(e) => e.currentTarget.style.background = 'rgba(59,132,246,0.1)'}
                    >
                      <FileText size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Status Badge */}
              <div className={`emp-workload-badge ${statusBadge.class}`}>
                {statusBadge.icon}
                <span>{statusBadge.label}</span>
              </div>

              {/* Stats Grid */}
              <div className="emp-stats-grid">
                <div className="emp-stat">
                  <span className="stat-value">{userTasks.length}</span>
                  <span className="stat-name">Всего задач</span>
                </div>
                <div className="emp-stat">
                  <span className="stat-value text-blue">{inProgressTasks.length}</span>
                  <span className="stat-name">В работе</span>
                </div>
                <div className="emp-stat">
                  <span className="stat-value text-purple">{reviewTasks.length}</span>
                  <span className="stat-name">На проверке</span>
                </div>
                <div className="emp-stat">
                  <span className="stat-value text-green">{doneTasks.length}</span>
                  <span className="stat-name">Готово</span>
                </div>
              </div>

              {/* SP and Hours */}
              <div className="emp-footer">
                <div className="sp-info">
                  <span className="sp-val">{totalSP} SP</span>
                  <span className="sp-desc">Сложность</span>
                </div>
                <div className="hours-info">
                  <Clock size={13} />
                  <span>{loggedHours}ч / {estHours}ч</span>
                </div>
              </div>

              {/* Email link */}
              <div className="emp-email">
                <Mail size={12} />
                <span>{user.email}</span>
              </div>
            </div>
          );
        })}
      </div>

      <SecretSantaModal
        isOpen={santaModalState.open}
        initialRecipientId={santaModalState.recipientId}
        initialTab={santaModalState.tab}
        onClose={() => setSantaModalState(prev => ({ ...prev, open: false }))}
      />
    </div>
  );
};
