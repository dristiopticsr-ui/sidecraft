document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  const menuButton = document.querySelector(".mobile-menu");
  const nav = document.querySelector(".header .nav");
  let accountIsSignedIn = false;
  let accountIsAdmin = false;
  let refreshGlobalSearch = null;
  if (menuButton && nav) {
    nav.id = nav.id || "sidecraft-main-nav";
    menuButton.type = "button";
    menuButton.setAttribute("aria-controls", nav.id);
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-haspopup", "true");

    let backdrop = document.querySelector(".sc-nav-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("button");
      backdrop.type = "button";
      backdrop.className = "sc-nav-backdrop";
      backdrop.setAttribute("aria-label", "Close navigation menu");
      document.body.appendChild(backdrop);
    }

    const closeMenu = () => {
      nav.classList.remove("open");
      document.body.classList.remove("sc-menu-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
      menuButton.textContent = "☰";
    };
    const openMenu = () => {
      nav.classList.add("open");
      document.body.classList.add("sc-menu-open");
      menuButton.setAttribute("aria-expanded", "true");
      menuButton.setAttribute("aria-label", "Close navigation menu");
      menuButton.textContent = "×";
    };
    menuButton.setAttribute("aria-label", "Open navigation menu");
    menuButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      nav.classList.contains("open") ? closeMenu() : openMenu();
    });
    backdrop.addEventListener("click", closeMenu);
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) closeMenu();
    }, { passive: true });
  }

  const currentPath = location.pathname.replace(/\/$/, "") || "/";
  document.querySelectorAll(".nav a[data-nav]").forEach((link) => {
    const targetPath = new URL(link.href, location.origin).pathname.replace(/\/$/, "") || "/";
    if (targetPath === currentPath) { link.classList.add("active"); link.setAttribute("aria-current", "page"); }
  });
  // Account navigation is rendered from the live Supabase session, never guessed from the current page.
  let accountNavGroup = null;
  if (nav) {
    accountNavGroup = document.createElement("div");
    accountNavGroup.className = "nav-group sc-account-nav";
    accountNavGroup.dataset.accountNav = "true";
    const title = document.createElement("span");
    title.className = "nav-group-label";
    title.textContent = "ACCOUNT";
    accountNavGroup.append(title);
    nav.append(accountNavGroup);
  }
  function closeAccountMenu() {
    if (!nav) return;
    nav.classList.remove("open");
    document.body.classList.remove("sc-menu-open");
    if (menuButton) {
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
      menuButton.textContent = "☰";
    }
  }
  function accountLink(label, href, key, iconText) {
    const link = document.createElement("a");
    link.href = href;
    link.dataset.nav = key;
    const icon = document.createElement("span");
    icon.className = "nav-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = iconText;
    link.append(icon, document.createTextNode(label));
    if ((new URL(href, location.origin).pathname.replace(/\/$/, "") || "/") === currentPath) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
    link.addEventListener("click", closeAccountMenu);
    return link;
  }
  function makeAccountAvatar(user, profile, compact = false) {
    const avatar = document.createElement("span");
    avatar.className = "sc-account-avatar" + (compact ? " sc-account-avatar-nav" : "");
    avatar.setAttribute("aria-hidden", "true");

    const showFallback = () => {
      avatar.replaceChildren();
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.7");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("focusable", "false");
      const head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      head.setAttribute("cx", "12"); head.setAttribute("cy", "8"); head.setAttribute("r", "3.4");
      const shoulders = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shoulders.setAttribute("d", "M5.1 20c.6-3.3 3.1-5.4 6.9-5.4s6.3 2.1 6.9 5.4");
      svg.append(head, shoulders);
      avatar.append(svg);
    };

    const rawUrl = profile?.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || "";
    let photoUrl = "";
    try {
      const parsed = new URL(String(rawUrl), location.origin);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") photoUrl = parsed.href;
    } catch (_) { /* Use the standard person icon when the saved photo URL is invalid. */ }

    if (photoUrl) {
      const image = document.createElement("img");
      image.src = photoUrl;
      image.alt = "";
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.onerror = showFallback;
      avatar.append(image);
    } else {
      showFallback();
    }
    return avatar;
  }

  function renderAccountNavigation(user, isAdmin, profile = null) {
    accountIsSignedIn = Boolean(user);
    accountIsAdmin = Boolean(user && isAdmin);
    if (!accountNavGroup) return;
    accountNavGroup.querySelectorAll("a").forEach(link => link.remove());
    accountNavGroup.querySelectorAll("button").forEach(button => button.remove());

    if (user) {
      const manageLink = accountLink("Manage account", "/profile.html", "account-profile", "◎");
      const oldIcon = manageLink.querySelector(".nav-icon");
      if (oldIcon) oldIcon.replaceWith(makeAccountAvatar(user, profile, true));
      accountNavGroup.append(manageLink);

      if (isAdmin) accountNavGroup.append(accountLink("Admin Desk", "/admin.html", "account-admin", "⌘"));
      const logout = accountLink("Sign out", "#sign-out", "account-signout", "↪");
      logout.addEventListener("click", async (event) => {
        event.preventDefault();
        if (logout.getAttribute("aria-disabled") === "true") return;
        logout.setAttribute("aria-disabled", "true");
        logout.textContent = "Signing out…";
        const { error } = await accountClient.auth.signOut({ scope: "local" });
        if (error) {
          logout.removeAttribute("aria-disabled");
          logout.textContent = "↪ Sign out";
          logout.title = error.message || "Could not sign out";
          return;
        }
        closeAccountMenu();
        location.replace("/login.html?signedout=1");
      });
      accountNavGroup.append(logout);
    } else {
      accountNavGroup.append(
        accountLink("Sign in", "/login.html", "account-login", "↪"),
        accountLink("Create account", "/register.html", "account-register", "＋")
      );
    }

    const cta = document.querySelector(".header .nav-cta");
    if (cta) {
      cta.href = user ? "/profile.html" : "/login.html";
      cta.classList.add("sc-account-cta");
      cta.replaceChildren(
        makeAccountAvatar(user, profile, false),
        document.createElement("span")
      );
      cta.children[1].textContent = user ? "Manage account" : "Sign in";
      const arrow = document.createElement("span");
      arrow.className = "sc-account-cta-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      cta.append(arrow);
      cta.setAttribute("aria-label", user ? "Manage your SIDECRAFT account" : "Sign in to SIDECRAFT");
      cta.title = user ? "Open your account profile" : "Sign in to SIDECRAFT";
    }
    if (refreshGlobalSearch) refreshGlobalSearch();
  }
  let accountClient = null;
  async function initializeAccountNavigation() {
    const config = window.SIDECRAFT_CONFIG || {};
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
      renderAccountNavigation(null, false);
      return;
    }
    if (!window.supabase) {
      await new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-sidecraft-supabase-loader]');
        if (existing) {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", reject, { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
        script.dataset.sidecraftSupabaseLoader = "true";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    if (!window.supabase) throw new Error("Account service could not be loaded.");
    accountClient = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const renderSession = async (session) => {
      const user = session?.user || null;
      let isAdmin = false;
      if (user) {
        const { data: profile } = await accountClient.from("profiles")
          .select("is_admin,avatar_url,display_name")
          .eq("id", user.id).maybeSingle();
        isAdmin = profile?.is_admin === true;
        renderAccountNavigation(user, isAdmin, profile || null);
        return;
      }
      renderAccountNavigation(null, false, null);
    };
    const { data, error } = await accountClient.auth.getSession();
    if (error) throw error;
    await renderSession(data?.session || null);
    accountClient.auth.onAuthStateChange((event, session) => {
      Promise.resolve().then(() => renderSession(session)).catch(() => {});
    });
  }
  initializeAccountNavigation().catch(() => renderAccountNavigation(null, false));
  // SIDECRAFT global quick search: available from every page using the shared site script.
  const header = document.querySelector(".header");
  if (header && !document.getElementById("sc-global-search-trigger")) {
    const trigger = document.createElement("button");
    trigger.id = "sc-global-search-trigger";
    trigger.className = "sc-search-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-label", "Search SIDECRAFT");
    trigger.innerHTML = '<span aria-hidden="true">⌕</span><span>Search</span><kbd>/</kbd>';
    const cta = header.querySelector(".nav-cta");
    header.insertBefore(trigger, cta || null);

    const overlay = document.createElement("div");
    overlay.className = "sc-search-overlay";
    overlay.id = "sc-search-overlay";
    overlay.hidden = true;
    overlay.innerHTML = '<div class="sc-search-dialog" role="dialog" aria-modal="true" aria-label="Search SIDECRAFT"><div class="sc-search-head"><b>Search SIDECRAFT</b><button type="button" class="sc-search-close" aria-label="Close search">×</button></div><input class="sc-search-input" type="search" placeholder="Search tools, projects, AI, creator features…" autocomplete="off"><div class="sc-search-results" aria-live="polite"><p class="sc-search-hint">Type to find a tool or workspace.</p></div><div class="sc-search-foot"><span>ESC to close</span><span>Search across SIDECRAFT</span></div></div>';
    document.body.appendChild(overlay);
    const input = overlay.querySelector(".sc-search-input");
    const results = overlay.querySelector(".sc-search-results");
    const items = [
          ["Paras", "Open the personal portfolio", "/portfolio.html", "Personal"],
          ["About SIDECRAFT", "Why this workspace exists and what each area does", "/about.html", "Information"],
          ["Login", "Sign in to your SIDECRAFT account", "/login.html", "Account"],
          ["Create account", "Create a new SIDECRAFT account", "/register.html", "Account"],
          ["Manage account", "Update your profile, email and password", "/profile.html", "Account"],
          ["SideCraft Blox", "Play three 3D mini-games with offline bots and optional peer-to-peer rooms", "/blox", "Play"],
          ["Scratchpad", "Save quick notes locally in this browser and export them as Markdown or text", "/creative-tools.html?search=Scratchpad", "Productivity"],
          ["Admin Desk", "Open private website administration", "/admin.html", "Admin"],
          ["Filex AI", "Chat with memory and saved conversation history", "/ai.html", "AI"],
          [
                "Home",
                "SIDECRAFT workspace and latest areas",
                "/",
                "Workspace"
          ],
          [
                "Tools",
                "Quick everyday tools and shortcuts",
                "/tools.html",
                "Workspace"
          ],
          [
                "Creative Workbench",
                "Browse, search and filter all 46 browser tools",
                "/creative-tools.html",
                "Workspace"
          ],
          [
                "Image Studio",
                "Generate and download original AI images",
                "/image-studio.html",
                "Creative AI"
          ],
          [
                "Creator Studio",
                "Prompts, captions, scripts, hooks, titles and bios",
                "/creator.html",
                "Creator"
          ],
          [
                "AI Lab / Filex",
                "Chat with Filex for ideas and project support",
                "/ai.html",
                "AI"
          ],
          [
                "Projects",
                "Explore projects and experiments",
                "/projects.html",
                "Workspace"
          ],
          [
                "Project Vault",
                "Organise project notes, links and files",
                "/vault.html",
                "Workspace"
          ],
          [
                "My Portfolio",
                "Personal portfolio and work",
                "/portfolio.html",
                "Profile"
          ],
          [
                "Prompt Builder",
                "Turn an idea into a detailed ready-to-use prompt",
                "/creator.html?tool=prompt",
                "Creator"
          ],
          [
                "Caption Generator",
                "Create social captions and hashtags",
                "/creator.html?tool=caption",
                "Creator"
          ],
          [
                "Script Generator",
                "Write a video script with hook and CTA",
                "/creator.html?tool=script",
                "Creator"
          ],
          [
                "Name Generator",
                "Brainstorm brand and project names",
                "/creator.html?tool=name",
                "Creator"
          ],
          [
                "Hook Generator",
                "Create honest opening hooks for content",
                "/creator.html?tool=hook",
                "Creator"
          ],
          [
                "Title & SEO Helper",
                "Prepare titles, descriptions and keywords",
                "/creator.html?tool=title",
                "Creator"
          ],
          [
                "Product Copy Generator",
                "Write product descriptions for listings",
                "/creator.html?tool=product",
                "Creator"
          ],
          [
                "Bio Generator",
                "Create profile bios for different platforms",
                "/creator.html?tool=bio",
                "Creator"
          ],
          [
                "Free Video Prompt Generator",
                "Create a detailed prompt for free video-generation tools. Choose style, duration, camera and aspect ratio.",
                "/creative-tools.html?search=Free%20Video%20Prompt%20Generator",
                " "
          ],
          [
                "Website Starter + ZIP Export",
                "Build a simple responsive static website, preview it, and download a ZIP containing HTML, CSS, JS and README. Upload the ZIP conte",
                "/creative-tools.html?search=Website%20Starter%20%2B%20ZIP%20Export",
                " "
          ],
          [
                "Photo to PDF",
                "Combine one or more images into an A4 or Letter PDF. Everything happens in your browser.",
                "/creative-tools.html?search=Photo%20to%20PDF",
                " "
          ],
          [
                "Image Compressor",
                "Compress a photo to JPEG and compare its before/after size.",
                "/creative-tools.html?search=Image%20Compressor",
                " "
          ],
          [
                "Image Resizer",
                "Resize images to exact pixel dimensions for web and social media.",
                "/creative-tools.html?search=Image%20Resizer",
                " "
          ],
          [
                "Image Converter",
                "Convert image files to PNG, JPEG or WebP.",
                "/creative-tools.html?search=Image%20Converter",
                " "
          ],
          [
                "Favicon & App Icon Maker",
                "Turn a text initial or emoji into a square PNG icon for a website/app.",
                "/creative-tools.html?search=Favicon%20%26%20App%20Icon%20Maker",
                " "
          ],
          [
                "Invoice & Estimate Maker",
                "Create a simple printable invoice and save it as PDF using your browser's print-to-PDF.",
                "/creative-tools.html?search=Invoice%20%26%20Estimate%20Maker",
                " "
          ],
          [
                "Social Caption & Hashtag Helper",
                "Turn a topic and platform into a reusable caption draft and relevant hashtag ideas.",
                "/creative-tools.html?search=Social%20Caption%20%26%20Hashtag%20Helper",
                " "
          ],
          [
                "Colour Palette Generator",
                "Generate a coordinated set of colours from a base colour. Copy hex codes or CSS variables.",
                "/creative-tools.html?search=Colour%20Palette%20Generator",
                " "
          ],
          [
                "HTML Live Playground",
                "Write HTML/CSS/JS and preview it safely in a sandboxed frame.",
                "/creative-tools.html?search=HTML%20Live%20Playground",
                " "
          ],
          [
                "URL Encoder & Decoder",
                "Encode or decode URL components safely.",
                "/creative-tools.html?search=URL%20Encoder%20%26%20Decoder",
                " "
          ],
          [
                "Reading Time & Text Cleaner",
                "Remove extra spaces, blank lines and estimate reading time.",
                "/creative-tools.html?search=Reading%20Time%20%26%20Text%20Cleaner",
                " "
          ],
          [
                "Regex Tester",
                "Test a JavaScript regular expression against sample text.",
                "/creative-tools.html?search=Regex%20Tester",
                " "
          ],
          [
                "Markdown Preview & Export",
                "Write simple Markdown and preview it. Export the source as a .md file.",
                "/creative-tools.html?search=Markdown%20Preview%20%26%20Export",
                " "
          ],
          [
                "Unix Timestamp Converter",
                "Convert a Unix timestamp to a readable local date and time.",
                "/creative-tools.html?search=Unix%20Timestamp%20Converter",
                " "
          ],
          [
                "Password & Passphrase Generator",
                "Generate a random password locally. Nothing is sent to a server.",
                "/creative-tools.html?search=Password%20%26%20Passphrase%20Generator",
                "security password generator secure random passphrase strength"
          ],
          [
                "UUID Generator",
                "Create unique version 4 IDs for apps, databases and test data.",
                "/creative-tools.html?search=UUID%20Generator",
                "developer uuid guid unique id generator developer"
          ],
          [
                "JSON Formatter & Validator",
                "Validate JSON, format it for reading, or minify it for APIs.",
                "/creative-tools.html?search=JSON%20Formatter%20%26%20Validator",
                "developer json formatter validator beautify minify syntax developer"
          ],
          [
                "CSV ↔ JSON Converter",
                "Convert simple comma-separated tables to JSON and back. Quote-aware for common CSV fields.",
                "/creative-tools.html?search=CSV%20%E2%86%94%20JSON%20Converter",
                "data csv json converter spreadsheet data export import"
          ],
          [
                "Base64 Encoder / Decoder",
                "Encode text to Base64 or decode Base64 back to readable UTF-8 text.",
                "/creative-tools.html?search=Base64%20Encoder%20%2F%20Decoder",
                "developer base64 encoder decoder encode decode text developer"
          ],
          [
                "Text Case Converter",
                "Switch text between common writing and code naming formats.",
                "/creative-tools.html?search=Text%20Case%20Converter",
                "writing case converter uppercase lowercase title sentence camel snake kebab text"
          ],
          [
                "GST Calculator",
                "Calculate GST amount and inclusive or exclusive totals. Verify applicable rates before billing.",
                "/creative-tools.html?search=GST%20Calculator",
                "business gst calculator goods services tax inclusive exclusive india business"
          ],
          [
                "Loan EMI Calculator",
                "Estimate monthly EMI, total interest and total repayment. Results are illustrative.",
                "/creative-tools.html?search=Loan%20EMI%20Calculator",
                "finance emi loan calculator monthly payment interest principal finance"
          ],
          [
                "Date Difference Calculator",
                "Count calendar days between two dates, including weeks.",
                "/creative-tools.html?search=Date%20Difference%20Calculator",
                "planning date difference days between dates deadline duration date calculator"
          ],
          [
                "Colour Contrast Checker",
                "Check text/background contrast against WCAG AA guidance.",
                "/creative-tools.html?search=Colour%20Contrast%20Checker",
                "design color contrast accessibility wcag text background ratio readable design"
          ],
          [
                "Robots.txt & Sitemap Builder",
                "Create starter SEO files for a small static website. Review routes before publishing.",
                "/creative-tools.html?search=Robots.txt%20%26%20Sitemap%20Builder",
                "web robots txt sitemap xml seo website search engine crawler"
          ],
          [
                "Campaign URL (UTM) Builder",
                "Add tracking parameters to a link for campaign analytics.",
                "/creative-tools.html?search=Campaign%20URL%20(UTM)%20Builder",
                "marketing utm campaign url builder analytics source medium campaign tracking marketing"
          ],
          [
                "Word, Character & Line Counter",
                "Count words, characters, sentences and lines as you type.",
                "/creative-tools.html?search=Word%2C%20Character%20%26%20Line%20Counter",
                "writing word character line counter text writing content"
          ],
          [
                "QR Code Generator",
                "Create a QR code for a URL or short text. This feature sends the entered text to an external QR rendering service; do not enter pr",
                "/creative-tools.html?search=QR%20Code%20Generator",
                "web qr code generator website url wifi text share"
          ],
          [
                "CSS Gradient Generator",
                "Build linear or radial gradients and copy CSS.",
                "/creative-tools.html?search=CSS%20Gradient%20Generator",
                " css gradient generator build linear or radial gradients and copy css."
          ],
          [
                "CSS Box Shadow Generator",
                "Adjust and preview a reusable CSS box shadow.",
                "/creative-tools.html?search=CSS%20Box%20Shadow%20Generator",
                " css box shadow generator adjust and preview a reusable css box shadow."
          ],
          [
                "Border Radius Playground",
                "Preview corner radii and copy the CSS declaration.",
                "/creative-tools.html?search=Border%20Radius%20Playground",
                " border radius playground preview corner radii and copy the css declaration."
          ],
          [
                "URL Slug Generator",
                "Create clean lowercase URL slugs from page titles.",
                "/creative-tools.html?search=URL%20Slug%20Generator",
                " url slug generator create clean lowercase url slugs from page titles."
          ],
          [
                "HTML Entity Encoder / Decoder",
                "Encode special HTML characters or decode entities.",
                "/creative-tools.html?search=HTML%20Entity%20Encoder%20%2F%20Decoder",
                " html entity encoder / decoder encode special html characters or decode entities."
          ],
          [
                "XML Formatter & Validator",
                "Validate XML syntax and format it for easier reading.",
                "/creative-tools.html?search=XML%20Formatter%20%26%20Validator",
                " xml formatter & validator validate xml syntax and format it for easier reading."
          ],
          [
                "Quick Unit Converter",
                "Convert length, weight and temperature units locally.",
                "/creative-tools.html?search=Quick%20Unit%20Converter",
                " quick unit converter convert length, weight and temperature units locally."
          ],
          [
                "Age Calculator",
                "Calculate age in years, months and days.",
                "/creative-tools.html?search=Age%20Calculator",
                " age calculator calculate age in years, months and days."
          ],
          [
                "Bill Split & Tip Calculator",
                "Split a bill and calculate tip per person.",
                "/creative-tools.html?search=Bill%20Split%20%26%20Tip%20Calculator",
                " bill split & tip calculator split a bill and calculate tip per person."
          ],
          [
                "Pomodoro Focus Timer",
                "Focus and break countdown that runs in this browser tab.",
                "/creative-tools.html?search=Pomodoro%20Focus%20Timer",
                " pomodoro focus timer focus and break countdown that runs in this browser tab."
          ],
          [
                "YouTube Metadata Helper",
                "Draft title ideas, description and tags from a topic. Template-based, not AI.",
                "/creative-tools.html?search=YouTube%20Metadata%20Helper",
                " youtube metadata helper draft title ideas, description and tags from a topic. template-based, not ai."
          ],
          [
                "SEO Meta Tag Generator",
                "Create title, description, canonical and Open Graph tags.",
                "/creative-tools.html?search=SEO%20Meta%20Tag%20Generator",
                " seo meta tag generator create title, description, canonical and open graph tags."
          ],
          [
                "Markdown Table Builder",
                "Create Markdown tables from comma-separated rows.",
                "/creative-tools.html?search=Markdown%20Table%20Builder",
                " markdown table builder create markdown tables from comma-separated rows."
          ],
          [
                "Colour Format Converter",
                "Convert HEX colour to RGB and HSL values.",
                "/creative-tools.html?search=Colour%20Format%20Converter",
                " colour format converter convert hex colour to rgb and hsl values."
          ],
          [
                "Duplicate Line Remover & Sorter",
                "Remove duplicate lines, sort a list or reverse it.",
                "/creative-tools.html?search=Duplicate%20Line%20Remover%20%26%20Sorter",
                " duplicate line remover & sorter remove duplicate lines, sort a list or reverse it."
          ],
          [
                "AI Image Generator",
                "Turn a written idea into an original image. Choose a format, generate a preview and save the result.",
                "/creative-tools.html?search=AI%20Image%20Generator",
                " ai image generator text to image artwork illustration picture flux"
          ]
    ];
    function renderSearch(query) {
      const q = query.trim().toLowerCase();
      results.replaceChildren();
      if (!q) { const p=document.createElement("p");p.className="sc-search-hint";p.textContent="Try: PDF, image, website, JSON, caption or invoice.";results.append(p);return; }
      const found=items.filter(x=>{
        if ((x[0] === "Login" || x[0] === "Create account") && accountIsSignedIn) return false;
        if (x[0] === "Manage account" && !accountIsSignedIn) return false;
        if (x[0] === "Admin Desk" && !accountIsAdmin) return false;
        return x.join(" ").toLowerCase().includes(q);
      }).slice(0,8);
      if (!found.length) { const p=document.createElement("p");p.className="sc-search-hint";p.textContent="No quick match. Search the complete tool library instead.";const a=document.createElement("a");a.className="sc-search-result";a.href="/creative-tools.html?search="+encodeURIComponent(query);const span=document.createElement("span");const b=document.createElement("b");b.textContent="Search all 47 tools for “"+query+"”";const small=document.createElement("small");small.textContent="Open the full Creative Workbench";span.append(b,small);a.append(span);results.append(p,a);return; }
      found.forEach(x=>{const a=document.createElement("a");a.className="sc-search-result";a.href=x[2];const copy=document.createElement("span");const b=document.createElement("b");b.textContent=x[0];const small=document.createElement("small");small.textContent=x[1];copy.append(b,small);const tag=document.createElement("em");tag.textContent=x[3];a.append(copy,tag);results.append(a);});
    }
    refreshGlobalSearch = () => renderSearch(input.value);
    const close=()=>{overlay.hidden=true;document.body.classList.remove("sc-search-open");trigger.focus();};
    const open=()=>{overlay.hidden=false;document.body.classList.add("sc-search-open");input.value="";renderSearch("");setTimeout(()=>input.focus(),0);};
    trigger.addEventListener("click",open);
    overlay.querySelector(".sc-search-close").addEventListener("click",close);
    overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
    input.addEventListener("input",()=>renderSearch(input.value));
    input.addEventListener("keydown",e=>{if(e.key==="Enter"){const first=results.querySelector("a");if(first)location.href=first.href;}});
    document.addEventListener("keydown",e=>{if((e.key==="/"&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName))){e.preventDefault();open();}if(e.key==="Escape"&&!overlay.hidden)close();});
  }
  const config = window.SIDECRAFT_CONFIG || {};
  const projectUrl = String(config.SUPABASE_URL || "").replace(/\/$/, "");
  const publishableKey = config.SUPABASE_PUBLISHABLE_KEY || "";
  if (!projectUrl || !publishableKey) return;

  const api = projectUrl + "/rest/v1";
  const headers = { apikey: publishableKey, Authorization: "Bearer " + publishableKey };

  function safeDestination(value) {
    const raw = String(value || "").trim();
    if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
    try {
      const url = new URL(raw);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  }

  async function applyWebsiteSettings() {
    try {
      const response = await fetch(api + "/site_settings?select=announcement_enabled,announcement_text,hero_line_one,hero_line_two,hero_subtitle,hero_cta_label,hero_cta_url&id=eq.1", {
        headers, cache: "no-store"
      });
      if (!response.ok) return;
      const rows = await response.json();
      const settings = Array.isArray(rows) ? rows[0] : null;
      if (!settings) return;

      let bar = document.getElementById("site-announcement");
      if (settings.announcement_enabled && settings.announcement_text) {
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "site-announcement";
          bar.className = "site-announcement";
          const shell = document.querySelector(".shell");
          if (shell) shell.insertBefore(bar, shell.firstChild);
        }
        if (bar) { bar.textContent = settings.announcement_text; bar.hidden = false; }
      } else if (bar) {
        bar.hidden = true;
      }

      const firstLine = document.getElementById("hero-title-line-one");
      const secondLine = document.getElementById("hero-title-line-two");
      const subtitle = document.getElementById("hero-subtitle");
      const cta = document.getElementById("hero-cta");
      if (firstLine && settings.hero_line_one) firstLine.textContent = settings.hero_line_one;
      if (secondLine && settings.hero_line_two) secondLine.textContent = settings.hero_line_two;
      if (subtitle && settings.hero_subtitle) subtitle.textContent = settings.hero_subtitle;
      if (cta) {
        const labelNode = Array.from(cta.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
        if (labelNode && settings.hero_cta_label) labelNode.textContent = settings.hero_cta_label + " ";
        const destination = safeDestination(settings.hero_cta_url);
        if (destination) cta.href = destination;
      }
    } catch (_) {
      // Keep the static site available when the settings API is unavailable.
    }
  }

  function makeSessionId() {
    const cryptoApi = window.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
    const bytes = new Uint8Array(16);
    if (cryptoApi && typeof cryptoApi.getRandomValues === "function") cryptoApi.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
    return hex.slice(0,8) + "-" + hex.slice(8,12) + "-" + hex.slice(12,16) + "-" + hex.slice(16,20) + "-" + hex.slice(20);
  }

  function recordPageView() {
    if (location.pathname === "/admin.html") return;
    let sessionId;
    try {
      sessionId = sessionStorage.getItem("sidecraft_analytics_session");
      if (!sessionId) {
        sessionId = makeSessionId();
        sessionStorage.setItem("sidecraft_analytics_session", sessionId);
      }
    } catch (_) { return; }

    const pagePath = (location.pathname || "/").slice(0, 240);
    fetch(api + "/site_analytics", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ session_id: sessionId, page_path: pagePath }),
      keepalive: true
    }).catch(() => {});
  }

  async function loadUsefulLinks() {
    const grid=document.getElementById("useful-links-grid");if(!grid)return;
    try{
      const response=await fetch(api+"/useful_links?select=id,title,description,url,thumbnail_url,category&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=60",{headers,cache:"no-store"});
      if(!response.ok)throw new Error("Links unavailable");
      const links=await response.json();grid.replaceChildren();
      if(!links.length){grid.append(Object.assign(document.createElement("p"),{className:"useful-links-empty",textContent:"Useful resources are being curated. Check back soon."}));return;}
      links.forEach(item=>{
        const card=document.createElement("article");card.className="useful-link-card";
        if(item.thumbnail_url){const img=document.createElement("img");img.src=item.thumbnail_url;img.alt="";img.loading="lazy";img.onerror=()=>img.remove();card.append(img);}
        const category=document.createElement("span");category.className="useful-link-category";category.textContent=item.category||"Useful";
        const title=document.createElement("h3");title.textContent=item.title;
        const description=document.createElement("p");description.textContent=item.description||"";
        const link=document.createElement("a");link.href=safeDestination(item.url)||"#";link.target="_blank";link.rel="noopener noreferrer";link.className="line-link";link.textContent="Open resource ↗";
        card.append(category,title,description,link);grid.append(card);
      });
    }catch(_){grid.replaceChildren(Object.assign(document.createElement("p"),{className:"useful-links-empty",textContent:"Useful resources are temporarily unavailable."}));}
  }
  // Global light/dark theme control, shared across all pages using site.js.
  const savedTheme = (() => { try { return localStorage.getItem("sidecraft_theme"); } catch (_) { return null; } })();
  const initialTheme = savedTheme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = initialTheme;
  if (!document.getElementById("sc-theme-styles")) {
    const themeStyles = document.createElement("link");
    themeStyles.id = "sc-theme-styles";
    themeStyles.rel = "stylesheet";
    themeStyles.href = "/css/theme.css?v=20261215-1";
    document.head.appendChild(themeStyles);
  }
  if (nav && !document.getElementById("sc-theme-toggle")) {
    const themeGroup = document.createElement("div");
    themeGroup.className = "nav-group";
    const themeLabel = document.createElement("span");
    themeLabel.className = "nav-group-label";
    themeLabel.textContent = "APPEARANCE";
    const themeButton = document.createElement("button");
    themeButton.type = "button";
    themeButton.id = "sc-theme-toggle";
    themeButton.className = "sc-theme-control";
    themeButton.innerHTML = '<span class="sc-theme-name"></span><span aria-hidden="true">◐</span>';
    const paintThemeButton = () => {
      const dark = document.documentElement.dataset.theme === "dark";
      themeButton.querySelector(".sc-theme-name").textContent = dark ? "Dark mode" : "Light mode";
      themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      themeButton.setAttribute("aria-pressed", String(dark));
    };
    themeButton.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("sidecraft_theme", next); } catch (_) {}
      paintThemeButton();
    });
    themeGroup.append(themeLabel, themeButton);
    nav.append(themeGroup);
    paintThemeButton();
  }
  applyWebsiteSettings();loadUsefulLinks();recordPageView();
});

  // Installable SIDECRAFT PWA and safe offline app-shell caching.
  if (!document.querySelector('link[rel="manifest"]')) {
    const manifestLink = document.createElement("link");
    manifestLink.rel = "manifest"; manifestLink.href = "/manifest.json";
    document.head.appendChild(manifestLink);
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}), { once: true });
  }
