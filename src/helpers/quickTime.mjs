export function validQuickTime(text) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text.trim());
}

export function pointMinute(x, y) {
  const theta = Math.atan2(x, -y);
  return (Math.round(theta * 30 / Math.PI) + 60) % 60;
}
