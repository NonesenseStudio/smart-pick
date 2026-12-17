export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface HealthData {
  name: string;
  version: string;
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
