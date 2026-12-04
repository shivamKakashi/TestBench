# LanCode Assess

A coding test platform for a local network. One computer (the **host**) runs the server. The admin and up to 10 candidates use a browser on the same Wi-Fi, and no internet is needed during the test.

The web app is a React single-page app that works on phones, tablets and desktops. Candidates write code in **C, C++, Java, Python 3 or JavaScript**, either as a full program or as a HackerRank-style function. Their code only ever runs inside disposable Docker containers on the host, with no network, no host files and strict time and memory limits.

![Admin live monitor](docs/screenshots/10-live-monitor.png)

**Contents:** [Setup](#1-one-time-setup-needs-internet) · [Start](#2-start-the-server) · [Create the question](#3-create-the-question) · [Run the test](#4-run-the-test) · [Results](#5-results) · [Troubleshooting](#troubleshooting) · [Reference](#reference)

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
- **Data:** the session state, PIN hash, question library and archived sessions are stored in `data/`, so a restart doesn't lose anything.
- **Grading:** output must match exactly, ignoring trailing spaces and trailing blank lines. Default limits are 2000 ms per test and 256 MB; Java and Node get extra memory headroom.
- **Limitations:** one problem per session; plain HTTP, so use it only on a network you trust.
- **Tests:** `npm test` (server and socket flow) · `npm run typecheck` (web app)
- **Editing the web app:** run `npm start` in one terminal and `npm run dev` in another, then open `http://localhost:5173` (`/admin` for the admin). Vite reloads on every save and forwards the API and sockets to the server. Run `npm run build` when done.
- **Project layout:**
  ```text
  server/            Express + Socket.IO backend, Docker sandbox runner
  shared/            code used by both sides (function-mode signatures and drivers)
  web/               React + TypeScript + Tailwind front end (Vite)
    src/components/  reusable UI: ui/ (Button, Card, Pill, Tabs…), run/ (test results), editor/, layout/
    src/features/    candidate/ (join, lobby, workspace) and admin/ (auth, dashboard, monitor, setup, results, system)
    src/hooks/       small reusable hooks (clock, server info, unload guard…)
    src/lib/         API, socket, storage, formatting and shared types
  sandbox/           Dockerfile of the sandbox image
  scripts/           set-pin, build-sandbox, check-sandbox, ensure-web-build
  test/              node:test suites
  ```
