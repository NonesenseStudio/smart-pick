import { createRouter, createWebHashHistory } from "vue-router";

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    ...(import.meta.env.DEV
      ? [
          {
            path: "/test/api",
            name: "api-test",
            component: () => import("./views/test/api.vue"),
          },
        ]
      : []),
    {
      path: "/",
      name: "chat",
      component: () => import("./views/ChatPage.vue"),
    },
    {
      path: "/products",
      name: "products",
      component: () => import("./views/ProductsPage.vue"),
    },
    {
      path: "/products/:id",
      name: "product-detail",
      component: () => import("./views/ProductDetailPage.vue"),
    },
    {
      path: "/compare",
      redirect: (to) => ({
        name: "products",
        query: { compare: to.query.ids },
      }),
    },
    {
      path: "/assistant/activity",
      name: "assistant-activity",
      component: () => import("./views/AssistantActivityPage.vue"),
    },
    {
      path: "/cart",
      name: "cart",
      component: () => import("./views/CartPage.vue"),
    },
    {
      path: "/terms",
      name: "terms",
      component: () => import("./views/AgreementPage.vue"),
    },
    {
      path: "/privacy",
      name: "privacy",
      component: () => import("./views/AgreementPage.vue"),
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});
