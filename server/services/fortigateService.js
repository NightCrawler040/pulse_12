import axios from 'axios';
import https from 'https';

// Настройка HTTPS агента для обхода самоподписанных сертификатов (часто бывает на FortiGate)
const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

const CRITICAL_PUBLIC_DNS = new Set([
  '1.1.1.1',
  '1.0.0.1',
  '8.8.8.8',
  '8.8.4.4',
  '9.9.9.9',
  '149.112.112.112',
  '208.67.222.222',
  '208.67.220.220'
]);

const ipToInt = (ip) => {
  const parts = String(ip || '').trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => isNaN(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + (parts[3] >>> 0);
};

const matchesCidr = (ip, cidr) => {
  const [range, bitsStr] = String(cidr || '').trim().split('/');
  if (!bitsStr) return String(ip).trim() === range;
  const bits = Number(bitsStr);
  if (isNaN(bits) || bits < 0 || bits > 32) return false;
  const ipNum = ipToInt(ip);
  const rangeNum = ipToInt(range);
  if (ipNum === null || rangeNum === null) return false;
  if (bits === 0) return true;
  const mask = (~((1 << (32 - bits)) - 1)) >>> 0;
  return (ipNum & mask) === (rangeNum & mask);
};

/**
 * Проверяет, является ли IP локальным/внутренним корпоративным (RFC 1918),
 * зарезервированным или входящим в Белый список организации (защита от самоблокировки).
 */
export const isProtectedIp = (ip, customWhitelist = []) => {
  const cleanIp = String(ip || '').trim();
  const parts = cleanIp.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => isNaN(n) || n < 0 || n > 255)) {
    return { protected: true, reason: 'Некорректный формат IPv4' };
  }

  const [a, b, c] = parts;

  // 1. RFC 1918 — Внутренние корпоративные локальные сети (LAN / vSphere / Docker / VPN)
  if (a === 10) {
    return { protected: true, reason: 'Внутренняя сеть RFC 1918 (10.0.0.0/8)' };
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return { protected: true, reason: 'Корпоративная сеть RFC 1918 (172.16.0.0/12 — инфраструктура компании и Pulse)' };
  }
  if (a === 192 && b === 168) {
    return { protected: true, reason: 'Внутренняя сеть RFC 1918 (192.168.0.0/16)' };
  }

  // 2. Loopback, Link-Local, CGNAT, Broadcast, Multicast, Специальные сети
  if (a === 127) {
    return { protected: true, reason: 'Loopback интерфейс (127.0.0.0/8)' };
  }
  if (a === 0) {
    return { protected: true, reason: 'Системный адрес (0.0.0.0/8)' };
  }
  if (a === 169 && b === 254) {
    return { protected: true, reason: 'Link-Local адрес (169.254.0.0/16)' };
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return { protected: true, reason: 'Carrier-Grade NAT (100.64.0.0/10)' };
  }
  if (a >= 224) {
    return { protected: true, reason: 'Multicast / Broadcast / Reserved (224.0.0.0+)' };
  }
  if ((a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2) || (a === 198 && (b === 18 || b === 19))) {
    return { protected: true, reason: 'Зарезервированная тестовая подсеть IANA' };
  }

  // 3. Критичные публичные DNS-резолверы
  if (CRITICAL_PUBLIC_DNS.has(cleanIp)) {
    return { protected: true, reason: 'Критичный глобальный DNS-сервер' };
  }

  // 4. Пользовательский Белый список (внешние белые IP компании / шлюзов)
  const list = Array.isArray(customWhitelist)
    ? customWhitelist
    : String(customWhitelist || '').split(',').map(s => s.trim()).filter(Boolean);

  for (const entry of list) {
    const cleanEntry = String(entry || '').trim();
    if (!cleanEntry) continue;
    if (matchesCidr(cleanIp, cleanEntry)) {
      return { protected: true, reason: `Белый список организации (${cleanEntry})` };
    }
  }

  return { protected: false, reason: null };
};

/**
 * Отправка вебхука на FortiGate
 */
const triggerFortigateWebhook = async (url, token, ip, addressGroup) => {
  if (!url || !token) {
    throw new Error('FortiGate URL или Token не настроены');
  }

  try {
    const payload = {
      srcip: ip,
      fortigate_addresses: ip,
      address_group: addressGroup || 'Malicious IP.s KZ-CERT Pulse_1'
    };

    const response = await axios.post(url, payload, {
      timeout: 10000,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      httpsAgent
    });

    console.log(`✅ [FortiGate] Успешный запрос к вебхуку для IP ${ip} (группа: ${payload.address_group}). Статус: ${response.status}`);
    return true;
  } catch (error) {
    console.error(`❌ [FortiGate] Ошибка запроса для IP ${ip}:`, error.message);
    if (error.response) {
      console.error('Ответ FortiGate:', error.response.data);
    }
    return false;
  }
};

