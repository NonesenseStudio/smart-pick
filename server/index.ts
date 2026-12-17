import { Hono } from "hono";
import type { ApiResponse, HealthData, Category } from "../shared/types";
const app = new Hono();

app.get("/api/health", (c) => {
  const result: ApiResponse<HealthData> = {
    code: 200,
    message: "服务运行正常",
    data: {
      name: "SmartPick",
      version: "1.0.0",
    },
  };

  return c.json(result);
});

app.get("/api/categories", (c) => {
  const result: ApiResponse<Category[]> = {
    code: 200,
    message: "获取商品分类成功",
    data: [
      {
        id: 1,
        name: "手机",
      },
      {
        id: 2,
        name: "笔记本电脑",
      },
      {
        id: 3,
        name: "平板电脑",
      },
      {
        id: 4,
        name: "耳机",
      },
      {
        id: 5,
        name: "智能手表",
      },
    ],
  };
  return c.json(result);
});

export default app;
