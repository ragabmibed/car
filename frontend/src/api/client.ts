const TOKEN_KEY = 'arabity_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const isFormData = options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event('arabity:unauthorized'));
    if (path !== '/api/auth/login') {
      window.location.replace('/');
    }
  }

  if (!response.ok) {
    throw new Error(data.error || 'حدث خطأ أثناء الاتصال بالخادم.');
  }

  return data as T;
}

export function resolveProtectedFileUrl(url: string): string {
  if (url.startsWith('/uploads/')) {
    return `/api/files/${url.slice('/uploads/'.length)}`;
  }
  if (url.startsWith('/api/files/')) {
    return url;
  }
  const cleanName = url.split('/').pop() ?? '';
  return `/api/files/${cleanName}`;
}

export async function fetchProtectedFileBlobUrl(url: string): Promise<string> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(resolveProtectedFileUrl(url), { headers });

  if (response.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event('arabity:unauthorized'));
    window.location.replace('/');
    throw new Error('انتهت صلاحية الجلسة.');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'تعذر تحميل الصورة.');
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
