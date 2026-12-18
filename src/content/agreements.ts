export type AgreementSection = { heading: string; paragraphs: string[] };

export const agreements: Record<
  "zh-CN" | "en",
  Record<"terms" | "privacy", AgreementSection[]>
> = {
  "zh-CN": {
    terms: [
      {
        heading: "服务范围",
        paragraphs: [
          "SmartPick 提供商品浏览、购物车和基于输入内容的选购建议。商品、库存、价格和功能可能发生变化，页面展示的信息不构成交易承诺。",
          "购物车仅用于记录选择，并不代表已下单、付款或预留库存。购买前请通过实际交易渠道核实价格、库存、配送和售后条款。",
        ],
      },
      {
        heading: "使用规则",
        paragraphs: [
          "请遵守适用法律，不得利用服务发布违法内容、侵犯他人权益、干扰系统运行或未经授权访问数据。请勿输入不必要的敏感个人信息或他人的个人信息。",
          "您对提交的内容及其合法性负责，并应妥善保管浏览器和自行配置的接口密钥。",
        ],
      },
      {
        heading: "人工智能建议",
        paragraphs: [
          "模型生成的内容可能不准确、不完整或过时，不应作为购买、财务或其他重要决定的唯一依据。请独立核实商品信息及适用条件。",
          "使用自定义模型时，您选择的服务商及其条款、计费和可用性由该服务商负责；请在配置前了解其规则。",
        ],
      },
      {
        heading: "服务变化与责任",
        paragraphs: [
          "服务可能因维护、网络故障或第三方服务变化而中断或调整。请自行保存需要保留的信息；清除浏览器数据或更换设备可能导致本地记录丢失。",
          "本协议不排除或限制适用法律规定不得排除或限制的权利与责任。",
        ],
      },
      {
        heading: "协议更新",
        paragraphs: [
          "服务或适用规则变化时，本协议可能更新。请在使用时查阅当前版本；具体生效方式以正式发布的协议为准。",
        ],
      },
    ],
    privacy: [
      {
        heading: "处理的信息与用途",
        paragraphs: [
          "为展示商品和购物车，浏览器会请求商品、分类和购物车接口。购物车接口使用访客标识 Cookie 区分购物车，并在服务端数据库中保存该标识对应的商品与数量。",
          "为提供聊天回复，您发送的消息会被提交至聊天接口。请求可能包含当前问题及部分此前已完成的对话，以维持上下文；请勿输入不必要的敏感信息。",
        ],
      },
      {
        heading: "浏览器存储",
        paragraphs: [
          "对话记录、主题、语言和自定义模型设置保存在当前浏览器的本地存储中，模型设置可能包含 API Key。使用共享设备时，其他能够访问该浏览器的人可能读取这些数据。",
          "您可在应用中删除对话或清除模型配置，也可通过浏览器清除站点数据。清除站点数据会删除本地记录和访客 Cookie；Cookie 清除后，原有服务端购物车可能无法再关联到当前浏览器。",
        ],
      },
      {
        heading: "模型服务与第三方",
        paragraphs: [
          "使用默认聊天功能时，消息由本服务的聊天接口处理，并可能发送至部署环境配置的模型服务商或 Cloudflare AI；实际接收方取决于部署配置。",
          "配置自定义模型后，浏览器会将消息、用于推荐的商品清单以及所需的接口凭证直接发送至您填写的接口地址。接收方、处理地点、保存期限和进一步使用由该服务商的政策及您的配置决定，请使用前确认。",
        ],
      },
      {
        heading: "保存与删除",
        paragraphs: [
          "本地数据通常保留至您删除或浏览器清理为止。购物车访客 Cookie 的有效期为 30 天；服务端购物车记录保存在数据库中，当前实现未设置自动删除期限。",
          "删除本地数据不会自动删除已发送给模型服务商的数据或服务端数据库中的购物车记录；有关第三方数据的删除，请联系相应服务商。",
        ],
      },
      {
        heading: "安全与您的选择",
        paragraphs: [
          "请保护您的设备及接口密钥，避免在公共设备保存密钥。您可以停止使用聊天功能、删除本地对话或清除自定义模型配置。",
          "有关服务端数据的访问、更正或删除以及其他个人信息权利，请联系本服务的实际运营方。运营方身份、联系方式、部署地点和第三方处理细节需在正式发布前由运营方补充。",
        ],
      },
    ],
  },
  en: {
    terms: [
      {
        heading: "Service",
        paragraphs: [
          "SmartPick offers product browsing, a cart and shopping suggestions. Products, prices, stock and features may change; displayed information is not a commitment to sell.",
          "The cart records selections; it does not place an order, take payment or reserve stock. Verify the purchase and after-sales terms with the actual seller.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: [
          "Follow applicable law and do not submit unlawful content, infringe others' rights, disrupt the service or access data without authorization. Avoid entering unnecessary sensitive information or other people's personal information.",
          "You are responsible for your submissions and for protecting your browser and configured API credentials.",
        ],
      },
      {
        heading: "AI suggestions",
        paragraphs: [
          "Generated content can be inaccurate, incomplete or outdated. Verify it independently before making a purchase or another important decision.",
          "Your selected custom model provider controls its own terms, charges and availability. Review its rules before configuring it.",
        ],
      },
      {
        heading: "Availability and liability",
        paragraphs: [
          "The service may change or be interrupted by maintenance, network issues or third-party services. Save information you need: clearing browser data or changing devices may remove local records.",
          "Nothing here excludes rights or liabilities that cannot be excluded under applicable law.",
        ],
      },
      {
        heading: "Updates",
        paragraphs: [
          "These terms may change as the service or applicable rules change. Consult the current version; the published terms will specify how changes take effect.",
        ],
      },
    ],
    privacy: [
      {
        heading: "Information and purposes",
        paragraphs: [
          "The browser requests product, category and cart data. The cart uses a visitor identifier cookie and stores the corresponding products and quantities in a server database.",
          "Messages you send are submitted to the chat endpoint. A request may include your current message and some previous completed messages for context; avoid unnecessary sensitive information.",
        ],
      },
      {
        heading: "Browser storage",
        paragraphs: [
          "Chat history, theme, language and custom model settings are stored in this browser. Model settings can include an API key. Anyone with access to a shared browser may be able to read them.",
          "You can delete chats or clear model settings in the app, or clear site data in your browser. Clearing site data removes local records and the visitor cookie; the existing server cart may then no longer be associated with this browser.",
        ],
      },
      {
        heading: "Model providers",
        paragraphs: [
          "With default chat, messages are handled by this service and may be sent to the model provider configured in the deployment or to Cloudflare AI. The recipient depends on deployment configuration.",
          "With a custom model, your browser sends messages, a product list used for recommendations and required credentials directly to your configured endpoint. Check the provider's policy and your configuration for recipients, location, retention and further use.",
        ],
      },
      {
        heading: "Retention and deletion",
        paragraphs: [
          "Local data generally remains until you delete it or the browser clears it. The cart visitor cookie lasts 30 days; the current implementation does not automatically delete server cart records.",
          "Deleting local data does not automatically delete data already sent to model providers or server cart records. Contact the relevant provider about its data.",
        ],
      },
      {
        heading: "Security and choices",
        paragraphs: [
          "Protect your device and API credentials, and avoid saving keys on shared devices. You can stop using chat, delete local chats or clear custom model settings.",
          "Contact the service operator regarding access, correction, deletion or other personal information rights. The operator must supply its identity, contact details, deployment location and third-party processing details before formal release.",
        ],
      },
    ],
  },
};
