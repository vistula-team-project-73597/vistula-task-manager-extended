"use strict";

const taskForm = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const descriptionInput = document.getElementById("task-description");
const taskCategory = document.getElementById("task-category");
const taskColor = document.getElementById("task-color");
const submitButton = document.getElementById("task-submit");
const cancelButton = document.getElementById("cancel-edit");
const formHeading = document.getElementById("form-heading");
const categoryForm = document.getElementById("category-form");
const categoryName = document.getElementById("category-name");
const categoryList = document.getElementById("category-list");
const categoryFilter = document.getElementById("category-filter");
const statusFilter = document.getElementById("status-filter");
const taskSort = document.getElementById("task-sort");
const taskList = document.getElementById("task-list");
const statusMessage = document.getElementById("status-message");

let config;
let editingId = null;
let busy = false;

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

function setBusy(value) {
  busy = value;
  for (const control of document.querySelectorAll("button, input, textarea, select")) {
    control.disabled = value;
  }
  submitButton.disabled = value || taskCategory.options.length < 2;
  taskList.setAttribute("aria-busy", String(value));
}

async function request(path, method = "GET", body) {
  const headers = { apikey: config.supabasePublishableKey };
  if (method === "GET") {
    headers["Accept-Profile"] = config.schema;
  } else {
    headers["Content-Profile"] = config.schema;
    headers.Prefer = "return=representation";
    if (body !== undefined) headers["Content-Type"] = "application/json";
  }
  const response = await fetch(config.supabaseUrl + "/rest/v1/" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store"
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.message || `Request failed (${response.status}).`);
  }
  return response.status === 204 ? [] : response.json();
}

async function readAll(table, filters) {
  const query = new URLSearchParams(filters);
  const pageSize = 100;
  const rows = [];
  query.set("limit", String(pageSize));
  let page;
  do {
    query.set("offset", String(rows.length));
    page = await request(table + "?" + query);
    rows.push(...page);
  } while (page.length === pageSize);
  return rows;
}

async function loadCategories() {
  const categories = await readAll("categories", { select: "*", order: "name.asc,id.asc" });
  const selectedCategory = taskCategory.value;
  const selectedFilter = categoryFilter.value;
  taskCategory.replaceChildren(new Option("Choose a category", ""));
  categoryFilter.replaceChildren(new Option("All categories", ""));
  categoryList.replaceChildren();
  for (const category of categories) {
    taskCategory.add(new Option(category.name, category.id));
    categoryFilter.add(new Option(category.name, category.id));
    const item = document.createElement("li");
    item.textContent = category.name;
    categoryList.append(item);
  }
  if (categories.some(category => String(category.id) === selectedCategory)) {
    taskCategory.value = selectedCategory;
  }
  if (categories.some(category => String(category.id) === selectedFilter)) {
    categoryFilter.value = selectedFilter;
  }
}

function resetForm() {
  editingId = null;
  taskForm.reset();
  formHeading.textContent = "Add a task";
  submitButton.textContent = "Add task";
  cancelButton.hidden = true;
}

function editTask(task) {
  editingId = task.id;
  titleInput.value = task.title;
  descriptionInput.value = task.description || "";
  taskCategory.value = String(task.category_id);
  taskColor.value = task.color || "";
  formHeading.textContent = "Edit task";
  submitButton.textContent = "Save changes";
  cancelButton.hidden = false;
  titleInput.focus();
}

function textElement(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}

function renderTasks(tasks) {
  taskList.replaceChildren();
  if (!tasks.length) {
    const filtered = categoryFilter.value || statusFilter.value;
    const message = filtered ? "No tasks match these filters." : "No tasks yet. Add a task to get started.";
    taskList.append(textElement("p", "empty-list", message));
  }
  for (const task of tasks) {
    const item = document.createElement("article");
    item.className = task.completed ? "task-item completed" : "task-item";
    item.dataset.id = task.id;
    item.append(textElement("h3", "task-title", task.title));
    if (task.description) item.append(textElement("p", "task-description", task.description));

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.append(
      textElement("span", "task-category", task.categories.name),
      textElement("span", "task-status", task.completed ? "Completed" : "Incomplete")
    );
    if (task.color) {
      const colorLabel = textElement("span", "task-color", task.color);
      colorLabel.dataset.color = task.color;
      meta.append(colorLabel);
    }
    const actions = document.createElement("div");
    actions.className = "actions";
    for (const [className, label, handler] of [
      ["edit-task", "Edit", () => editTask(task)],
      ["toggle-task", task.completed ? "Mark incomplete" : "Mark completed", () => toggleTask(task)],
      ["delete-task", "Delete", () => deleteTask(task.id)]
    ]) {
      const button = textElement("button", className, label);
      button.type = "button";
      button.disabled = busy;
      button.addEventListener("click", handler);
      actions.append(button);
    }
    item.append(meta, actions);
    taskList.append(item);
  }
}

