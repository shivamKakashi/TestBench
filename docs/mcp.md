# AI assistant (MCP)

TestBench includes an **MCP server** (Model Context Protocol). With it, an AI client such as Claude Code, Claude Desktop or Cursor can create questions for you. It can:

1. **Write** a question in the platform's format.
2. **Validate** it: it sees every test as a call, for example `twoSum(nums = [2, 7], target = 9) → [0, 1]`.
3. **Run its reference solution in your Docker sandbox**, which proves every expected answer is correct.
4. **Save** it to the question library (`data/questions/`).

You then open **Problem & tests → Question library → Load → Save problem & tests** as usual.

**Scope:** question authoring only. The AI **cannot** see or change the live session, candidates, their code or results. Saving never changes the problem candidates see until you load it yourself.

## Connect a client

### On the host computer (stdio, recommended)

No key and no running server are needed. The client starts the MCP server itself.

**Claude Code**
```powershell
claude mcp add testbench -- node "C:\path\to\codingTest platform\server\mcp\stdio.js"
```

**Claude Desktop:** open *Settings → Developer → Edit config* (`claude_desktop_config.json`), add the following, then restart Claude Desktop:
```json
{
  "mcpServers": {
    "testbench": { "command": "node", "args": ["C:\\path\\to\\codingTest platform\\server\\mcp\\stdio.js"] }
  }
}
```

**Other clients (Cursor, …):** use the command `node` with the argument `<project>/server/mcp/stdio.js`.

To test it by hand, run `npm run mcp`. It waits silently for a client, so press Ctrl+C to stop it.

### From another computer on the network (HTTP)

1. On the host, create a key. It is shown **once**, and only its hash is stored in `data/mcp.json`:
   ```powershell
   npm run mcp-key
   ```
2. Start the platform with `npm start`. The console prints `MCP (HTTP): http://<ip>:3000/mcp`.
3. On the other computer:
   ```powershell
   claude mcp add --transport http testbench http://<host-ip>:3000/mcp --header "Authorization: Bearer <key>"
   ```

Running `npm run mcp-key` again replaces the key. `npm run mcp-key -- --off` removes it, which disables HTTP MCP. Neither needs a restart.

![Creating an MCP key and connecting Claude Code over the network](screenshots/mcp-01-connect.png)

## What to ask

![Claude Code creating, validating and saving a verified question](screenshots/mcp-02-claude-session.png)

> Create a medium FUNCTION question about sliding windows with 2 public samples and 8 hidden tests. Verify it with your Python reference solution and save it.

Clients that support MCP prompts also offer **generate_question**, which asks for exactly this workflow. Its arguments are all optional free text: **topic**, **difficulty** (`easy`, `Medium`, `hard`…), **style** (`function` or `program`) and **tests** (e.g. `1 public, 5 hidden`). Leave one out or write `anything` and the AI chooses. In Claude Code:

```
/mcp__testbench__generate_question Array Easy Anything
```

## Tools

| Tool | Changes anything? | What it does |
|---|---|---|
| `get_question_format` | no | The JSON format, supported types and grading rules (the generator prompt) |
| `list_questions` | no | Library questions: id, title, mode, number of tests, last update |
| `get_question` | no | One question with all tests, in a shape `save_question` accepts, so the AI can edit and re-save it |
| `validate_question` | no | Errors, or every test as a readable call |
| `run_solution` | no | Runs code against every test in the Docker sandbox and returns the verdict for each test |
| `save_question` | adds or updates a library file | Validates. With `verify`, it saves **only if the solution passes every test**. With `id`, it updates that question |

Questions use the same JSON as **Import problem from JSON**: function style with `args`/`returns`, or program style with `input`/`expected`. They are checked with the same rules as the admin's Save.

## Security

- **stdio** runs only on the host, as your own user.
- **HTTP** is off until you create a key:
  - wrong keys are rate-limited;
  - keys are compared in constant time;
  - browser requests from other sites are rejected (Origin check);
  - the endpoint is plain HTTP, like the rest of the platform, so use it only on a network you trust.
- **Code only ever runs in the sandbox**, with the same limits as candidate code. If Docker isn't ready, `run_solution` reports it, and nothing runs outside the sandbox.

## Troubleshooting

| Problem | Why | Fix |
|---|---|---|
| The client shows no `testbench` tools | The path to `stdio.js` is wrong, or Node isn't on the PATH of the client app | Use the full path. Run `node -v` in a new terminal. Restart the client |
| `run_solution`: *sandbox is not ready* | Docker Desktop is closed, or the image isn't built | Start Docker Desktop and wait for *Engine running*. Run `npm run build-sandbox` once |
| HTTP **503** *MCP over HTTP is disabled* | No key exists | Run `npm run mcp-key` on the host |
| HTTP **401** | Missing or wrong key | Send `Authorization: Bearer <key>`. Create a new key if it's lost |
| HTTP **429** | Too many wrong keys | Wait a minute and fix the key |
| A saved question isn't in the admin panel | The library list loads when the admin page connects | Open **Problem & tests** again, or reload the admin page |
| Verification is slow during a live test | MCP runs share Docker with candidates | Verify questions before the test day |
