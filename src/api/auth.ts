import { studentRequests } from "@bunkmate/core/student-api";
import axios, { AxiosInstance } from "axios";
import { API_CONFIG, ADAPTER } from "../constants/config";
import { kvHelper } from "../kv/kvStore";
import {
  LoginRequest,
  LoginResponse,
  ApiError,
  UserProfile,
  ResetOptionsResponse,
} from "../types/api";

class AuthService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      adapter: ADAPTER,
      baseURL: API_CONFIG.BASE_URL,
      timeout: API_CONFIG.TIMEOUT,
      headers: {
        "Content-Type": "application/json",
      },
    });

    this.api.interceptors.request.use(
      (config) => {
        const token = kvHelper.getAuthToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error),
    );

    // Add response interceptor for error handling
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          kvHelper.clearAuthToken();
        }
        return Promise.reject(this.handleApiError(error));
      },
    );
  }

  private handleApiError(error: any): ApiError {
    if (error.response?.data) {
      return {
        error: error.response.data.error || "API Error",
        message: error.response.data.message || error.message,
        status_code: error.response.status,
      };
    }

    return {
      error: "Network Error",
      message: error.message || "Something went wrong",
      status_code: 0,
    };
  }

  async lookupUsername(username: string): Promise<{ users: string[] }> {
    try {
      const response = await this.api.request<{ users: string[] }>(
        studentRequests.lookup(username),
      );

      return response.data;
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async login(credentials: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await this.api.request<LoginResponse>(
        studentRequests.login(credentials),
      );

      // Store the token
      kvHelper.setAuthToken(response.data.access_token);

      return response.data;
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async getCurrentUser(): Promise<UserProfile> {
    try {
      const response = await this.api.request<UserProfile>(
        studentRequests.profile(),
      );

      return response.data;
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async logout(): Promise<void> {
    kvHelper.clearAuthToken();
  }

  async refreshToken(): Promise<string | null> {
    const access_token = kvHelper.getAuthToken();
    if (!access_token) {
      return null; // No token to refresh
    }
    return access_token; // Return the current token
  }

  async isAuthenticated(): Promise<boolean> {
    const token = kvHelper.getAuthToken();
    return !!token;
  }

  async getCurrentToken(): Promise<string | null> {
    return kvHelper.getAuthToken();
  }

  async setDefaultYear(year: string): Promise<void> {
    try {
      await this.api.request(studentRequests.setYear(year));
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async setDefaultSemester(semester: string): Promise<void> {
    try {
      await this.api.request(studentRequests.setSemester(semester));
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async GetResetPasswordOptions(
    username: string,
  ): Promise<ResetOptionsResponse> {
    try {
      const res = await this.api.request<ResetOptionsResponse>(
        studentRequests.resetOptions(username),
      );
      return res.data;
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async RequestPasswordReset(
    username: string,
    option: "mail" | "sms",
  ): Promise<void> {
    try {
      await this.api.request(studentRequests.requestReset(username, option));
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  async VerifyPasswordReset(
    username: string,
    otp: string,
    password: string,
  ): Promise<void> {
    try {
      await this.api.request(
        studentRequests.verifyReset(username, otp, password),
      );
    } catch (error) {
      throw this.handleApiError(error);
    }
  }
}

export const authService = new AuthService();
