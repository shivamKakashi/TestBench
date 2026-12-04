/** Small fetch wrapper for the REST endpoints. Errors carry the server's message. */
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

interface ApiOptions { method?: 'GET' | 'POST'; body?: unknown; token?: string | null }

export async function api<T = unknown>(path: string, { method = 'GET', body, token }: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Cannot reach the assessment server. Check that you are on the same Wi-Fi and the server is running.', 0);
  }
  let data: { error?: string; code?: string } = {};
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
  return data as T;
}

/** Download a file from an admin-only endpoint (needs the bearer token, so a plain link won't do). */
export async function downloadWithToken(path: string, filename: string, token: string) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
