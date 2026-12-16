import trustedConfig from '../data/trusted-sources.json' with { type: 'json' };

export function getTrustedSourcesConfig() {
  return trustedConfig;
}

export function extractDomain(urlOrHost = '') {
  const input = String(urlOrHost || '').trim();
  if (!input) return '';
  try {
    const withProto = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const parsed = new URL(withProto);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return input.replace(/^www\./i, '').toLowerCase();
  }
}

export function evaluateSource(url = '', title = '') {
  const domain = extractDomain(url) || extractDomain(title);
  const combined = `${domain} ${String(url).toLowerCase()} ${String(title).toLowerCase()}`;

  const highMatch = (trustedConfig.highTrustDomains || []).find(
    (entry) => domain === entry.domain || domain.endsWith(`.${entry.domain}`) || combined.includes(entry.domain)
  );

  if (highMatch) {
    return {
      url,
      title: title || highMatch.label,
      domain: highMatch.domain,
      trustLevel: 'high',
      trustLabel: 'Nguồn uy tín cao',
    };
  }

  if (domain.endsWith('.gov.vn') || domain.endsWith('.edu.vn') || domain.endsWith('.gov')) {
    return {
      url,
      title: title || domain,
      domain,
      trustLevel: 'high',
      trustLabel: 'Cơ quan chính thống',
    };
  }

  const isLowTrust = (trustedConfig.lowTrustIndicators || []).some((ind) => combined.includes(ind));
  if (isLowTrust) {
    return {
      url,
      title: title || domain,
      domain,
      trustLevel: 'low',
      trustLabel: 'Nguồn mạng xã hội / chưa kiểm chứng',
    };
  }

  return {
    url,
    title: title || domain || 'Nguồn tham khảo',
    domain,
    trustLevel: 'medium',
    trustLabel: 'Nguồn tham khảo',
  };
}

export function sanitizeGroundingSources(rawChunks = []) {
  const seen = new Set();
  const evaluated = [];

  for (const chunk of rawChunks) {
    const uri = chunk?.web?.uri || chunk?.uri || '';
    const title = chunk?.web?.title || chunk?.title || '';
    if (!uri && !title) continue;

    const key = (uri || title).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    evaluated.push(evaluateSource(uri, title));
  }

  const high = evaluated.filter((s) => s.trustLevel === 'high');
  const medium = evaluated.filter((s) => s.trustLevel === 'medium');
  const low = evaluated.filter((s) => s.trustLevel === 'low');
  const preferred = [...high, ...medium];

  return {
    sources: (preferred.length > 0 ? preferred : evaluated).slice(0, 4),
    hasHighTrust: high.length > 0,
    onlyLowTrust: preferred.length === 0 && low.length > 0,
    totalCount: evaluated.length,
  };
}

export function getTrustedDomainsPromptHint() {
  return (trustedConfig.highTrustDomains || [])
    .slice(0, 22)
    .map((d) => `${d.domain} (${d.label})`)
    .join(', ');
}
