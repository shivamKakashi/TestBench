# TestBench

A coding test platform for a local network. One computer (the **host**) runs the server. The admin and up to 10 candidates use a browser on the same Wi-Fi, and no internet is needed during the test. You can also [host it online with GitHub Codespaces](#hosting-online-github-codespaces) so candidates join from anywhere.

The web app is a React single-page app that works on phones, tablets and desktops. Candidates write code in **C, C++, Java, Python 3 or JavaScript**, either as a full program or as a HackerRank-style function. Their code only ever runs inside disposable Docker containers on the host, with no network, no host files and strict time and memory limits.

![Admin live monitor](docs/screenshots/10-live-monitor.png)

**Contents:** [Setup](#1-one-time-setup-needs-internet) · [Start](#2-start-the-server) · [Codespaces](#hosting-online-github-codespaces) · [Create the question](#3-create-the-question) · [Run the test](#4-run-the-test) · [Results](#5-results) · [Troubleshooting](#troubleshooting) · [Reference](#reference)

---

## 1. One-time setup (needs internet)

1. Install **Node.js 20.19+** (22 or 24 recommended) and **Docker Desktop**. Start Docker Desktop and wait for **Engine running**.
2. In this folder, run:
   ```powershell
   npm install
   npm run build             # builds the web app (npm start also does this the first time)
   npm run build-sandbox     # builds the sandbox image with all compilers (~400 MB)
   npm run check-sandbox     # every line should say PASS
   ```

## 2. Start the server

Make sure Docker Desktop shows **Engine running**, then:

```powershell
npm start
```

The console prints the **admin URL**, the **candidate URL** (for example `http://192.168.1.6:3000/`), the **session code**, and `Sandbox: READY`.

**Admin panel:** open `http://localhost:3000/admin` **on the host computer**. The first time, you choose an admin PIN. This is your password; it is separate from the session code you give candidates.

<img src="docs/screenshots/01-set-pin.png" alt="Set an admin PIN" width="420">

The dashboard shows the **session code** and the **address** to give candidates, and lets you set a timer and start the session.

![Dashboard: share card and session controls](docs/screenshots/02-dashboard.png)

**Before the test day**, open **System → Run self-test (all languages)**. Every language should show **OK**.

![System tab self-test](docs/screenshots/13-system-selftest.png)

## Hosting online (GitHub Codespaces)

A codespace is a Linux machine in the cloud that runs this repository. It has its own Docker engine, so the sandbox works exactly as it does on a PC. GitHub gives the app an HTTPS address that candidates can open from any network.

**What you need:** a GitHub account and this project in a GitHub repository. The repository includes [.devcontainer/devcontainer.json](.devcontainer/devcontainer.json), which sets everything up.

1. **Push the project to GitHub** (once). A private repository works. `data/` (PIN, sessions, results) is in `.gitignore` and is never pushed.
2. **Create the codespace:** on the repository page, click **Code → Codespaces → Create codespace on main**. Choose a machine with **4 cores / 16 GB** if you can (2 cores works for a few candidates).
3. **Wait for the setup to finish** (about 5–10 minutes the first time). It runs `npm ci`, `npm run build` and `npm run build-sandbox` by itself. Check it in a terminal:
   ```bash
   npm run check-sandbox      # every line should say PASS
   ```
4. **Set the admin PIN in the terminal.** Behind the Codespaces proxy, the server can't tell who is "on this computer", so the admin page never offers to set the first PIN:
   ```bash
   npm run set-pin
   ```
5. **Start the server:**
   ```bash
   npm start
   ```
   The console prints the public addresses, for example `https://<codespace-name>-3000.app.github.dev/admin` (admin) and `https://<codespace-name>-3000.app.github.dev/` (candidates).
6. **Make the port public:** open the **PORTS** tab, right-click port **3000 → Port Visibility → Public**. While it is *Private*, everyone except you is asked to sign in to GitHub.
7. **Share the candidate address and the session code**, then run the test as described in [4. Run the test](#4-run-the-test).
8. **Afterwards:** download the results, then stop the codespace (**Code → Codespaces → ⋯ → Stop codespace**) so it stops using your quota. Delete it when you no longer need its `data/`.

**Before a test:**
- A codespace stops after **30 minutes of inactivity** by default, and candidates using the website may not count as activity. **Before creating the codespace**, set *GitHub → Settings → Codespaces → Default idle timeout* to **240 minutes** (the maximum; it applies to codespaces created afterwards). During the test, keep the codespace tab open and glance at it now and then.
- The free plan includes about **120 core-hours a month** (60 hours on a 2-core machine, 30 hours on a 4-core one). Stopped codespaces only use storage.
- Run **System → Run self-test (all languages)** once, as on a PC.
- The address is HTTPS and public. Anyone with the link sees the join page; they still need the session code, and the admin panel needs the PIN.

To use another host or reverse proxy instead of Codespaces, set `PUBLIC_URL` (the address candidates open) and `TRUST_PROXY=1` (see [Reference](#reference)).

## 3. Create the question

### Option A: generate it with AI (recommended)

1. Copy the prompt in [prompt_question_generate.txt](prompt_question_generate.txt) into ChatGPT, Claude or Gemini. Fill in the topic, the difficulty and the **answer style**:
   - `FUNCTION`: HackerRank style. Candidates complete a starter function, and the platform passes the arguments and checks the return value.
   - `PROGRAM`: a full program that reads stdin and prints to stdout.
2. In **Problem & tests**, expand **Import problem from JSON**, paste the whole reply, and click **Fill form from JSON**.

   ![Import problem from JSON](docs/screenshots/05-import-json.png)

3. Review the form. In function mode, each test shows a green ✓ with how it will be called, or a red ⚠ explaining what's wrong. Click **Save problem & tests**.

   ![Function editor and tests](docs/screenshots/04-problem-function-tests.png)

4. **Check the AI's answers.** AI chats sometimes get an expected answer wrong. Start the session, join from your phone as `checker`, paste the `referenceSolution` from the JSON, choose Python 3, and click **Submit**. Every test must pass. Then click **New session…** with *keep problem*, so you get a fresh code and `checker` isn't in the results.

### Option B: write it by hand

Fill in the same form yourself. Under **How candidates answer**, choose:
- **Full program**: each test is plain stdin and the expected stdout.
- **Function (HackerRank style)**: set the function name, the parameters and the return type. Supported types are `int`, `long`, `bool`, `string`, `int[]`, `long[]`, `string[]` and `int[][]`.
  - Each test's input lists the parameters in order: an array is a length line followed by a values line, and a grid is a `rows cols` line followed by its rows.
  - The **Starter code candidates will see** preview shows the generated function in each language.

Mark tests **Hidden** to use them only for grading. Candidates see public tests as samples.

### Option C: let an AI assistant do it (MCP)

Connect Claude Code, Claude Desktop or Cursor to TestBench's MCP server. The AI writes the question, checks it, **runs its own reference solution in your Docker sandbox** to prove every expected answer, and saves it to the question library. It never sees sessions, candidates or their code.

**1. Connect it (once)**

- **AI client on the host computer** (no key and no running server needed):
  ```powershell
  claude mcp add -s user testbench -- node "<project folder>\server\mcp\stdio.js"
  ```
- **AI client on another computer:** run `npm run mcp-key` on the host. It prints a key and the exact `claude mcp add` command to run on the other computer, with this computer's address already filled in. Keep `npm start` running, then check with `claude mcp list`:

![Creating an MCP key and connecting Claude Code over the network](docs/screenshots/mcp-01-connect.png)

**2. Ask for a question.** In Claude Code, describe what you want, for example:

> Use the testbench tools to create an easy FUNCTION question about arrays: "Second Largest Distinct" with 2 public samples and 6 hidden tests. Validate it, verify it with your Python reference solution, and save it.

Or use the built-in prompt, whose arguments are all optional and any spelling works:
```
/mcp__testbench__generate_question Array Easy Anything
```

The AI reads the format, validates the question (every test is shown as a call), then saves it **only if its reference solution passes every test in the sandbox**:

![Claude Code creating, validating and saving a verified question through the testbench MCP tools](docs/screenshots/mcp-02-claude-session.png)

**3. Use it.** Open **Problem & tests**. The new question is in the **Question library**; reload the admin page if it was already open:

![The AI-created question in the admin question library](docs/screenshots/mcp-03-library.png)

Click **Load** to fill the form, review it, then click **Save problem & tests** to use it in the session:

![The loaded question: function signature and tests](docs/screenshots/mcp-04-loaded.png)

Keep Docker running while the AI verifies questions. If it isn't, the AI is told the sandbox isn't ready and saves nothing verified. Other clients (Claude Desktop, Cursor), the tool list, security notes and troubleshooting are in [docs/mcp.md](docs/mcp.md).

*The screenshots come from a real session on port 3100. The key and local paths are hidden.*

### Question library

Every question you save is kept in `data/questions/`. Importing or writing a new question never overwrites an earlier one. Use **Load** to reuse a question, then **Save** to put it in the session; **+ New blank question** starts from scratch.

![Question library](docs/screenshots/03-question-library.png)

## 4. Run the test

1. **Share** the candidate address and the session code. Candidates enter the code and their name, then wait in the lobby until you start.

   | Join | Lobby |
   |---|---|
   | <img src="docs/screenshots/06-candidate-join.png" alt="Candidate join screen" width="340"> | <img src="docs/screenshots/07-candidate-lobby.png" alt="Candidate lobby" width="340"> |

2. Optionally set a timer (**Set timer**), then click **Start session**. The problem appears for everyone.
3. **Candidates** see the problem on the left and the editor on the right.
   - In function mode, they get a starter function in their language and only write its body.
   - **Run** checks the public samples. **Submit** grades the samples and the hidden tests.
   - Anything they `print` goes to the stderr panel, so it can't break their answer.

   ![Candidate workspace](docs/screenshots/08-candidate-workspace.jpg)

   After **Submit**, candidates see pass/fail for every test, but never the input or output of hidden tests:

   ![Candidate submission result](docs/screenshots/09-submission-result.png)

4. **Live monitor:** one card per candidate with connection status, language, last activity and score. Click a card to watch their code live (read-only; the admin can never edit it). You also see every run, including the full input and output of hidden tests.

   ![Candidate detail with read-only code and full test results](docs/screenshots/11-candidate-detail.png)

5. Click **End session**, or let the timer run out. Editing, running and submitting stop for everyone, and candidates see their final score:

   ![Candidate view after the session ends](docs/screenshots/14-session-ended.png)

Docker Desktop must stay running for the whole test.

## 5. Results

The **Results** tab shows every candidate's score from their **latest** submission, plus their best submission. Click a row to see their code and runs, or use **Download CSV** / **Download full JSON**.

![Results tab](docs/screenshots/12-results.png)

**New session…** archives the current session to `data/archive/`, generates a new code and signs everyone out. You can keep the same problem.

---

## Troubleshooting

If code execution isn't available, the admin panel shows a red banner explaining why. Candidates can still write code, but Run and Submit stay disabled until it's fixed. Code never runs without the sandbox.

![Docker engine not running banner](docs/screenshots/trouble-docker-not-running.png)

| Problem | Why it happens | Fix |
|---|---|---|
| **"docker" was not found** banner | Docker isn't installed, or the server was started from a terminal opened *before* Docker was installed, so its PATH is out of date | Install Docker Desktop. Then stop the server (Ctrl+C), open a **new** terminal (or restart VS Code), and run `npm start` |
| `docker` does nothing in the terminal | Same out-of-date PATH | Open a new terminal |
| **…its engine is not running** banner (above) | Docker Desktop is closed, still starting, or the PC went to sleep | Open Docker Desktop, wait for *Engine running*, then click **Re-check** in the admin panel |
| **Sandbox image … is not built yet** banner | `npm run build-sandbox` was never run, or the image was deleted | Run `npm run build-sandbox` (needs internet) |
| Candidates can't open the page | Windows Firewall is blocking Node, the Wi-Fi is set to *Public*, the devices are on a guest network (which blocks device-to-device traffic), or the wrong IP was shared | Allow `node.exe` on **Private** networks in *Windows Defender Firewall → Allow an app*. Set the Wi-Fi to **Private**. Use a normal network or a phone hotspot. Share the **Wi-Fi** IPv4 address from `ipconfig`, not a vEthernet/Docker one |
| Page says *The web app is not built yet* | `web/dist` is missing (fresh copy, or it was deleted) | Run `npm run build`, or just `npm start`, which builds it when missing |
| Changed something in `web/src` but the page looks the same | `npm start` serves the last build | Run `npm run build` again, or use `npm run dev` while editing (see Reference) |
| Can't set the PIN from another device | The first PIN can only be set on the host, so nobody else on the Wi-Fi can claim it | Open `http://localhost:3000/admin` on the host, or run `npm run set-pin` |
| AI client shows no `testbench` tools, or MCP over HTTP answers 503 / 401 | Wrong path to `server/mcp/stdio.js`, or no / wrong MCP key | See [docs/mcp.md](docs/mcp.md#troubleshooting) |
| Codespaces: candidates are asked to sign in to GitHub | Port 3000 is still *Private* | **PORTS** tab → right-click 3000 → **Port Visibility → Public** |
| Codespaces: admin page says *Admin PIN not set* | The first PIN can't be set through the public address | Run `npm run set-pin` in the codespace terminal, then reload |
| Codespaces: *Sandbox image … is not built yet* or Docker isn't running | The setup step failed or was interrupted | In the terminal: `bash scripts/wait-for-docker.sh && npm run build-sandbox`, then **Re-check** in the admin panel |
| Codespaces: the page stops loading during a test | The codespace stopped after the idle timeout, or your quota ran out | Restart it from **Code → Codespaces**, run `npm start`, and check the port is still Public. Candidates' work is saved; they reload and continue. Raise the idle timeout before the next test |
| Forgot the PIN | — | `npm run set-pin` on the host sets a new one (no restart needed) |
| *Too many wrong PINs* at login | Login is rate-limited to stop PIN guessing | Wait a few minutes, then try again |
| *Port 3000 is already in use* when starting | Another copy of the server, or another app, is already using port 3000 | Close the other terminal running it, or use another port: `$env:PORT=8080; npm start` |
| **Start session** gives an error | The problem has no title or no tests | Add a title and at least one test, then **Save** |
| Import says *Not valid JSON* | The AI added comments, trailing commas, or text it cut off | Ask the AI to "return only valid JSON". Paste the whole reply; text around the JSON is ignored |
| Red ⚠ under a test, or *Test N input: …* when saving | In function mode, that test doesn't match the parameter types (wrong array length, extra line, value too big for `int`, …) | Fix the test as the message says. When importing, the AI's `args` must have one value per parameter |
| Every candidate fails the same hidden test | That test's expected answer is wrong (often an AI mistake) | Fix it in **Problem & tests** and **Save**. New submissions use the new version; ask candidates to submit again |
| An earlier question seems gone | It is in the **Question library** | **Problem & tests → Question library → Load**, then **Save** |
| Java: *class Main is public, should be declared in a file named…* | Full-program mode: the class isn't named `Main` | Candidates must use `public class Main`. In function mode they keep `class Solution` and must not write `main` |
| Function mode: *cannot find symbol*, *name '…' is not defined*, *… is not defined*, or *undeclared* errors from `(driver)` | The candidate renamed the function or changed its parameters | Click **Reset** to get the starter function back, and keep its name and parameters |
| *Your custom input doesn't match the function's parameters* | Custom input must use the same format as the tests | Follow the format shown above the custom-input box, or open *Raw input / output* under a sample |
| First C++ run is slow, or runs show **Queued** | The first compile warms up Docker; only 2 runs execute at once by default | Normal. On a strong PC, use `$env:MAX_CONCURRENT_RUNS=4; npm start` |
| Candidate gets *Name already taken* | That name is already in the session, often the same person on a new device | Join with the same name plus the **rejoin key** shown in their header |
| Candidate gets *Session code is not valid* | A typo, or the admin clicked **New session…**, which generates a new code | Share the current code from the top of the admin panel |
| Candidate's internet or Wi-Fi drops | — | Their work is saved in the browser and on the server. Keep typing; it syncs when the connection returns |

---

## Reference

- **Settings** (set them before `npm start` in PowerShell, e.g. `$env:PORT=8080`):
  - `PORT` (default 3000)
  - `ADMIN_PIN` (sets the PIN if none exists yet)
  - `MAX_CANDIDATES` (default 10)
  - `MAX_CONCURRENT_RUNS` (default 2)
  - `SANDBOX_CLI` (`docker` or `podman`)
  - `PUBLIC_URL` (the address candidates open when the server is behind a proxy or domain; detected automatically in Codespaces)
  - `TRUST_PROXY` (`1` = read client IPs from `X-Forwarded-For` and set the first PIN only with `npm run set-pin`; on automatically in Codespaces)
- **MCP (AI assistant):** `npm run mcp` (stdio server), `npm run mcp-key` (create the HTTP key; `-- --off` removes it). See [docs/mcp.md](docs/mcp.md).
- **Commands at a glance:**

  | Command | What it does |
  |---|---|
  | `npm install` | Install dependencies (once) |
  | `npm run build` | Build the web app into `web/dist` |
  | `npm run build-sandbox` / `npm run check-sandbox` | Build / test the Docker sandbox image |
  | `npm start` | Start the server (builds the web app first if it's missing) |
  | `npm run set-pin` | Set or reset the admin PIN |
  | `npm run dev` | Live-reloading web app for development (with `npm start` running) |
  | `npm test` / `npm run typecheck` | Run the test suites / type-check the web app |
  | `npm run mcp` / `npm run mcp-key` | MCP server for AI assistants / create its HTTP key |
- **Data:** the session state, PIN hash, question library and archived sessions are stored in `data/`, so a restart doesn't lose anything.
- **Grading:** output must match exactly, ignoring trailing spaces and trailing blank lines. Default limits are 2000 ms per test and 256 MB; Java and Node get extra memory headroom.
- **Limitations:** one problem per session; plain HTTP on a LAN, so use it only on a network you trust (Codespaces serves it over HTTPS).
- **Tests:** `npm test` (server, socket flow and MCP) · `npm run typecheck` (web app)
- **Editing the web app:** run `npm start` in one terminal and `npm run dev` in another, then open `http://localhost:5173` (`/admin` for the admin). Vite reloads on every save and forwards the API and sockets to the server. Run `npm run build` when done.
- **Project layout:**
  ```text
  server/            Express + Socket.IO backend, Docker sandbox runner
    mcp/             MCP server for AI question authoring (tools, stdio entry, HTTP endpoint, key)
  shared/            code used by both sides (function-mode signatures and drivers)
  web/               React + TypeScript + Tailwind front end (Vite)
    src/components/  reusable UI: ui/ (Button, Card, Pill, Tabs…), run/ (test results), editor/, layout/
    src/features/    candidate/ (join, lobby, workspace) and admin/ (auth, dashboard, monitor, setup, results, system)
    src/hooks/       small reusable hooks (clock, server info, unload guard…)
    src/lib/         API, socket, storage, formatting and shared types
  sandbox/           Dockerfile of the sandbox image
  scripts/           set-pin, build-sandbox, check-sandbox, ensure-web-build, mcp-key, wait-for-docker
  .devcontainer/     GitHub Codespaces setup (Node 22 + Docker-in-Docker)
  test/              node:test suites
  ```
