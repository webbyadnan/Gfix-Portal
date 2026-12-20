import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, Loader2, Eye } from "lucide-react";
import { wikiApi, type WikiCategory } from "../../api/wiki";
import { useToast } from "../../components/ui/Toast";
import { RichTextEditor } from "../../components/ui/RichTextEditor";
import PageShell from "../../components/layout/PageShell";
import "./wiki.css";

export default function WikiEditor() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("PUBLISHED");
  const [isPinned, setIsPinned] = useState(false);
  const [tagsInput, setTagsInput] = useState("");

  const { data: categories = [] } = useQuery({
    queryKey: ["wiki", "categories"],
    queryFn: () => wikiApi.getCategories().then((r) => r.data),
  });

  // If editing, load existing article details
  const { data: existingArticle, isLoading: loadingExisting } = useQuery({
    queryKey: ["wiki", "article-for-edit", id],
    queryFn: () => wikiApi.getPageBySlug(id!).then((r) => r.data),
    enabled: isEditing,
  });

  useEffect(() => {
    if (existingArticle) {
      setTitle(existingArticle.title);
      setContent(existingArticle.content);
      setCategoryId(existingArticle.categoryId || "");
      setStatus(existingArticle.status);
      setIsPinned(existingArticle.isPinned);
      setTagsInput(existingArticle.tags ? existingArticle.tags.join(", ") : "");
    }
  }, [existingArticle]);

  const { mutate: saveArticle, isPending } = useMutation({
    mutationFn: async () => {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      if (isEditing && existingArticle) {
        return wikiApi.updatePage(existingArticle.id, {
          title: title.trim(),
          content,
          categoryId: categoryId || null,
          status,
          isPinned,
          tags,
        });
      } else {
        return wikiApi.createPage({
          title: title.trim(),
          content,
          categoryId: categoryId || undefined,
          status,
          isPinned,
          tags,
        });
      }
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["wiki"] });
      toast.success(isEditing ? "Article updated successfully" : "Article published successfully");
      navigate(`/wiki/${res.data.slug}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Failed to save article");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter an article title");
      return;
    }
    if (!content.trim()) {
      toast.error("Please enter some content for the article");
      return;
    }
    saveArticle();
  };

  if (loadingExisting) {
    return (
      <PageShell title="Loading Article…">
        <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>Loading…</div>
      </PageShell>
    );
  }

  return (
    <PageShell title={isEditing ? "Edit Article" : "Create New Article"}>
      <div className="wiki-container" style={{ maxWidth: 860 }}>
        {/* Navigation back */}
        <Link
          to="/wiki"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 13,
            color: "var(--text-muted)",
            textDecoration: "none",
            marginBottom: 16,
          }}
        >
          <ArrowLeft size={14} /> Back to Knowledge Base
        </Link>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>
              {isEditing ? "Edit Knowledge Base Article" : "New Knowledge Base Article"}
            </h1>

            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <div className="fw fw--auto">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                style={{
                  padding: "7px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--bg-surface)",
                  color: "var(--text-primary)",
                  fontSize: 13,
                }}
              >
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </select>
              </div>

              <button
                type="submit"
                disabled={isPending}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  background: "var(--accent)",
                  color: "#fff",
                  padding: "8px 18px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  border: "none",
                  cursor: "pointer",
                }}
              >
                {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {isPending ? "Saving…" : isEditing ? "Update Article" : "Publish Article"}
              </button>
            </div>
          </div>

          {/* Title input */}
          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "var(--text-muted)" }}>
              Title
            </label>
            <div className="fw"><input
              type="text"
              placeholder="e.g. Employee Onboarding Guide & Policies"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 14px",
                fontSize: 18,
                fontWeight: 600,
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--bg-surface)",
                color: "var(--text-primary)",
                outline: "none",
              }}
            /></div>
          </div>

          {/* Category & Tags grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 16, alignItems: "end" }}>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "var(--text-muted)" }}>
                Category
              </label>
              <div className="fw">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--bg-surface)",
                  color: "var(--text-primary)",
                  fontSize: 13,
                }}
              >
                <option value="">General / Uncategorized</option>
                {categories.map((c: WikiCategory) => (
                  <option key={c.id} value={c.id}>
                    {c.icon ? `${c.icon} ` : ""}{c.name}
                  </option>
                ))}
              </select>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "var(--text-muted)" }}>
                Tags (comma-separated)
              </label>
              <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                type="text"
                placeholder="e.g. hr, onboarding, guidelines"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--bg-surface)",
                  color: "var(--text-primary)",
                  fontSize: 13,
                }}
              /></div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13, color: "var(--text-primary)", paddingBottom: 10 }}>
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              Pin to top
            </label>
          </div>

          {/* Content Editor */}
          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "var(--text-muted)" }}>
              Content
            </label>
            <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
              <RichTextEditor
                content={content}
                onChange={setContent}
                placeholder="Write article content here… You can use headings, lists, quotes, and formatting."
              />
            </div>
          </div>
        </form>
      </div>
    </PageShell>
  );
}
