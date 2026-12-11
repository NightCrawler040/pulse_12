import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import sanitizeHtml from 'sanitize-html';
import { parseHrOrderPDF } from './hrOrderParser.js';
import { saveCollection } from '../db.js';
import { banIpAddress, allocateFortigateGroup, isProtectedIp, normalizeWhitelistEntries, isExcludedDomainOrEmail } from './fortigateService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.join(__dirname, '..', 'data', 'uploads');

let client = null;
let isIntentionalClose = false;
let currentDbData = null;
let currentBroadcast = null;

// Регулярные выражения для парсинга
const IP_REGEX = /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g;
const DNS_DOMAIN_REGEX = /\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:com|net|org|kz|ru|info|biz|gov)\b/gi;
const DNS_QUERY_REGEX = /\b(?:NS|A|AAAA|MX|CNAME|TXT)\s+record\b/gi;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi;
const DATE_REGEX = /\b(\d{2})\.(\d{2})\.(\d{4})\b/g;

// Регулярные выражения для хэшей KATA
const MD5_REGEX = /\b[a-fA-F0-9]{32}\b/g;
const SHA1_REGEX = /\b[a-fA-F0-9]{40}\b/g;
const SHA256_REGEX = /\b[a-fA-F0-9]{64}\b/g;

const getNextNexId = (tasks = []) => {
  let maxIdNum = 2000;
  tasks.forEach(t => {
    const m = t.id && String(t.id).match(/^NEX-(\d+)$/);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num > maxIdNum) maxIdNum = num;
    }
  });
  return `NEX-${maxIdNum + 1}`;
};

/**
 * Очистка префиксов пересылки из темы письма
 */
const cleanSubject = (subject) => {
  if (!subject) return 'Новая задача из почты';
  return subject.replace(/^(?:FW:|Fwd:|Пересл:|TR:)\s*/i, '').trim();
};

/**
 * Поиск оригинального отправителя (кто нажал "Переслать")
 */
const findSender = (mail) => {
  if (mail.from && mail.from.value && mail.from.value.length > 0) {
    return mail.from.value[0].address.toLowerCase();
  }
  return null;
};

/**
 * Обработка одного письма
 */
