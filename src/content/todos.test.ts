import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeProjectPath, parseUpdateTodoArgs, projectDisplayName, sanitizeStoredLists, upsertProjectTodo } from "./todos.ts";

describe("todos", () => {
  it("normalizes paths and extracts display names", () => {
    assert.equal(normalizeProjectPath(" /Users/me/proj/// "), "/Users/me/proj");
    assert.equal(normalizeProjectPath("/"), "/");
    assert.equal(projectDisplayName("/Users/me/workspace/app-a/"), "app-a");
  });

  it("parses valid UpdateTodoList arguments and rejects malformed ones", () => {
    const parsed = parseUpdateTodoArgs({
      projectPath: "/tmp/a/",
      todos: [
        { text: " step 1 ", status: "done" },
        { text: "step 2", status: "in_progress" },
      ],
    });
    assert.deepEqual(parsed, {
      projectPath: "/tmp/a",
      todos: [
        { text: "step 1", status: "done" },
        { text: "step 2", status: "in_progress" },
      ],
    });
    assert.equal(parseUpdateTodoArgs({ projectPath: "", todos: [] }), null);
    assert.equal(parseUpdateTodoArgs({ projectPath: "/tmp/a", todos: [{ text: "x", status: "bad" }] }), null);
    assert.equal(parseUpdateTodoArgs({ projectPath: "/tmp/a", todos: [{ text: "   ", status: "pending" }] }), null);
  });

  it("tracks multiple projects independently and removes cleared projects", () => {
    let lists = upsertProjectTodo([], "/work/proj-a", [{ text: "task a1", status: "in_progress" }], 100);
    lists = upsertProjectTodo(lists, "/work/proj-b", [{ text: "task b1", status: "pending" }], 200);
    assert.equal(lists.length, 2);
    assert.equal(lists[0].projectPath, "/work/proj-a");
    assert.equal(lists[1].projectPath, "/work/proj-b");

    // updating proj-a keeps its order and updates its items
    lists = upsertProjectTodo(
      lists,
      "/work/proj-a/",
      [
        { text: "task a1", status: "done" },
        { text: "task a2", status: "in_progress" },
      ],
      300,
    );
    assert.equal(lists.length, 2);
    assert.equal(lists[0].todos.length, 2);
    assert.equal(lists[0].updatedAt, 300);
    assert.equal(lists[1].projectPath, "/work/proj-b");

    // clearing proj-a removes only proj-a
    lists = upsertProjectTodo(lists, "/work/proj-a", [], 400);
    assert.equal(lists.length, 1);
    assert.equal(lists[0].projectPath, "/work/proj-b");
  });

  it("sanitizes stored lists safely", () => {
    const clean = sanitizeStoredLists([
      { projectPath: "/a", todos: [{ text: "ok", status: "done" }], updatedAt: 10 },
      { projectPath: "/empty", todos: [], updatedAt: 20 },
      { bad: true },
    ]);
    assert.equal(clean.length, 1);
    assert.equal(clean[0].projectPath, "/a");
  });
});
