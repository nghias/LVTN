// client/src/services/aiChat.service.ts
import { ChatMessage, TinDangItem } from "@/components/home/home.data";

const RAW_ENV_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const API_ROOT = RAW_ENV_URL.replace(/\/auth\/?$/, "").replace(/\/$/, "");
const AI_CHAT_URL = API_ROOT.endsWith("/api")
  ? `${API_ROOT}/ai-chat`
  : `${API_ROOT}/api/ai-chat`;

const STORAGE_KEY = "xomtro_ai_chat_session_v1";

export interface AiChatHistoryItem {
  sender: "ai" | "user";
  text: string;
}

export interface AiChatResponse {
  success: boolean;
  message?: string;
  data?: {
    reply: string;
    suggestedRooms: TinDangItem[];
    suggestedQuestions?: string[];
  };
}

export interface SharedChatState {
  messages: ChatMessage[];
  dynamicQuestions: string[];
  isOpen: boolean;
  isTyping: boolean;
}

const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: "welcome-ai",
  sender: "ai",
  text: "Xin chào! Tôi là Trợ lý ảo AI của hệ thống Xóm Trọ. Bạn cần tìm phòng trống theo mức giá, xem tiện ích, hỏi phí dịch vụ & điện nước hay quy định đặt cọc giữ phòng?",
  time: "Bây giờ",
};

// Kho lưu trữ trạng thái dùng chung giữa Trang chủ (/) và Trang chi tiết (/tinDang/[MaPhong])
let sharedState: SharedChatState = {
  messages: [DEFAULT_WELCOME_MESSAGE],
  dynamicQuestions: [],
  isOpen: false,
  isTyping: false,
};

let isHydratedFromStorage = false;
const listeners = new Set<() => void>();

function notifyListeners(persist = true) {
  if (persist && typeof window !== "undefined") {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          messages: sharedState.messages,
          dynamicQuestions: sharedState.dynamicQuestions,
          isOpen: sharedState.isOpen,
        })
      );
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  }
  listeners.forEach((listener) => listener());
}

// Chỉ hydrate từ sessionStorage sau khi client mount (trong subscribe/useEffect) để tránh React Hydration #418
function hydrateFromStorage(): boolean {
  if (isHydratedFromStorage || typeof window === "undefined") return false;
  isHydratedFromStorage = true;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed?.messages) && parsed.messages.length > 0) {
      sharedState = {
        ...sharedState,
        messages: parsed.messages.map((m: ChatMessage) =>
          m.id === DEFAULT_WELCOME_MESSAGE.id
            ? { ...m, text: DEFAULT_WELCOME_MESSAGE.text }
            : m
        ),
        dynamicQuestions: Array.isArray(parsed?.dynamicQuestions)
          ? parsed.dynamicQuestions
          : [],
        isOpen: Boolean(parsed?.isOpen),
      };
      return true;
    }
  } catch {
    // Giữ nguyên mặc định nếu dữ liệu lưu trữ không hợp lệ
  }
  return false;
}

function formatCurrentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}

/**
 * Gọi API bằng XMLHttpRequest để KHÔNG kích hoạt màn hình GlobalLoadingProvider
 * giúp người dùng thao tác thoải mái trên giao diện trong lúc chờ AI trả lời
 */
function postAiChatSilent(
  message: string,
  history: AiChatHistoryItem[]
): Promise<AiChatResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", AI_CHAT_URL, true);
    xhr.timeout = 30000;
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("X-Skip-Global-Loading", "1");

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || "{}");
        resolve(json);
      } catch (err) {
        reject(err);
      }
    };

    xhr.ontimeout = () => {
      reject(new Error("Quá thời gian phản hồi từ máy chủ AI"));
    };

    xhr.onerror = () => {
      reject(new Error("Lỗi kết nối máy chủ AI"));
    };

    xhr.send(
      JSON.stringify({
        message,
        history: history.slice(-6),
      })
    );
  });
}

export const aiChatService = {
  // Không đọc sessionStorage đồng bộ ở đây để giữ SSR và lần render đầu tiên khớp 100%
  getState: (): SharedChatState => {
    return sharedState;
  },

  subscribe: (listener: () => void) => {
    listeners.add(listener);
    if (hydrateFromStorage()) {
      notifyListeners(false);
    }
    return () => {
      listeners.delete(listener);
    };
  },

  setOpen: (isOpen: boolean) => {
    hydrateFromStorage();
    if (sharedState.isOpen === isOpen) return;
    sharedState = { ...sharedState, isOpen };
    notifyListeners();
  },

  toggleOpen: () => {
    hydrateFromStorage();
    sharedState = { ...sharedState, isOpen: !sharedState.isOpen };
    notifyListeners();
  },

  clearDynamicQuestions: () => {
    hydrateFromStorage();
    sharedState = { ...sharedState, dynamicQuestions: [] };
    notifyListeners();
  },

  sendMessage: async (
    message: string,
    history: AiChatHistoryItem[] = []
  ): Promise<AiChatResponse> => {
    return postAiChatSilent(message, history);
  },

  // Gửi câu hỏi và cập nhật trực tiếp vào bộ nhớ chung xuyên trang
  askQuestion: async (rawContent: string): Promise<void> => {
    hydrateFromStorage();
    const content = rawContent.trim();
    if (!content || sharedState.isTyping) return;

    const historyForApi: AiChatHistoryItem[] = sharedState.messages
      .filter((m) => m.id !== "welcome-ai")
      .map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: content,
      time: formatCurrentTime(),
    };

    sharedState = {
      ...sharedState,
      isOpen: true,
      isTyping: true,
      messages: [...sharedState.messages, userMsg],
    };
    notifyListeners();

    try {
      const res = await postAiChatSilent(content, historyForApi);

      const aiReplyText =
        res?.success && res?.data?.reply
          ? res.data.reply
          : res?.message ||
            "Hiện tại hệ thống tư vấn đang bận, bạn vui lòng thử lại sau giây lát nhé!";

      // Đảm bảo luôn có MaTin = MaPhong để route /tinDang/[MaPhong] hoạt động ổn định
      const suggestedRooms =
        res?.success && Array.isArray(res?.data?.suggestedRooms)
          ? res.data.suggestedRooms.map((room) => ({
              ...room,
              MaTin: Number(room.MaPhong || room.MaTin),
            }))
          : [];

      const nextDynamicQuestions =
        res?.success &&
        Array.isArray(res?.data?.suggestedQuestions) &&
        res.data.suggestedQuestions.length > 0
          ? res.data.suggestedQuestions.filter((q) => q !== content)
          : sharedState.dynamicQuestions;

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: aiReplyText,
        time: formatCurrentTime(),
        suggestedRooms,
      };

      sharedState = {
        ...sharedState,
        isTyping: false,
        messages: [...sharedState.messages, aiMsg],
        dynamicQuestions: nextDynamicQuestions,
      };
      notifyListeners();
    } catch (error) {
      console.error("Lỗi khi gọi AI Chatbot:", error);
      const errorMsg: ChatMessage = {
        id: `ai-err-${Date.now()}`,
        sender: "ai",
        text: "Không thể kết nối tới máy chủ AI. Bạn vui lòng kiểm tra lại kết nối hoặc xem trực tiếp danh sách phòng trống trên trang nhé!",
        time: formatCurrentTime(),
      };

      sharedState = {
        ...sharedState,
        isTyping: false,
        messages: [...sharedState.messages, errorMsg],
      };
      notifyListeners();
    }
  },
};