/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend API base URL — e.g. http://localhost:8000 or Supabase Functions URL */
  readonly VITE_API_BASE_URL: string;
  /** Optional bearer token sent on every request to the backend */
  readonly VITE_API_KEY: string;
  /** Optional STT provider API key forwarded by the backend */
  readonly VITE_STT_API_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
