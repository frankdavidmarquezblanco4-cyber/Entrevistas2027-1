import serverless from "serverless-http";
import { createApp } from "../../server/_core/app.js";

let handlerPromise: Promise<ReturnType<typeof serverless>> | undefined;

export const handler = async (...args: Parameters<ReturnType<typeof serverless>>) => {
  handlerPromise ??= createApp().then(app => serverless(app));
  const appHandler = await handlerPromise;
  return appHandler(...args);
};
