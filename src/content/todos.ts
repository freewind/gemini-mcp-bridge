// Per-project todo lists for a conversation, persisted in chrome.storage.local keyed by chatKey.

export type TodoStatus = "pending" | "in_progress" | "done";

export interface TodoItem {
  text: string;
  status: TodoStatus;
}

export interface ProjectTodoList {
  projectPath: string;
  todos: TodoItem[];
  updatedAt: number;
}

export interface StoredChatTodos {
  lists: ProjectTodoList[];
  updatedAt: number;
}

export const TODOS_KEY = "todos";
const MAX_SAVED_CHATS = 100;

export function normalizeProjectPath(raw: string): string {
  const s = raw.trim();
  return s.length > 1 ? s.replace(/\/+$/, "") : s;
}

export function projectDisplayName(projectPath: string): string {
  const normalized = normalizeProjectPath(projectPath);
  if (!normalized || normalized === "/") return normalized || "Project";
  const parts = normalized.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? normalized;
}

export function parseUpdateTodoArgs(args: unknown): { projectPath: string; todos: TodoItem[] } | null {
  if (typeof args !== "object" || args === null || Array.isArray(args)) return null;
  const rec = args as Record<string, unknown>;
  if (typeof rec.projectPath !== "string") return null;
  const projectPath = normalizeProjectPath(rec.projectPath);
  if (!projectPath || !Array.isArray(rec.todos)) return null;
  const todos: TodoItem[] = [];
  for (const item of rec.todos) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const entry = item as Record<string, unknown>;
    if (typeof entry.text !== "string") return null;
    const text = entry.text.trim();
    if (!text) return null;
    if (entry.status !== "pending" && entry.status !== "in_progress" && entry.status !== "done") return null;
    todos.push({ text, status: entry.status });
  }
  return { projectPath, todos };
}

export function upsertProjectTodo(lists: ProjectTodoList[], projectPath: string, todos: TodoItem[], now = Date.now()): ProjectTodoList[] {
  const normalized = normalizeProjectPath(projectPath);
  const next = lists.filter((l) => l.projectPath !== normalized);
  if (!todos.length) return next;
  const idx = lists.findIndex((l) => l.projectPath === normalized);
  const entry: ProjectTodoList = { projectPath: normalized, todos, updatedAt: now };
  if (idx === -1) return [...lists, entry];
  return lists.map((l, i) => (i === idx ? entry : l));
}

export function sanitizeStoredLists(raw: unknown): ProjectTodoList[] {
  if (!Array.isArray(raw)) return [];
  const out: ProjectTodoList[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const parsed = parseUpdateTodoArgs({ projectPath: rec.projectPath, todos: rec.todos });
    if (!parsed || !parsed.todos.length) continue;
    const updatedAt = typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0;
    out.push({ projectPath: parsed.projectPath, todos: parsed.todos, updatedAt });
  }
  return out;
}

export async function loadTodos(chatKey: string): Promise<ProjectTodoList[]> {
  if (!chatKey || chatKey === "new") return [];
  const all = ((await chrome.storage.local.get(TODOS_KEY))[TODOS_KEY] ?? {}) as Record<string, StoredChatTodos | undefined>;
  return sanitizeStoredLists(all[chatKey]?.lists);
}

export async function saveTodos(chatKey: string, lists: ProjectTodoList[], now = Date.now()): Promise<void> {
  if (!chatKey || chatKey === "new") return;
  const all = { ...(((await chrome.storage.local.get(TODOS_KEY))[TODOS_KEY] ?? {}) as Record<string, StoredChatTodos>) };
  if (!lists.length) {
    if (!(chatKey in all)) return;
    delete all[chatKey];
  } else {
    all[chatKey] = { lists, updatedAt: now };
    const entries = Object.entries(all);
    if (entries.length > MAX_SAVED_CHATS) {
      entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
      for (const [k] of entries.slice(MAX_SAVED_CHATS)) delete all[k];
    }
  }
  await chrome.storage.local.set({ [TODOS_KEY]: all });
}
