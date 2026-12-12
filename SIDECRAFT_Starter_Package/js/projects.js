document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("managed-project-grid");
  const section = document.getElementById("managed-projects-section");
  const config = window.SIDECRAFT_CONFIG || {};
  if (!container || !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) return;
  const api = String(config.SUPABASE_URL).replace(/\/$/, "") + "/rest/v1/site_projects";
  const key = config.SUPABASE_PUBLISHABLE_KEY;
  try {
    const response = await fetch(api + "?select=id,title,category,description,project_url,status&is_published=eq.true&order=sort_order.asc,created_at.desc", {
      headers: { apikey: key, Authorization: "Bearer " + key }, cache: "no-store"
    });
    if (!response.ok) return;
    const projects = await response.json();
    if (!Array.isArray(projects) || !projects.length) {
      if (section) section.hidden = true;
      return;
    }
    container.replaceChildren();
    projects.forEach((project, index) => {
      const card = document.createElement("article");
      card.className = "project-card managed-project-card";
      const category = document.createElement("span");
      category.textContent = "SIDECRAFT / " + String(project.category || "PROJECT").toUpperCase();
      const art = document.createElement("div");
      art.className = "project-art " + (index % 2 ? "art-two" : "art-one");
      art.textContent = (String(project.title || "P").trim().charAt(0) || "P").toUpperCase();
      const title = document.createElement("h2"); title.textContent = project.title || "Untitled project";
      const description = document.createElement("p"); description.textContent = project.description || "";
      const status = document.createElement("small"); status.className = "managed-project-status"; status.textContent = project.status || "In progress";
      card.append(category, art, title, description, status);
      if (project.project_url) {
        try {
          const url = new URL(project.project_url);
          if (["https:", "http:"].includes(url.protocol)) {
            const link = document.createElement("a");
            link.className = "line-link"; link.href = url.href; link.target = "_blank";
            link.rel = "noopener noreferrer"; link.textContent = "Explore project ↗";
            card.append(link);
          }
        } catch (_) {}
      }
      container.append(card);
    });
    if (section) section.hidden = false;
  } catch (_) {
    // Existing featured projects remain visible when the projects API is unavailable.
  }
});