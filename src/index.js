#!/usr/bin/env node

const fs   = require('fs');
const path = require('path');

// ─── Paths ───────────────────────────────────────────────────────
const DATA_DIR  = path.join(process.env.HOME, '.taskflow');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

// ─── Colours (ANSI) ──────────────────────────────────────────────
const C = {
  reset:      '\x1b[0m',
  bold:       '\x1b[1m',
  dim:        '\x1b[2m',
  red:        '\x1b[31m',
  green:      '\x1b[32m',
  yellow:     '\x1b[33m',
  blue:       '\x1b[34m',
  magenta:    '\x1b[35m',
  cyan:       '\x1b[36m',
  gray:       '\x1b[90m',
  strikethrough: '\x1b[9m',
};

// ─── Progress bar ────────────────────────────────────────────────
function progressBar(done, total, width = 24) {
  const filled = Math.round((done / total) * width);
  const empty  = width - filled;
  const pct    = total === 0 ? 100 : Math.round((done / total) * 100);
  return (
    C.green + '█'.repeat(filled) +
    C.gray  + '░'.repeat(empty) +
    C.reset + `  ${pct}%`
  );
}

// ─── Storage ─────────────────────────────────────────────────────
function loadData() {
  if (!fs.existsSync(DATA_DIR))  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const empty = { tasks: [], completedDates: [] };
    fs.writeFileSync(DATA_FILE, JSON.stringify(empty, null, 2));
    return empty;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─── Helpers ─────────────────────────────────────────────────────
function today() {
  return new Date().toISOString().split('T')[0];
}

function newId(tasks) {
  return tasks.length === 0 ? 1 : Math.max(...tasks.map(t => t.id)) + 1;
}

// ─── Commands ────────────────────────────────────────────────────

function cmdAdd(data, args) {
  const content = args.join(' ').trim();
  if (!content) {
    console.error(`${C.red}✖  Usage: taskflow add "Your task"${C.reset}`);
    process.exit(1);
  }
  const task = {
    id:         newId(data.tasks),
    content,
    createdAt:  new Date().toISOString(),
    completed:  false,
    completedAt: null,
  };
  data.tasks.push(task);
  saveData(data);
  console.log(`${C.green}✓${C.reset} Added task [${C.cyan}#${task.id}${C.reset}] ${task.content}`);
}

function cmdList(data) {
  const pending = data.tasks.filter(t => !t.completed);
  const done    = data.tasks.filter(t => t.completed);

  if (pending.length === 0 && done.length === 0) {
    console.log(`${C.gray}  No tasks yet. Run: ${C.bold}taskflow add "Your task"${C.reset}`);
    return;
  }

  if (pending.length > 0) {
    console.log(`\n${C.bold}${C.yellow}▸ Pending (${pending.length})${C.reset}`);
    pending.forEach(t => {
      const d = t.createdAt.split('T')[0];
      console.log(`  ${C.cyan}[${t.id}]${C.reset}  ${t.content}  ${C.dim}${d}${C.reset}`);
    });
  }

  if (done.length > 0) {
    console.log(`\n${C.bold}${C.green}▸ Completed (${done.length})${C.reset}`);
    done.forEach(t => {
      const d = t.completedAt ? t.completedAt.split('T')[0] : '?';
      console.log(`  ${C.cyan}[${t.id}]${C.reset}  ${C.dim}${C.strikethrough}${t.content}${C.reset}  ${C.dim}${d}${C.reset}`);
    });
  }
}

function cmdDone(data, args) {
  const id = parseInt(args[0], 10);
  if (isNaN(id)) {
    console.error(`${C.red}✖  Usage: taskflow done <id>${C.reset}`);
    process.exit(1);
  }
  const task = data.tasks.find(t => t.id === id);
  if (!task) {
    console.error(`${C.red}✖  Task #${id} not found${C.reset}`);
    process.exit(1);
  }
  if (task.completed) {
    console.log(`${C.yellow}⚠  Task #${id} is already completed${C.reset}`);
    return;
  }
  task.completed   = true;
  task.completedAt  = new Date().toISOString();
  const d = today();
  if (!data.completedDates.includes(d)) data.completedDates.push(d);
  saveData(data);
  console.log(`${C.green}✓${C.reset} Completed: ${task.content}`);
}

function cmdToday(data) {
  const d          = today();
  const pending    = data.tasks.filter(t => !t.completed);
  const doneToday  = data.tasks.filter(t => t.completed && t.completedAt && t.completedAt.startsWith(d));

  console.log(`\n${C.bold}${C.blue}📅  Today — ${d}${C.reset}`);
  console.log(`  ${C.green}${doneToday.length} done${C.reset}  /  ${C.yellow}${pending.length} pending${C.reset}`);

  if (pending.length > 0) {
    console.log(`\n${C.bold}Pending:${C.reset}`);
    pending.forEach(t => console.log(`  ${C.cyan}[${t.id}]${C.reset}  ${t.content}`));
  }

  if (doneToday.length > 0) {
    console.log(`\n${C.bold}Done today:${C.reset}`);
    doneToday.forEach(t => console.log(`  ${C.green}✓${C.reset} ${t.content}`));
  }
}

function cmdStats(data) {
  const total   = data.tasks.length;
  const done    = data.tasks.filter(t => t.completed).length;
  const pending = total - done;
  const rate    = total === 0 ? 0 : Math.round((done / total) * 100);

  // Streak: consecutive days counting backwards from today
  const dates = [...data.completedDates].sort().reverse();
  let streak  = 0;
  let cur     = new Date();

  for (let i = 0; i < 366; i++) {
    const d = cur.toISOString().split('T')[0];
    if (dates.includes(d)) { streak++; cur.setDate(cur.getDate() - 1); }
    else break;
  }

  console.log(`\n${C.bold}📊  Taskflow Stats${C.reset}`);
  console.log(`  Total tasks    : ${total}`);
  console.log(`  Completed      : ${C.green}${done}${C.reset}`);
  console.log(`  Pending        : ${C.yellow}${pending}${C.reset}`);
  console.log(`  Completion rate: ${progressBar(done, total)}`);
  console.log(`  🔥 Streak      : ${streak} day${streak !== 1 ? 's' : ''}`);
}

function cmdHelp() {
  console.log(`
${C.bold}taskflow${C.reset} — terminal task tracker

${C.bold}Usage:${C.reset}
  taskflow add    "task content"    Add a new task
  taskflow list                       List all tasks
  taskflow done   <id>               Mark task as done
  taskflow today                     Show today's tasks
  taskflow stats                     Show statistics

${C.bold}Examples:${C.reset}
  taskflow add "Review pull requests"
  taskflow list
  taskflow done 3
  taskflow today
  taskflow stats
`);
}

// ─── Dispatch ────────────────────────────────────────────────────
const [,, cmd, ...args] = process.argv;
const data = loadData();

switch (cmd) {
  case 'add':   cmdAdd(data, args);   break;
  case 'list':  cmdList(data);        break;
  case 'done':  cmdDone(data, args);  break;
  case 'today': cmdToday(data);       break;
  case 'stats': cmdStats(data);       break;
  default:      cmdHelp();            break;
}
