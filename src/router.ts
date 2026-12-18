import { createRouter, createWebHashHistory } from "vue-router";

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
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
