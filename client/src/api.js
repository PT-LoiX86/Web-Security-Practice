const API_BASE = "http://localhost:4000/api";

export async function apiRequest(
  path,
  { method = "GET", body, token, clientIp } = {},
) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) headers.Authorization = `Bearer ${token}`;
  if (clientIp) headers["X-Demo-Client-IP"] = clientIp;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  return { status: response.status, ok: response.ok, data };
}
