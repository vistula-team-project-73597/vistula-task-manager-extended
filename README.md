# Advanced Task Manager

Damir Rymsha · Vistula student ID **73597**

Create a category, then add a task with a title, an optional description and the category it belongs to. You can edit a task, change its category, mark it complete or incomplete, or delete it. The category and status filters work together. Refreshing the page reloads the shared tasks from Supabase.

[Open Task Manager](https://vistula-team-project-73597.github.io/vistula-task-manager-extended/) · [Application information](https://vistula-team-project-73597.github.io/vistula-task-manager-extended/info.json)

## Database

The application uses two PostgreSQL tables in the dedicated `task_manager_extended` schema.

| Table | Columns |
| --- | --- |
| `categories` | `id` is an automatically generated BIGINT primary key. `name` is required and unique. |
| `tasks` | `id` is an automatically generated BIGINT primary key. `title` is required, `description` is optional and `completed` defaults to false. `category_id` is required. |

`tasks.category_id` is a foreign key referencing `categories.id`. Each task belongs to one category. Several tasks can share the same category. The query `select=*,categories(name)` follows this relationship and returns each task together with its category name.

Row Level Security is enabled on both tables. Anonymous visitors can read and add categories and can read, add, update and delete tasks. Public demo data is shared across visitors.

## Run and deploy

1. In your Supabase project's SQL Editor, run [database.sql](database.sql). It creates the tables and access policies and adds the University, Work and Personal categories.
2. In the project's Data API settings, append `task_manager_extended` to **Exposed schemas**, keep the existing selections and save.
3. In [config.json](config.json), set `supabaseUrl` to the project URL and `supabasePublishableKey` to the project's public publishable key. Keep `schema` set to `task_manager_extended`.
4. To run locally, start `python -m http.server 8000` in the repository directory and open [localhost:8000](http://localhost:8000/). To publish on GitHub Pages, select **Deploy from a branch**, then **main** and **/ (root)** in the repository's Pages settings.

## Try the REST API

Open the application and run this JavaScript in the browser's developer console. The example creates or reuses a single **Coursework** category. It creates a temporary task, reads it, filters the list, moves the task to Coursework, marks it complete and deletes it. All IDs come from Supabase responses.

```javascript
(async () => {
  const config = await (await fetch("config.json")).json();

  async function api(method, path, body, prefer = "return=representation") {
    const headers = { apikey: config.supabasePublishableKey };
    if (method === "GET") {
      headers["Accept-Profile"] = config.schema;
    } else {
      headers["Content-Profile"] = config.schema;
      headers["Content-Type"] = "application/json";
      headers.Prefer = prefer;
    }
    const response = await fetch(config.supabaseUrl + "/rest/v1/" + path, {
      method, headers, body: JSON.stringify(body)
    });
    const text = await response.text();
    if (!response.ok) throw new Error(text);
    return text ? JSON.parse(text) : [];
  }

  console.table(await api("GET", "categories?select=*"));
  await api("POST", "categories?on_conflict=name", { name: "Coursework" },
    "resolution=ignore-duplicates,return=representation");
  const [university] = await api("GET", "categories?name=eq.University");
  const [coursework] = await api("GET", "categories?name=eq.Coursework");
  const [task] = await api("POST", "tasks", {
    title: "Review the REST requests", category_id: university.id
  });
  const row = "tasks?id=eq." + task.id;

  try {
    console.table(await api("GET", "tasks?select=*,categories(name)"));
    console.table(await api("GET", "tasks?category_id=eq." + university.id));
    console.table(await api("GET", "tasks?completed=eq.false"));
    console.table(await api("GET", "tasks?completed=eq.false&category_id=eq." + university.id));
    console.table(await api("PATCH", row, { category_id: coursework.id, completed: true }));
  } finally {
    await api("DELETE", row);
  }
})();
```

## Task statistics

The [statistics page](https://vistula-team-project-73597.github.io/vistula-task-manager-extended/statistics.html) shows the total, completed and incomplete tasks, completion percentage and task count in each category. Select **Refresh Statistics** to load the latest data from Supabase.

## Merged pull requests

- [72924 added the statistics page to this application](https://github.com/vistula-team-project-73597/vistula-task-manager-extended/pull/1)
- [73597 added the statistics page to the partner's application](https://github.com/vistula-team-project-72924-new/vistula-task-manager-extended/pull/1)
