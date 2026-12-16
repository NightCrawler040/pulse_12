import React, { useMemo, useState } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import type { ViewMode } from '../../types';
import { 
  LayoutDashboard, 
  ListTodo, 
  Users, 
  BarChart3, 
  Settings,
  User as UserIcon,
  HelpCircle,
  ShieldAlert,
  Activity,
  ChevronLeft,
  Network,
  Sparkles
} from 'lucide-react';
import { TeamChristmasTreeModal } from '../Winter/TeamChristmasTreeModal';
import './Sidebar.css';

export const Sidebar: React.FC = () => {
  const { viewMode, setViewMode, users, findings, tasks, workspaces, activeWorkspaceId, setActiveWorkspaceId, globalSettings } = useTaskContext();
  const { currentUser, isAdmin } = useAuth();
  const [isCollapsed, setIsCollapsed] = React.useState(() => {
    const saved = localStorage.getItem('pulse_sidebar_collapsed');
    return saved === 'true';
  });
  const [isTreeModalOpen, setIsTreeModalOpen] = useState(false);

  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;
  const doneOrnamentsCount = useMemo(() => (tasks || []).filter(t => t.status === 'done').length, [tasks]);

  const winterCountdownText = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const month = now.getMonth();
    if (month === 0 && now.getDate() <= 15) {
      return `❄️ С Новым ${currentYear} годом!`;
    }
    const nextYear = currentYear + 1;
    const nyDate = new Date(nextYear, 0, 1, 0, 0, 0);
    const diffDays = Math.max(0, Math.ceil((nyDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    if (diffDays === 0) return `🥂 С Новым ${nextYear} годом!`;
    if (diffDays <= 45) return `⏳ До ${nextYear} года: ${diffDays} дн.`;
    return `❄️ Winter Edition ${nextYear}`;
  }, []);

  const handleToggleCollapse = () => {
    const newValue = !isCollapsed;
    setIsCollapsed(newValue);
    localStorage.setItem('pulse_sidebar_collapsed', String(newValue));
  };
  
  const employeeUsersCount = users.filter(u => {
    if (u.id === 'usr-1' || u.login?.toLowerCase() === 'admin') return false;
    if (activeWorkspaceId && activeWorkspaceId !== 'WS-1') {
      return (u.workspaceIds || []).includes(activeWorkspaceId);
    }
    return true;
  }).length;

  const canAccessSystem = (source: string) => {
    if (isAdmin || !currentUser) return true;
    const userDept = currentUser.department || '';
    if (source === 'derscanner') {
      return ['Engineering', 'Security', 'QA Engineering', 'Product & Agile', 'Инженерный', 'Разработка', 'Кибербезопасность'].some(d => userDept.includes(d) || d.includes(userDept));
    }
    return true;
  };
  
  const activeFindingsCount = findings.filter(f => 
    (f.status === 'new' || f.status === 'analyzing') && canAccessSystem(f.source || '')
  ).length;

  const navItems: { mode: ViewMode; label: string; icon: React.ReactNode; badge?: string }[] = [
    { mode: 'board', label: 'Доска', icon: <LayoutDashboard size={18} /> },
    { mode: 'backlog', label: 'Бэклог и Архив', icon: <ListTodo size={18} /> },
    { mode: 'workload', label: 'Команда', icon: <Users size={18} />, badge: String(employeeUsersCount) },
    { mode: 'analytics', label: 'Аналитика', icon: <BarChart3 size={18} /> },
    { mode: 'wrapped', label: 'Итоги периода', icon: <Sparkles size={18} style={{ color: '#fbbf24' }} />, badge: isWinterActive ? '🎄' : 'NEW' },
    { 
      mode: 'security', 
      label: 'Безопасность', 
      icon: <ShieldAlert size={18} style={{ color: activeFindingsCount > 0 ? '#ef4444' : 'inherit' }} />, 
      badge: activeFindingsCount > 0 ? String(activeFindingsCount) : undefined 
    },
    { mode: 'architecture', label: 'Схема ДКБ', icon: <Network size={18} style={{ color: '#38bdf8' }} /> },
    { mode: 'profile', label: 'Профиль', icon: <UserIcon size={18} /> },
    { mode: 'help', label: 'Помощь', icon: <HelpCircle size={18} /> },
  ];

  const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId);
  const enabledModules = activeWorkspace?.enabledModules || ['kanban', 'security_center', 'integrations'];

  const filteredNavItems = navItems.filter(item => {
    if (['board', 'backlog', 'workload', 'analytics', 'wrapped'].includes(item.mode)) return enabledModules.includes('kanban');
    if (item.mode === 'security') return enabledModules.includes('security_center');
    return true;
  });

  if (isAdmin) {
    filteredNavItems.push({ mode: 'admin', label: 'Админ', icon: <Settings size={18} /> });
  }

  return (
    <>
      <aside className={`sidebar-container ${isCollapsed ? 'collapsed' : ''}`}>
        <button className="collapse-btn" onClick={handleToggleCollapse} title={isCollapsed ? "Развернуть меню" : "Свернуть меню"}>
          <ChevronLeft size={14} />
        </button>

        <div className="sidebar-brand">
          <Activity size={24} className="logo-icon" />
          <span>Pulse{isWinterActive && !isCollapsed ? ' 🎄' : ''}</span>
        </div>

        {isWinterActive && !isCollapsed && currentUser && (
          <div style={{ margin: '0 12px 12px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div
              onClick={() => setViewMode('wrapped')}
              title="Открыть Итоги Года и Месяца (Pulse Wrapped)"
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.14), rgba(251, 191, 36, 0.14))',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                color: '#fde68a',
                fontSize: '0.76rem',
                fontWeight: 700,
                textAlign: 'center',
                cursor: 'pointer'
              }}
            >
              {winterCountdownText}
            </div>
            <button
              type="button"
              onClick={() => setIsTreeModalOpen(true)}
              title="Открыть интерактивную Командную Ёлку ДКБ с шарами за закрытые задачи"
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.18), rgba(56, 189, 248, 0.14))',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                color: '#a7f3d0',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span>🎄 Ёлка ДКБ</span>
              <span style={{ background: 'rgba(251,191,36,0.22)', color: '#fde68a', padding: '1px 6px', borderRadius: '999px', fontSize: '0.7rem' }}>
                🔮 {doneOrnamentsCount}
              </span>
            </button>
          </div>
        )}

        {isWinterActive && isCollapsed && currentUser && (
          <button
            type="button"
            onClick={() => setIsTreeModalOpen(true)}
            title={`Интерактивная Ёлка ДКБ (${doneOrnamentsCount} игрушек)`}
            style={{
              margin: '0 auto 10px auto',
              width: 36,
              height: 36,
              borderRadius: '10px',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              background: 'rgba(16, 185, 129, 0.15)',
              cursor: 'pointer',
              fontSize: '1.1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            🎄
          </button>
        )}

        {currentUser && workspaces.length > 0 && activeWorkspaceId && (
          <div style={{ padding: '0 12px 16px 12px', display: isCollapsed ? 'none' : 'block' }}>
            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'hsl(var(--text-secondary))', marginBottom: '4px', paddingLeft: '4px', fontWeight: 600 }}>Пространство</div>
            <select 
              value={activeWorkspaceId}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              style={{ 
                width: '100%', 
                background: 'rgba(255,255,255,0.05)', 
                border: '1px solid rgba(255,255,255,0.1)', 
                color: 'hsl(var(--text-primary))', 
                padding: '6px 8px', 
                borderRadius: '4px',
                fontSize: '0.85rem',
                outline: 'none'
              }}
            >
              {workspaces
                .filter(ws => isAdmin || ws.ownerId === currentUser.id || (currentUser.workspaceIds && currentUser.workspaceIds.includes(ws.id)))
                .map(ws => (
                <option key={ws.id} value={ws.id} style={{ background: '#0f172a', color: '#f8fafc' }}>{ws.name}</option>
              ))}
            </select>
          </div>
        )}

        {currentUser && (
          <nav className="sidebar-nav">
            {filteredNavItems.map((item) => (
              <button
                key={item.mode}
                className={`sidebar-nav-item ${viewMode === item.mode ? 'active' : ''}`}
                onClick={() => setViewMode(item.mode)}
              >
                {item.icon}
                <span className="nav-label">{item.label}</span>
                {item.badge && <span className="nav-badge">{item.badge}</span>}
              </button>
            ))}
          </nav>
        )}
      </aside>

      <TeamChristmasTreeModal isOpen={isTreeModalOpen} onClose={() => setIsTreeModalOpen(false)} />
    </>
  );
};
