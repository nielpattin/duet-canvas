import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildMcpServer } from "./mcp.ts";

test("the MCP server exposes the canvas tools and reads the room", async () => {
  const server = buildMcpServer("http://127.0.0.1:5858");
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    assert.ok(tools.some((tool) => tool.name === "get_canvas"));
    assert.ok(tools.some((tool) => tool.name === "create_shapes"));

    const result = await client.callTool({ name: "get_canvas", arguments: {} });
    assert.equal(result.isError, undefined);
    assert.ok(Array.isArray(result.content));
    assert.ok(result.content.length > 0);
  } finally {
    await client.close();
    await server.close();
  }
});
