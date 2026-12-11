import { saveCollection } from '../db.js';
import express from 'express';
import {
  banIpAddress,
  unbanIpAddress,
  allocateFortigateGroup,
  isProtectedIp,
  normalizeWhitelistEntries,
  getFortigateQueueStatus
} from '../services/fortigateService.js';

const DEFAULT_TEMP_GROUPS = [
  'Malicious IP.s KZ-CERT Pulse_1',
  'Malicious IP.s KZ-CERT Pulse_2',
  'Malicious IP.s KZ-CERT Pulse_3'
];

const BUILT_IN_EXCLUSIONS = [
  { value: '10.0.0.0/8', type: 'cidr', comment: 'Внутренняя сеть RFC 1918 & Docker (системная защита)' },
  { value: '172.16.0.0/12', type: 'cidr', comment: 'Корпоративная инфраструктура 172.16.x.x – 172.31.x.x (включая Pulse 172.31.71.55 и FortiGate)' },
  { value: '192.168.0.0/16', type: 'cidr', comment: 'Локальная сеть RFC 1918 (системная защита)' },
  { value: '127.0.0.0/8', type: 'cidr', comment: 'Loopback интерфейс (системная защита)' },
  { value: '1.1.1.1, 8.8.8.8, 9.9.9.9', type: 'ip', comment: 'Глобальные корневые DNS-резолверы' },
  { value: '*.enpf.kz / pulse@enpf.kz', type: 'domain', comment: 'Домен компании и собственные системные уведомления Pulse / Aria Ops' }
];

function computeGroupCapacities(bannedIps = []) {
  const capacities = {};
  for (const item of bannedIps) {
    const grp = item.fortigateGroup || 'Malicious IP.s KZ-CERT Pulse_1';
    capacities[grp] = (capacities[grp] || 0) + 1;
  }
  return capacities;
}

function getWorkspaceFgSettings(dbData, workspaceId) {
  if (!dbData.fortigateSettings) dbData.fortigateSettings = {};
  if (workspaceId && dbData.fortigateSettings[workspaceId]) {
    return dbData.fortigateSettings[workspaceId];
  }
  return dbData.fortigateSettings['WS-1'] || dbData.fortigateSettings || {};
}

function saveWorkspaceFgSettings(dbData, workspaceId, updatedObj) {
  if (!dbData.fortigateSettings) dbData.fortigateSettings = {};
  if (workspaceId) {
    dbData.fortigateSettings[workspaceId] = updatedObj;
  } else {
    dbData.fortigateSettings = { ...dbData.fortigateSettings, ...updatedObj };
  }
  if (dbData.fortigateSettings['WS-1'] || !workspaceId || workspaceId === 'WS-1') {
    dbData.fortigateSettings['WS-1'] = updatedObj;
  }
}

