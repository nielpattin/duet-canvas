# Duet Canvas

A local infinite canvas that you use in the browser **and** your coding agent edits over MCP.
The server owns the canvas (SQLite), so the agent can read and edit it with the browser closed.

Any MCP client (Claude Code, omp, ...) can connect to it. The web app also has a built-in chat panel that drives [omp](https://github.com/can1357/oh-my-pi), Claude Code, Codex, opencode or pi, whichever you pick. You draw, mark things you want help with, and the agent answers next to them on the canvas.

Status: early (0.1). Expect rough edges. It is a local, single-user tool.

<p align="center"><img src="docs/screenshot.png" alt="The canvas with a diagram, an answered mark (grey with a green tick), an agent text block and a media card"></p>

<p align="center"><img src="docs/architecture.svg" width="560" alt="The browser and the agent both connect to one server. An edit from either is stored in SQLite and advances the canvas clock; the agent calls get_changes to see what the user changed before it edits. The browser also posts its selection and viewport to /api/context (ui-context.json)."></p>

## Requirements

- Node.js 22.18+, 24.11+ or 26+ (the server runs TypeScript directly) and [bun](https://bun.sh) 1.4.5.
- Optional: one or more of [omp](https://github.com/can1357/oh-my-pi), [Claude Code](https://code.claude.com), [Codex](https://github.com/openai/codex), [opencode](https://opencode.ai) or [pi](https://github.com/earendil-works/pi) on your `PATH`, each already signed in, for the in-app chat. Not needed if you only connect an MCP client.
- Optional: Docker, to run the server without Node.

## Run

```sh
git clone https://github.com/nielpattin/duet-canvas.git && cd duet-canvas
bun install
bun run dev              # web on http://localhost:5173, server on :5858
bun run --cwd web dev    # web only
# or production-style:
bun run build && bun run start   # everything on http://localhost:5858
# or Docker:
docker compose up --build
```

## Agent chat (native only)

The web app has an **Agent chat** panel that drives your own agent CLI. The agent's name at the top left of the panel is a dropdown: pick omp, Claude Code, Codex, opencode or pi (CLIs that are not found are listed greyed out). Each must be on your `PATH`, or set `OMP_BIN`, `CLAUDE_BIN`, `CODEX_BIN`, `OPENCODE_BIN`, `PI_BIN`. The server starts the CLI on first use; the choice, and each agent's last model and effort, are remembered.

<p align="center"><img src="docs/chat.svg" width="560" alt="The browser talks to the server over a WebSocket guarded by the token cookie; the server drives the picked agent CLI over stdio (omp and pi with --mode rpc, claude -p with stream-json, codex app-server, opencode acp); the agent calls back into the server over MCP with only the canvas tools."></p>

Claude Code runs one process per turn; pi speaks the same JSONL RPC as omp.

**Sign-in stays with each CLI.** This app never reads, stores or forwards their credentials: sign in yourself (`claude login`, `codex login`, `opencode auth login`, `pi auth login`) and the CLI uses its own. That is also what the vendors' terms require: Claude Code must run unmodified with the user's own login, and Codex's app-server sign-in is for local use only, never for a hosted service. Do not host this chat for other people.

### Run it with the CLI

```sh
bun link                 # once, from this repo: puts `cduet` on your PATH (~/.bun/bin)
cduet                    # start in the foreground and print the unlock link
cduet start -d           # run in the background (log: <data dir>/duet_canvas.log)
cduet status | stop | url | token | rotate
cduet start --port 5859 --data-dir D:\canvas
```

`start` builds `web/dist` if it is missing and prints a link ending in `?chat=<token>`. Open that link once (or paste it, or the bare `cduet token`, into the locked chat panel) and the server gives the browser an HttpOnly cookie. Cookies ignore the port, so one unlock also covers the Vite dev server on the same host (`localhost` and `127.0.0.1` count as different hosts). Without it the chat shows "locked" and `/chat` refuses the socket. The token lives in `<data dir>/chat-token`.

**If the token or its link leaks** (a screenshot, a shared terminal or log), run `cduet rotate`. It writes a new token; the running server reads the file on every check, so the old token stops working at once without a restart: old links, browsers' saved unlock and open chats are cut (the panel shows "locked" until you open the new link, which `cduet url` prints again). Deleting `<data dir>/chat-token` by hand does the same. `start -d` keeps the token out of `duet_canvas.log` (run `cduet url` for the link).

### What it does

- **Docker has no chat.** A container cannot see your agent CLIs, so the button is hidden there (the image sets `CANVAS_DOCKER=1`). Docker stays the way to give MCP clients the canvas.
- **The chat agent only has the canvas tools, as far as each CLI allows.**
  - omp runs with `--no-tools`, `tools.xdev: false`, no extensions/skills/rules/context files, and `--yolo`: no bash, edit, eval or filesystem access. Servers from your own `~/.omp/agent/mcp.json` are switched off for the chat (a project-level `enabled: false` stub per name); a warning shows if any other tool still gets through.
  - Claude Code runs with `--tools ""`, only the canvas MCP server (`--strict-mcp-config`), no user settings, CLAUDE.md files or memory.
  - opencode runs a `canvas` agent (project config in the workspace) that denies every tool except the canvas MCP server's. Your own global opencode instructions and plugins still load.
  - pi runs with no built-in tools, no extensions except its built-in MCP, no skills, prompt templates or context files, and the canvas MCP server only; its own MCP servers from `~/.pi/agent/mcp.json` are switched off for the chat, and an empty project `APPEND_SYSTEM.md` keeps your global one out of the prompt. A message restored by Esc comes back without its images, and a queue edit clears and re-queues the whole queue.
  - Codex cannot drop its own shell and file tools. It runs with a read-only sandbox and nothing is ever approved; your own MCP servers from `~/.codex/config.toml` still load.
- **Keys** (same as omp): Enter sends, and steers a running agent; Alt+Enter queues a follow-up for after the run; Esc stops (queued text returns to the box). Queued messages show as chips. omp, pi and Codex deliver a steer inside the running turn; Claude Code and opencode run it as soon as the turn ends, before follow-ups.
- **Model and effort** come from the agent (Claude Code: opus, sonnet, haiku or its default). The picker shows one provider at a time with a search across all. Changing either mid-chat keeps the same chat; the provider's prompt cache restarts for that turn.
- **Images:** attach, paste or drop (PNG, JPEG, GIF, WebP, up to 6, shrunk to 2000px).
- **Cost and context** of the current chat show under the box (spend, tokens in context; the bar turns amber, then red).
- **Chats** live in `<data dir>/sessions`: omp's sessions and pi's (in `sessions/pi`), plus a JSON transcript for Claude Code, Codex and opencode (each also resumes the agent's own session). **History** lists every agent's chats, tagged with the agent, and reopens one (switching agent if needed); **New chat** starts a new session and keeps the old file. Long chats render the newest 30 messages and load more as you scroll up.
- **Marks:** Ctrl+M marks the selection, Shift+M jumps to the next open mark; the top-right pill shows the open marks and jumps to the next one, and **Clear answered marks** in the context menu removes the answered ones.
- The panel follows the canvas light/dark/system theme.

## Connect your agent

**omp:** add the server to `.omp/mcp.json` in your project, or to `~/.omp/agent/mcp.json` to have it everywhere. This repo already ships the project-level file, so omp started here just works.

```json
{
  "mcpServers": {
    "duet_canvas": { "type": "http", "url": "http://127.0.0.1:5858/mcp", "enabled": true }
  }
}
```

**Claude Code:**

```sh
claude mcp add --transport http duet_canvas http://localhost:5858/mcp
```

**Codex:**

```sh
codex mcp add duet_canvas --url http://localhost:5858/mcp
```

**OpenCode:** add this to `opencode.json` in your project (or your global OpenCode config):

```json
{
  "mcp": {
    "duet_canvas": { "type": "remote", "url": "http://localhost:5858/mcp", "enabled": true }
  }
}
```

Any other MCP client that speaks streamable HTTP works with the same URL.

Tools: `get_context`, `get_canvas` (one page at a time), `get_changes`, `list_marks`, `reply_to_mark`, `resolve_mark`,
`add_text_block`, `create_page`, `create_shapes`, `update_shapes`, `delete_shapes`, `view_image`, `add_media`.

`add_media` takes PNG, JPEG, GIF, WebP, MP4 or WebM from a local `path`, a `url` (the server downloads it) or `base64`.
Sample files to try it with are in `examples/media/`. Only images can be _viewed_ by the agent (`view_image`).

**Seeing the canvas:** the agent works from data only. `get_canvas` returns types, positions, sizes, text, colors and arrow bindings, so no browser tab is needed for the agent to work.

**Staying in sync:** every read is live, and every JSON result ends with `canvas.clock` and `canvas.openMarks` (`view_image` returns the image alone). The agent
passes its last clock to `get_changes` to see what the user added, edited, moved or deleted since.
The server also sends usage instructions to the agent on connect (see `instructionsFor` in `server/src/mcp.ts`).

## Talking to the agent: marks

Select the shapes, picture or agent block you want to talk about, then press Ctrl+M (Cmd+M on macOS) or right-click and choose **Mark selection**. A pink note opens beside the selection, a dashed arrow joins it, and a dashed pink box wraps the selection. The box follows the shapes when you move them. The agent reads open marks, answers with a violet block placed next to the mark, and marks it answered (it turns grey with a green ✓). When the agent answers, the box turns violet and the reply arrow points at it. Editing an answered mark reopens it, so the agent sees the new text.

To give feedback on an answer, click the violet box (its border) or the agent's reply, then choose **Mark selection**. Feedback on the box reuses it: the box turns pink again until the agent answers. The box cannot be moved by hand; it always snaps back around its shapes. `list_marks` returns the box as `selection` (x, y, w, h) and adds `thread` (what you wrote, what the agent answered, and the box, oldest first) so the agent sees the earlier turns.

The **?** badge on an open mark asks the agent to answer that mark only. Shift+M jumps to the next open mark, and the top-right pill does the same (`N items · M open marks`). Right-click and choose **Clear answered marks (n)** to remove answered marks and their replies.

Every shape the agent creates has `meta.author = 'agent'`. Its text blocks wear a small purple spark icon in the corner, so you can tell its words from yours. Media cards carry a purple spark before the caption. Diagram shapes and arrows are not badged. New content is auto-placed in free space so it never overlaps existing shapes.

## Media cards

A media card (`media-card`) is one shape for an image, GIF or video plus an editable caption that always moves, resizes and
deletes with it. The agent's `add_media` creates them, and pictures you drop or paste become cards too. To convert an older
plain picture, right-click it and choose **Convert to media card**. Double-click a card to edit its caption.
The shape is defined twice, in `server/src/mediaCard.ts` and `web/src/engine/model/mediaCard.ts`: keep them in sync.

## Data

Your OS data dir, or `DATA_DIR` (`/data` in Docker): `canvas.db` (document), `ui-context.json` (last selection/viewport), `uploads/`, and for the chat `chat-token`, `chat-prefs.json`, `chats.json`, `sessions/` and `workspace/`. A detached `cduet start -d` also writes `daemon.json` and `duet_canvas.log` there.
The default is `%APPDATA%\duet-canvas` on Windows, `~/Library/Application Support/duet-canvas` on macOS and `$XDG_DATA_HOME` (or `~/.local/share`)`/duet-canvas` on Linux.

## Security

Binds to 127.0.0.1 and rejects unknown `Host` headers and cross-origin requests. Extra hosts: `ALLOWED_HOSTS=a.local,b.local`.

- **The MCP endpoint (`/mcp`) and the canvas have no auth.** Anyone who can reach the port can read and edit the canvas. Do not expose it beyond localhost without putting authentication in front of it (the Docker compose file publishes the port on loopback only).
- **The chat is protected by a token** (see above), because it drives an agent on your machine. Never share the unlock link; run `cduet rotate` if it leaks.
- The chat agent is limited to the canvas tools as far as each CLI allows; see **What it does** above (Codex keeps its read-only shell).

## Development

```sh
bun run typecheck              # all packages
bun run --cwd server test      # server unit tests
bun run build                  # rebuild web/dist (the server serves the built files)
bun run test:engine            # engine unit tests (node --test)
vp check                       # format, lint and type check
```

`server/` is the Hono + MCP + room server, `web/` is the Vite/React app with the in-house canvas engine, and `bin/` is the `cduet` CLI.

## License

Duet Canvas is [MIT](LICENSE).

The canvas engine, renderer, interaction layer and chrome are in-house. The only tldraw packages left are the MIT data-layer packages listed in [LICENSES.md](LICENSES.md); the tldraw runtime, editor, sync SDK, UI, CSS, sprites and translations are not production dependencies, and the app has no tldraw watermark.
