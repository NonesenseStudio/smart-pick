import { Hono } from "hono";
import health from "./health";
import categories from "./categories";
import products from "./products";
import cart from "./cart";
import chat from "./chat";
import assistant from "./assistant";
import commerce from "./commerce";
import type { AppEnv } from "./shared";

const routes = new Hono<AppEnv>();

routes.route("/", health);
routes.route("/", categories);
routes.route("/", products);
routes.route("/", cart);
routes.route("/", chat);
routes.route("/", assistant);
routes.route("/", commerce);

export default routes;
