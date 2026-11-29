import { studentApiBase, studentEndpoints } from "@bunkmate/core/student-api";
import { forumService, ktuService } from "@bunkmate/core/campus";

export const API_CONFIG = {
  BASE_URL: studentApiBase(process.env.EXPO_PUBLIC_API_URL),
  API_VERSION: "v1",
  ENDPOINTS: studentEndpoints,
  TIMEOUT: 60000, // 60 seconds
  RETRY_ATTEMPTS: 3,
};

export { ATTENDANCE_THRESHOLDS } from "@bunkmate/core/attendance-helpers";

export const ADAPTER = "fetch";

export { appConfig as APP_CONFIG } from "@bunkmate/core/app-config";

import { Easing } from "react-native-reanimated";

export const TAB_BAR_HEIGHT = 80;
export const TIMING_CONFIG = {
  duration: 200,
  easing: Easing.inOut(Easing.ease),
};

export const AUTH_ACCESS_TOKEN = "access_token";
export const SUBSCRIPTION_MODAL_SHOWN = "subscription_modal_shown";
export const THEME_MODE = "mode";
export const INSIGHTS_LOGGED = "insights_logged";
export const INSIGHTS_LOGGED_CODE = "ABCD_12348_";
export const PFP_URL = "pfp_url";
export const WEBSOCKET_TIMEOUT = 3000;
export const ACCOUNTS_KEY = "accounts";
export const UPDATE_TIME = "update_time";

export const CHAT_CONFIG = {
  GET_MESSAGES: (
    offset: number,
    limit: number,
    API_BASE_URL: string,
  ): string => {
    return API_BASE_URL + forumService.history(offset, limit);
  },
  KLIPY_API_KEY: process.env.EXPO_PUBLIC_KLIPY_API_KEY!,
  KLIPY_API_URL: process.env.EXPO_PUBLIC_KLIPY_API_URL!,
};

export const KTU_SCRAPER_CONFIG = {
  BASE_URL: process.env.EXPO_PUBLIC_KTU_SCRAPER_BASE_URL!,
  ...ktuService,
};

export const INSIGHTS_API_URL = process.env.EXPO_PUBLIC_INSIGHTS_URL!;

export const UPDATE_API_CONFIG = {
  BASE_URL: INSIGHTS_API_URL,
  VERSION: INSIGHTS_API_URL + "/version",
};
