import type {
  RegionCode,
  ScanRecord,
  UserProfile,
  WasteClass,
} from '../types';

export type GetTokenFn = () => Promise<string | null>;

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Request failed. Please try again.'
    );
  }
  return data as T;
}

async function buildAuthHeaders(getToken: GetTokenFn): Promise<Record<string, string>> {
  const token = await getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface AuthConfigResponse {
  clerkPublishableKey: string;
  authConfigured: boolean;
}

export async function fetchAuthConfig(): Promise<AuthConfigResponse> {
  const envKey = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '').trim();
  try {
    const res = await fetch('/api/auth/config');
    if (res.ok) {
      const data = (await res.json()) as AuthConfigResponse;
      return {
        clerkPublishableKey: data.clerkPublishableKey || envKey,
        authConfigured: Boolean(data.clerkPublishableKey || envKey),
      };
    }
  } catch {
    // Fall back to Vite env variable if server config endpoint is temporarily unreachable
  }
  return {
    clerkPublishableKey: envKey,
    authConfigured: Boolean(envKey),
  };
}

export const profileApi = {
  async get(getToken: GetTokenFn): Promise<UserProfile> {
    const res = await fetch('/api/profile', {
      headers: await buildAuthHeaders(getToken),
    });
    const data = await parseJsonOrThrow<{ profile: UserProfile }>(res);
    return data.profile;
  },

  async update(
    getToken: GetTokenFn,
    updates: Partial<
      Pick<UserProfile, 'display_name' | 'region' | 'share_corrections' | 'keep_images'>
    >
  ): Promise<UserProfile> {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: await buildAuthHeaders(getToken),
      body: JSON.stringify(updates),
    });
    const data = await parseJsonOrThrow<{ profile: UserProfile }>(res);
    return data.profile;
  },

  async deleteAccount(getToken: GetTokenFn): Promise<void> {
    const res = await fetch('/api/auth/account', {
      method: 'DELETE',
      headers: await buildAuthHeaders(getToken),
    });
    await parseJsonOrThrow<{ deleted: boolean }>(res);
  },
};

export const scansApi = {
  async list(
    getToken: GetTokenFn,
    filters?: {
      materialClass?: WasteClass | 'all';
      from?: string;
      to?: string;
    }
  ): Promise<ScanRecord[]> {
    const params = new URLSearchParams();
    if (filters?.materialClass && filters.materialClass !== 'all') {
      params.set('class', filters.materialClass);
    }
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/scans${qs}`, {
      headers: await buildAuthHeaders(getToken),
    });
    const data = await parseJsonOrThrow<{ scans: ScanRecord[] }>(res);
    return data.scans;
  },

  async create(
    getToken: GetTokenFn,
    payload: {
      item_name: string;
      predicted_class: WasteClass;
      confidence: number;
      region: RegionCode;
      save_image: boolean;
      image_data_url?: string | null;
    }
  ): Promise<ScanRecord> {
    const res = await fetch('/api/scans', {
      method: 'POST',
      headers: await buildAuthHeaders(getToken),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ scan: ScanRecord }>(res);
    return data.scan;
  },

  async submitCorrection(
    getToken: GetTokenFn,
    scanId: string,
    correctedClass: WasteClass
  ): Promise<ScanRecord> {
    const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/correction`, {
      method: 'PATCH',
      headers: await buildAuthHeaders(getToken),
      body: JSON.stringify({ corrected_class: correctedClass }),
    });
    const data = await parseJsonOrThrow<{ scan: ScanRecord }>(res);
    return data.scan;
  },

  async remove(getToken: GetTokenFn, scanId: string): Promise<void> {
    const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}`, {
      method: 'DELETE',
      headers: await buildAuthHeaders(getToken),
    });
    await parseJsonOrThrow<{ deleted: boolean }>(res);
  },

  async clearAll(getToken: GetTokenFn): Promise<void> {
    const res = await fetch('/api/scans', {
      method: 'DELETE',
      headers: await buildAuthHeaders(getToken),
    });
    await parseJsonOrThrow<{ cleared: boolean }>(res);
  },
};
