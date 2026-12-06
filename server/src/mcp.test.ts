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

test("deleting an agent block removes its link arrow", async () => {
  const server = buildMcpServer("http://127.0.0.1:5858");
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as Array<{ type: string; text?: string }>)[0]?.text ?? "{}";
    return JSON.parse(text);
  };
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const a = await call("add_text_block", { text: "link test source" });
    const b = await call("add_text_block", { text: "link test target", near: a.id });
    const before = await call("get_canvas", {});
    const arrow = before.shapes.find(
      (shape: { type: string; from?: string; to?: string }) =>
        shape.type === "arrow" && (shape.from === b.id || shape.to === b.id),
    );
    assert.ok(arrow, "the near block is joined by a link arrow");
    await call("delete_shapes", { ids: [b.id] });
    const after = await call("get_canvas", {});
    assert.equal(
      after.shapes.some((shape: { id: string }) => shape.id === arrow.id),
      false,
      "the orphaned link arrow is deleted with the block",
    );
    await call("delete_shapes", { ids: [a.id] });
  } finally {
    await client.close();
    await server.close();
  }
});

test("deleting the target of a link arrow keeps the arrow", async () => {
  const server = buildMcpServer("http://127.0.0.1:5858");
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as Array<{ type: string; text?: string }>)[0]?.text ?? "{}";
    return JSON.parse(text);
  };
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const target = await call("add_text_block", { text: "link keep target" });
    const answer = await call("add_text_block", { text: "link keep answer", near: target.id });
    const before = await call("get_canvas", {});
    const arrow = before.shapes.find(
      (shape: { type: string; from?: string; to?: string }) =>
        shape.type === "arrow" && (shape.from === answer.id || shape.to === answer.id),
    );
    assert.ok(arrow, "the near block is joined by a link arrow");
    await call("delete_shapes", { ids: [target.id] });
    const after = await call("get_canvas", {});
    const kept = after.shapes.find((shape: { id: string }) => shape.id === arrow.id);
    assert.ok(kept, "the arrow survives its target");
    assert.equal(kept.to, undefined, "the deleted end is no longer bound");
    await call("delete_shapes", { ids: [answer.id] });
  } finally {
    await client.close();
    await server.close();
  }
});
