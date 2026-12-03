import fs from "fs";
import path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { getDbPath } from "../db/database";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

let clientInstance: Client | null = null;
let connectingPromise: Promise<Client> | null = null;

function resolveServerSpawn(): { command: string; args: string[] } {
  const isTsRuntime = __filename.endsWith(".ts");
  const tsPath = path.resolve(__dirname, "server.ts");
  const jsPath = path.resolve(__dirname, "server.js");

  if (!isTsRuntime && fs.existsSync(jsPath)) {
    return {
      command: process.execPath,
      args: [jsPath],
    };
  }

  try {
    const tsxCli = require.resolve("tsx/cli");
    return {
      command: process.execPath,
      args: [tsxCli, tsPath],
    };
  } catch {
    return {
      command: process.execPath,
      args: [jsPath],
    };
  }
}

export async function getMcpClient(): Promise<Client> {
  if (clientInstance) {
    return clientInstance;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  connectingPromise = (async () => {
    const { command, args } = resolveServerSpawn();
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (typeof v === "string") {
        env[k] = v;
      }
    }
    env.ELECTRON_RUN_AS_NODE = "1";
    env.PLANTCARE_DB_PATH = getDbPath();

    const transport = new StdioClientTransport({
      command,
      args,
      env,
      stderr: "pipe",
    });

    const client = new Client({
      name: "plantcare-backend-client",
      version: "1.0.0",
    });

    client.onclose = () => {
      clientInstance = null;
      connectingPromise = null;
    };

    await client.connect(transport);
    clientInstance = client;
    return client;
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}

export async function listMcpTools(): Promise<McpToolDefinition[]> {
  const client = await getMcpClient();
  const result = await client.listTools();
  return result.tools.map((t) => ({
    name: t.name,
    description: t.description || "",
    inputSchema: (t.inputSchema as Record<string, unknown>) || {
      type: "object",
      properties: {},
    },
  }));
}

export async function callMcpTool(
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  const client = await getMcpClient();
  const result = await client.callTool({
    name,
    arguments: args,
  });

  const content = Array.isArray(result.content) ? result.content : [];
  const textParts = content
    .filter(
      (item): item is { type: "text"; text: string } =>
        typeof item === "object" &&
        item !== null &&
        item.type === "text" &&
        typeof item.text === "string"
    )
    .map((item) => item.text);

  return textParts.join("\n") || JSON.stringify(result);
}

export async function closeMcpClient(): Promise<void> {
  if (clientInstance) {
    await clientInstance.close();
    clientInstance = null;
  }
}
