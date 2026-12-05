import type { APIRoute } from "astro";
import {
  CopilotRuntime,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";
import { createConfiguredAgent } from "../_server/agent/configuredAgent";
import { authenticate } from "../_server/auth/authenticate";
import { measureApi } from "../_metrics";
import {
  REPORT_CATALOG_ID,
  reportCatalogSchema,
} from "../../../lib/generative-ui/reportCatalog";
import { userContext } from "../_server/agent/userContext";
import { ChatHistoryRunner } from "../_server/agent/chatHistoryRunner";

async function buildHandler() {
  const agent = await createConfiguredAgent();

  const runtime = new CopilotRuntime({
    agents: { default: agent },
    runner: new ChatHistoryRunner(),
    a2ui: {
      schema: reportCatalogSchema,
      defaultCatalogId: REPORT_CATALOG_ID,
      injectA2UITool: true,
    },
    openGenerativeUI: { agents: ["default"] },
  });

  const handler = createCopilotRuntimeHandler({
    runtime,
    basePath: "/api/copilotkit",
  });

  return handler;
}
let runtimeHandlerPromise: ReturnType<typeof buildHandler> | undefined;
function getHandler() {
  if (!runtimeHandlerPromise) {
    runtimeHandlerPromise = buildHandler().catch((error) => {
      // 初期化に失敗した場合は、次のリクエストで再試行する。
      runtimeHandlerPromise = undefined;
      throw error;
    });
  }
  return runtimeHandlerPromise;
}

// 全リクエストで認証し、失敗したら 401 を返す(ランタイムには、認証済みのリクエストだけを渡す)
// 検証したユーザー ID を、この処理の間だけ持たせる(エージェントへの送信で、本文に入れる)
// 件数・処理時間は、サブパスをまとめて "copilotkit" として記録する
export const ALL: APIRoute = ({ request }) =>
  measureApi("copilotkit", async () => {
    const userId = await authenticate(request);
    if (!userId) return new Response("Unauthorized", { status: 401 });
    return userContext.run(
      {
        userId,
        ...(import.meta.env.DEV
          ? { localAuthCookie: request.headers.get("cookie") ?? undefined }
          : {}),
      },
      async function forwardToRuntime() {
        const handler = await getHandler();
        return handler(request);
      },
    );
  });