export default function createFortigateRouter(requireAuth, requireAdmin) {
  const router = express.Router();

  router.get('/settings', requireAdmin, async (req, res) => {
    const { workspaceId } = req.query;
    const rawSettings = getWorkspaceFgSettings(req.dbData, workspaceId);

    const tempGroups = (Array.isArray(rawSettings.tempGroups) && rawSettings.tempGroups.length > 0)
      ? rawSettings.tempGroups
      : DEFAULT_TEMP_GROUPS;

    const whitelistEntries = normalizeWhitelistEntries(rawSettings);
    const whitelistIps = whitelistEntries.map(e => e.value);

    res.json({
      enabled: !!rawSettings.enabled,
      autoBanEnabled: !!rawSettings.autoBanEnabled,
      banUrl: rawSettings.banUrl || '',
      unbanUrl: rawSettings.unbanUrl || '',
      banDurationDays: rawSettings.banDurationDays || 90,
      addressGroup: rawSettings.addressGroup || DEFAULT_TEMP_GROUPS[0],
      tempGroups,
      permGroup: rawSettings.permGroup || 'Pulse_Perm',
      maxPerGroup: rawSettings.maxPerGroup || 600,
      whitelistIps,
      whitelistEntries,
      groupCapacities: computeGroupCapacities(req.dbData.bannedIps || []),
      apiToken: rawSettings.apiToken ? '********' : ''
    });
  });

  router.post('/settings', requireAdmin, async (req, res) => {
    const { workspaceId, groupCapacities, ...updates } = req.body || {};
    const current = getWorkspaceFgSettings(req.dbData, workspaceId);

    const isMaskedOrEmpty =
      updates.apiToken === '********' ||
      updates.apiToken === '••••••••' ||
      /^[•\*]+$/.test(updates.apiToken || '') ||
      (!updates.apiToken && current.apiToken);
    const apiToken = isMaskedOrEmpty ? current.apiToken : updates.apiToken;

    let whitelistEntries = normalizeWhitelistEntries(current);
    if (Array.isArray(updates.whitelistEntries)) {
      whitelistEntries = normalizeWhitelistEntries({ whitelistEntries: updates.whitelistEntries });
    } else if (updates.whitelistIps !== undefined) {
      const incoming = Array.isArray(updates.whitelistIps)
        ? updates.whitelistIps
        : String(updates.whitelistIps).split(',').map(s => s.trim()).filter(Boolean);
      const existingMap = new Map(whitelistEntries.map(e => [e.value.toLowerCase(), e]));
      whitelistEntries = incoming.map(val => {
        const cleanVal = String(val).trim();
        return existingMap.get(cleanVal.toLowerCase()) || {
          id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          value: cleanVal,
          type: cleanVal.includes('@') ? 'email' : /[a-zA-Z]/.test(cleanVal) ? 'domain' : cleanVal.includes('/') || cleanVal.includes('*') || cleanVal.includes('-') ? 'cidr' : 'ip',
          comment: 'Добавлено в настройках FortiGate',
          addedBy: req.currentUser?.name || 'Администратор',
          createdAt: new Date().toISOString()
        };
      });
    }

    const merged = {
      ...current,
      ...updates,
      tempGroups: (Array.isArray(updates.tempGroups) && updates.tempGroups.length > 0)
        ? updates.tempGroups
        : (current.tempGroups || DEFAULT_TEMP_GROUPS),
      permGroup: updates.permGroup || current.permGroup || 'Pulse_Perm',
      maxPerGroup: Number(updates.maxPerGroup) || current.maxPerGroup || 600,
      whitelistEntries,
      whitelistIps: whitelistEntries.map(e => e.value),
      apiToken
    };

    saveWorkspaceFgSettings(req.dbData, workspaceId, merged);
    await saveCollection('fortigateSettings', req.dbData.fortigateSettings);

    res.json({
      success: true,
      settings: {
        ...merged,
        groupCapacities: computeGroupCapacities(req.dbData.bannedIps || []),
        apiToken: merged.apiToken ? '********' : ''
      }
    });
  });

  // --- WHITELIST / EXCLUSIONS CRUD ---
  router.get('/whitelist', requireAuth, async (req, res) => {
    const { workspaceId } = req.query;
    const current = getWorkspaceFgSettings(req.dbData, workspaceId);
    const entries = normalizeWhitelistEntries(current);
    res.json({
      success: true,
      whitelistEntries: entries,
      builtInExclusions: BUILT_IN_EXCLUSIONS
    });
  });

  router.post('/whitelist', requireAuth, async (req, res) => {
    if (req.currentUser?.roleType !== 'admin' && req.currentUser?.roleType !== 'manager') {
      return res.status(403).json({ success: false, error: 'Добавлять исключения могут только администраторы и руководители' });
    }
    const { value, comment, workspaceId } = req.body || {};
    const cleanValue = String(value || '').trim();
    if (!cleanValue) {
      return res.status(400).json({ success: false, error: 'Укажите IP-адрес, подсеть (CIDR), домен или e-mail для исключения' });
    }

    const current = getWorkspaceFgSettings(req.dbData, workspaceId);
    const entries = normalizeWhitelistEntries(current);

    if (entries.some(e => e.value.toLowerCase() === cleanValue.toLowerCase())) {
      return res.status(400).json({ success: false, error: `"${cleanValue}" уже находится в списке исключений` });
    }

    const inferredType = cleanValue.includes('@')
      ? 'email'
      : /[a-zA-Z]/.test(cleanValue)
        ? 'domain'
        : (cleanValue.includes('/') || cleanValue.includes('*') || cleanValue.includes('-'))
          ? 'cidr'
          : 'ip';

    const newEntry = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      value: cleanValue,
      type: inferredType,
      comment: String(comment || '').trim(),
      addedBy: req.currentUser?.name || req.currentUser?.login || 'Администратор',
      createdAt: new Date().toISOString()
    };

    const nextEntries = [newEntry, ...entries];
    const updatedSettings = {
      ...current,
      whitelistEntries: nextEntries,
      whitelistIps: nextEntries.map(e => e.value)
    };

    saveWorkspaceFgSettings(req.dbData, workspaceId, updatedSettings);
    await saveCollection('fortigateSettings', req.dbData.fortigateSettings);

    // Если среди уже заблокированных IP есть адреса, подпадающие под новое исключение — сразу разбаниваем и очищаем!
    let autoUnbannedIps = [];
    if (Array.isArray(req.dbData.bannedIps) && req.dbData.bannedIps.length > 0) {
      const matchedBans = req.dbData.bannedIps.filter(b => isProtectedIp(b.ip, nextEntries).protected);
      if (matchedBans.length > 0) {
        for (const rec of matchedBans) {
          if (updatedSettings.enabled && updatedSettings.unbanUrl) {
            await unbanIpAddress(updatedSettings, rec.ip, rec.fortigateGroup || DEFAULT_TEMP_GROUPS[0]);
          }
          autoUnbannedIps.push(rec.ip);
        }
        req.dbData.bannedIps = req.dbData.bannedIps.filter(b => !isProtectedIp(b.ip, nextEntries).protected);
        await saveCollection('bannedIps', req.dbData.bannedIps);
      }
    }

    console.log(`🛡️ [FortiGate Whitelist] Добавлено исключение "${cleanValue}" (${newEntry.addedBy}). Авто-разбанено: ${autoUnbannedIps.length}`);
    res.json({
      success: true,
      entry: newEntry,
      whitelistEntries: nextEntries,
      autoUnbannedIps
    });
  });

  router.delete('/whitelist/:id', requireAuth, async (req, res) => {
    if (req.currentUser?.roleType !== 'admin' && req.currentUser?.roleType !== 'manager') {
      return res.status(403).json({ success: false, error: 'Удалять исключения могут только администраторы и руководители' });
    }
    const { id } = req.params;
    const { workspaceId } = req.query;
    const current = getWorkspaceFgSettings(req.dbData, workspaceId);
    const entries = normalizeWhitelistEntries(current);
    const nextEntries = entries.filter(e => e.id !== id && e.value !== id);

    const updatedSettings = {
      ...current,
      whitelistEntries: nextEntries,
      whitelistIps: nextEntries.map(e => e.value)
    };

    saveWorkspaceFgSettings(req.dbData, workspaceId, updatedSettings);
    await saveCollection('fortigateSettings', req.dbData.fortigateSettings);

    res.json({ success: true, whitelistEntries: nextEntries });
  });

  router.post('/test', requireAdmin, async (req, res) => {
    const { workspaceId } = req.body || {};
    const current = getWorkspaceFgSettings(req.dbData, workspaceId);
    if (!current.enabled || !current.banUrl || !current.apiToken) {
      return res.status(400).json({ success: false, error: 'Интеграция не настроена или нет URL/токена.' });
    }
    try {
      const testIp = '203.0.113.1';
      const testGroup = (Array.isArray(current.tempGroups) && current.tempGroups[0]) || current.permGroup || DEFAULT_TEMP_GROUPS[0];
      const success = await banIpAddress(current, testIp, testGroup, { isConnectionTest: true });
      if (success) {
        if (current.unbanUrl) {
          await unbanIpAddress(current, testIp, testGroup);
        }
        res.json({ success: true, message: `Тестовый IP ${testIp} заблокирован (группа: ${testGroup}) и разблокирован в FortiGate.` });
      } else {
        res.status(500).json({ success: false, error: 'FortiGate вернул ошибку при блокировке.' });
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/banned-ips', requireAuth, async (req, res) => {
    res.json({
      success: true,
      bannedIps: req.dbData.bannedIps || [],
      queueStatus: getFortigateQueueStatus()
    });
  });

  router.post('/resync', requireAuth, async (req, res) => {
    if (req.currentUser?.roleType !== 'admin' && req.currentUser?.roleType !== 'manager') {
      return res.status(403).json({ success: false, error: 'Синхронизировать IP могут только администраторы и руководители' });
    }
    const { workspaceId } = req.body || {};
    const settings = getWorkspaceFgSettings(req.dbData, workspaceId);
    if (!settings.enabled || !settings.banUrl || !settings.apiToken) {
      return res.status(400).json({ success: false, error: 'Интеграция с FortiGate выключена или не задан Webhook URL / Token' });
    }
    const currentQueue = getFortigateQueueStatus();
    if (currentQueue.active) {
      return res.status(400).json({ success: false, error: `Очередь отправки в FortiGate уже работает (осталось ${currentQueue.pending} IP). Дождитесь завершения.` });
    }

    const whitelist = normalizeWhitelistEntries(settings);
    const validRecords = (req.dbData.bannedIps || []).filter(b => b && b.ip && !isProtectedIp(b.ip, whitelist).protected);
    if (validRecords.length === 0) {
      return res.json({ success: true, queuedCount: 0, message: 'Список внешних IP для синхронизации пуст.' });
    }

    // Запускаем фоновую последовательную отправку через очередь (1.6 сек между IP)
    (async () => {
      console.log(`🔄 [FortiGate Resync] Старт досылки ${validRecords.length} IP-адресов в FortiGate через последовательную очередь...`);
      let delivered = 0;
      for (const rec of validRecords) {
        const grp = rec.fortigateGroup || allocateFortigateGroup(req.dbData.bannedIps || [], rec.isPermanent, settings);
        const ok = await banIpAddress({ ...settings, whitelistIps: whitelist }, rec.ip, grp);
        if (ok) delivered++;
      }
      console.log(`✅ [FortiGate Resync] Синхронизация завершена: успешно доставлено ${delivered} из ${validRecords.length} IP.`);
    })();

    res.json({
      success: true,
      queuedCount: validRecords.length,
      estimatedSeconds: Math.ceil(validRecords.length * 1.6),
      message: `Запущена последовательная досылка ${validRecords.length} IP в FortiGate (интервал 1.6 сек, ~${Math.ceil(validRecords.length * 1.6)} сек).`
    });
  });

  router.post('/ban', requireAuth, async (req, res) => {
    if (req.currentUser?.roleType !== 'admin' && req.currentUser?.roleType !== 'manager') {
      return res.status(403).json({ success: false, error: 'Блокировать IP могут только администраторы и руководители' });
    }
    const { ip, expiresAt, isPermanent, workspaceId } = req.body;
    if (!ip) return res.status(400).json({ success: false, error: 'IP адрес не указан' });
    const settings = getWorkspaceFgSettings(req.dbData, workspaceId);
    const whitelist = normalizeWhitelistEntries(settings);

    const protectionCheck = isProtectedIp(ip, whitelist);
    if (protectionCheck.protected) {
      return res.status(400).json({
        success: false,
        error: `🛡️ Защита от самоблокировки: запрещено блокировать IP ${ip} — ${protectionCheck.reason}`
      });
    }

    try {
      let success = true;
      const assignedGroup = allocateFortigateGroup(req.dbData.bannedIps || [], isPermanent, settings);
      if (settings.enabled && settings.banUrl) {
        success = await banIpAddress({ ...settings, whitelistIps: whitelist }, ip, assignedGroup);
      }

      if (success) {
        if (!req.dbData.bannedIps) req.dbData.bannedIps = [];
        req.dbData.bannedIps = req.dbData.bannedIps.filter(b => b.ip !== ip);

        let finalExpiresAt = expiresAt;
        if (isPermanent) {
          finalExpiresAt = Date.now() + 100 * 365 * 24 * 60 * 60 * 1000;
        } else if (!finalExpiresAt) {
          const banDuration = settings.banDurationDays || 90;
          finalExpiresAt = Date.now() + (banDuration * 24 * 60 * 60 * 1000);
        }

        const newBan = { ip, bannedAt: Date.now(), expiresAt: finalExpiresAt, isPermanent: !!isPermanent, fortigateGroup: assignedGroup };
        req.dbData.bannedIps.push(newBan);
        await saveCollection('bannedIps', req.dbData.bannedIps);

        res.json({ success: true, message: `IP ${ip} успешно заблокирован (группа: ${assignedGroup})`, banRecord: newBan });
      } else {
        res.status(500).json({ success: false, error: 'FortiGate вернул ошибку при блокировке' });
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/unban', requireAuth, async (req, res) => {
    if (req.currentUser?.roleType !== 'admin' && req.currentUser?.roleType !== 'manager') {
      return res.status(403).json({ success: false, error: 'Разблокировать IP могут только администраторы и руководители' });
    }
    const { ip, workspaceId, forceLocal } = req.body;
    if (!ip) return res.status(400).json({ success: false, error: 'IP адрес не указан' });
    const settings = getWorkspaceFgSettings(req.dbData, workspaceId);
    const whitelist = normalizeWhitelistEntries(settings);

    try {
      let fgUnbanned = true;
      const banRecord = (req.dbData.bannedIps || []).find(b => b.ip === ip);
      const groupToUnban = banRecord?.fortigateGroup || DEFAULT_TEMP_GROUPS[0];
      if (settings.enabled && settings.unbanUrl) {
        fgUnbanned = await unbanIpAddress(settings, ip, groupToUnban);
      }

      if (fgUnbanned || forceLocal || isProtectedIp(ip, whitelist).protected) {
        if (req.dbData.bannedIps) {
          req.dbData.bannedIps = req.dbData.bannedIps.filter(b => b.ip !== ip);
          await saveCollection('bannedIps', req.dbData.bannedIps);
        }
        res.json({
          success: true,
          message: fgUnbanned
            ? `IP ${ip} успешно разблокирован`
            : `IP ${ip} удален из таблицы Pulse (проверьте удаление объекта в консоли FortiGate)`
        });
      } else {
        res.status(500).json({ success: false, error: 'FortiGate вернул ошибку при разблокировке' });
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
