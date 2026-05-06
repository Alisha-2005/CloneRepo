# 🤖 Scaler Agent CLI

> A conversational AI Agent that runs in your terminal — give it natural language instructions and it will reason, plan, and generate a fully working clone of the Scaler Academy website.

Built with **Node.js**, **OpenAI GPT-4.1-mini**, and a custom agentic reasoning loop inspired by tools like Cursor and Windsurf.

---

## ✨ Features

- **Interactive Chat** — Converse with the AI agent directly in your terminal
- **Agentic Reasoning Loop** — The agent follows a structured `START → THINK → TOOL → OBSERVE → OUTPUT` cycle
- **Multi-step Execution** — Complex tasks are broken into sub-steps; the agent never completes everything in one shot
- **File Generation** — Creates production-quality HTML, CSS, and JavaScript files
- **Browser Preview** — Automatically opens the generated website in your browser
- **Beautiful CLI Output** — Color-coded steps, spinners, and formatted logs

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│                   User (Terminal)                     │
│                        │                              │
│                   ┌────▼────┐                         │
│                   │  CLI    │  readline + chalk        │
│                   │ (index) │  interactive prompt      │
│                   └────┬────┘                         │
│                        │                              │
│              ┌─────────▼──────────┐                   │
│              │   Agent Loop       │                   │
│              │  START → THINK     │                   │
│              │  → TOOL → OBSERVE  │                   │
│              │  → ... → OUTPUT    │                   │
│              └─────────┬──────────┘                   │
│                        │                              │
│        ┌───────────────┼───────────────┐              │
│        ▼               ▼               ▼              │
│  ┌──────────┐   ┌──────────┐   ┌──────────────┐      │
│  │ OpenAI   │   │  Tools   │   │ Conversation │      │
│  │ GPT-4.1  │   │ (tools)  │   │   History    │      │
│  └──────────┘   └──────────┘   └──────────────┘      │
│                      │                                │
│         ┌────────────┼────────────┐                   │
│         ▼            ▼            ▼                   │
│    writeFile    readFile    openInBrowser              │
│    listFiles    executeCommand                        │
└─────────────────────────────────────────────────────┘
```

### How the Agent Loop Works

```
User sends message
       │
       ▼
   ┌──────┐
   │START │ → Agent acknowledges the task
   └──┬───┘
      │
      ▼
   ┌──────┐
   │THINK │ → Agent reasons about what to do next
   └──┬───┘         (may repeat multiple times)
      │
      ▼
   ┌──────┐
   │ TOOL │ → Agent calls a tool (writeFile, readFile, etc.)
   └──┬───┘
      │
      ▼
   ┌────────┐
   │OBSERVE │ → Tool result is fed back to the agent
   └──┬─────┘
      │
      ▼
   (loops back to THINK → TOOL → OBSERVE as needed)
      │
      ▼
   ┌───────┐
   │OUTPUT │ → Agent provides final summary
   └───────┘
```

---

## 📦 Project Structure

```
scaler-agent-cli/
├── index.js        # Entry point — interactive CLI + agent loop
├── tools.js        # Tool implementations (writeFile, readFile, etc.)
├── prompts.js      # System prompt with Scaler design reference
├── package.json    # Dependencies & scripts
├── .env.example    # API key template
├── .gitignore      # Git ignore rules
├── README.md       # This file
└── output/         # Generated website files (created at runtime)
    ├── index.html
    ├── styles.css
    └── script.js
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18 or higher
- **npm** (comes with Node.js)
- An **OpenAI API key** ([get one here](https://platform.openai.com/api-keys))

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/scaler-agent-cli.git
cd scaler-agent-cli

# 2. Install dependencies
npm install

# 3. Set up your API key
cp .env.example .env
# Edit .env and add your OpenAI API key

# 4. Run the agent
npm start
```

### Usage

```
🧑 You: Clone the Scaler Academy website

🚀 START ─────────────────────────────────
   The user wants me to clone the Scaler Academy website...

💭 THINK ─────────────────────────────────
   I need to break this into sub-tasks:
   1. Create the output directory
   2. Write the CSS with Scaler's dark theme...

🔧 TOOL ──────────────────────────────────
   Action: Writing the CSS file with Scaler design system
   Tool:   writeFile
   Args:   { "filePath": "output/styles.css", ... }

👁  OBSERVE ──────────────────────────────
   Successfully wrote 4523 characters to output/styles.css

💭 THINK ─────────────────────────────────
   CSS is done. Now I need to create the HTML...

   ... (continues reasoning and building) ...

✅ OUTPUT ────────────────────────────────
   Done! I've created the Scaler Academy clone with:
   - Header with navigation
   - Hero section with CTAs
   - Stats section
   - Footer with links
   The website has been opened in your browser!
```

---

## 🛠️ Available Tools

| Tool | Description |
|------|-------------|
| `writeFile(filePath, content)` | Creates/writes files (HTML, CSS, JS) |
| `readFile(filePath)` | Reads file contents for verification |
| `listFiles(dirPath)` | Lists files in a directory |
| `executeCommand(cmd)` | Runs shell commands |
| `openInBrowser(filePath)` | Opens HTML files in the default browser |

---

## 🎨 Generated Website Features

The Scaler Academy clone includes:

- **Sticky Header** — Dark navbar with logo, navigation links, login & CTA button
- **Hero Section** — Gradient background, headline, subtext, and animated CTA buttons
- **Stats Bar** — Animated counters showing key metrics (1000+ transitions, 300+ partners, etc.)
- **Footer** — Multi-column layout with links, social icons, and copyright
- **Responsive Design** — Works on desktop, tablet, and mobile
- **Animations** — Fade-in on scroll, hover effects, gradient text, pulsing CTAs

---

## 🧰 Technology Stack

- **Runtime**: Node.js (ES Modules)
- **AI Model**: OpenAI GPT-4.1-mini
- **CLI UI**: readline, chalk (colors), ora (spinners)
- **File I/O**: Node.js fs/promises
- **Browser**: open (npm package)

---

## 📝 License

MIT
