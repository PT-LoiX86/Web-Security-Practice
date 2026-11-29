import net from "node:net";

export function resolveClientIp(req, res, next) {
  // Extract the real network IP first
  const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
  const realIp = rawIp.startsWith("::ffff:") ? rawIp.slice(7) : rawIp;
  req.realClientIp = realIp;

  // Override with simulation header only when demo simulation is enabled
  const simulatedHeader = req.get("X-Demo-Client-IP")?.trim();
  if (
    process.env.ENABLE_IP_SIMULATION === "true" &&
    simulatedHeader &&
    net.isIP(simulatedHeader)
  ) {
    req.effectiveClientIp = simulatedHeader;
  } else {
    req.effectiveClientIp = realIp;
  }

  console.log(
    `[IP-CHECK] ${req.method} ${req.path} | Real IP: ${req.realClientIp} | Effective IP: ${req.effectiveClientIp}`,
  );
  next();
}
