/**
 * Environment-driven configuration descriptor for Firebase Auth + Firestore backend wiring.
 * Zero credentials or API keys are hardcoded; configure via .env / build environment.
 */
export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
}

export function getFirebaseEnvConfig(): FirebaseEnvConfig {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
    databaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID ?? '',
  };
}

export function getSyncEndpointUrl(): string {
  return (import.meta.env.VITE_SYNC_ENDPOINT ?? '').trim();
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

export function isSyncEndpointConfigured(): boolean {
  return getSyncEndpointUrl().length > 0;
}

export interface BackendConnectionDescriptor {
  mode: 'endpoint' | 'firebase_ready' | 'local_only';
  label: string;
  endpointUrl: string | null;
  projectId: string | null;
}

export function getBackendDescriptor(): BackendConnectionDescriptor {
  const endpointUrl = getSyncEndpointUrl();
  const fb = getFirebaseEnvConfig();

  if (endpointUrl) {
    return {
      mode: 'endpoint',
      label: 'Remote Sync Endpoint Configured',
      endpointUrl,
      projectId: fb.projectId || null,
    };
  }

  if (isFirebaseConfigured()) {
    return {
      mode: 'firebase_ready',
      label: `Firebase Config Present (${fb.projectId})`,
      endpointUrl: null,
      projectId: fb.projectId,
    };
  }

  return {
    mode: 'local_only',
    label: 'Local IndexedDB Queue (Awaiting Backend URL)',
    endpointUrl: null,
    projectId: null,
  };
}
