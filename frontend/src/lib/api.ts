const env = import.meta.env;

export const API_ENDPOINTS = {
  customer: env.VITE_CUSTOMER_API || "http://127.0.0.1:8003/api/v1",
  customerWs: env.VITE_CUSTOMER_WS || "ws://127.0.0.1:8003/api/v1/realtime",
  commerce: env.VITE_COMMERCE_API || "http://127.0.0.1:8001/api/v1",
  ai: env.VITE_AI_API || "http://127.0.0.1:8002/api/v1",
};

export interface ServiceHealthState {
  commerce: boolean;
  ai: boolean;
  customer: boolean;
}

export interface DemoPersona {
  id: string;
  name: string;
  role: "user" | "staff" | "admin";
  badge: string;
  description: string;
  access_token: string;
}

export interface ProductItem {
  id: string;
  name: string;
  category: string;
  sale_mode: "in_stock" | "group_buy";
  sale_mode_label: string;
  price: number;
  stock: number;
  status: string;
  badge_tone: string;
  tagline: string;
  description: string;
  specs: Record<string, string>;
}

export interface OrderLineItem {
  product_id: string;
  product_name: string;
  spec_label: string;
  quantity: number;
  unit_price: number;
}

export interface OrderRecord {
  id: string;
  user_id: string;
  status: string;
  status_label: string;
  total_amount: number;
  receiver_name: string;
  receiver_phone: string;
  shipping_address: string;
  note?: string | null;
  items: OrderLineItem[];
  created_at?: string | null;
}

export interface LogisticsInfo {
  order_id: string;
  carrier: string;
  tracking_no: string;
  status: string;
  status_label: string;
  insured_amount: number;
  timeline: Array<{
    time: string;
    title: string;
    detail: string;
  }>;
}

export interface AfterSaleInfo {
  id: string;
  order_id: string;
  user_id: string;
  service_type: string;
  status: string;
  status_label: string;
  reason: string;
  refund_amount: number;
  resolution_note: string;
  created_at?: string | null;
}

export interface PageActionInfo {
  label: string;
  description: string;
  href: string;
}

export interface ClarifyChoice {
  object_type: string;
  object_id: string;
  label: string;
  description: string;
}

export interface ChatMessageItem {
  message_id?: string;
  conversation_id?: string;
  role: "USER" | "AI" | "HUMAN" | string;
  type?: string;
  content: {
    text?: string;
    reply_type?: string;
    summary?: string | null;
    page_action?: PageActionInfo | null;
    choices?: ClarifyChoice[] | null;
    object_type?: string;
    object_id?: string;
    label?: string;
  };
  created_at?: string | null;
}

export interface HandoffTicket {
  id: string;
  conversation_id: string;
  user_id: string;
  summary: string;
  status: "WAITING" | "ACTIVE" | "RESOLVED" | string;
  staff_id?: string | null;
  created_at?: string | null;
}

export interface AgentRunSummary {
  id: string;
  conversation_id: string;
  status: string;
  state: string;
  model_name: string;
  prompt_version: string;
  latency_ms?: number | null;
  input_tokens: number;
  output_tokens: number;
  preview?: string;
  created_at?: string | null;
}

export interface AgentRunDetail {
  run: {
    id: string;
    conversation_id: string;
    status: string;
    state: string;
    model_name: string;
    prompt_version: string;
    outcome?: {
      reply_type?: string;
      text?: string;
      summary?: string | null;
      page_action?: PageActionInfo | null;
      choices?: ClarifyChoice[] | null;
    } | null;
    latency_ms?: number | null;
    input_tokens: number;
    output_tokens: number;
    created_at?: string | null;
  };
  tool_calls: Array<{
    id: string;
    tool_call_id: string;
    tool_name: string;
    arguments: Record<string, unknown>;
    result?: Record<string, unknown> | null;
    success?: boolean | null;
    latency_ms?: number | null;
    created_at?: string | null;
  }>;
}

export interface KnowledgeChunkItem {
  id: string;
  file_name: string;
  content: string;
  score?: number;
  created_at?: string | null;
}

