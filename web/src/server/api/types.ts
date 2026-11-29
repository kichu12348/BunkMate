import type { StudentRequest } from "@bunkmate/core/student-api";
import type { D1Database } from "@cloudflare/workers-types";

export interface Env {
  SESSIONS: D1Database;
  BUNKMATE_API_URL?: string;
  BUNKMATE_SESSION_KEY?: string;
  BUNKMATE_FORUM_URL?: string;
  BUNKMATE_KTU_URL?: string;
  BUNKMATE_KLIPY_KEY?: string;
  BUNKMATE_KLIPY_URL?: string;
  BUNKMATE_SEATING_ADMINS?: string;
  BUNKMATE_HF_TOKEN?: string;
  BUNKMATE_OCR_SPACE_URL?: string;
}

export interface Session {
  id_hash: string;
  account_id: string;
  token: string;
  profile: string;
  expires_at: number;
}

export interface SavedSession {
  id: string;
  value: string;
}

export interface UpstreamProfile {
  first_name?: string;
  last_name?: string;
  user: {
    id: number;
    username: string;
    settings?: {
      default_academic_year?: string;
      default_semester?: string;
    };
  };
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type UpstreamRequester = (
  description: StudentRequest,
  token?: string,
) => Promise<Response>;

export interface AppVariables {
  url: URL;
  upstream: UpstreamRequester;
  session: Session;
}

export interface AppEnv {
  Bindings: Env;
  Variables: AppVariables;
}
