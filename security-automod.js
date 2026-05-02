import { getGuild } from './storage.js';
import { logEvent, buildModEmbed } from './util-log.js';
import { warnUser } from './security-punish.js';
import { isPhishingUrl, isScam } from './util-phishing.js';

const INVITE_RE = /discord(?:\.gg|app\.com\/invite|\.com\/invite)\/[\w-]+/i;
const URL_RE = /https?:\/\/([^\s/<>"']+)/gi;
const ZALGO_RE = /[\u0300-\u036f\u0489]{3,}/;
const EMOJI_RE = /(<a?:\w+:\d+>|[\u{1F300}-\u{1FFFF}\u{2600}-\u{27FF}])/gu;
const MENTION_RE = /<@[!&]?\d+>|@(everyone|here)/g;
const HOISTING_RE = /^[^a-zA-Z0-9\u00C0-\u024F\u0370-\u03FF\u4E00-\u9FFF]/;

const dupeCache = new Map();

export async function handleAutoMod(message) {
  if (!message.guild || message.author.bot) return;
  const cfg = getGuild(message.guild.id).autoMod;
  if (!cfg.enabled) return;
  const content = message.content || '';
  const member = message.member;
  if (!member) return;
  if (member.permissions.has(0x8n)) return;

  let violated = null;

  // Anti-phishing
  if (cfg.phishingFilter) {
    URL_RE.lastIndex = 0;
    for (const match of content.matchAll(URL_RE)) {
      if (isPhishingUrl('https://' + match[1])) { violated = 'Phishing link detected'; break; }
    }
  }

  // Scam detection
  if (!violated && cfg.scamFilter && isScam(content)) {
    violated = 'Scam/social engineering content detected';
  }

  // Invite filter
  if (!violated && cfg.inviteFilter && INVITE_RE.test(content)) {
    violated = 'Discord invite link not allowed';
  }

  // Link filter
  if (!violated && cfg.linkFilter) {
    URL_RE.lastIndex = 0;
    const urls = [...content.matchAll(URL_RE)];
    URL_RE.lastIndex = 0;
    const blocked = urls.filter(m => {
      const host = m[1].toLowerCase();
      return !cfg.domainWhitelist.some(d => host === d || host.endsWith('.' + d));
    });
    if (blocked.length) violated = 'External link not allowed';
  }

  // Word blacklist
  if (!violated && cfg.wordBlacklist.length) {
    const lower = content.toLowerCase();
    const hit = cfg.wordBlacklist.find(w => lower.includes(w));
    if (hit) violated = `Blacklisted word: "${hit}"`;
  }

  // Caps filter
  if (!violated && cfg.capsFilter && content.length >= cfg.capsMinLength) {
    const letters = content.replace(/[^a-zA-Z]/g, '');
    if (letters.length > 0) {
      const pct = (content.replace(/[^A-Z]/g, '').length / letters.length) * 100;
      if (pct >= cfg.capsPercent) violated = `Excessive caps (${Math.round(pct)}%)`;
    }
  }

  // Mention limit
  if (!violated) {
    const cnt = (content.match(MENTION_RE) || []).length;
    if (cnt > cfg.mentionLimit) violated = `Mass mention (${cnt})`;
  }

  // Zalgo
  if (!violated && cfg.zalgoFilter && ZALGO_RE.test(content)) {
    violated = 'Zalgo/glitch text not allowed';
  }

  // Emoji spam
  if (!violated && cfg.emojiFilter) {
    const n = [...(content.matchAll(EMOJI_RE) || [])].length;
    if (n > cfg.maxEmoji) violated = `Emoji spam (${n})`;
  }

  // Duplicate messages
  if (!violated && cfg.dupeMsgFilter && content.trim().length > 0) {
    if (!dupeCache.has(message.guild.id)) dupeCache.set(message.guild.id, new Map());
    const gMap = dupeCache.get(message.guild.id);
    const now = Date.now();
    if (!gMap.has(message.author.id)) gMap.set(message.author.id, { content: '', count: 0, at: 0 });
    const ud = gMap.get(message.author.id);
    if (content === ud.content && now - ud.at < (cfg.dupeMsgWindow || 5000)) {
      ud.count++;
      if (ud.count >= 2) { ud.count = 0; violated = 'Duplicate message spam'; }
    } else { ud.content = content; ud.count = 1; ud.at = now; }
  }

  // Attachment filter
  if (!violated && cfg.attachmentFilter && message.attachments.size > 0) {
    const allowed = cfg.allowedAttachments || ['png','jpg','jpeg','gif','webp','mp4','mp3','pdf'];
    const bad = [...message.attachments.values()].find(a => {
      const ext = (a.name || '').split('.').pop().toLowerCase();
      return !allowed.includes(ext);
    });
    if (bad) violated = `Blocked file type: .${bad.name.split('.').pop()}`;
  }

  if (!violated) return;

  const reason = `Auto-mod: ${violated}`;
  try { await message.delete(); } catch {}
  try {
    const w = await message.channel.send({ content: `⚠️ <@${message.author.id}> Your message was removed. **${violated}**` });
    setTimeout(() => w.delete().catch(() => {}), 8000);
  } catch {}

  await warnUser(message.guild, message.author, reason, message.client.user.id, message.client);
}

export async function handleMemberUpdate(oldMember, newMember) {
  const cfg = getGuild(newMember.guild.id).autoMod;
  if (!cfg.enabled) return;
  const nick = newMember.nickname || newMember.user.username;

  if (cfg.antiHoisting && HOISTING_RE.test(nick)) {
    try { await newMember.setNickname('\u1CBC ' + nick.slice(0, 28), 'Anti-hoisting'); } catch {}
  }

  if (cfg.impersonationCheck && cfg.staffRoleIds?.length) {
    const staffNames = newMember.guild.members.cache
      .filter(m => m.id !== newMember.id && m.roles.cache.some(r => cfg.staffRoleIds.includes(r.id)))
      .map(m => (m.nickname || m.user.username).toLowerCase());
    const lowerNick = nick.toLowerCase();
    const isSimilar = staffNames.some(sn => lev(lowerNick, sn) <= 2 && sn !== lowerNick);
    if (isSimilar) {
      const reason = `Auto-mod: Impersonating staff member ("${nick}")`;
      try { await newMember.setNickname('[Filtered]', reason); } catch {}
      await logEvent(newMember.guild, 'modAction', buildModEmbed('warn', newMember.user, newMember.client.user, reason));
    }
  }
}

export async function scanUsername(member) {
  const cfg = getGuild(member.guild.id).autoMod;
  if (!cfg.enabled || !cfg.usernameScanner) return;
  const nick = member.nickname || member.user.username;

  if (cfg.antiHoisting && HOISTING_RE.test(nick)) {
    try { await member.setNickname('\u1CBC ' + nick.slice(0, 28), 'Anti-hoisting on join'); } catch {}
  }

  const lower = nick.toLowerCase();
  const hit = (cfg.wordBlacklist || []).find(w => lower.includes(w));
  if (hit) {
    const reason = `Auto-mod: Username contains blacklisted word "${hit}"`;
    try { await member.send(`You were kicked from **${member.guild.name}**: ${reason}`); } catch {}
    await member.kick(reason).catch(() => {});
    await logEvent(member.guild, 'modAction', buildModEmbed('kick', member.user, member.client.user, reason));
  }
}

function lev(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}
