import React, { useState, useEffect, useMemo } from 'react';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { apiService } from '../../services/api';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  Trophy,
  ShieldCheck,
  Flame,
  Cpu,
  Bug,
  FileText,
  Rocket,
  Calendar,
  Play,
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Printer,
  User as UserIcon,
  Building2,
  Award,
  CheckCircle2
} from 'lucide-react';

const MONTH_NAMES = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
];

const SHORT_MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

interface HighlightItem {
  id: string;
  periodKey: string;
  badge: string;
  title: string;
  description: string;
  authorName?: string;
  createdAt?: string;
}

export const PulseWrapped: React.FC = () => {
  const { tasks, sprints, users, findings, hrOrders, workspaces, activeWorkspaceId } = useTaskContext();
  const { currentUser, isAdmin, isManagerOrAdmin } = useAuth();

  const now = new Date();
  const [periodType, setPeriodType] = useState<'year' | 'quarter' | 'month'>('year');
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedQuarter, setSelectedQuarter] = useState<number>(Math.floor(now.getMonth() / 3) + 1);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth()); // 0..11
  const [scopeMode, setScopeMode] = useState<'team' | 'all_org' | 'personal'>('team');

  // Server SOAR & Highlights meta
  const [bannedIpsMeta, setBannedIpsMeta] = useState<Array<{ bannedAt: number; isPermanent: boolean; fortigateGroup: string }>>([]);
  const [kataHashesMeta, setKataHashesMeta] = useState<Array<{ addedAt: number; type: string }>>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);

  // Add Highlight Modal
  const [isAddHighlightOpen, setIsAddHighlightOpen] = useState(false);
  const [hlBadge, setHlBadge] = useState('🏆 Ключевая победа');
  const [hlTitle, setHlTitle] = useState('');
  const [hlDesc, setHlDesc] = useState('');
  const [savingHl, setSavingHl] = useState(false);

  // Fullscreen Story Presentation Mode
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [storySlide, setStorySlide] = useState(0);

  useEffect(() => {
    apiService
      .get<any>('/api/settings/wrapped-data')
      .then(res => {
        if (res?.success) {
          setBannedIpsMeta(res.bannedIpsMeta || []);
          setKataHashesMeta(res.kataHashesMeta || []);
          setHighlights(res.periodHighlights || []);
        }
      })
      .catch(err => console.error('Failed to load wrapped meta:', err));
  }, []);

  // Compute start & end timestamps of selected period
  const periodRange = useMemo(() => {
    let start: Date;
    let end: Date;
    let label: string;
    let key: string;

    if (periodType === 'year') {
      start = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, 11, 31, 23, 59, 59, 999);
      label = `${selectedYear} год`;
      key = `${selectedYear}`;
    } else if (periodType === 'quarter') {
      const startMonth = (selectedQuarter - 1) * 3;
      start = new Date(selectedYear, startMonth, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, startMonth + 3, 0, 23, 59, 59, 999);
      label = `${selectedQuarter}-й квартал ${selectedYear}`;
      key = `${selectedYear}-Q${selectedQuarter}`;
    } else {
      start = new Date(selectedYear, selectedMonth, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, selectedMonth + 1, 0, 23, 59, 59, 999);
      label = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;
      key = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    }

    return { startMs: start.getTime(), endMs: end.getTime(), label, key };
  }, [periodType, selectedYear, selectedQuarter, selectedMonth]);

  const inPeriod = (dateVal?: string | number | null) => {
    if (!dateVal) return periodType === 'year'; // fallback for legacy items without timestamp
    const ms = typeof dateVal === 'number' ? dateVal : new Date(dateVal).getTime();
    if (isNaN(ms)) return periodType === 'year';
    return ms >= periodRange.startMs && ms <= periodRange.endMs;
  };

  const activeWsName = useMemo(() => {
    if (scopeMode === 'all_org') return 'Вся организация';
    if (scopeMode === 'personal') return currentUser?.name || 'Мои итоги';
    return workspaces.find(w => w.id === activeWorkspaceId)?.name || 'Департамент Кибербезопасности';
  }, [scopeMode, workspaces, activeWorkspaceId, currentUser]);

  // Filtered Tasks for Period & Scope
  const periodTasks = useMemo(() => {
    return tasks.filter(t => {
      if (scopeMode === 'team' && activeWorkspaceId && t.workspaceId && t.workspaceId !== activeWorkspaceId) {
        return false;
      }
      if (scopeMode === 'personal' && currentUser) {
        if (t.assigneeId !== currentUser.id && t.creatorId !== currentUser.id) return false;
      }
      const refDate = t.updatedAt || t.createdAt;
      return inPeriod(refDate) || inPeriod(t.createdAt);
    });
  }, [tasks, scopeMode, activeWorkspaceId, currentUser, periodRange]);

  const completedTasks = useMemo(() => periodTasks.filter(t => t.status === 'done'), [periodTasks]);
  const totalStoryPoints = useMemo(() => completedTasks.reduce((s, t) => s + (t.storyPoints || 0), 0), [completedTasks]);
  const urgentResolvedCount = useMemo(
    () => completedTasks.filter(t => t.priority === 'urgent' || t.priority === 'high').length,
    [completedTasks]
  );

  // Sprints in period
  const periodSprints = useMemo(() => {
    return sprints.filter(sp => {
      if (scopeMode === 'team' && activeWorkspaceId && sp.workspaceId && sp.workspaceId !== activeWorkspaceId) return false;
      return inPeriod(sp.endDate || sp.archivedAt || sp.startDate);
    });
  }, [sprints, scopeMode, activeWorkspaceId, periodRange]);

  // SOAR & Security stats for period
  const secStats = useMemo(() => {
    const bans = bannedIpsMeta.filter(b => inPeriod(b.bannedAt));
    const permBans = bans.filter(b => b.isPermanent).length;
    const hashes = kataHashesMeta.filter(h => inPeriod(h.addedAt));
    const periodFindings = findings.filter(f => {
      if (scopeMode === 'team' && activeWorkspaceId && f.workspaceId && f.workspaceId !== activeWorkspaceId) return false;
      return inPeriod(f.createdAt);
    });
    const resolvedOrPromotedFindings = periodFindings.filter(
      f => f.status === 'promoted' || f.status === 'resolved' || f.status === 'false_positive' || f.status === 'false-positive'
    ).length;

    const jml = (hrOrders || []).filter(o => {
      if (scopeMode === 'team' && activeWorkspaceId && o.workspaceId && o.workspaceId !== activeWorkspaceId) return false;
      return inPeriod(o.createdAt);
    });

    return {
      bannedIpsCount: bans.length,
      totalActiveBansNow: bannedIpsMeta.length,
      permBansCount: permBans,
      kataHashesCount: hashes.length,
      totalKataNow: kataHashesMeta.length,
      findingsTotal: periodFindings.length,
      findingsProcessed: resolvedOrPromotedFindings,
      jmlTotal: jml.length,
      jmlCompleted: jml.filter(o => o.isArchived || [o.ad, o.kaspersky, o.dlp, o.staffcop, o.cisco].every(st => st && st !== 'Ожидает')).length
    };
  }, [bannedIpsMeta, kataHashesMeta, findings, hrOrders, scopeMode, activeWorkspaceId, periodRange]);

  // Monthly Dynamics Chart (12 months of selectedYear)
  const monthlyChart = useMemo(() => {
    const counts = Array(12).fill(0);
    tasks.forEach(t => {
      if (t.status !== 'done') return;
      if (scopeMode === 'team' && activeWorkspaceId && t.workspaceId && t.workspaceId !== activeWorkspaceId) return;
      if (scopeMode === 'personal' && currentUser && t.assigneeId !== currentUser.id) return;
      const d = new Date(t.updatedAt || t.createdAt);
      if (!isNaN(d.getTime()) && d.getFullYear() === selectedYear) {
        counts[d.getMonth()]++;
      }
    });
    const maxVal = Math.max(1, ...counts);
    let bestMonthIdx = 0;
    counts.forEach((c, idx) => {
      if (c > counts[bestMonthIdx]) bestMonthIdx = idx;
    });
    return { counts, maxVal, bestMonthName: MONTH_NAMES[bestMonthIdx], bestMonthCount: counts[bestMonthIdx] };
  }, [tasks, selectedYear, scopeMode, activeWorkspaceId, currentUser]);

  // Top Tags
  const topTags = useMemo(() => {
    const map = new Map<string, number>();
    periodTasks.forEach(t => {
      (t.tags || []).forEach(tag => {
        const clean = String(tag).trim();
        if (clean) map.set(clean, (map.get(clean) || 0) + 1);
      });
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [periodTasks]);

  // Hall of Fame / Auto-Awards for Employees
  const awards = useMemo(() => {
    const realUsers = users.filter(u => {
      if (u.id === 'usr-1' || u.login?.toLowerCase() === 'admin' || u.isActive === false) return false;
      if (scopeMode === 'team' && activeWorkspaceId && activeWorkspaceId !== 'WS-1') {
        return (u.workspaceIds || []).includes(activeWorkspaceId);
      }
      return true;
    });

    const statsByUser = realUsers.map(u => {
      const userDone = completedTasks.filter(t => t.assigneeId === u.id);
      const sp = userDone.reduce((s, t) => s + (t.storyPoints || 0), 0);
      const urgent = userDone.filter(t => t.priority === 'urgent' || t.priority === 'high').length;
      let commentsCount = 0;
      periodTasks.forEach(t => {
        (t.comments || []).forEach(c => {
          if (c.userId === u.id && !c.isSystemLog) commentsCount++;
        });
      });
      return {
        user: u,
        doneCount: userDone.length,
        sp,
        urgent,
        commentsCount
      };
    });

    const topDone = [...statsByUser].sort((a, b) => b.doneCount - a.doneCount)[0];
    const topSp = [...statsByUser].sort((a, b) => b.sp - a.sp)[0];
    const topUrgent = [...statsByUser].sort((a, b) => b.urgent - a.urgent)[0];
    const topComments = [...statsByUser].sort((a, b) => b.commentsCount - a.commentsCount)[0];

    const list = [];
    if (topDone && topDone.doneCount > 0) {
      list.push({
        id: 'mvp-done',
        title: '🥇 Локомотив периода',
        subtitle: 'Больше всего завершённых задач',
        metric: `${topDone.doneCount} задач закрыто`,
        color: '#fbbf24',
        user: topDone.user
      });
    }
    if (topSp && topSp.sp > 0) {
      list.push({
        id: 'mvp-sp',
        title: '⚡ Архитектор сложных решений',
        subtitle: 'Лидер по сумме закрытых Story Points',
        metric: `${topSp.sp} SP выполнено`,
        color: '#38bdf8',
        user: topSp.user
      });
    }
    if (topUrgent && topUrgent.urgent > 0) {
      list.push({
        id: 'mvp-fire',
        title: '🔥 Щит быстрого реагирования',
        subtitle: 'Лидер по срочным и высокоприоритетным задачам',
        metric: `${topUrgent.urgent} критичных задач`,
        color: '#f43f5e',
        user: topUrgent.user
      });
    }
    if (topComments && topComments.commentsCount > 0) {
      list.push({
        id: 'mvp-voice',
        title: '💬 Голос и опора команды',
        subtitle: 'Самый активный участник обсуждений и ревью',
        metric: `${topComments.commentsCount} комментариев`,
        color: '#10b981',
        user: topComments.user
      });
    }

    return { list, leaderboard: [...statsByUser].sort((a, b) => b.doneCount - a.doneCount).slice(0, 6) };
  }, [users, completedTasks, periodTasks, scopeMode, activeWorkspaceId]);

  // Personal Rank & Contribution
  const personalStats = useMemo(() => {
    if (!currentUser) return null;
    const myDone = tasks.filter(t => t.status === 'done' && t.assigneeId === currentUser.id && inPeriod(t.updatedAt || t.createdAt));
    const allOrgDone = tasks.filter(t => t.status === 'done' && inPeriod(t.updatedAt || t.createdAt)).length;
    const sharePercent = allOrgDone > 0 ? Math.round((myDone.length / allOrgDone) * 100) : 0;
    const mySp = myDone.reduce((s, t) => s + (t.storyPoints || 0), 0);
    const rankTitle =
      myDone.length >= 25
        ? '🌟 Легенда Кибербезопасности'
        : myDone.length >= 10
          ? '🛡️ Ведущий Защитник Контура'
          : myDone.length >= 3
            ? '⚡ Боевой Инженер Pulse'
            : '🚀 Участник Команды Pulse';
    return {
      doneCount: myDone.length,
      sp: mySp,
      sharePercent,
      rankTitle,
      topTasks: myDone.slice(0, 4)
    };
  }, [tasks, currentUser, periodRange]);

  // Period Highlights filtered (matching exact periodKey OR year when viewing year)
  const visibleHighlights = useMemo(() => {
    return highlights.filter(h => {
      if (periodType === 'year') return String(h.periodKey).startsWith(String(selectedYear));
      return h.periodKey === periodRange.key || h.periodKey === String(selectedYear);
    });
  }, [highlights, periodRange, periodType, selectedYear]);

  const handleAddHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hlTitle.trim()) return;
    setSavingHl(true);
    try {
      const res: any = await apiService.post('/api/settings/period-highlights', {
        periodKey: periodRange.key,
        badge: hlBadge,
        title: hlTitle,
        description: hlDesc
      });
      if (res?.success) {
        setHighlights(res.periodHighlights || []);
        setHlTitle('');
        setHlDesc('');
        setIsAddHighlightOpen(false);
      }
    } catch (err: any) {
      alert(err.message || 'Ошибка сохранения достижения');
    } finally {
      setSavingHl(false);
    }
  };

  const handleDeleteHighlight = async (id: string) => {
    if (!window.confirm('Удалить эту запись из ключевых достижений периода?')) return;
    try {
      const res: any = await apiService.delete(`/api/settings/period-highlights/${id}`);
      if (res?.success) {
        setHighlights(res.periodHighlights || []);
      }
    } catch (err: any) {
      alert(err.message || 'Ошибка удаления');
    }
  };

  const triggerCelebration = () => {
    confetti({
      particleCount: 130,
      spread: 100,
      origin: { y: 0.55 },
      colors: ['#FBBF24', '#38BDF8', '#10B981', '#F43F5E', '#FFFFFF']
    });
  };

  const openStoryPresentation = () => {
    setStorySlide(0);
    setIsStoryOpen(true);
    setTimeout(() => triggerCelebration(), 250);
  };

  const TOTAL_SLIDES = 5;

  useEffect(() => {
    if (!isStoryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        setStorySlide(s => Math.min(TOTAL_SLIDES - 1, s + 1));
      } else if (e.key === 'ArrowLeft') {
        setStorySlide(s => Math.max(0, s - 1));
      } else if (e.key === 'Escape') {
        setIsStoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStoryOpen]);

  return (
    <div className="animate-fade-in" style={{ maxWidth: '1260px', margin: '0 auto', padding: '12px 16px 48px 16px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* HERO BANNER */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '22px',
          padding: '28px 32px',
          background: 'linear-gradient(135deg, #07192f 0%, #0b2e28 52%, #24193c 100%)',
          border: '1px solid rgba(56, 189, 248, 0.35)',
          boxShadow: '0 18px 44px rgba(0, 0, 0, 0.38)',
          color: '#f8fafc'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ maxWidth: '720px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '5px 14px', borderRadius: '999px', background: 'rgba(251, 191, 36, 0.16)', border: '1px solid rgba(251, 191, 36, 0.45)', color: '#fbbf24', fontSize: '0.78rem', fontWeight: 800, marginBottom: '12px' }}>
              <Sparkles size={14} />
              <span>PULSE WRAPPED & ИТОГИ ПЕРИОДА • {periodRange.label.toUpperCase()}</span>
            </div>
            <h1 style={{ margin: 0, fontSize: '1.95rem', fontWeight: 800, lineHeight: 1.2, color: '#ffffff' }}>
              🎄 Итоги работы и Киберщита: {activeWsName}
            </h1>
            <p style={{ margin: '10px 0 0 0', fontSize: '0.95rem', color: '#cbd5e1', lineHeight: 1.55 }}>
              Живая сводка реальных результатов за выбранный месяц, квартал или весь год: отражённые киберугрозы SOAR, закрытые спринты и проекты, лучшие сотрудники и ключевые достижения подразделения.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={openStoryPresentation}
              style={{
                padding: '12px 22px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
                color: '#0f172a',
                fontWeight: 800,
                fontSize: '0.92rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 8px 24px rgba(251, 191, 36, 0.35)'
              }}
            >
              <Play size={18} fill="#0f172a" />
              <span>Запустить презентацию Итогов</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              style={{
                padding: '12px 18px',
                borderRadius: '14px',
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#f8fafc',
                fontWeight: 700,
                fontSize: '0.88rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <Printer size={17} />
              <span>Печать / PDF</span>
            </button>
          </div>
        </div>

        {/* FILTER CONTROLS BAR */}
        <div
          style={{
            marginTop: '22px',
            paddingTop: '18px',
            borderTop: '1px solid rgba(255, 255, 255, 0.12)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          {/* Period Type & Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Calendar size={16} style={{ color: '#38bdf8' }} />
            <div style={{ display: 'inline-flex', background: 'rgba(15, 23, 42, 0.65)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)' }}>
              {[
                { id: 'year', label: '🎄 За Год' },
                { id: 'quarter', label: '📊 За Квартал' },
                { id: 'month', label: '📅 За Месяц' }
              ].map(pt => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => setPeriodType(pt.id as any)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    background: periodType === pt.id ? '#10b981' : 'transparent',
                    color: periodType === pt.id ? '#ffffff' : '#cbd5e1'
                  }}
                >
                  {pt.label}
                </button>
              ))}
            </div>

            <select
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              style={{ background: 'rgba(15, 23, 42, 0.75)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '9px', padding: '7px 12px', fontWeight: 700, fontSize: '0.85rem' }}
            >
              {[2025, 2026, 2027].map(yr => (
                <option key={yr} value={yr} style={{ background: '#0f172a', color: '#f8fafc' }}>
                  {yr} год
                </option>
              ))}
            </select>

            {periodType === 'quarter' && (
              <select
                value={selectedQuarter}
                onChange={e => setSelectedQuarter(Number(e.target.value))}
                style={{ background: 'rgba(15, 23, 42, 0.75)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '9px', padding: '7px 12px', fontWeight: 700, fontSize: '0.85rem' }}
              >
                <option value={1} style={{ background: '#0f172a' }}>1 квартал (Янв–Мар)</option>
                <option value={2} style={{ background: '#0f172a' }}>2 квартал (Апр–Июн)</option>
                <option value={3} style={{ background: '#0f172a' }}>3 квартал (Июл–Сен)</option>
                <option value={4} style={{ background: '#0f172a' }}>4 квартал (Окт–Дек)</option>
              </select>
            )}

            {periodType === 'month' && (
              <select
                value={selectedMonth}
                onChange={e => setSelectedMonth(Number(e.target.value))}
                style={{ background: 'rgba(15, 23, 42, 0.75)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '9px', padding: '7px 12px', fontWeight: 700, fontSize: '0.85rem' }}
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx} style={{ background: '#0f172a' }}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Scope Switcher */}
          <div style={{ display: 'inline-flex', background: 'rgba(15, 23, 42, 0.65)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)' }}>
            <button
              type="button"
              onClick={() => setScopeMode('team')}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: scopeMode === 'team' ? '#38bdf8' : 'transparent',
                color: scopeMode === 'team' ? '#0f172a' : '#cbd5e1'
              }}
            >
              <Building2 size={14} />
              <span>Наше Пространство</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setScopeMode('all_org')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  background: scopeMode === 'all_org' ? '#38bdf8' : 'transparent',
                  color: scopeMode === 'all_org' ? '#0f172a' : '#cbd5e1'
                }}
              >
                🌐 Вся система
              </button>
            )}
            <button
              type="button"
              onClick={() => setScopeMode('personal')}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: scopeMode === 'personal' ? '#fbbf24' : 'transparent',
                color: scopeMode === 'personal' ? '#0f172a' : '#cbd5e1'
              }}
            >
              <UserIcon size={14} />
              <span>Мои личные итоги</span>
            </button>
          </div>
        </div>
      </div>

      {/* PERSONAL CARD (WHEN PERSONAL MODE SELECTED) */}
      {scopeMode === 'personal' && personalStats && currentUser && (
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.12), rgba(16, 185, 129, 0.1))',
            border: '1px solid rgba(251, 191, 36, 0.4)',
            borderRadius: '18px',
            padding: '24px 28px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '20px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            {currentUser.avatar ? (
              <img src={currentUser.avatar} alt="" style={{ width: '72px', height: '72px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #fbbf24' }} />
            ) : (
              <div style={{ width: '72px', height: '72px', borderRadius: '50%', background: '#fbbf24', color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.8rem', fontWeight: 800 }}>
                {(currentUser.name || 'U')[0]}
              </div>
            )}
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
                {personalStats.rankTitle}
              </div>
              <h2 style={{ margin: '4px 0', fontSize: '1.45rem', color: 'hsl(var(--text-primary))' }}>
                {currentUser.name}
              </h2>
              <div style={{ fontSize: '0.88rem', color: 'hsl(var(--text-secondary))' }}>
                {currentUser.role} • {currentUser.department}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'center', padding: '12px 20px', borderRadius: '14px', background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981' }}>{personalStats.doneCount}</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Лично закрыто задач</div>
            </div>
            <div style={{ textAlign: 'center', padding: '12px 20px', borderRadius: '14px', background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#38bdf8' }}>{personalStats.sp} SP</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Сложность (Story Points)</div>
            </div>
            <div style={{ textAlign: 'center', padding: '12px 20px', borderRadius: '14px', background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#fbbf24' }}>{personalStats.sharePercent}%</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Вклад в результат системы</div>
            </div>
          </div>
        </div>
      )}

      {/* BLOCK 1: CYBERSECURITY SHIELD (SOAR & SECOPS METRICS) */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
          <ShieldCheck size={22} style={{ color: '#10b981' }} />
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'hsl(var(--text-primary))' }}>
            1. Боевые показатели Киберщита (SOAR & SecOps за {periodRange.label})
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderTop: '3px solid #ef4444', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'hsl(var(--text-secondary))' }}>Межсетевой экран FortiGate</span>
              <Flame size={20} style={{ color: '#ef4444' }} />
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'hsl(var(--text-primary))' }}>{secStats.bannedIpsCount}</div>
            <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '4px' }}>
              Вредоносных внешних IP заблокировано за период (всего активных в группах: <strong>{secStats.totalActiveBansNow}</strong>)
            </div>
          </div>

          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderTop: '3px solid #14b8a6', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'hsl(var(--text-secondary))' }}>Kaspersky KATA & OpenIOC</span>
              <Cpu size={20} style={{ color: '#14b8a6' }} />
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'hsl(var(--text-primary))' }}>{secStats.kataHashesCount}</div>
            <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '4px' }}>
              Хэшей вредоносного ПО (MD5/SHA-256) передано в фид KATA (в базе: <strong>{secStats.totalKataNow}</strong>)
            </div>
          </div>

          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderTop: '3px solid #ec4899', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'hsl(var(--text-secondary))' }}>DerScanner AppSec (SAST)</span>
              <Bug size={20} style={{ color: '#ec4899' }} />
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'hsl(var(--text-primary))' }}>
              {secStats.findingsProcessed} <span style={{ fontSize: '1.1rem', color: 'hsl(var(--text-muted))' }}>/ {secStats.findingsTotal}</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '4px' }}>
              Уязвимостей кода обработано и передано в исправление разработчикам
            </div>
          </div>

          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderTop: '3px solid #f59e0b', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'hsl(var(--text-secondary))' }}>Контур HR Приказов (JML)</span>
              <FileText size={20} style={{ color: '#f59e0b' }} />
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'hsl(var(--text-primary))' }}>{secStats.jmlTotal}</div>
            <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginTop: '4px' }}>
              Кадровых приказов проверено по 5 системам ИБ (полностью закрыто: <strong>{secStats.jmlCompleted}</strong>)
            </div>
          </div>
        </div>
      </div>

      {/* BLOCK 2: AGILE DELIVERY & MONTHLY RHYTHM */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px' }}>
        <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '18px', padding: '22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Rocket size={20} style={{ color: '#38bdf8' }} />
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'hsl(var(--text-primary))' }}>
                2. Выполненная работа и Проекты
              </h3>
            </div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#10b981', background: 'rgba(16,185,129,0.14)', padding: '3px 10px', borderRadius: '999px' }}>
              {periodTasks.length > 0 ? Math.round((completedTasks.length / periodTasks.length) * 100) : 0}% закрыто
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', marginBottom: '18px' }}>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'hsl(var(--bg-tertiary))' }}>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#10b981' }}>{completedTasks.length}</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Задач переведено в «Готово» (из {periodTasks.length})</div>
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'hsl(var(--bg-tertiary))' }}>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#38bdf8' }}>{totalStoryPoints} SP</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Суммарный объём Story Points</div>
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'hsl(var(--bg-tertiary))' }}>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#f43f5e' }}>{urgentResolvedCount}</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Срочных и критичных задач решено</div>
            </div>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'hsl(var(--bg-tertiary))' }}>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#a855f7' }}>{periodSprints.length}</div>
              <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>Спринтов проведено за период</div>
            </div>
          </div>

          {topTags.length > 0 && (
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'hsl(var(--text-secondary))', marginBottom: '8px' }}>
                🏷️ Главные направления и теги периода:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {topTags.map(([tag, count]) => (
                  <span
                    key={tag}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '999px',
                      background: 'hsl(var(--bg-tertiary))',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'hsl(var(--text-primary))'
                    }}
                  >
                    #{tag} <span style={{ color: 'hsl(var(--primary))' }}>({count})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Monthly Bar Chart */}
        <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '18px', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'hsl(var(--text-primary))' }}>
                📈 Динамика закрытых задач по месяцам ({selectedYear})
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'hsl(var(--text-secondary))' }}>
                Пик продуктивности: <strong style={{ color: '#fbbf24' }}>{monthlyChart.bestMonthName}</strong> ({monthlyChart.bestMonthCount} задач)
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '8px', alignItems: 'end', height: '180px', paddingTop: '20px' }}>
            {monthlyChart.counts.map((cnt, idx) => {
              const heightPct = Math.max(8, Math.round((cnt / monthlyChart.maxVal) * 100));
              const isHighlighted = periodType === 'month' ? idx === selectedMonth : cnt === monthlyChart.bestMonthCount && cnt > 0;
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: cnt > 0 ? 'hsl(var(--text-primary))' : 'hsl(var(--text-muted))' }}>
                    {cnt}
                  </span>
                  <div
                    title={`${MONTH_NAMES[idx]}: ${cnt} закрытых задач`}
                    style={{
                      width: '100%',
                      maxWidth: '28px',
                      height: `${heightPct}%`,
                      borderRadius: '6px 6px 3px 3px',
                      background: isHighlighted
                        ? 'linear-gradient(180deg, #fbbf24, #f59e0b)'
                        : cnt > 0
                          ? 'linear-gradient(180deg, #38bdf8, #0284c7)'
                          : 'hsl(var(--bg-tertiary))',
                      transition: 'height 0.4s ease'
                    }}
                  />
                  <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-secondary))', fontWeight: isHighlighted ? 800 : 500 }}>
                    {SHORT_MONTHS[idx]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* BLOCK 3: HALL OF FAME & AUTO-NOMINATIONS */}
      {scopeMode !== 'personal' && (
        <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '18px', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
            <Trophy size={22} style={{ color: '#fbbf24' }} />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.22rem', color: 'hsl(var(--text-primary))' }}>
                3. Зал Славы и Номинации Команды ({periodRange.label})
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.82rem', color: 'hsl(var(--text-secondary))' }}>
                Рассчитывается автоматически на основе реально выполненных задач, сложности Story Points и помощи коллегам
              </p>
            </div>
          </div>

          {awards.list.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', color: 'hsl(var(--text-secondary))' }}>
              За выбранный период пока нет завершённых задач с назначенным исполнителем.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
              {awards.list.map(aw => (
                <div
                  key={aw.id}
                  style={{
                    background: 'hsl(var(--bg-tertiary))',
                    border: `1px solid ${aw.color}55`,
                    borderRadius: '16px',
                    padding: '18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: aw.color }}>{aw.title}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {aw.user.avatar ? (
                      <img src={aw.user.avatar} alt="" style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', border: `2px solid ${aw.color}` }} />
                    ) : (
                      <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: aw.color, color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.1rem' }}>
                        {(aw.user.name || '?')[0]}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'hsl(var(--text-primary))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {aw.user.name}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'hsl(var(--text-secondary))' }}>{aw.user.role}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
                    <span style={{ color: 'hsl(var(--text-secondary))' }}>{aw.subtitle}</span>
                    <strong style={{ color: aw.color }}>{aw.metric}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BLOCK 4: KEY EXECUTIVE MILESTONES & HIGHLIGHTS */}
      <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '18px', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Award size={22} style={{ color: '#38bdf8' }} />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.22rem', color: 'hsl(var(--text-primary))' }}>
                4. Главные достижения, внедрения и вехи периода
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.82rem', color: 'hsl(var(--text-secondary))' }}>
                Ключевые стратегические результаты для защиты итогов месяца, квартала или года перед руководством
              </p>
            </div>
          </div>

          {isManagerOrAdmin && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setIsAddHighlightOpen(true)}
              style={{ padding: '8px 16px', fontSize: '0.85rem' }}
            >
              <Plus size={16} />
              <span>Добавить достижение периода</span>
            </button>
          )}
        </div>

        {visibleHighlights.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: 'hsl(var(--text-secondary))' }}>
            Для выбранного периода ({periodRange.label}) пока не записано ключевых вех. Нажмите «Добавить достижение периода», чтобы зафиксировать важные проекты!
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
            {visibleHighlights.map(hl => (
              <div
                key={hl.id}
                style={{
                  background: 'hsl(var(--bg-tertiary))',
                  border: '1px solid var(--border-color)',
                  borderLeft: '4px solid #10b981',
                  borderRadius: '14px',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.16)', color: '#10b981' }}>
                      {hl.badge}
                    </span>
                    {isManagerOrAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteHighlight(hl.id)}
                        title="Удалить веху"
                        style={{ color: 'hsl(var(--text-muted))', padding: '2px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '1rem', color: 'hsl(var(--text-primary))' }}>{hl.title}</h4>
                  {hl.description && (
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'hsl(var(--text-secondary))', lineHeight: 1.5 }}>
                      {hl.description}
                    </p>
                  )}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'hsl(var(--text-muted))', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Период: {hl.periodKey}</span>
                  <span>{hl.authorName || 'ДКБ'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL: ADD KEY HIGHLIGHT */}
      {isAddHighlightOpen && (
        <div className="admin-modal-overlay" onClick={() => !savingHl && setIsAddHighlightOpen(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <h3 className="admin-modal-title">
              <Sparkles size={20} style={{ color: '#fbbf24' }} />
              <span>Добавить ключевое достижение ({periodRange.label})</span>
            </h3>
            <form onSubmit={handleAddHighlight} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label>Категория / Бейдж</label>
                <input
                  type="text"
                  className="input-field"
                  value={hlBadge}
                  onChange={e => setHlBadge(e.target.value)}
                  placeholder="Например: 🚀 Внедрение ИБ / 🏆 Аудит / 🛡️ Инфраструктура"
                />
              </div>
              <div className="form-group">
                <label>Заголовок достижения *</label>
                <input
                  type="text"
                  className="input-field"
                  value={hlTitle}
                  onChange={e => setHlTitle(e.target.value)}
                  placeholder="Что важного было реализовано за этот период?"
                  required
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Краткое описание эффекта для компании</label>
                <textarea
                  rows={3}
                  className="input-field"
                  value={hlDesc}
                  onChange={e => setHlDesc(e.target.value)}
                  placeholder="Опишите результат, цифры экономии времени или закрытые риски ИБ..."
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn-secondary" onClick={() => setIsAddHighlightOpen(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn-primary" disabled={savingHl || !hlTitle.trim()}>
                  {savingHl ? 'Сохранение...' : 'Сохранить в итоги'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULLSCREEN INTERACTIVE STORY PRESENTATION ("PULSE WRAPPED") */}
      {isStoryOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'radial-gradient(circle at 30% 20%, #0d2b3e 0%, #071120 55%, #050811 100%)',
            color: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '24px 32px'
          }}
        >
          {/* Top Story Progress Bars */}
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${TOTAL_SLIDES}, 1fr)`, gap: '8px', maxWidth: '880px', margin: '0 auto 18px auto' }}>
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
                <div
                  key={idx}
                  onClick={() => setStorySlide(idx)}
                  style={{
                    height: '5px',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    background: idx <= storySlide ? 'linear-gradient(90deg, #fbbf24, #38bdf8)' : 'rgba(255,255,255,0.18)',
                    transition: 'background 0.3s ease'
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '960px', margin: '0 auto' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8' }}>
                🎄 PULSE WRAPPED • {periodRange.label.toUpperCase()} • {activeWsName}
              </span>
              <button
                type="button"
                onClick={() => setIsStoryOpen(false)}
                style={{ color: '#cbd5e1', background: 'rgba(255,255,255,0.1)', padding: '8px 12px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <X size={18} />
                <span>Закрыть (ESC)</span>
              </button>
            </div>
          </div>

          {/* Center Slide Content */}
          <div style={{ maxWidth: '880px', width: '100%', margin: '0 auto', textAlign: 'center', padding: '20px 0' }}>
            {storySlide === 0 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' }}>
                <div style={{ fontSize: '3.6rem' }}>🎄🛡️✨</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, letterSpacing: '0.12em', color: '#fbbf24', textTransform: 'uppercase' }}>
                  Итоги периода • {periodRange.label}
                </div>
                <h1 style={{ fontSize: '2.8rem', fontWeight: 800, margin: 0, lineHeight: 1.15 }}>
                  Год надёжной защиты и больших результатов!
                </h1>
                <p style={{ fontSize: '1.15rem', color: '#cbd5e1', maxWidth: '640px', lineHeight: 1.6 }}>
                  Подразделение <strong>{activeWsName}</strong> обеспечивало непрерывную кибербезопасность, автоматизировало блокировку угроз и закрывало ключевые задачи.
                </p>
                <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '12px' }}>
                  <div style={{ padding: '18px 28px', borderRadius: '18px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(56,189,248,0.3)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#10b981' }}>{completedTasks.length}</div>
                    <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Закрытых задач</div>
                  </div>
                  <div style={{ padding: '18px 28px', borderRadius: '18px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(251,191,36,0.3)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#fbbf24' }}>{secStats.bannedIpsCount + secStats.kataHashesCount}</div>
                    <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Индикаторов угроз нейтрализовано</div>
                  </div>
                </div>
              </div>
            )}

            {storySlide === 1 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Слайд 2 • Автоматический Киберщит SOAR
                </div>
                <h2 style={{ fontSize: '2.3rem', margin: 0 }}>Периметр под полным контролем</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '18px', textAlign: 'left', marginTop: '10px' }}>
                  <div style={{ padding: '22px', borderRadius: '18px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#f87171' }}>{secStats.bannedIpsCount} IP</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '4px' }}>Заблокировано на FortiGate NGFW</div>
                    <div style={{ fontSize: '0.84rem', color: '#cbd5e1', marginTop: '4px' }}>Автоматическая маршрутизация из бюллетеней KZ-CERT без ручной рутины</div>
                  </div>
                  <div style={{ padding: '22px', borderRadius: '18px', background: 'rgba(20, 184, 166, 0.12)', border: '1px solid rgba(20, 184, 166, 0.35)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#2dd4bf' }}>{secStats.kataHashesCount} IoC</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '4px' }}>Файловых хэшей для Kaspersky KATA</div>
                    <div style={{ fontSize: '0.84rem', color: '#cbd5e1', marginTop: '4px' }}>Сформированы контейнеры OpenIOC и динамический Threat Intelligence фид</div>
                  </div>
                  <div style={{ padding: '22px', borderRadius: '18px', background: 'rgba(236, 72, 153, 0.12)', border: '1px solid rgba(236, 72, 153, 0.35)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#f472b6' }}>{secStats.findingsTotal}</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '4px' }}>Алертов SAST / DerScanner принято</div>
                    <div style={{ fontSize: '0.84rem', color: '#cbd5e1', marginTop: '4px' }}>Отработано и переведено в задачи разработки: {secStats.findingsProcessed}</div>
                  </div>
                  <div style={{ padding: '22px', borderRadius: '18px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#fbbf24' }}>{secStats.jmlTotal}</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '4px' }}>Кадровых приказов JML проверено</div>
                    <div style={{ fontSize: '0.84rem', color: '#cbd5e1', marginTop: '4px' }}>Контроль доступов AD, Kaspersky, DLP, Staffcop и Cisco Duo</div>
                  </div>
                </div>
              </div>
            )}

            {storySlide === 2 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Слайд 3 • Ритм и Продуктивность
                </div>
                <h2 style={{ fontSize: '2.3rem', margin: 0 }}>
                  Пик мощности — <span style={{ color: '#fbbf24' }}>{monthlyChart.bestMonthName}</span>!
                </h2>
                <p style={{ color: '#cbd5e1', fontSize: '1.05rem', margin: 0 }}>
                  За {periodRange.label} выполнено <strong>{completedTasks.length} задач</strong> объёмом <strong>{totalStoryPoints} Story Points</strong>, из них <strong>{urgentResolvedCount}</strong> — повышенной срочности.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
                  {topTags.map(([tag, count]) => (
                    <span key={tag} style={{ padding: '10px 18px', borderRadius: '999px', background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.4)', fontSize: '1rem', fontWeight: 700 }}>
                      #{tag} • {count}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {storySlide === 3 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Слайд 4 • Герои Периода
                </div>
                <h2 style={{ fontSize: '2.3rem', margin: 0 }}>Зал Славы Команды</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginTop: '10px' }}>
                  {awards.list.map(aw => (
                    <div key={aw.id} style={{ padding: '20px', borderRadius: '18px', background: 'rgba(255,255,255,0.07)', border: `1px solid ${aw.color}66`, textAlign: 'center' }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: aw.color, marginBottom: '10px' }}>{aw.title}</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{aw.user.name}</div>
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '4px 0 10px 0' }}>{aw.user.role}</div>
                      <div style={{ display: 'inline-block', padding: '4px 12px', borderRadius: '999px', background: `${aw.color}22`, color: aw.color, fontWeight: 800, fontSize: '0.85rem' }}>
                        {aw.metric}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {storySlide === 4 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Финал • Главные Вехи и Новый Рубеж
                </div>
                <h2 style={{ fontSize: '2.4rem', margin: 0 }}>Ключевые победы {periodRange.label}</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', maxWidth: '720px', textAlign: 'left', marginTop: '6px' }}>
                  {visibleHighlights.slice(0, 4).map(hl => (
                    <div key={hl.id} style={{ padding: '14px 18px', borderRadius: '14px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <CheckCircle2 size={22} style={{ color: '#10b981', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '1rem' }}>{hl.title}</div>
                        {hl.description && <div style={{ fontSize: '0.84rem', color: '#cbd5e1', marginTop: '2px' }}>{hl.description}</div>}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={triggerCelebration}
                  style={{
                    marginTop: '12px',
                    padding: '14px 28px',
                    borderRadius: '999px',
                    background: 'linear-gradient(135deg, #fbbf24, #f43f5e)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '1rem',
                    boxShadow: '0 8px 28px rgba(244, 63, 94, 0.4)'
                  }}
                >
                  🎆 Запустить праздничный салют!
                </button>
              </div>
            )}
          </div>

          {/* Bottom Navigation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '880px', width: '100%', margin: '0 auto' }}>
            <button
              type="button"
              disabled={storySlide === 0}
              onClick={() => setStorySlide(s => Math.max(0, s - 1))}
              style={{
                padding: '10px 18px',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.08)',
                color: storySlide === 0 ? '#475569' : '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700
              }}
            >
              <ChevronLeft size={18} />
              <span>Назад</span>
            </button>

            <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 600 }}>
              Слайд {storySlide + 1} из {TOTAL_SLIDES}
            </span>

            {storySlide < TOTAL_SLIDES - 1 ? (
              <button
                type="button"
                onClick={() => {
                  const next = storySlide + 1;
                  setStorySlide(next);
                  if (next === TOTAL_SLIDES - 1) triggerCelebration();
                }}
                style={{
                  padding: '10px 20px',
                  borderRadius: '12px',
                  background: '#38bdf8',
                  color: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 800
                }}
              >
                <span>Далее</span>
                <ChevronRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsStoryOpen(false)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '12px',
                  background: '#10b981',
                  color: '#ffffff',
                  fontWeight: 800
                }}
              >
                Готово ✓
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
