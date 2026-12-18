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
