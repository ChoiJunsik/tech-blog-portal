(() => {
  const PAGE_SIZE = 60;

  const state = {
    data: null,
    group: "ALL",
    sourceId: "ALL",
    category: "ALL",
    lang: "ALL",
    query: "",
    limit: PAGE_SIZE,
  };

  const els = {
    metaStats: document.getElementById("meta-stats"),
    searchInput: document.getElementById("search-input"),
    groupFilters: document.getElementById("group-filters"),
    sourceFilters: document.getElementById("source-filters"),
    categoryFilters: document.getElementById("category-filters"),
    resultCount: document.getElementById("result-count"),
    resetBtn: document.getElementById("reset-filters"),
    timeline: document.getElementById("timeline"),
    loadMoreBtn: document.getElementById("load-more-btn"),
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function formatGeneratedAt(iso) {
    if (!iso) return "";
    return iso.replace("T", " ").slice(0, 16) + " KST";
  }

  function createChip(label, count, isActive, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (isActive ? " active" : "");
    btn.innerHTML =
      escapeHtml(label) +
      (typeof count === "number" ? `<span class="count">${count}</span>` : "");
    btn.addEventListener("click", onClick);
    return btn;
  }

  function renderCategoryChips(baseArticles) {
    const categories = state.data.categories || [];
    const counts = new Map();
    for (const a of baseArticles) {
      for (const cat of a.categories || []) {
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }

    els.categoryFilters.innerHTML = "";
    els.categoryFilters.appendChild(
      createChip("전체", baseArticles.length, state.category === "ALL", () => {
        state.category = "ALL";
        state.limit = PAGE_SIZE;
        renderAll();
      })
    );
    categories.forEach((cat) => {
      const count = counts.get(cat.name) || 0;
      const isActive = state.category === cat.name;
      const chip = createChip(cat.name, count, isActive, () => {
        state.category = isActive ? "ALL" : cat.name;
        state.limit = PAGE_SIZE;
        renderAll();
      });
      if (count === 0 && !isActive) {
        chip.classList.add("is-empty");
      }
      els.categoryFilters.appendChild(chip);
    });
  }

  function renderFilterChips(baseArticles) {
    const { company_groups: groups, sources, total_articles: total } = state.data;

    els.groupFilters.innerHTML = "";
    els.groupFilters.appendChild(
      createChip("전체", total, state.group === "ALL", () => {
        state.group = "ALL";
        state.sourceId = "ALL";
        state.limit = PAGE_SIZE;
        renderAll();
      })
    );
    groups.forEach((g) => {
      els.groupFilters.appendChild(
        createChip(g.name, g.count, state.group === g.name, () => {
          state.group = g.name;
          state.sourceId = "ALL";
          state.limit = PAGE_SIZE;
          renderAll();
        })
      );
    });

    const visibleSources =
      state.group === "ALL"
        ? sources
        : sources.filter((s) => s.company_group === state.group);

    els.sourceFilters.innerHTML = "";
    els.sourceFilters.appendChild(
      createChip("전체", null, state.sourceId === "ALL", () => {
        state.sourceId = "ALL";
        state.limit = PAGE_SIZE;
        renderAll();
      })
    );
    visibleSources.forEach((s) => {
      els.sourceFilters.appendChild(
        createChip(s.name, s.count, state.sourceId === s.id, () => {
          state.sourceId = s.id;
          state.limit = PAGE_SIZE;
          renderAll();
        })
      );
    });

    renderCategoryChips(baseArticles);

    document.querySelectorAll(".lang-filter .chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });
  }

  function filterArticles({ includeCategory = true } = {}) {
    const q = state.query.trim().toLowerCase();
    return state.data.articles.filter((a) => {
      if (state.group !== "ALL" && a.company_group !== state.group) return false;
      if (state.sourceId !== "ALL" && a.source_id !== state.sourceId) return false;
      if (
        includeCategory &&
        state.category !== "ALL" &&
        !(a.categories || []).includes(state.category)
      ) {
        return false;
      }
      if (state.lang !== "ALL" && a.language !== state.lang) return false;
      if (q) {
        const haystack = [
          a.title,
          a.summary,
          a.author,
          a.source_name,
          a.company_group,
          ...(a.categories || []),
          ...(a.tags || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function groupByDate(articles) {
    const map = new Map();
    for (const a of articles) {
      if (!map.has(a.published_at)) {
        map.set(a.published_at, []);
      }
      map.get(a.published_at).push(a);
    }
    return map;
  }

  function renderTimeline(filtered) {
    const hasFilter =
      state.group !== "ALL" ||
      state.sourceId !== "ALL" ||
      state.category !== "ALL" ||
      state.lang !== "ALL" ||
      state.query.trim() !== "";

    els.resultCount.textContent = `총 ${filtered.length.toLocaleString()}개의 아티클`;
    els.resetBtn.hidden = !hasFilter;

    if (filtered.length === 0) {
      els.timeline.innerHTML =
        '<div class="empty-state">조건에 맞는 아티클이 없습니다.</div>';
      els.loadMoreBtn.hidden = true;
      return;
    }

    const slice = filtered.slice(0, state.limit);
    const grouped = groupByDate(slice);

    const html = [];
    for (const [date, items] of grouped.entries()) {
      const cards = items
        .map((a) => {
          const categoryBadgesHtml = (a.categories || [])
            .filter((c) => c !== "기타")
            .map(
              (c) =>
                `<button type="button" class="badge badge-category" data-category="${escapeHtml(
                  c
                )}">${escapeHtml(c)}</button>`
            )
            .join("");
          const tagsHtml =
            a.tags && a.tags.length > 0
              ? `<div class="tag-row">${a.tags
                  .slice(0, 6)
                  .map((t) => `<span class="tag">#${escapeHtml(t)}</span>`)
                  .join("")}</div>`
              : "";
          const authorHtml = a.author
            ? `<span>· ${escapeHtml(a.author)}</span>`
            : "";
          const summaryHtml = a.summary
            ? `<p class="article-summary">${escapeHtml(a.summary)}</p>`
            : "";
          return `
            <article class="article-card">
              <div class="card-meta">
                <span class="badge">${escapeHtml(a.source_name)}</span>
                <span class="badge badge-lang">${escapeHtml(a.language)}</span>
                ${categoryBadgesHtml}
                ${authorHtml}
              </div>
              <h3 class="article-title">
                <a href="${escapeHtml(a.canonical_url)}" target="_blank" rel="noopener noreferrer">
                  ${escapeHtml(a.title)}
                </a>
              </h3>
              ${summaryHtml}
              ${tagsHtml}
            </article>
          `;
        })
        .join("");

      html.push(`
        <section class="date-section">
          <div class="date-section-header">
            <h2 class="date-heading">${escapeHtml(date)}</h2>
            <span class="date-count">${items.length}건</span>
          </div>
          <div class="article-list">${cards}</div>
        </section>
      `);
    }

    els.timeline.innerHTML = html.join("");
    const remaining = filtered.length - slice.length;
    if (remaining > 0) {
      els.loadMoreBtn.hidden = false;
      els.loadMoreBtn.textContent = `더 보기 (${remaining.toLocaleString()}건 남음)`;
    } else {
      els.loadMoreBtn.hidden = true;
    }
  }

  function renderAll() {
    const baseArticles = filterArticles({ includeCategory: false });
    renderFilterChips(baseArticles);
    const filtered =
      state.category === "ALL"
        ? baseArticles
        : baseArticles.filter((a) => (a.categories || []).includes(state.category));
    renderTimeline(filtered);
  }

  async function init() {
    try {
      const resp = await fetch("./data/index.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();
      els.metaStats.innerHTML = `총 ${state.data.total_articles.toLocaleString()}건 · 업데이트 ${escapeHtml(
        formatGeneratedAt(state.data.generated_at)
      )}`;
      renderAll();
    } catch (err) {
      els.metaStats.textContent = "데이터 로드 실패";
      els.timeline.innerHTML = `<div class="empty-state">아티클 인덱스를 불러오지 못했습니다. (${escapeHtml(
        err.message
      )})</div>`;
    }
  }

  let searchTimer = null;
  els.searchInput.addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = e.target.value;
      state.limit = PAGE_SIZE;
      renderAll();
    }, 120);
  });

  document.querySelectorAll(".lang-filter .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lang = btn.dataset.lang;
      state.limit = PAGE_SIZE;
      renderAll();
    });
  });

  els.timeline.addEventListener("click", (e) => {
    const badge = e.target.closest(".badge-category");
    if (!badge) return;
    const cat = badge.dataset.category;
    if (!cat) return;
    state.category = state.category === cat ? "ALL" : cat;
    state.limit = PAGE_SIZE;
    renderAll();
  });

  els.resetBtn.addEventListener("click", () => {
    state.group = "ALL";
    state.sourceId = "ALL";
    state.category = "ALL";
    state.lang = "ALL";
    state.query = "";
    state.limit = PAGE_SIZE;
    els.searchInput.value = "";
    renderAll();
  });

  els.loadMoreBtn.addEventListener("click", () => {
    state.limit += PAGE_SIZE;
    renderTimeline(filterArticles());
  });

  init();
})();
