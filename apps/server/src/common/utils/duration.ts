const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

/**
 * 将 `15m`、`1h`、`30d` 这类时长字符串转换为秒，无法解析时返回默认值。
 */
export function parseDurationToSeconds(value: string, fallback = 900): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim());
  if (!match) return fallback;

  const amount = Number(match[1]);
  const unit = UNIT_SECONDS[match[2] ?? ''];
  if (!Number.isFinite(amount) || amount <= 0 || !unit) return fallback;

  return amount * unit;
}
