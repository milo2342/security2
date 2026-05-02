// Known phishing / scam domain patterns
// These are common attack patterns — not exhaustive, but covers the major ones.
export const PHISHING_DOMAINS = new Set([
  'dlscord.com', 'discorcl.com', 'discorrd.com', 'disccord.com', 'discordapp.io',
  'discord-nitro.com', 'discord-gift.com', 'discordnitro.gift', 'discordgift.site',
  'discordnitro.site', 'free-nitro.ru', 'discordapp.gift', 'discord.gifts',
  'steamcommunity.ru', 'steamcomunity.com', 'steam-community.com', 'steampowerd.com',
  'steamcommunitty.com', 'steem-trade.com', 'steamtrades.ru',
  'nitro-discord.com', 'getnitro.xyz', 'freenitroo.com', 'nitrogift.club',
  'claimnitro.com', 'gift-discord.com', 'discord-free.gift',
  'humblebundle.gift', 'epicgames.gift', 'xbox-free.com',
]);

export const SCAM_PATTERNS = [
  /free\s*nitro/i,
  /steam\s*gift\s*card/i,
  /discord\s*gift/i,
  /get\s*nitro\s*for\s*free/i,
  /click\s*(here|this)\s*(to|for)\s*(claim|get|receive)\s*nitro/i,
  /you\s*(have\s*)?(been\s*)?selected\s*for\s*(a\s*)?free/i,
  /claim\s*your\s*(free\s*)?(nitro|prize|reward)/i,
  /airdrop.*crypto/i,
  /bitcoin.*giveaway/i,
  /nft.*free/i,
  /vote\s*for\s*(my|our)\s*server/i,
  /send\s*(me\s*)?\d+\s*(bitcoin|btc|eth)/i,
  /\bcsgo\b.*\bfree\b/i,
  /trade\s*offer.*steam/i,
  /verify\s*your\s*discord\s*account/i,
  /account\s*(will\s*be|is(\s*being)?)\s*(deleted|disabled|suspended)/i,
];

export function isPhishingUrl(url) {
  try {
    const { hostname } = new URL(url);
    const domain = hostname.toLowerCase();
    // Exact match
    if (PHISHING_DOMAINS.has(domain)) return true;
    // Subdomain match
    for (const bad of PHISHING_DOMAINS) {
      if (domain.endsWith('.' + bad) || domain.includes(bad)) return true;
    }
    // Lookalike: contains 'discord' or 'steam' but not the real domains
    const LEGIT = ['discord.com', 'discord.gg', 'discordapp.com', 'discord.dev', 'discordstatus.com', 'steamcommunity.com', 'steampowered.com', 'store.steampowered.com'];
    if ((domain.includes('discord') || domain.includes('steam')) && !LEGIT.some(l => domain === l || domain.endsWith('.' + l))) {
      return true;
    }
    return false;
  } catch { return false; }
}

export function isScam(content) {
  return SCAM_PATTERNS.some(p => p.test(content));
}
