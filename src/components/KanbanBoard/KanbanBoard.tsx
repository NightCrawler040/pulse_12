import React from 'react';
import { DragDropContext, type DropResult } from '@hello-pangea/dnd';
import { useTaskContext } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { KanbanColumn } from './KanbanColumn';
import type { Status } from '../../types';
import confetti from 'canvas-confetti';
import { Download, Filter, List, LayoutGrid, Layers } from 'lucide-react';
import { ListView } from './ListView';
import './KanbanBoard.css';

interface KanbanBoardProps {
  onOpenNewTaskModalWithStatus: (status: Status) => void;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ onOpenNewTaskModalWithStatus }) => {
  const [viewMode, setViewMode] = React.useState<'kanban' | 'list'>('kanban');
  const { 
    columns, 
    filteredTasks, 
    tasks,
    sprints,
    activeSprintId,
    setActiveSprintId,
    users, 
    moveTask, 
    setActiveTaskModalId,
    filters,
    setFilters,
    groups,
    globalSettings
  } = useTaskContext();

  const { currentUser, isAdmin, isManagerOrAdmin } = useAuth();

  // Exclude archived sprints from the main active board selector
  const nonArchivedSprints = React.useMemo(() => {
    return sprints.filter(s => !s.isArchived);
  }, [sprints]);

  const archivedSprintIds = React.useMemo(() => {
    return new Set(sprints.filter(s => s.isArchived).map(s => s.id));
  }, [sprints]);

  const currentSprint = React.useMemo(() => {
    if (activeSprintId && activeSprintId !== 'all' && activeSprintId !== 'unassigned') {
      return sprints.find(s => s.id === activeSprintId);
    }
    return nonArchivedSprints.find(s => s.isActive) || nonArchivedSprints[0] || null;
  }, [sprints, nonArchivedSprints, activeSprintId]);

  const sprintStats = React.useMemo(() => {
    if (!currentSprint) return null;
    const now = new Date();
    const end = new Date(currentSprint.endDate);
    const diffTime = end.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    const sprintTasks = tasks.filter(t => t.sprintId === currentSprint.id);
    const completedTasks = sprintTasks.filter(t => t.status === 'done');
    const totalPoints = sprintTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedPoints = completedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const progressPercent = sprintTasks.length > 0 ? Math.round((completedTasks.length / sprintTasks.length) * 100) : 0;

    return { diffDays, sprintTasksCount: sprintTasks.length, completedTasksCount: completedTasks.length, totalPoints, completedPoints, progressPercent };
  }, [currentSprint, tasks]);

  const displayTasks = React.useMemo(() => {
    return filteredTasks.filter(task => {
      // 1. Never show tasks from archived sprints on the main board unless explicitly viewing that sprint
      if (task.sprintId && archivedSprintIds.has(task.sprintId) && activeSprintId !== task.sprintId) {
        return false;
      }

      // 2. Filter by selected board sprint mode
      if (activeSprintId === 'unassigned') {
        if (task.sprintId && task.sprintId !== 'unassigned') return false;
      } else if (activeSprintId && activeSprintId !== 'all') {
        if (task.sprintId !== activeSprintId) return false;
      } else if (activeSprintId === 'all' && currentSprint) {
        // Default: show active sprint tasks + operational tasks without a sprint, never mixing other sprints
        if (task.sprintId && task.sprintId !== 'unassigned' && task.sprintId !== currentSprint.id) {
          return false;
        }
      }

      const shouldFilterByMe = (!isManagerOrAdmin && currentUser) || (isManagerOrAdmin && currentUser && filters.myTasksOnly);
      if (shouldFilterByMe) {
        const isAssignee = task.assigneeId === currentUser.id;
        const inGroup = task.assigneeGroupId && Array.isArray(groups) ? groups.some(g => g.id === task.assigneeGroupId && Array.isArray(g.memberIds) && g.memberIds.includes(currentUser?.id)) : false;
        const isCommenter = Array.isArray(task.comments) ? task.comments.some(c => c.userId === currentUser?.id) : false;
        const isCreator = task.creatorId === currentUser.id;
        if (!isAssignee && !inGroup && !isCommenter && !isCreator) {
          return false;
        }
      }
      return true;
    });
  }, [filteredTasks, filters.myTasksOnly, currentUser, groups, isAdmin, isManagerOrAdmin, activeSprintId, currentSprint, archivedSprintIds]);

  const handleDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    const newStatus = destination.droppableId as Status;
    moveTask(draggableId, newStatus);

    if (newStatus === 'done' && source.droppableId !== 'done') {
      const isWinter = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;
      if (isWinter) {
        confetti({
          particleCount: 90,
          spread: 85,
          origin: { y: 0.6 },
          shapes: ['star', 'circle'],
          colors: ['#FBBF24', '#E0F2FE', '#38BDF8', '#10B981', '#FFFFFF']
        });
      } else {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#10B981', '#3B82F6', '#A855F7', '#F59E0B']
        });
      }
    }
  };

  const handleExportExcel = () => {
    const headers = ['ID', 'Название', 'Статус', 'Приоритет', 'Исполнитель', 'Story Points', 'Оценка (ч)', 'Затрачено (ч)', 'Теги'];
    let tableHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8" /></head><body><table border="1"><thead><tr>`;
    headers.forEach(h => { tableHtml += `<th>${h}</th>`; });
    tableHtml += `</tr></thead><tbody>`;

    displayTasks.forEach(t => {
      const assignee = users.find(u => u.id === t.assigneeId)?.name || 'Не назначен';
      tableHtml += `<tr>`;
      tableHtml += `<td>${t.id}</td>`;
      tableHtml += `<td>${t.title}</td>`;
      tableHtml += `<td>${t.status}</td>`;
      tableHtml += `<td>${t.priority}</td>`;
      tableHtml += `<td>${assignee}</td>`;
      tableHtml += `<td>${t.storyPoints || 0}</td>`;
      tableHtml += `<td>${t.estimatedHours || 0}</td>`;
      tableHtml += `<td>${t.loggedHours || 0}</td>`;
      tableHtml += `<td>${(t.tags || []).join(', ')}</td>`;
      tableHtml += `</tr>`;
    });
    tableHtml += `</tbody></table></body></html>`;

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `pulse12_tasks_${new Date().toISOString().slice(0,10)}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="kanban-board-container">
      {/* Board Top Toolbar: Sprint Selector, Priority Filter & Excel Export */}
      <div className="board-top-toolbar">
        <div className="board-toolbar-left" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Layers size={16} style={{ color: 'hsl(var(--primary))' }} />
            <span className="toolbar-label">Итерация:</span>
            <select
              value={activeSprintId}
              onChange={e => setActiveSprintId(e.target.value)}
              className="toolbar-select"
              style={{ fontWeight: 600 }}
            >
              <option value="all">
                🚀 {currentSprint ? `Текущий: ${currentSprint.name}` : 'Активные задачи'}
              </option>
              {nonArchivedSprints.map(sp => (
                <option key={sp.id} value={sp.id}>
                  {sp.isActive ? '🔥 ' : '📅 '}{sp.name}
                </option>
              ))}
              <option value="unassigned">📋 Оперативные задачи (Вне спринта)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={16} style={{ color: 'hsl(var(--primary))' }} />
            <span className="toolbar-label">Приоритет:</span>
            <select
              value={filters.priority}
              onChange={e => setFilters(prev => ({ ...prev, priority: e.target.value as any }))}
              className="toolbar-select"
            >
              <option value="all">⭐ Все приоритеты</option>
              <option value="urgent">🔥 Срочно!</option>
              <option value="high">🔴 Высокий</option>
              <option value="medium">🟡 Средний</option>
              <option value="low">🔵 Низкий</option>
            </select>
          </div>

          {isManagerOrAdmin && (
            <button
              className="btn-secondary"
              onClick={() => setFilters(prev => ({ ...prev, myTasksOnly: !prev.myTasksOnly }))}
              title="Показать только задачи, где вы назначены"
              style={{
                background: filters.myTasksOnly ? 'hsl(var(--primary))' : 'hsl(var(--bg-secondary))',
                color: filters.myTasksOnly ? '#fff' : 'inherit',
                borderColor: filters.myTasksOnly ? 'hsl(var(--primary))' : 'var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              <span>{filters.myTasksOnly ? 'Только мои' : 'Все задачи'}</span>
            </button>
          )}
        </div>

        <div className="board-toolbar-right" style={{ display: 'flex', gap: '10px' }}>
          <div className="view-mode-toggle" style={{ display: 'flex', background: 'hsl(var(--bg-secondary))', border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
            <button onClick={() => setViewMode('kanban')} style={{ padding: '6px 12px', background: viewMode === 'kanban' ? 'hsl(var(--primary))' : 'transparent', color: viewMode === 'kanban' ? '#fff' : 'hsl(var(--text-secondary))', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
              <LayoutGrid size={14} /> Kanban
            </button>
            <button onClick={() => setViewMode('list')} style={{ padding: '6px 12px', background: viewMode === 'list' ? 'hsl(var(--primary))' : 'transparent', color: viewMode === 'list' ? '#fff' : 'hsl(var(--text-secondary))', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
              <List size={14} /> List
            </button>
          </div>
          <button
            className="btn-secondary export-excel-btn"
            onClick={handleExportExcel}
            title="Выгрузить текущий спринт / задачи в Excel"
          >
            <Download size={16} />
            <span>📥 Выгрузить в Excel / CSV</span>
          </button>
        </div>
      </div>

      {currentSprint && sprintStats && activeSprintId !== 'unassigned' && (
        <div style={{
          background: 'hsl(var(--bg-secondary))',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '16px 20px',
          margin: '0 0 20px 0',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 300px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.4rem' }}>🚀</span>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'hsl(var(--text-primary))' }}>
                {currentSprint ? currentSprint.name : 'Нет активного спринта'}
              </h3>
              {currentSprint?.isActive && (
                <span style={{ background: '#10b981', color: 'white', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
                  Активный спринт
                </span>
              )}
              {currentSprint?.isArchived && (
                <span style={{ background: '#64748b', color: 'white', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
                  🗄️ Архивный спринт
                </span>
              )}
              {sprintStats && (
                <span style={{
                  background: sprintStats.diffDays > 2 ? 'rgba(59, 130, 246, 0.15)' : sprintStats.diffDays >= 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: sprintStats.diffDays > 2 ? '#3b82f6' : sprintStats.diffDays >= 0 ? '#f59e0b' : '#ef4444',
                  border: `1px solid ${sprintStats.diffDays > 2 ? '#3b82f6' : sprintStats.diffDays >= 0 ? '#f59e0b' : '#ef4444'}`,
                  padding: '2px 10px',
                  borderRadius: '12px',
                  fontSize: '0.8rem',
                  fontWeight: 600
                }}>
                  ⏳ {sprintStats.diffDays > 0 ? `Осталось дней: ${sprintStats.diffDays}` : sprintStats.diffDays === 0 ? 'Последний день!' : `Завершен (${Math.abs(sprintStats.diffDays)} дн. назад)`}
                </span>
              )}
            </div>
            {currentSprint?.goal && (
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'hsl(var(--text-secondary))', fontStyle: 'italic' }}>
                🎯 <strong>Цель:</strong> {currentSprint?.goal}
              </p>
            )}
          </div>

          {sprintStats && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '240px', flex: '0 1 320px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, color: 'hsl(var(--text-secondary))' }}>
                <span>Прогресс (Burn-down)</span>
                <span style={{ color: 'hsl(var(--primary))' }}>{sprintStats.progressPercent}%</span>
              </div>
              <div style={{ width: '100%', height: '10px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '6px', overflow: 'hidden' }}>
                <div style={{
                  width: `${sprintStats.progressPercent}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #3b82f6 0%, #10b981 100%)',
                  transition: 'width 0.5s ease'
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
                <span>Задачи: <strong>{sprintStats.completedTasksCount} / {sprintStats.sprintTasksCount}</strong></span>
                <span>Story Points: <strong>{sprintStats.completedPoints} / {sprintStats.totalPoints} SP</strong></span>
              </div>
            </div>
          )}
        </div>
      )}

      {viewMode === 'kanban' ? (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="kanban-grid">
            {columns.map((col) => {
              const columnTasks = displayTasks.filter(t => t.status === col.id);
              return (
                <KanbanColumn
                  key={col.id}
                  column={col}
                  tasks={columnTasks}
                  users={users}
                  groups={groups}
                  onCardClick={(taskId) => setActiveTaskModalId(taskId)}
                  onAddTaskToColumn={(status) => onOpenNewTaskModalWithStatus(status)}
                />
              );
            })}
          </div>
        </DragDropContext>
      ) : (
        <ListView 
          tasks={displayTasks}
          columns={columns}
          users={users}
          onCardClick={(taskId) => setActiveTaskModalId(taskId)}
        />
      )}
    </div>
  );
};
