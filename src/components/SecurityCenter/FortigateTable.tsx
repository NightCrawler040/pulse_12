import React, { useState, useEffect, useMemo } from 'react';
import { apiService } from '../../services/api';
import { Plus, Trash2, ShieldCheck, ShieldAlert, Search, Lock, RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';

interface WhitelistEntry {
  id: string;
  value: string;
  type: 'ip' | 'cidr' | 'domain' | 'email' | string;
  comment: string;
  addedBy?: string;
  createdAt?: string;
}

export const FortigateTable: React.FC = () => {
  const { activeWorkspaceId, globalSettings } = useTaskContext();
  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;
  const [freshFrozenIp, setFreshFrozenIp] = useState<string | null>(null);
  const { isManagerOrAdmin } = useAuth();

  const [subTab, setSubTab] = useState<'banned' | 'whitelist'>('banned');
  const [loading, setLoading] = useState(true);
  const [bannedIps, setBannedIps] = useState<any[]>([]);
  const [whitelistEntries, setWhitelistEntries] = useState<WhitelistEntry[]>([]);
  const [builtInExclusions, setBuiltInExclusions] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [queueStatus, setQueueStatus] = useState<{ active: boolean; pending: number; totalInBatch: number; processedInBatch: number; currentIp: string | null }>({
    active: false,
    pending: 0,
    totalInBatch: 0,
    processedInBatch: 0,
    currentIp: null
  });
  const [isResyncing, setIsResyncing] = useState(false);

  // Add Ban Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newIndicatorIp, setNewIndicatorIp] = useState('');
  const [newIndicatorPermanent, setNewIndicatorPermanent] = useState(false);
  const [newIndicatorValidTo, setNewIndicatorValidTo] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 90);
    return date.toISOString().split('T')[0];
  });
  const [isAdding, setIsAdding] = useState(false);

  // Add Whitelist Exclusion Modal
  const [isWhitelistModalOpen, setIsWhitelistModalOpen] = useState(false);
  const [newWhitelistValue, setNewWhitelistValue] = useState('');
  const [newWhitelistComment, setNewWhitelistComment] = useState('');
  const [isAddingWhitelist, setIsAddingWhitelist] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [bansRes, wlRes]: any = await Promise.all([
        apiService.get('/api/fortigate/banned-ips'),
        apiService.get(activeWorkspaceId ? `/api/fortigate/whitelist?workspaceId=${activeWorkspaceId}` : '/api/fortigate/whitelist')
      ]);
      if (bansRes?.success) {
        setBannedIps(bansRes.bannedIps || []);
        if (bansRes.queueStatus) setQueueStatus(bansRes.queueStatus);
      }
      if (wlRes?.success) {
        setWhitelistEntries(wlRes.whitelistEntries || []);
        setBuiltInExclusions(wlRes.builtInExclusions || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!queueStatus.active) return;
    const timer = setInterval(async () => {
      try {
        const res: any = await apiService.get('/api/fortigate/banned-ips');
        if (res?.success) {
          setBannedIps(res.bannedIps || []);
          if (res.queueStatus) setQueueStatus(res.queueStatus);
        }
      } catch {}
    }, 2500);
    return () => clearInterval(timer);
  }, [queueStatus.active]);

  const handleResyncAll = async () => {
    if (!window.confirm(`Дослать и синхронизировать все ${bannedIps.length} IP-адресов с FortiGate через защищенную последовательную очередь (по 1 IP каждые 1.6 сек, без потерь)?`)) return;
    setIsResyncing(true);
    try {
      const res: any = await apiService.post('/api/fortigate/resync', { workspaceId: activeWorkspaceId });
      if (res.success) {
        showNotice(res.message || 'Синхронизация с FortiGate запущена!', 'success');
        const pollRes: any = await apiService.get('/api/fortigate/banned-ips');
        if (pollRes?.queueStatus) setQueueStatus(pollRes.queueStatus);
      } else {
        showNotice(res.error || 'Ошибка запуска синхронизации', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка запуска синхронизации', 'error');
    } finally {
      setIsResyncing(false);
    }
  };

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5500);
  };

  const handleUnban = async (ip: string) => {
    if (!window.confirm(`Разблокировать IP ${ip} и удалить из списка FortiGate?`)) return;
    try {
      const res: any = await apiService.post('/api/fortigate/unban', { ip, workspaceId: activeWorkspaceId });
      if (res.success) {
        setBannedIps(prev => prev.filter(b => b.ip !== ip));
        showNotice(res.message || `IP ${ip} успешно разблокирован`, 'success');
      } else {
        showNotice(res.error || 'Ошибка разблокировки', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка разблокировки', 'error');
    }
  };

  const handleMoveToWhitelist = async (ip: string) => {
    const comment = window.prompt(
      `Добавить IP ${ip} в Белый список исключений (он будет немедленно разблокирован и больше никогда не попадёт в авто-бан).\n\nКомментарий (необязательно):`,
      'Корпоративный / Доверенный узел'
    );
    if (comment === null) return;
    try {
      const res: any = await apiService.post('/api/fortigate/whitelist', {
        value: ip,
        comment,
        workspaceId: activeWorkspaceId
      });
      if (res.success) {
        setWhitelistEntries(res.whitelistEntries || []);
        setBannedIps(prev => prev.filter(b => b.ip !== ip));
        showNotice(`🛡️ IP ${ip} разблокирован и добавлен в Белый список исключений!`, 'success');
      } else {
        showNotice(res.error || 'Не удалось добавить в исключения', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка добавления в исключения', 'error');
    }
  };

  const handleAddIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    try {
      const payload = {
        ip: newIndicatorIp.trim(),
        isPermanent: newIndicatorPermanent,
        expiresAt: newIndicatorPermanent ? undefined : new Date(newIndicatorValidTo).getTime()
      };
      const res: any = await apiService.post('/api/fortigate/ban', { ...payload, workspaceId: activeWorkspaceId });
      if (res.success) {
        setBannedIps(prev => {
          const filtered = prev.filter(b => b.ip !== res.banRecord.ip);
          return [res.banRecord, ...filtered];
        });
        if (isWinterActive) {
          setFreshFrozenIp(res.banRecord.ip);
          setTimeout(() => setFreshFrozenIp(null), 3500);
          confetti({
            particleCount: 70,
            spread: 75,
            origin: { y: 0.6 },
            colors: ['#38BDF8', '#7DD3FC', '#E0F2FE', '#FFFFFF']
          });
        }
        setIsAddModalOpen(false);
        setNewIndicatorIp('');
        showNotice(isWinterActive ? `🧊 IP ${payload.ip} мгновенно заморожен в FortiGate!` : (res.message || `IP ${payload.ip} заблокирован`), 'success');
      } else {
        showNotice(res.error || 'Ошибка блокировки', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка блокировки', 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddWhitelistEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWhitelistValue.trim()) return;
    setIsAddingWhitelist(true);
    try {
      const res: any = await apiService.post('/api/fortigate/whitelist', {
        value: newWhitelistValue.trim(),
        comment: newWhitelistComment.trim(),
        workspaceId: activeWorkspaceId
      });
      if (res.success) {
        setWhitelistEntries(res.whitelistEntries || []);
        if (Array.isArray(res.autoUnbannedIps) && res.autoUnbannedIps.length > 0) {
          const unbannedSet = new Set(res.autoUnbannedIps);
          setBannedIps(prev => prev.filter(b => !unbannedSet.has(b.ip)));
          showNotice(`🛡️ Исключение "${newWhitelistValue.trim()}" добавлено! Автоматически разблокировано совпавших IP: ${res.autoUnbannedIps.join(', ')}`, 'success');
        } else {
          showNotice(`🛡️ Исключение "${newWhitelistValue.trim()}" успешно добавлено в Белый список!`, 'success');
        }
        setIsWhitelistModalOpen(false);
        setNewWhitelistValue('');
        setNewWhitelistComment('');
      } else {
        showNotice(res.error || 'Ошибка при добавлении исключения', 'error');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка при добавлении исключения', 'error');
    } finally {
      setIsAddingWhitelist(false);
    }
  };

  const handleRemoveWhitelistEntry = async (entry: WhitelistEntry) => {
    if (!window.confirm(`Удалить "${entry.value}" из списка исключений?`)) return;
    try {
      const url = `/api/fortigate/whitelist/${encodeURIComponent(entry.id)}${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`;
      const res: any = await apiService.delete(url);
      if (res.success) {
        setWhitelistEntries(res.whitelistEntries || []);
        showNotice(`Исключение "${entry.value}" удалено`, 'success');
      }
    } catch (err: any) {
      showNotice(err.message || 'Ошибка удаления исключения', 'error');
    }
  };

  const filteredBans = useMemo(() => {
    if (!searchQuery.trim()) return bannedIps;
    const q = searchQuery.toLowerCase();
    return bannedIps.filter(b =>
      String(b.ip || '').toLowerCase().includes(q) ||
      String(b.fortigateGroup || '').toLowerCase().includes(q)
    );
  }, [bannedIps, searchQuery]);

  const filteredWhitelist = useMemo(() => {
    if (!searchQuery.trim()) return whitelistEntries;
    const q = searchQuery.toLowerCase();
    return whitelistEntries.filter(w =>
      String(w.value || '').toLowerCase().includes(q) ||
      String(w.comment || '').toLowerCase().includes(q)
    );
  }, [whitelistEntries, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredBans.length / itemsPerPage));
  const paginatedIps = filteredBans.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'cidr': return { label: 'Подсеть / Диапазон', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' };
      case 'domain': return { label: 'Домен', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.14)' };
      case 'email': return { label: 'Почта (Отправитель)', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)' };
      default: return { label: 'IPv4 Узел', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)' };
    }
  };

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: 'hsl(var(--text-secondary))' }}>Загрузка данных FortiGate SOAR...</div>;
  }

  return (
    <div className="fade-in" style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Sub-tabs & Action Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          background: 'hsl(var(--bg-secondary))',
          border: '1px solid var(--border-color)',
          borderRadius: '14px',
          padding: '14px 18px'
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setSubTab('banned')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: subTab === 'banned' ? '#ef4444' : 'hsl(var(--bg-tertiary))',
              color: subTab === 'banned' ? '#ffffff' : 'hsl(var(--text-secondary))',
              border: subTab === 'banned' ? '1px solid #ef4444' : '1px solid var(--border-color)'
            }}
          >
            <ShieldAlert size={16} />
            <span>Заблокированные IP ({bannedIps.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('whitelist')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: subTab === 'whitelist' ? '#10b981' : 'hsl(var(--bg-tertiary))',
              color: subTab === 'whitelist' ? '#ffffff' : 'hsl(var(--text-secondary))',
              border: subTab === 'whitelist' ? '1px solid #10b981' : '1px solid var(--border-color)'
            }}
          >
            <ShieldCheck size={16} />
            <span>Исключения / Белый список ({whitelistEntries.length} + системные)</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', minWidth: '240px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--text-muted))' }} />
            <input
              type="text"
              className="input-field"
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              placeholder={subTab === 'banned' ? 'Поиск по IP или группе...' : 'Поиск по исключениям...'}
              style={{ paddingLeft: '36px', paddingTop: '7px', paddingBottom: '7px', width: '100%' }}
            />
          </div>

          {isManagerOrAdmin && (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsWhitelistModalOpen(true)}
                style={{
                  padding: '8px 14px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  borderColor: 'rgba(16, 185, 129, 0.45)',
                  color: '#10b981',
                  background: 'rgba(16, 185, 129, 0.1)'
                }}
              >
                <ShieldCheck size={16} />
                <span>+ Добавить исключение</span>
              </button>

              {subTab === 'banned' && (
                <>
                  {bannedIps.length > 0 && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={handleResyncAll}
                      disabled={isResyncing || queueStatus.active}
                      title="Последовательно дослать все IP из списка в FortiGate (с паузой 1.6 сек между адресами, чтобы FortiOS успел записать каждый объект)"
                      style={{ padding: '8px 14px', fontSize: '0.84rem', fontWeight: 700 }}
                    >
                      <RefreshCw size={15} className={queueStatus.active ? 'animate-spin' : ''} />
                      <span>{queueStatus.active ? `Синхронизация (${queueStatus.processedInBatch}/${queueStatus.totalInBatch})` : 'Дослать все в FortiGate'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setIsAddModalOpen(true)}
                    style={{ padding: '8px 14px', fontSize: '0.84rem' }}
                  >
                    <Plus size={16} />
                    <span>Заблокировать IP</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {queueStatus.active && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '12px',
            background: 'rgba(56, 189, 248, 0.12)',
            border: '1px solid rgba(56, 189, 248, 0.4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem', fontWeight: 700, color: '#38bdf8' }}>
            <span>
              ⏳ Идёт последовательная запись в FortiGate (защита от перегрузки CMDB): доставлено {queueStatus.processedInBatch} из {queueStatus.totalInBatch} IP
              {queueStatus.currentIp ? ` • Текущий: ${queueStatus.currentIp}` : ''}
            </span>
            <span>Осталось: {queueStatus.pending} IP</span>
          </div>
          <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: 'rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${queueStatus.totalInBatch > 0 ? Math.min(100, Math.round((queueStatus.processedInBatch / queueStatus.totalInBatch) * 100)) : 0}%`,
                background: 'linear-gradient(90deg, #38bdf8, #10b981)',
                transition: 'width 0.4s ease'
              }}
            />
          </div>
        </div>
      )}

      {message && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            background: message.type === 'success' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
            border: `1px solid ${message.type === 'success' ? '#10b981' : '#ef4444'}`,
            color: message.type === 'success' ? '#10b981' : '#f87171',
            fontWeight: 600,
            fontSize: '0.88rem'
          }}
        >
          {message.text}
        </div>
      )}

      {/* SUB-TAB 1: BANNED IPS */}
      {subTab === 'banned' && (
        <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
          {filteredBans.length === 0 ? (
            <div style={{ padding: '48px 20px', textAlign: 'center', color: 'hsl(var(--text-secondary))' }}>
              Список заблокированных внешних IP пуст.
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="users-admin-table" style={{ minWidth: '880px', fontSize: '0.86rem' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '60px' }}>#</th>
                      <th>IP Адрес</th>
                      <th>Адресная группа FortiGate</th>
                      <th>Заблокирован с</th>
                      <th>Действует до</th>
                      <th style={{ textAlign: 'right' }}>Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedIps.map((b: any, i: number) => (
                      <tr
                        key={b.ip}
                        style={
                          isWinterActive && freshFrozenIp === b.ip
                            ? { background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.25), rgba(14, 165, 233, 0.08))', transition: 'background 0.5s ease' }
                            : isWinterActive
                            ? { background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.04), transparent)' }
                            : undefined
                        }
                      >
                        <td style={{ color: 'hsl(var(--text-muted))' }}>{(currentPage - 1) * itemsPerPage + i + 1}</td>
                        <td>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span
                              style={
                                isWinterActive
                                  ? {
                                      fontFamily: 'monospace',
                                      fontWeight: 700,
                                      padding: '4px 10px',
                                      borderRadius: '6px',
                                      background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(14, 165, 233, 0.1))',
                                      color: '#7dd3fc',
                                      border: '1px solid rgba(125, 211, 252, 0.45)',
                                      boxShadow: '0 0 10px rgba(56, 189, 248, 0.18)'
                                    }
                                  : {
                                      fontFamily: 'monospace',
                                      fontWeight: 700,
                                      padding: '4px 10px',
                                      borderRadius: '6px',
                                      background: 'rgba(239, 68, 68, 0.14)',
                                      color: '#f87171',
                                      border: '1px solid rgba(239, 68, 68, 0.3)'
                                    }
                              }
                            >
                              {b.ip}
                            </span>
                            {isWinterActive && (
                              <span
                                title="Узел заморожен на периметре FortiGate NGFW"
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '999px',
                                  background: 'rgba(56, 189, 248, 0.15)',
                                  border: '1px solid rgba(56, 189, 248, 0.35)',
                                  color: '#bae6fd'
                                }}
                              >
                                🧊 Заморожен
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{b.fortigateGroup || b.group || 'Malicious IP.s KZ-CERT Pulse_1'}</td>
                        <td>{new Date(b.validFrom || b.bannedAt).toLocaleString('ru-RU')}</td>
                        <td>
                          {b.isPermanent ? (
                            <span style={{ color: '#ef4444', fontWeight: 700 }}>Бессрочно</span>
                          ) : b.expiresAt ? (
                            new Date(b.expiresAt).toLocaleString('ru-RU')
                          ) : (
                            '90 дней'
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {isManagerOrAdmin && (
                            <div style={{ display: 'inline-flex', gap: '8px', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => handleMoveToWhitelist(b.ip)}
                                title="Разблокировать этот IP и сразу добавить в Белый список исключений"
                                style={{ padding: '5px 10px', fontSize: '0.76rem', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)' }}
                              >
                                <ShieldCheck size={14} />
                                <span>В исключения</span>
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                title="Разблокировать и удалить"
                                onClick={() => handleUnban(b.ip)}
                                style={{ padding: '5px 10px', fontSize: '0.76rem', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderTop: '1px solid var(--border-color)' }}>
                  <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-secondary))' }}>
                    Показано {(currentPage - 1) * itemsPerPage + 1} – {Math.min(currentPage * itemsPerPage, filteredBans.length)} из {filteredBans.length}
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      className="btn-secondary"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      style={{ padding: '6px 14px', fontSize: '0.84rem' }}
                    >
                      Назад
                    </button>
                    <button
                      className="btn-secondary"
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      style={{ padding: '6px 14px', fontSize: '0.84rem' }}
                    >
                      Вперёд
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 2: WHITELIST / EXCLUSIONS */}
      {subTab === 'whitelist' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Custom User Exclusions */}
          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'hsl(var(--text-primary))' }}>
                  🛡️ Пользовательские исключения (Белый список организации)
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'hsl(var(--text-secondary))' }}>
                  Сюда можно добавлять внешние белые IP ЕНПФ, подсети партнёров (CIDR / маски), домены или e-mail адреса сервисных рассылок.
                </p>
              </div>
            </div>

            {filteredWhitelist.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: 'hsl(var(--text-secondary))', fontSize: '0.9rem' }}>
                Пользовательских исключений пока нет. Нажмите <strong>«+ Добавить исключение»</strong>, чтобы защитить внешний IP, подсеть, домен или почту отправителя.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="users-admin-table" style={{ minWidth: '800px', fontSize: '0.86rem' }}>
                  <thead>
                    <tr>
                      <th>Тип</th>
                      <th>Значение (IP / CIDR / Домен / Почта)</th>
                      <th>Комментарий / Описание</th>
                      <th>Кто добавил</th>
                      <th>Дата</th>
                      <th style={{ textAlign: 'right' }}>Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWhitelist.map(entry => {
                      const badge = getTypeBadge(entry.type);
                      return (
                        <tr key={entry.id}>
                          <td>
                            <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700, color: badge.color, background: badge.bg }}>
                              {badge.label}
                            </span>
                          </td>
                          <td>
                            <strong style={{ fontFamily: 'monospace', fontSize: '0.9rem', color: 'hsl(var(--text-primary))' }}>
                              {entry.value}
                            </strong>
                          </td>
                          <td style={{ color: 'hsl(var(--text-secondary))' }}>{entry.comment || '—'}</td>
                          <td>{entry.addedBy || 'Администратор'}</td>
                          <td style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
                            {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString('ru-RU') : '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {isManagerOrAdmin && (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => handleRemoveWhitelistEntry(entry)}
                                title="Удалить из исключений"
                                style={{ padding: '5px 10px', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Built-in Immutable System Protections */}
          <div style={{ background: 'hsl(var(--bg-secondary))', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '14px', padding: '18px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Lock size={17} style={{ color: '#10b981' }} />
              <h4 style={{ margin: 0, fontSize: '0.96rem', color: 'hsl(var(--text-primary))' }}>
                Встроенные системные исключения (Включены постоянно для защиты инфраструктуры)
              </h4>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '10px' }}>
              {builtInExclusions.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'hsl(var(--bg-tertiary))',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981', fontSize: '0.86rem' }}>
                    ✓ {item.value}
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))' }}>
                    {item.comment}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD WHITELIST EXCLUSION */}
      {isWhitelistModalOpen && (
        <div className="admin-modal-overlay" onClick={() => !isAddingWhitelist && setIsWhitelistModalOpen(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <h3 className="admin-modal-title">
              <ShieldCheck size={22} style={{ color: '#10b981' }} />
              <span>Добавить исключение в Белый список</span>
            </h3>
            <form onSubmit={handleAddWhitelistEntry} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label>IP-адрес, подсеть CIDR, маска, домен или почта отправителя *</label>
                <input
                  type="text"
                  className="input-field"
                  value={newWhitelistValue}
                  onChange={e => setNewWhitelistValue(e.target.value)}
                  placeholder="Примеры: 89.218.40.15  или  212.154.160.0/24  или  172.31.*.*  или  tenable@enpf.kz"
                  required
                  autoFocus
                  style={{ fontFamily: 'monospace' }}
                />
                <span className="help-text">
                  Поддерживаются одиночные IP, подсети <code>/24</code>, маски со звездочкой <code>89.218.*.*</code>, диапазоны <code>89.218.1.1-50</code>, домены (<code>egov.kz</code>) и адреса почты (письма от них не будут запускать авто-бан). Если этот IP уже был случайно заблокирован — он сразу автоматически разблокируется!
                </span>
              </div>

              <div className="form-group">
                <label>Комментарий / Чей это ресурс</label>
                <input
                  type="text"
                  className="input-field"
                  value={newWhitelistComment}
                  onChange={e => setNewWhitelistComment(e.target.value)}
                  placeholder="Например: Внешний белый IP шлюза ЕНПФ / Сервер гос. органа / Почта сканера"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsWhitelistModalOpen(false)}
                  disabled={isAddingWhitelist}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isAddingWhitelist || !newWhitelistValue.trim()}
                >
                  {isAddingWhitelist ? 'Сохранение...' : '🛡️ Добавить в исключения'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANUAL BAN IP */}
      {isAddModalOpen && (
        <div className="admin-modal-overlay" onClick={() => !isAdding && setIsAddModalOpen(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <h3 className="admin-modal-title">
              <ShieldAlert size={22} style={{ color: '#ef4444' }} />
              <span>Ручная блокировка внешнего IP на FortiGate</span>
            </h3>
            <form onSubmit={handleAddIndicator} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label>Внешний IP-адрес злоумышленника *</label>
                <input
                  type="text"
                  className="input-field"
                  value={newIndicatorIp}
                  onChange={e => setNewIndicatorIp(e.target.value)}
                  placeholder="Например: 185.220.101.45"
                  required
                  autoFocus
                  style={{ fontFamily: 'monospace' }}
                />
                <span className="help-text">Локальные корпоративные адреса и адреса из Белого списка защищены от блокировки.</span>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={newIndicatorPermanent}
                  onChange={e => setNewIndicatorPermanent(e.target.checked)}
                  style={{ width: '17px', height: '17px' }}
                />
                <span>Бессрочная блокировка (в группу Permanent)</span>
              </label>

              {!newIndicatorPermanent && (
                <div className="form-group">
                  <label>Действует до</label>
                  <input
                    type="date"
                    className="input-field"
                    value={newIndicatorValidTo}
                    onChange={e => setNewIndicatorValidTo(e.target.value)}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isAdding}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isAdding || !newIndicatorIp.trim()}
                >
                  {isAdding ? 'Отправка на FortiGate...' : '🔒 Заблокировать IP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
