export type ApiSettings = {
  protocol: "openai" | "anthropic";
  baseUrl: string;
  model: string;
  apiKey: string;
};
export const settingsKey = "smartpick.api-settings.v1";
export const defaultSettings: ApiSettings = {
  protocol: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "",
  apiKey: "",
};

export function loadSettings(): ApiSettings | null {
  try {
    const value = JSON.parse(localStorage.getItem(settingsKey) || "null");
    if (
      !value ||
      !["openai", "anthropic"].includes(value.protocol) ||
      ![value.baseUrl, value.model, value.apiKey].every(
        (v) => typeof v === "string",
      )
    )
      return null;
    return value as ApiSettings;
  } catch {
    return null;
  }
}
