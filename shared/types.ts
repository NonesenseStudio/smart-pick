export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface HealthData {
  name: string;
  version: string;
  ai: boolean;
}

export interface Category {
  id: number;
  name: string;
}

export interface Product {
  id: number;
  name: string;
  categoryId: number;
  price: number;
  stock: number;
}

export interface ProductDetail extends Product {
  brand?: string;
  specs: Record<string, string>;
}

export interface Preferences {
  budget?: number | null;
  brand?: string | null;
  usage?: string | null;
}

export interface KnowledgeSource {
  id: string;
  title: string;
  text: string;
}

export interface PurchaseItem {
  productId: number;
  quantity: number;
}

export interface Order {
  id: string;
  items: (PurchaseItem & { name: string; price: number })[];
  total: number;
  createdAt: string;
}

export type AssistantAttachment =
  | { type: "products"; products: ProductDetail[] }
  | { type: "comparison"; products: ProductDetail[] }
  | {
      type: "bundle";
      products: ProductDetail[];
      total: number;
      budget: number;
    }
  | { type: "sources"; sources: KnowledgeSource[] }
  | {
      type: "cart_proposal";
      id: string;
      products: (ProductDetail & { quantity: number })[];
    }
  | { type: "preferences"; preferences: Preferences };

export type AssistantEvent =
  | AssistantAttachment
  | { type: "request"; id: string }
  | { type: "text"; text: string }
  | { type: "clear_text" }
  | { type: "mode"; mode: "ai" | "demo" }
  | {
      type: "trace";
      id: string;
      name: string;
      state: "running" | "done" | "error";
      summary: string;
      duration?: number;
    }
  | {
      type: "usage";
      calls: number;
      inputTokens: number;
      outputTokens: number;
      reportedTurns: number;
      duration: number;
    }
  | { type: "done" }
  | { type: "error"; message: string };

export type CreateProductInput = Omit<Product, "id">;

export interface CartItem extends Product {
  quantity: number;
}

export interface ChatReply {
  reply: string;
  mode: "ai" | "demo";
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