async function requestJson<T>(url: string, token?: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const resp = await fetch(url, { ...init, headers });
  if (!resp.ok) {
    let errDetail = `请求失败 (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.detail) errDetail = String(errBody.detail);
    } catch {
      // ignore
    }
    throw new Error(errDetail);
  }
  const text = await resp.text();
  return (text ? JSON.parse(text) : {}) as T;
}

async function probeHealth(apiBase: string): Promise<boolean> {
  const healthUrl = `${apiBase.replace(/\/api\/v1\/?$/, "")}/health`;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 2000);
  try {
    const res = await fetch(healthUrl, { signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export const api = {
  // Service Health (:8001, :8002, :8003)
  checkServiceHealth: async (): Promise<ServiceHealthState> => {
    const [commerce, ai, customer] = await Promise.all([
      probeHealth(API_ENDPOINTS.commerce),
      probeHealth(API_ENDPOINTS.ai),
      probeHealth(API_ENDPOINTS.customer),
    ]);
    return { commerce, ai, customer };
  },

  // Auth & Personas
  getPersonas: () =>
    requestJson<{ personas: DemoPersona[] }>(`${API_ENDPOINTS.commerce}/auth/personas`),
  resetDemoData: () =>
    requestJson<{ success: boolean; message: string }>(`${API_ENDPOINTS.commerce}/auth/reset-demo`, undefined, {
      method: "POST",
    }),

  // Storefront Catalog & Orders
  listCatalog: (category?: string, q?: string) => {
    const params = new URLSearchParams();
    if (category && category !== "全部") params.set("category", category);
    if (q) params.set("q", q);
    const qs = params.toString();
    return requestJson<{ items: ProductItem[] }>(
      `${API_ENDPOINTS.commerce}/catalog/products${qs ? `?${qs}` : ""}`
    );
  },
  getProduct: (productId: string) =>
    requestJson<{ success: boolean; data: ProductItem | null; message: string }>(
      `${API_ENDPOINTS.commerce}/products/${productId}`
    ),
  listOrders: (token: string) =>
    requestJson<{ success: boolean; data: OrderRecord[] }>(`${API_ENDPOINTS.commerce}/orders`, token),
  getOrder: (token: string, orderId: string) =>
    requestJson<{ success: boolean; data: OrderRecord | null; message: string }>(
      `${API_ENDPOINTS.commerce}/orders/${orderId}`,
      token
    ),
  getLogistics: (token: string, orderId: string) =>
    requestJson<{ success: boolean; data: LogisticsInfo | null }>(
      `${API_ENDPOINTS.commerce}/orders/${orderId}/logistics`,
      token
    ),
  createOrder: (
    token: string,
    payload: {
      items: Array<{ product_id: string; quantity: number }>;
      receiver_name: string;
      receiver_phone: string;
      shipping_address: string;
      note?: string;
    }
  ) =>
    requestJson<{ success: boolean; data: OrderRecord }>(`${API_ENDPOINTS.commerce}/orders`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cancelOrder: (token: string, orderId: string, reason: string) =>
    requestJson<{ success: boolean; data: OrderRecord }>(
      `${API_ENDPOINTS.commerce}/orders/${orderId}/cancel`,
      token,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      }
    ),
  updateAddress: (
    token: string,
    orderId: string,
    payload: { receiver_name: string; receiver_phone: string; shipping_address: string }
  ) =>
    requestJson<{ success: boolean; data: OrderRecord }>(
      `${API_ENDPOINTS.commerce}/orders/${orderId}/address`,
      token,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),
  listAfterSales: (token: string, orderId?: string) =>
    requestJson<{ success: boolean; data: AfterSaleInfo[] }>(
      `${API_ENDPOINTS.commerce}/after-sales${orderId ? `?order_id=${encodeURIComponent(orderId)}` : ""}`,
      token
    ),
  createAfterSale: (
    token: string,
    payload: { order_id: string; service_type: string; reason: string; refund_amount?: number }
  ) =>
    requestJson<{ success: boolean; data: AfterSaleInfo }>(`${API_ENDPOINTS.commerce}/after-sales`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Customer Chat & Handoff (:8003)
  getChatHistory: (token: string) =>
    requestJson<{
      conversation_id: string;
      conversation_mode: "AI" | "QUEUED" | "HUMAN" | "CLOSED" | string;
      messages: ChatMessageItem[];
    }>(`${API_ENDPOINTS.customer}/chat/history`, token),
  sendChatMessage: (
    token: string,
    payload: { message_id: string; type: "text" | "object"; content: Record<string, unknown> }
  ) =>
    requestJson<void>(`${API_ENDPOINTS.customer}/chat/messages`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  switchToAi: (token: string) =>
    requestJson<{ conversation_id: string; conversation_mode: string }>(
      `${API_ENDPOINTS.customer}/chat/switch-to-ai`,
      token,
      { method: "POST" }
    ),

  // Staff Workbench (:8003 & :8001)
  getHandoffs: (staffToken: string) =>
    requestJson<HandoffTicket[]>(`${API_ENDPOINTS.customer}/handoffs`, staffToken),
  getHandoffMessages: (staffToken: string, handoffId: string) =>
    requestJson<{ handoff: HandoffTicket; messages: ChatMessageItem[] }>(
      `${API_ENDPOINTS.customer}/handoffs/${handoffId}/messages`,
      staffToken
    ),
  acceptHandoff: (staffToken: string, handoffId: string) =>
    requestJson<void>(`${API_ENDPOINTS.customer}/handoffs/${handoffId}/accept`, staffToken, {
      method: "POST",
    }),
  replyHandoff: (staffToken: string, handoffId: string, text: string) =>
    requestJson<void>(`${API_ENDPOINTS.customer}/handoffs/${handoffId}/messages`, staffToken, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  resolveHandoff: (staffToken: string, handoffId: string) =>
    requestJson<void>(`${API_ENDPOINTS.customer}/handoffs/${handoffId}/resolve`, staffToken, {
      method: "POST",
    }),
  getCustomerOverview: (staffToken: string, targetUserId: string) =>
    requestJson<{
      user: { id: string; name: string; badge: string };
      orders: OrderRecord[];
      after_sales: AfterSaleInfo[];
    }>(`${API_ENDPOINTS.commerce}/staff/users/${targetUserId}/overview`, staffToken),

  // Admin Metrics, Agent Runs & Knowledge (:8000 & :8002)
  getCsMetrics: (adminToken: string) =>
    requestJson<{ conversations: number; handoffs: number; queued: number; human: number }>(
      `${API_ENDPOINTS.customer}/admin/metrics`,
      adminToken
    ),
  getAiMetrics: (adminToken: string) =>
    requestJson<{
      agent_runs: number;
      failed_runs: number;
      total_tool_calls: number;
      average_latency_ms: number;
      input_tokens: number;
      output_tokens: number;
    }>(`${API_ENDPOINTS.ai}/admin/metrics`, adminToken),
  listAiRuns: (adminToken: string, limit = 40) =>
    requestJson<AgentRunSummary[]>(`${API_ENDPOINTS.ai}/runs?limit=${limit}`, adminToken),
  getAiRunDetail: (adminToken: string, runId: string) =>
    requestJson<AgentRunDetail>(`${API_ENDPOINTS.ai}/runs/${runId}`, adminToken),
  listKnowledge: (adminToken: string) =>
    requestJson<KnowledgeChunkItem[]>(`${API_ENDPOINTS.ai}/knowledge`, adminToken),
  searchKnowledge: (adminToken: string, query: string) =>
    requestJson<KnowledgeChunkItem[]>(
      `${API_ENDPOINTS.ai}/knowledge/search?q=${encodeURIComponent(query)}`,
      adminToken
    ),
  uploadKnowledge: (adminToken: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return requestJson<{ file_name: string; chunks: number }>(
      `${API_ENDPOINTS.ai}/knowledge/upload`,
      adminToken,
      {
        method: "POST",
        body: formData,
      }
    );
  },
  deleteKnowledge: (adminToken: string, chunkId: string) =>
    requestJson<{ deleted: string }>(`${API_ENDPOINTS.ai}/knowledge/${chunkId}`, adminToken, {
      method: "DELETE",
    }),
};
