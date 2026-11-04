/** 自分自身や内部のネットワークを指す宛先は取得しない */
export function isPublicUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  // 末尾のピリオド (localhost. など) は、同じ宛先を指すので取り除いてから調べる
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host || (!host.includes('.') && !host.includes(':'))) return false; // localhost など
  if (/(^|\.)(local|internal|localhost|lan|home|corp|intranet)$/.test(host)) return false;
  if (host.includes(':')) {
    // IPv6 は、グローバルユニキャスト (2000::/3) だけを通す。IPv4 を埋め込んだ形 (::a.b.c.d、::ffff:、64:ff9b::) は通さない
    // 6to4 (2002::/16) と Teredo (2001:0::/32) も、IPv4 を埋め込んでいるので通さない
    return /^[23][0-9a-f]{3}:/.test(host) && !/^2002:|^2001:(0?:|:)/.test(host);
  }
  const ip = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ip) return true;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224);
}
