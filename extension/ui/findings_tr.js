'use strict';
// Turkish texts for findings and tool categories. The daemon stores them in English, because reports use them too.
const FINDINGS_TR = {
  'Missing Content-Security-Policy header': 'Content-Security-Policy başlığı yok',
  'Missing HSTS header on HTTPS response': 'HTTPS yanıtında HSTS başlığı yok',
  'Missing X-Frame-Options header (clickjacking risk)': 'X-Frame-Options başlığı yok (tıklama tuzağı riski)',
  'Missing X-Content-Type-Options: nosniff': 'X-Content-Type-Options: nosniff yok',
  'Missing Referrer-Policy header': 'Referrer-Policy başlığı yok',
  'Missing Permissions-Policy header': 'Permissions-Policy başlığı yok',
  'X-Frame-Options contains an invalid or obsolete value': 'X-Frame-Options geçersiz ya da eski bir değer taşıyor',
  'Use DENY or SAMEORIGIN, or define CSP frame-ancestors.': 'DENY veya SAMEORIGIN kullan ya da CSP frame-ancestors tanımla.',
  'No effective frame embedding restriction detected': 'Sayfanın başka sitelere gömülmesi kısıtlanmamış',
  'Set CSP frame-ancestors or a valid X-Frame-Options policy.': 'CSP frame-ancestors ya da geçerli bir X-Frame-Options değeri ekle.',
  'CSP permits unsafe-eval for scripts': 'CSP betiklerde unsafe-eval kullanımına izin veriyor',
  'The effective script source list contains unsafe-eval.': 'Geçerli betik kaynağı listesinde unsafe-eval var.',
  'CSP permits inline scripts without nonce/hash protection': 'CSP nonce veya hash olmadan satır içi betiğe izin veriyor',
  'The effective script source list contains unsafe-inline and no nonce/hash source.': 'Geçerli betik kaynağı listesinde unsafe-inline var, nonce veya hash yok.',
  'CSP script source permits a wildcard': 'CSP betik kaynağında joker (*) var',
  'The effective script source list includes a wildcard source.': 'Geçerli betik kaynağı listesi her kaynağa izin veriyor.',
  'CSP permits plugin objects from any source': 'CSP her kaynaktan eklenti nesnesine izin veriyor',
  "Restrict object-src, preferably to 'none'.": "object-src değerini kısıtla; en iyisi 'none'.",
  'CSP does not define object-src or default-src': 'CSP object-src veya default-src tanımlamıyor',
  "Consider object-src 'none' to prevent legacy plugin content.": "Eski eklenti içeriğini önlemek için object-src 'none' kullanabilirsin.",
  'CSP does not define base-uri': 'CSP base-uri tanımlamıyor',
  "Consider base-uri 'self' or 'none' to reduce base-tag injection impact.": "base etiketi enjeksiyonunun etkisini azaltmak için base-uri 'self' veya 'none' kullanabilirsin.",
  'X-Content-Type-Options is not nosniff': 'X-Content-Type-Options değeri nosniff değil',
  'Use X-Content-Type-Options: nosniff.': 'X-Content-Type-Options: nosniff kullan.',
  'HSTS header has no valid max-age directive': 'HSTS başlığında geçerli max-age yok',
  'Use a valid max-age directive in Strict-Transport-Security.': 'Strict-Transport-Security başlığına geçerli bir max-age ekle.',
  'HSTS max-age is shorter than one year': 'HSTS max-age bir yıldan kısa',
  'A max-age of at least 31536000 seconds is commonly used for long-lived HSTS.': 'Uzun süreli HSTS için genellikle en az 31536000 saniye kullanılır.',
  'HSTS does not cover subdomains': 'HSTS alt alan adlarını kapsamıyor',
  'Consider includeSubDomains after confirming every subdomain supports HTTPS.': 'Bütün alt alan adlarının HTTPS desteklediğini doğruladıktan sonra includeSubDomains ekleyebilirsin.',
  'CORS combines wildcard origin with credentials': 'CORS joker (*) kaynağı kimlik bilgileriyle birlikte kullanıyor',
  'Browsers reject credentialed CORS responses with wildcard origin; use an explicit origin allowlist.': 'Tarayıcılar bu birleşimi reddeder; izin verilen kaynakları tek tek yaz.',
  'CORS reflects the request Origin and allows credentials': 'CORS gelen Origin değerini yansıtıyor ve kimlik bilgilerine izin veriyor',
  'The response accepted the supplied Origin with credentials; verify it is an explicit trusted-origin allowlist.': 'Yanıt, gönderilen Origin değerini kimlik bilgileriyle kabul etti; yalnız güvenilen kaynakların listelendiğini doğrula.',
  'Reflected CORS origin is not covered by Vary': 'Yansıtılan CORS kaynağı Vary başlığında yok',
  'Add Vary: Origin when Access-Control-Allow-Origin is selected dynamically.': 'Access-Control-Allow-Origin isteğe göre seçiliyorsa Vary: Origin ekle.',
  'Referrer-Policy may disclose full URLs cross-origin': 'Referrer-Policy tam adresi başka sitelere gösterebilir',
  'Prefer strict-origin-when-cross-origin or a more restrictive policy.': 'strict-origin-when-cross-origin ya da daha kısıtlayıcı bir değer kullan.',
  'missing Secure': 'Secure yok',
  'missing HttpOnly': 'HttpOnly yok',
  'missing SameSite': 'SameSite yok',
  'invalid SameSite value': 'SameSite değeri geçersiz',
  '__Secure- prefix requires Secure': '__Secure- öneki Secure ister',
  '__Host- prefix requires Secure': '__Host- öneki Secure ister',
  '__Host- prefix requires Path=/': '__Host- öneki Path=/ ister',
  '__Host- prefix forbids Domain': '__Host- öneki Domain ile kullanılamaz',
  'TLS certificate issuer changed': 'TLS sertifikasını veren kurum değişti',
  'High-entropy outbound POST payload': 'Giden POST isteğinde rastgele görünen (şifreli olabilecek) veri',
  'Verbose error / stack trace in response': 'Yanıtta ayrıntılı hata veya yığın izi var',
  'Internal IP address disclosed': 'İç ağ IP adresi açığa çıkmış',
  'Potential secret pattern detected; the matched value is intentionally omitted.': 'Gizli anahtara benzeyen bir değer bulundu; değer bilerek gösterilmiyor.',
  'JavaScript source map referenced': 'JavaScript kaynak haritasına bağlantı var',
  'API endpoints found in JavaScript': 'JavaScript içinde API adresleri bulundu',
  'Same response without a session': 'Oturum açmadan aynı yanıt alındı',
  'Another role received the same response': 'Başka bir rol aynı yanıtı aldı',
  'a signed-out visitor': 'oturumsuz ziyaretçi',
  'Network discovery': 'Ağ keşfi',
  'High-speed port scanner': 'Hızlı port tarayıcı',
  'Packet analysis': 'Paket inceleme',
  'Packet capture': 'Paket yakalama',
  'Web security proxy': 'Web güvenlik proxy’si',
  'Web security scanner': 'Web güvenlik tarayıcısı',
  'Web content discovery': 'Web içerik keşfi',
  'SQL injection auditing': 'SQL enjeksiyonu denetimi',
  'Authentication audit': 'Kimlik doğrulama denetimi',
  'Offline password hash auditing': 'Çevrimdışı parola özeti denetimi',
  'Exploit validation framework': 'Açık doğrulama çatısı',
  'Template-based vulnerability checks': 'Şablonla açık denetimi',
  'Web server checks': 'Web sunucusu denetimi',
  'Web fingerprinting': 'Web teknolojisi tanıma',
  'TLS configuration checks': 'TLS yapılandırma denetimi',
  'Domain registration lookup': 'Alan adı kaydı sorgusu',
  'DNS diagnostics': 'DNS tanılama',
  'Asset discovery': 'Varlık keşfi',
  'Passive subdomain discovery': 'Pasif alt alan adı keşfi',
  'Vulnerability management': 'Açık yönetimi',
  'Malware scanning': 'Zararlı yazılım taraması',
  'Isolated tool runtime': 'Yalıtılmış araç ortamı'
};
const FINDINGS_TR_PATTERNS = [
  [/^Header (.+) absent$/, (m) => `${m[1]} başlığı gönderilmemiş`],
  [/^Version banner disclosed \((.+)\)$/, (m) => `Sürüm bilgisi açığa çıkmış (${m[1]})`],
  [/^Cookie '(.*)' weak flags$/s, (m) => `'${m[1]}' çerezinin koruması zayıf`],
  [/^Previous issuer: (.*) -> New issuer: (.*)$/s, (m) => `Önceki kurum: ${m[1]} → Yeni kurum: ${m[2]}`],
  [/^entropy=(.+)$/, (m) => `entropi=${m[1]}`],
  [/^Possible secret in response \((.+)\)$/, (m) => `Yanıtta gizli anahtar olabilir (${m[1]})`],
  [/^Parameter '(.*)' reflected in response$/s, (m) => `'${m[1]}' parametresi yanıtta yansıtılıyor`],
  [/^Parameter '(.*)' appears in the response; the reflected value is omitted\.$/s, (m) => `'${m[1]}' parametresinin değeri yanıtta geçiyor; değer gösterilmiyor.`],
  [/^Discovered endpoint (.+)$/, (m) => `Bulunan adres: ${m[1]}`],
  [/^(\S+) gave (.+) HTTP (\d+) with (\d+)% of the original answer\. Check whether this access is intended\.$/s,
    (m) => `${m[1]}: ${findingTr(m[2])} HTTP ${m[3]} aldı; özgün yanıtla benzerlik %${m[4]}. Bu erişim bilerek mi verilmiş, denetle.`],
  [/^Nuclei template (.+) matched\. Matcher: (.+)\.$/s, (m) => `Nuclei şablonu eşleşti: ${m[1]}. Eşleştirici: ${m[2]}.`]
];
/** Return the Turkish form of a daemon text; unknown text stays as it is. */
function findingTr(text) {
  const known = (part) => Object.hasOwn(FINDINGS_TR, part) ? FINDINGS_TR[part] : null;
  const value = String(text ?? '');
  if (known(value)) return known(value);
  for (const [pattern, format] of FINDINGS_TR_PATTERNS) {
    const match = pattern.exec(value);
    if (match) return format(match);
  }
  // Cookie findings list several fixed issues.
  const parts = value.split(', ');
  return parts.every(known) ? parts.map(known).join(', ') : value;
}
if (typeof module !== 'undefined') module.exports = { findingTr };
