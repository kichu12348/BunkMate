import { studentRequests } from "@bunkmate/core/student-api";
import axios, { AxiosInstance } from "axios";
import { API_CONFIG, ADAPTER } from "../constants/config";
import { kvHelper } from "../kv/kvStore";

export interface Notification {
  id: string;
  type: string;
  notifiable_type: string;
  notifiable_id: number;
  data?: string;
  read_at: string | null;
  created_at: string;
  updated_at?: string;
}

class NotificationsService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: API_CONFIG.BASE_URL,
      timeout: API_CONFIG.TIMEOUT,
      adapter: ADAPTER,
      headers: {
        "Content-Type": "application/json",
      },
    });

    this.api.interceptors.request.use(
      async (config) => {
        const token = kvHelper.getAuthToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error),
    );
  }

  async getNotifications(): Promise<Notification[]> {
    try {
      const response = await this.api.request<Notification[]>(
        studentRequests.alerts(),
      );
      return response.data;
    } catch (error) {
      console.error("Error fetching notifications:", error);
      throw error;
    }
  }
}

export const notificationsService = new NotificationsService();