async function loadTasks() {
  const order = taskSort.value === "color" ? "color.asc.nullslast,id.desc" : "id.desc";
  const filters = { select: "*,categories(name)", order };
  if (categoryFilter.value) filters.category_id = "eq." + categoryFilter.value;
  if (statusFilter.value) filters.completed = "eq." + statusFilter.value;
  renderTasks(await readAll("tasks", filters));
}

async function perform(action, message) {
  if (busy) return;
  setBusy(true);
  showStatus("Working…");
  try {
    await action();
    showStatus(message);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function refreshAfterSave(reload) {
  try {
    await reload();
  } catch (error) {
    throw new Error("Your change was saved. Refresh the page to see the latest data. " + error.message);
  }
}

async function changeTask(id, method, body) {
  const rows = await request("tasks?id=eq." + encodeURIComponent(id), method, body);
  if (!rows.length) {
    await loadTasks();
    throw new Error("This task no longer exists.");
  }
}

function toggleTask(task) {
  return perform(async () => {
    await changeTask(task.id, "PATCH", { completed: !task.completed });
    await refreshAfterSave(loadTasks);
  }, "Task status updated.");
}

function deleteTask(id) {
  return perform(async () => {
    await changeTask(id, "DELETE");
    if (editingId === id) resetForm();
    await refreshAfterSave(loadTasks);
  }, "Task deleted.");
}

taskForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) {
    showStatus("Enter a task title.", true);
    titleInput.focus();
    return;
  }
  const task = {
    title,
    description: descriptionInput.value.trim(),
    category_id: taskCategory.value,
    color: taskColor.value || null
  };
  const editing = editingId !== null;
  perform(async () => {
    if (editing) {
      await changeTask(editingId, "PATCH", task);
    } else {
      await request("tasks", "POST", task);
    }
    resetForm();
    await refreshAfterSave(loadTasks);
  }, editing ? "Task updated." : "Task added.");
});

cancelButton.addEventListener("click", () => {
  resetForm();
  showStatus("Editing cancelled.");
  titleInput.focus();
});

categoryForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = categoryName.value.trim();
  if (!name) {
    showStatus("Enter a category name.", true);
    categoryName.focus();
    return;
  }
  perform(async () => {
    const [category] = await request("categories", "POST", { name });
    categoryForm.reset();
    await refreshAfterSave(loadCategories);
    if (editingId === null) taskCategory.value = String(category.id);
  }, "Category added.");
});

for (const filter of [categoryFilter, statusFilter, taskSort]) {
  filter.addEventListener("change", () => perform(async () => {
    taskList.replaceChildren();
    await loadTasks();
  }, filter === taskSort ? "Sort order updated." : "Filters applied."));
}

async function initialize() {
  setBusy(true);
  try {
    const response = await fetch("config.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load config.json (${response.status}).`);
    config = await response.json();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.supabaseUrl)
      || !config.supabasePublishableKey?.startsWith("sb_publishable_")
      || config.schema !== "task_manager_extended") {
      throw new Error("Invalid Supabase configuration in config.json.");
    }
    config.supabaseUrl = config.supabaseUrl.replace(/\/$/, "");
    await loadCategories();
    await loadTasks();
    setBusy(false);
    showStatus("");
  } catch (error) {
    taskList.setAttribute("aria-busy", "false");
    showStatus("Could not load the task manager. " + error.message + " Refresh the page to retry.", true);
  }
}

initialize();