const processEmail = async (message, uid) => {
  try {
    const parsedMail = await simpleParser(message.source);

    const messageId = parsedMail.messageId;
    if (messageId) {
      if (!currentDbData.processedEmails) currentDbData.processedEmails = [];
      if (currentDbData.processedEmails.includes(messageId)) {
        console.log(`[IMAP] Письмо ${messageId} уже обработано. Пропуск.`);
        return;
      }
    }
    
    const senderEmail = findSender(parsedMail);
    if (!senderEmail) {
      return;
    }

    const rawSubject = String(parsedMail.subject || '').trim();
    const imapOwnUser = String(currentDbData.imapSettings?.user || '').trim().toLowerCase();
    const smtpOwnFrom = String(currentDbData.mailSettings?.from || '').trim().toLowerCase();
    const fgCfgTop = currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings || {};
    const whitelistTop = normalizeWhitelistEntries(fgCfgTop);
    const isSelfNotification =
      (imapOwnUser && senderEmail === imapOwnUser) ||
      (smtpOwnFrom && senderEmail === smtpOwnFrom) ||
      senderEmail.startsWith('aria-ops@') ||
      isExcludedDomainOrEmail(senderEmail, whitelistTop) ||
      /^\[Pulse\]/i.test(rawSubject) ||
      /VMware Aria Operations|Уведомление Pulse/i.test(rawSubject);

    if (isSelfNotification) {
      console.log(`🛡️ [IMAP Guard] Пропуск системного авто-уведомления ("${rawSubject}") от ${senderEmail} (защита от петли и самоблокировки).`);
      if (messageId) {
        if (!currentDbData.processedEmails) currentDbData.processedEmails = [];
        currentDbData.processedEmails.push(messageId);
        if (currentDbData.processedEmails.length > 1000) currentDbData.processedEmails.shift();
        await saveCollection('processedEmails', currentDbData.processedEmails);
      }
      return;
    }
    
    const pulseUser = currentDbData.users?.find(u => 
      u.email && u.email.toLowerCase() === senderEmail
    ) || currentDbData.users?.find(u => 
      u.login && u.login.toLowerCase() === senderEmail
    );

    if (!pulseUser && !senderEmail.endsWith('@enpf.kz')) {
      console.log(`[IMAP] Пропуск письма от ${senderEmail}: пользователь не найден (защита от спама).`);
      return;
    }
    const safePulseUser = pulseUser || { id: 'system', name: senderEmail };

    // ---- HR JML Processing (PDF) ----
    let hrOrderData = null;
    let hrPdfAttachment = null;

    if (parsedMail.attachments && parsedMail.attachments.length > 0) {
      for (const att of parsedMail.attachments) {
        if (att.contentType === 'application/pdf' || (att.filename && att.filename.toLowerCase().endsWith('.pdf'))) {
          try {
            console.log(`[IMAP] Найден PDF-файл ("${att.filename}"), попытка распознать HR-приказ...`);
            const parsedHr = await parseHrOrderPDF(att.content);
            if (parsedHr) {
              console.log(`[IMAP] PDF успешно распознан как приказ: ${parsedHr.type} (${parsedHr.fullName})`);
              hrOrderData = parsedHr;
              hrPdfAttachment = att;
              break;
            } else {
              console.log(`[IMAP] PDF-файл не является HR-приказом.`);
            }
          } catch (e) {
            console.error('[IMAP] Ошибка парсинга PDF приказа:', e);
          }
        }
      }
    }

    if (hrOrderData) {
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const safeFilename = 'hr_order_' + Date.now() + '_' + hrPdfAttachment.filename.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = path.join(UPLOADS_DIR, safeFilename);
      fs.writeFileSync(filePath, hrPdfAttachment.content);
      
      hrOrderData.pdfUrl = '/uploads/' + safeFilename;

      const hrSettings = currentDbData.hrSettings || { workspaceId: 'WS-1', groupId: null };
      const targetWsId = hrSettings.workspaceId || 'WS-1';

      hrOrderData.id = crypto.randomUUID();
      hrOrderData.createdAt = new Date().toISOString();
      hrOrderData.ad = hrOrderData.ad || 'Ожидает';
      hrOrderData.kaspersky = hrOrderData.kaspersky || 'Ожидает';
      hrOrderData.dlp = hrOrderData.dlp || 'Ожидает';
      hrOrderData.staffcop = hrOrderData.staffcop || 'Ожидает';
      hrOrderData.cisco = hrOrderData.cisco || 'Ожидает';
      hrOrderData.statusKaspersky = 'pending';
      hrOrderData.statusDlpDg = 'pending';
      hrOrderData.statusStaffcop = 'pending';
      hrOrderData.statusCisco = 'pending';
      hrOrderData.statusAd = 'pending';
      hrOrderData.isArchived = false;
      hrOrderData.workspaceId = targetWsId;

      if (!currentDbData.hr_orders) currentDbData.hr_orders = [];
      currentDbData.hr_orders.unshift(hrOrderData);
      await saveCollection('hr_orders', currentDbData.hr_orders);

      console.log('[IMAP] Создан новый HR Приказ (JML) в реестре ИБ (без дублирования на Канбан-доске) для', hrOrderData.fullName);

      // MARK EMAIL AS PROCESSED
      if (messageId) {
        if (!currentDbData.processedEmails) currentDbData.processedEmails = [];
        currentDbData.processedEmails.push(messageId);
        if (currentDbData.processedEmails.length > 1000) currentDbData.processedEmails.shift();
        await saveCollection('processedEmails', currentDbData.processedEmails);
      }
      
      // Push notification handling
      if (currentBroadcast) {
        currentBroadcast('hr_orders');
      }
      return;
    }

    let rawHtml = String(parsedMail.html || '') + ' ' + String(parsedMail.textAsHtml || '');
    
    // Defanging: убираем скобки вокруг точек и hXXp, которые часто используют CERT
    rawHtml = rawHtml.replace(/\[\.\]/g, '.').replace(/hxxp/gi, 'http');

    const cleanHtmlText = sanitizeHtml(rawHtml, { allowedTags: [], allowedAttributes: {} });
    const bodyText = String(parsedMail.text || '').replace(/\[\.\]/g, '.').replace(/hxxp/gi, 'http') + ' ' + cleanHtmlText;

    const rawFoundIps = bodyText.match(IP_REGEX) || [];
    const fgCfgForFilter = currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings || {};
    const whitelistForFilter = normalizeWhitelistEntries(fgCfgForFilter);
    const skippedInternalIps = [];
    const foundIps = [...new Set(rawFoundIps)].filter(ip => {
      const check = isProtectedIp(ip, whitelistForFilter);
      if (check.protected) {
        skippedInternalIps.push(ip);
        return false;
      }
      return true;
    });
    if (skippedInternalIps.length > 0) {
      console.warn(`🛡️ [SOAR Guard] Исключены внутренние/защищенные IP из письма (${skippedInternalIps.join(', ')}) — защита от самоблокировки!`);
    }

    const foundDomains = (bodyText.match(DNS_DOMAIN_REGEX) || []).filter(d => !/enpf\.kz$/i.test(d) && !isExcludedDomainOrEmail(d, whitelistForFilter));
    const foundDnsQueries = bodyText.match(DNS_QUERY_REGEX) || [];
    const foundEmails = (bodyText.match(EMAIL_REGEX) || []).filter(e => !isExcludedDomainOrEmail(e, whitelistForFilter));
    
    const foundMd5 = bodyText.match(MD5_REGEX) || [];
    const foundSha1 = bodyText.match(SHA1_REGEX) || [];
    const foundSha256 = bodyText.match(SHA256_REGEX) || [];
    
    const senderDomain = senderEmail.split('@')[1];
    let allIndicators = [...new Set([...foundIps, ...foundDomains, ...foundDnsQueries, ...foundEmails, ...foundMd5, ...foundSha1, ...foundSha256])];
    
    if (senderDomain) {
       allIndicators = allIndicators.filter(ind => !ind.toLowerCase().includes(senderDomain));
    }

    if (allIndicators.length === 0) {
      console.log(`[IMAP] Пропуск письма от ${senderEmail}: не найдено валидных индикаторов компрометации (IP/DNS/Hashes).`);
      return;
    }

    const cleanBody = sanitizeHtml(parsedMail.html || parsedMail.textAsHtml || `<p>${bodyText}</p>`, {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat([ 'img' ])
    });

    const attachments = [];
    const createAttachment = (filename, content) => {
      const safeName = `${Date.now()}_${filename}`;
      const filePath = path.join(UPLOADS_DIR, safeName);
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
      fs.writeFileSync(filePath, content, 'utf-8');
      const stats = fs.statSync(filePath);
      attachments.push({
        id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        filename: filename,
        url: `/uploads/${safeName}`,
        size: stats.size,
        uploadedAt: new Date().toISOString()
      });
    };

    const uniqueIps = [...new Set(foundIps)].filter(ind => !senderDomain || !ind.toLowerCase().includes(senderDomain));

    if (uniqueIps.length > 0) {
      createAttachment('IP_Addresses.txt', uniqueIps.join('\n'));
    }
    
    const otherDns = [...new Set([...foundDomains, ...foundDnsQueries])].filter(ind => !senderDomain || !ind.toLowerCase().includes(senderDomain));
    if (otherDns.length > 0) {
      createAttachment('DNS_Records.txt', otherDns.join('\n'));
    }

    const uniqueEmails = [...new Set(foundEmails)].filter(ind => !senderDomain || !ind.toLowerCase().includes(senderDomain) && ind.toLowerCase() !== senderEmail);
    if (uniqueEmails.length > 0) {
      createAttachment('Email_Addresses.txt', uniqueEmails.join('\n'));
    }

    // --- Обработка и сохранение хэшей для KATA ---
    const uniqueMd5 = [...new Set(foundMd5)];
    const uniqueSha1 = [...new Set(foundSha1)];
    const uniqueSha256 = [...new Set(foundSha256)];
    
    if (!currentDbData.kataHashes) currentDbData.kataHashes = [];
    let addedHashesCount = 0;
    
    const addHashes = (hashes, type) => {
      for (const h of hashes) {
        const lowerHash = h.toLowerCase();
        if (!currentDbData.kataHashes.find(item => item.hash === lowerHash)) {
          currentDbData.kataHashes.push({
            hash: lowerHash,
            type: type,
            addedAt: Date.now(),
            source: 'KZ-CERT'
          });
          addedHashesCount++;
        }
      }
    };
    
    addHashes(uniqueMd5, 'MD5');
    addHashes(uniqueSha1, 'SHA-1');
    addHashes(uniqueSha256, 'SHA-256');

    if (addedHashesCount > 0) {
      await saveCollection('kataHashes', currentDbData.kataHashes);
    }

    const allUniqueHashes = [...uniqueMd5, ...uniqueSha1, ...uniqueSha256];
    if (allUniqueHashes.length > 0) {
      createAttachment('KATA_Hashes.txt', allUniqueHashes.join('\n'));
      
      const nowIso = new Date().toISOString().split('.')[0] + 'Z';
      const rootId = crypto.randomUUID();
      const indicatorId = crypto.randomUUID();
      
      let indicatorItemsXml = '';
      
      uniqueMd5.forEach(hash => {
        indicatorItemsXml += `
      <IndicatorItem id="${crypto.randomUUID()}" condition="is">
        <Context document="FileItem" search="FileItem/Md5sum" type="mir"/>
        <Content type="md5">${hash}</Content>
      </IndicatorItem>`;
      });
      
      uniqueSha1.forEach(hash => {
        indicatorItemsXml += `
      <IndicatorItem id="${crypto.randomUUID()}" condition="is">
        <Context document="FileItem" search="FileItem/Sha1sum" type="mir"/>
        <Content type="sha1">${hash}</Content>
      </IndicatorItem>`;
      });
      
      uniqueSha256.forEach(hash => {
        indicatorItemsXml += `
      <IndicatorItem id="${crypto.randomUUID()}" condition="is">
        <Context document="FileItem" search="FileItem/Sha256sum" type="mir"/>
        <Content type="sha256">${hash}</Content>
      </IndicatorItem>`;
      });

      const openIocXml = `<?xml version="1.0" encoding="UTF-8"?>
<ioc xmlns="http://schemas.mandiant.com/2010/ioc" id="${rootId}" last-modified="${nowIso}">
  <short_description>Pulse12 Auto-Generated IoC for KATA</short_description>
  <description>Auto-extracted hashes from KZ-CERT bulletin or alert</description>
  <authored_by>Pulse12 SOAR</authored_by>
  <authored_date>${nowIso}</authored_date>
  <definition>
    <Indicator operator="OR" id="${indicatorId}">
${indicatorItemsXml}
    </Indicator>
  </definition>
</ioc>`;

      createAttachment('KATA_Indicators.ioc', openIocXml);
    }

    // Проверяем срок действия (например, 'бессрочно' в бюллетенях KZ-CERT)
    const isPermanent = /бессрочно/i.test(bodyText);
    
    let parsedExpirationDate = null;
    const foundDates = bodyText.match(DATE_REGEX) || [];
    if (foundDates.length > 0) {
      const timestamps = foundDates.map(d => {
        const [day, month, year] = d.split('.');
        return new Date(`${year}-${month}-${day}T00:00:00Z`).getTime();
      }).filter(t => !isNaN(t));
      if (timestamps.length > 0) {
        const maxTime = Math.max(...timestamps);
        if (maxTime > Date.now()) {
          parsedExpirationDate = maxTime;
        }
      }
    }

    let fortigateBanStatus = '';

    // --- Интеграция с FortiGate (Auto-Ban) ---
    if (uniqueIps.length > 0 && ((currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings)?.['WS-1'] || (currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings))?.enabled && ((currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings)?.['WS-1'] || (currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings))?.autoBanEnabled) {
      fortigateBanStatus = `<br/><br/><strong>[SOAR Auto-Ban]</strong> Запущен фоновый процесс блокировки ${uniqueIps.length} адресов на FortiGate...`;
      
      (async () => {
        let bannedCount = 0;
        const oldBannedLength = currentDbData.bannedIps ? currentDbData.bannedIps.length : 0;
        
        for (const ip of uniqueIps) {
          const assignedGroup = allocateFortigateGroup(currentDbData.bannedIps || [], isPermanent, (currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings));
          const success = await banIpAddress((currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings), ip, assignedGroup);
          if (success) {
            bannedCount++;
            const banDuration = (currentDbData.fortigateSettings?.['WS-1'] || currentDbData.fortigateSettings).banDurationDays || 90;
            let expiresAt = Date.now() + (banDuration * 24 * 60 * 60 * 1000);
            
            if (isPermanent) expiresAt = Date.now() + 100 * 365 * 24 * 60 * 60 * 1000;
            else if (parsedExpirationDate) expiresAt = parsedExpirationDate;
            
            if (!currentDbData.bannedIps) currentDbData.bannedIps = [];
            currentDbData.bannedIps = currentDbData.bannedIps.filter(b => b.ip !== ip);
            currentDbData.bannedIps.push({ ip, bannedAt: Date.now(), expiresAt, isPermanent, fortigateGroup: assignedGroup });
            if (bannedCount % 3 === 0) {
              await saveCollection('bannedIps', currentDbData.bannedIps);
            }
          }
        }
        
        if (bannedCount > 0) {
          await saveCollection('bannedIps', currentDbData.bannedIps);
          console.log(`✅ [SOAR Auto-Ban] Пакетная блокировка успешно завершена: доставлено в FortiGate ${bannedCount} из ${uniqueIps.length} IP-адресов.`);
        
          const newBannedLength = currentDbData.bannedIps.length;
          const threshold = 500;
          if (Math.floor(oldBannedLength / threshold) < Math.floor(newBannedLength / threshold)) {
            if (!currentDbData.tasks) currentDbData.tasks = [];
            const alertTask = {
              id: getNextNexId(currentDbData.tasks),
              workspaceId: 'WS-1',
              title: `⚠️ ВНИМАНИЕ: Группа FortiGate достигла лимита (${newBannedLength} адресов)`,
              description: `Группа адресов на FortiGate превысила порог в ${newBannedLength} записей.\n\nРекомендуется проверить заполненность групп в настройках интеграции Pulse.`,
              status: 'todo',
              priority: 'high',
              department: 'Кибербезопасность',
              assigneeId: safePulseUser.id,
              authorId: 'system',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              sprintId: 'unassigned',
              subtasks: [],
              comments: [],
              tags: ['FortiGate', 'SOAR']
            };
            currentDbData.tasks.unshift(alertTask);
            await saveCollection('tasks', currentDbData.tasks);
            if (currentBroadcast) {
              currentBroadcast('tasks');
            }
          }
        }
      })();
    }

    let displayBody = cleanBody;
    if (uniqueIps.length > 5 && displayBody.length > 1000) {
      displayBody = displayBody.substring(0, 800) + '... <br/><br/><i>[Длинный список адресов вырезан для сохранения читабельности задач и отчетов. Заблокировано IP: ' + uniqueIps.length + ']</i>';
    }
      
    if (!currentDbData.tasks) currentDbData.tasks = [];
    const activeWsSprint = (currentDbData.sprints || []).find(s => s.isActive && !s.isArchived && (!s.workspaceId || s.workspaceId === 'WS-1'));
    const newTask = {
      id: getNextNexId(currentDbData.tasks),
      workspaceId: 'WS-1',
      title: cleanSubject(parsedMail.subject),
      description: `${displayBody}<br/><br/><strong>Найденные индикаторы (IP/DNS) сохранены в прикрепленных файлах.</strong>${fortigateBanStatus}`,
      status: 'todo',
      priority: 'high',
      assigneeId: safePulseUser.id,
      creatorId: safePulseUser.id,
      createdAt: new Date().toISOString(),
      sprintId: activeWsSprint ? activeWsSprint.id : 'unassigned',
      comments: [],
      subtasks: [],
      tags: ['KZ-CERT', 'SOAR'],
      storyPoints: 0,
      estimatedHours: 0,
      loggedHours: 0,
      updatedAt: new Date().toISOString(),
      attachments: attachments
    };

    currentDbData.tasks.unshift(newTask);
    await saveCollection('tasks', currentDbData.tasks);

    if (messageId) {
      if (!currentDbData.processedEmails) currentDbData.processedEmails = [];
      currentDbData.processedEmails.push(messageId);
      if (currentDbData.processedEmails.length > 1000) {
        currentDbData.processedEmails.shift();
      }
      await saveCollection('processedEmails', currentDbData.processedEmails);
    }

    if (currentBroadcast) {
      currentBroadcast('tasks');
    }

    console.log(`✅ [IMAP] Создана новая задача ${newTask.id} ("${newTask.title}") для ${safePulseUser.name}`);

  } catch (err) {
    console.error('❌ [IMAP] Ошибка при обработке письма:', err);
  }
};

