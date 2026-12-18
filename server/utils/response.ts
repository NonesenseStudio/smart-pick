export const ok = <T>(data: T) => ({ code: 200, message: "成功", data });
export const fail = (message: string, code = 400) => ({
  code,
  message,
  data: null,
});
