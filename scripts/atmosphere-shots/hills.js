// The check's hills (metres over the plane at metres east x, north y): a ridge and a cone
export const HILLS = (x, y) => 900 * Math.max(0, 1 - Math.abs(x - 4000 + 0.3 * y) / 600) + 1400 * Math.max(0, 1 - Math.hypot(x + 6000, y - 5000) / 2500);