/**
 * Остановка сервиса
 */
export const stopImapService = async () => {
  isIntentionalClose = true;
  if (client) {
    try {
      console.log('[IMAP] Остановка сервиса...');
      if (client.usable) {
        await client.logout();
      } else {
        client.close();
      }
    } catch (err) {
      // Игнорируем ошибки при принудительном закрытии
    }
    client = null;
  }
};

/**
 * Запуск сервиса
 */
export const startImapService = async (settings, dbData, broadcastUpdate) => {
  await stopImapService();

  if (!settings || !settings.enabled || !settings.host || !settings.user || !settings.password) {
    console.log('[IMAP] Интеграция с почтой выключена или не настроена полностью.');
    return;
  }

  currentDbData = dbData;
  currentBroadcast = broadcastUpdate;

  isIntentionalClose = false;
  client = new ImapFlow({
    host: settings.host,
    port: parseInt(settings.port, 10) || 993,
    secure: settings.tls !== false,
    tls: {
      rejectUnauthorized: false
    },
    auth: {
      user: settings.user,
      pass: settings.password
    },
    logger: false
  });

  client.on('error', err => {
    console.error('❌ [IMAP] Ошибка соединения (возможно таймаут):', err.message);
  });

  client.on('close', () => {
    if (isIntentionalClose) return;
    console.log('⚠️ [IMAP] Соединение закрыто. Попытка переподключения через 15 секунд...');
    setTimeout(() => {
      startImapService(settings, currentDbData, currentBroadcast);
    }, 15000);
  });

  try {
    await client.connect();
    console.log(`✅ [IMAP] Успешно подключено к ящику ${settings.user}`);

    let lock = await client.getMailboxLock('INBOX');
    
    let isProcessing = false;
    let processingStartTime = 0;
    const checkUnread = async () => {
      if (isProcessing) {
        if (Date.now() - processingStartTime > 180000) {
          console.error('⚠️ [IMAP] Проверка почты зависла (мертвый сокет). Принудительный рестарт...');
          if (client) {
            try { client.close(); } catch(e) {}
            client.emit('error', new Error('Socket hang detected'));
          }
        }
        return;
      }
      isProcessing = true;
      processingStartTime = Date.now();
      try {
        const searchOptions = { seen: false };
        const uids = await client.search(searchOptions);
        if (uids.length > 0) console.log(`[IMAP] Найдено непрочитанных писем в INBOX: ${uids.length}`);
        if (uids.length === 0) { isProcessing = false; return; }
        const messages = [];
        for await (let msg of client.fetch(uids, { source: true, uid: true, headers: ['message-id'] })) {
          messages.push({ uid: msg.uid, source: msg.source });
        }
        
        for (let msg of messages) {
          processingStartTime = Date.now();
          try {
            await processEmail(msg, msg.uid);
          } catch (err) {
            console.error(`⚠️ [IMAP] Ошибка при обработке письма UID ${msg.uid}:`, err);
          }
          try {
            await client.messageFlagsAdd(msg.uid, ['\\Seen'], { uid: true });
          } catch (flagErr) {
            console.error(`⚠️ [IMAP] Не удалось пометить письмо UID ${msg.uid} прочитанным:`, flagErr);
          }
        }
      } catch (e) {
        console.error('⚠️ [IMAP] Ошибка в процессе чтения:', e.message);
      } finally {
        isProcessing = false;
      }
    };

    try {
      await checkUnread();

      client.on('exists', async (data) => {
        console.log(`[IMAP] Поступили новые письма (Всего в ящике: ${data.count})`);
        await checkUnread();
      });

      const fetchInterval = setInterval(async () => {
        if (isProcessing) {
          await checkUnread();
        } else if (client && client.usable) {
          await checkUnread();
        } else {
          console.error('⚠️ [IMAP] Клиент не активен (usable=false). Принудительный рестарт...');
          clearInterval(fetchInterval);
          if (client) {
            try { client.close(); } catch(e) {}
            client.emit('error', new Error('Client not usable'));
          }
        }
      }, 60000);

      client.on('close', () => {
        clearInterval(fetchInterval);
      });
      
    } catch (err) {
      console.error('❌ [IMAP] Ошибка при чтении ящика:', err.message);
      lock.release();
    }
  } catch (err) {
    console.error('❌ [IMAP] Ошибка подключения:', err.message, err.response || '', err);
  }
};