/**
 * Блокировка IP-адреса (с жесткой защитой от блокировки внутренних корпоративных IP)
 */
export const banIpAddress = async (settings, ip, fortigateGroup = null, options = {}) => {
  if (!settings.enabled || !settings.banUrl) {
    console.log(`⚠️ [FortiGate] Блокировка пропущена. Интеграция выключена или URL не задан.`);
    return false;
  }

  if (!options.isConnectionTest) {
    const check = isProtectedIp(ip, settings.whitelistIps);
    if (check.protected) {
      console.warn(`🛡️ [FortiGate Guard] БЛОКИРОВКА ОТКЛОНЕНА для защиты инфраструктуры! IP: ${ip} — ${check.reason}`);
      return false;
    }
  }
  
  const targetGroup = fortigateGroup || settings.addressGroup || 'Malicious IP.s KZ-CERT Pulse_1';
  console.log(`🔒 [FortiGate] Отправка команды на БЛОКИРОВКУ IP: ${ip} (в группу: ${targetGroup})`);
  return await triggerFortigateWebhook(settings.banUrl, settings.apiToken, ip, targetGroup);
};

/**
 * Снятие блокировки с IP-адреса
 */
export const unbanIpAddress = async (settings, ip, fortigateGroup = null) => {
  if (!settings.enabled || !settings.unbanUrl) {
    console.log(`⚠️ [FortiGate] Снятие блокировки пропущено. Интеграция выключена или Unban URL не задан.`);
    return false;
  }

  const targetGroup = fortigateGroup || settings.addressGroup || 'Malicious IP.s KZ-CERT Pulse_1';
  console.log(`🔓 [FortiGate] Отправка команды на РАЗБЛОКИРОВКУ IP: ${ip} (из группы: ${targetGroup})`);
  return await triggerFortigateWebhook(settings.unbanUrl, settings.apiToken, ip, targetGroup);
};

/**
 * Allocates a FortiGate group for an IP based on current database capacity
 */
export const allocateFortigateGroup = (bannedIps, isPermanent, settings) => {
  const permGroup = settings.permGroup || 'Pulse_Perm';
  if (isPermanent) {
    return permGroup;
  }

  const tempGroups = (Array.isArray(settings.tempGroups) && settings.tempGroups.length > 0)
    ? settings.tempGroups
    : ['Malicious IP.s KZ-CERT Pulse_1', 'Malicious IP.s KZ-CERT Pulse_2', 'Malicious IP.s KZ-CERT Pulse_3'];
  const maxPerGroup = settings.maxPerGroup || 600;

  const groupCounts = {};
  tempGroups.forEach(g => groupCounts[g] = 0);

  (bannedIps || []).forEach(b => {
    if (b.fortigateGroup && groupCounts[b.fortigateGroup] !== undefined) {
      groupCounts[b.fortigateGroup]++;
    }
  });

  for (const group of tempGroups) {
    if (groupCounts[group] < maxPerGroup) {
      return group;
    }
  }

  return tempGroups[tempGroups.length - 1];
};

/**
 * Запуск cron-задачи для автоматического разбана IP-адресов по истечении срока
 */
export const startFortigateCron = (getDbDataFn, saveCollectionFn) => {
  console.log('🛡️ [FortiGate] Запуск cron-сервиса автоматического разбана (проверка каждый час)');
  
  const processExpiredBans = async () => {
    try {
      const dbData = getDbDataFn();
      if (!dbData || !Array.isArray(dbData.bannedIps) || dbData.bannedIps.length === 0) return;

      const now = Date.now();
      let hasChanges = false;
      
      for (const record of dbData.bannedIps) {
        if (record.isPermanent) continue;

        if (record.expiresAt && now > record.expiresAt) {
          console.log(`⏳ [FortiGate Cron] Время бана для IP ${record.ip} истекло. Выполняем разбан (группа: ${record.fortigateGroup || 'default'})...`);
          
          const settings = dbData.fortigateSettings?.['WS-1'] || dbData.fortigateSettings;
          
          if (settings && settings.enabled && settings.unbanUrl) {
            const success = await unbanIpAddress(settings, record.ip, record.fortigateGroup);
            if (success) {
              record._readyToRemove = true;
              hasChanges = true;
            }
          } else {
            record._readyToRemove = true;
            hasChanges = true;
          }
        }
      }

      if (hasChanges) {
        dbData.bannedIps = dbData.bannedIps.filter(r => !r._readyToRemove);
        await saveCollectionFn('bannedIps', dbData.bannedIps);
        console.log('✅ [FortiGate Cron] База заблокированных IP успешно обновлена.');
      }
    } catch (e) {
      console.error('❌ [FortiGate Cron] Ошибка при проверке банов:', e.message);
    }
  };

  setInterval(processExpiredBans, 60 * 60 * 1000);
  setTimeout(processExpiredBans, 30000);
};
