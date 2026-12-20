import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Search, Plus, Pin, Eye, Clock, Tag } from "lucide-react";
import { wikiApi, type WikiCategory, type WikiPageSummary } from "../../api/wiki";
import { useAuth } from "../../hooks/useAuth";
import PageShell from "../../components/layout/PageShell";
import "./wiki.css";

export default function WikiPage() {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [search, setSearch] = useState<string>("");

  const isEditor =
    user?.role === "CEO" ||
    user?.role === "MD" ||
    user?.role === "LEADER" ||
    user?.isOM ||
    user?.isSubOM;

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ["wiki", "categories"],
    queryFn: () => wikiApi.getCategories().then((r) => r.data),
  });

  const { data: pagesData, isLoading: pagesLoading } = useQuery({
    queryKey: ["wiki", "pages", selectedCategory, search],
    queryFn: () =>
      wikiApi
        .getPages({
          categoryId: selectedCategory === "all" ? undefined : selectedCategory,
          search: search.trim() || undefined,
        })
        .then((r) => r.data),
  });

  const pages = pagesData?.data ?? [];

  return (
    <PageShell title="Knowledge Base & SOPs">
      <div className="wiki-container">
        {/* Header */}
        <div className="wiki-header">
          <div>
            <h1 className="wiki-header__title">Knowledge Base & SOPs</h1>
            <p className="wiki-header__sub">Company guides, documentation, and standard operating procedures</p>
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div className="wiki-search-bar">
              <Search size={16} color="var(--text-muted)" />
              <div className="fw"><input
                type="text"
                placeholder="Search articles & guides…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="wiki-search-input"
              /></div>
            </div>

            {isEditor && (
              <Link
                to="/wiki/new"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  background: "var(--accent)",
                  color: "#fff",
                  padding: "9px 16px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: "none",
                  flexShrink: 0,
                }}
              >
                <Plus size={16} /> New Article
              </Link>
            )}
          </div>
        </div>

        {/* Layout: Categories Sidebar + Grid */}
        <div className="wiki-layout">
          {/* Categories */}
          <div className="wiki-categories">
            <div className="wiki-cat-title">Categories</div>
            <button
              onClick={() => setSelectedCategory("all")}
              className={`wiki-cat-btn ${selectedCategory === "all" ? "wiki-cat-btn--active" : ""}`}
            >
              <span>All Articles</span>
              <span className="wiki-cat-badge">{pagesData?.total ?? 0}</span>
            </button>

            {categories.map((cat: WikiCategory) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`wiki-cat-btn ${selectedCategory === cat.id ? "wiki-cat-btn--active" : ""}`}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {cat.icon ? <span>{cat.icon}</span> : <BookOpen size={14} color={cat.color} />}
                  {cat.name}
                </span>
                {cat._count?.pages !== undefined && (
                  <span className="wiki-cat-badge">{cat._count.pages}</span>
                )}
              </button>
            ))}
          </div>

          {/* Articles Grid */}
          <div>
            {pagesLoading ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)" }}>
                Loading knowledge base…
              </div>
            ) : pages.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "60px 20px",
                  background: "var(--bg-surface)",
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                }}
              >
                <BookOpen size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                  No articles found
                </h3>
                <p style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 360, margin: "0 auto" }}>
                  {search ? "No articles match your search criteria." : "There are no published articles in this category yet."}
                </p>
              </div>
            ) : (
              <div className="wiki-grid">
                {pages.map((p: WikiPageSummary) => (
                  <Link key={p.id} to={`/wiki/${p.slug}`} className="wiki-card">
                    <div className="wiki-card__top">
                      {p.category ? (
                        <span
                          className="wiki-card__cat"
                          style={{
                            background: `${p.category.color}18`,
                            color: p.category.color,
                          }}
                        >
                          {p.category.icon ? `${p.category.icon} ` : ""}
                          {p.category.name}
                        </span>
                      ) : (
                        <span className="wiki-card__cat" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
                          General
                        </span>
                      )}

                      {p.isPinned && (
                        <span className="wiki-card__pin" title="Pinned Article">
                          <Pin size={14} />
                        </span>
                      )}
                    </div>

                    <h3 className="wiki-card__title">{p.title}</h3>

                    {p.excerpt && <p className="wiki-card__excerpt">{p.excerpt}</p>}

                    {p.tags?.length > 0 && (
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 2 }}>
                        {p.tags.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            style={{
                              fontSize: 10,
                              background: "var(--bg-elevated)",
                              color: "var(--text-muted)",
                              padding: "1px 5px",
                              borderRadius: 4,
                            }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="wiki-card__footer">
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <Eye size={12} /> {p.viewCount} views
                      </span>
                      <span>v{p.version}</span>
                      <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
