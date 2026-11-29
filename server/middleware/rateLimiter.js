const ipBuckets = new Map();

const WINDOW_MS = 60 * 1000; // 1 minute window
const MAX_REQUESTS_PER_WINDOW = 8; // Max 8 login attempts per minute per IP

export function ipLoginRateLimiter(req, res, next) {
  const ip = req.effectiveClientIp;
  const now = Date.now();

  let bucket = ipBuckets.get(ip);
  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    bucket = { count: 0, windowStart: now };
  }

  bucket.count += 1;
  ipBuckets.set(ip, bucket);

  if (bucket.count > MAX_REQUESTS_PER_WINDOW) {
    console.log(
      `[RATE-LIMIT] BLOCKED IP ${ip} (${bucket.count}/${MAX_REQUESTS_PER_WINDOW} requests in 60s window)`,
    );
    return res.status(429).json({
      message:
        "Too many login requests from this IP address. Please wait 1 minute and try again.",
    });
  }

  next();
}
