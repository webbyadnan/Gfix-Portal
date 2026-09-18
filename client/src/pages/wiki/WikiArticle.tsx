import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Edit, Trash2, Pin, Eye, Clock, History, AlertTriangle, Check, BookOpen } from "lucide-react";
import DOMPurify from "dompurify";
import { wikiApi, type WikiHistoryEntry } from "../../api/wiki";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../components/ui/Toast";
import PageShell from "../../components/layout/PageShell";
import "./wiki.css";

export default function WikiArticle() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showHistory, setShowHistory] = useState(false);

  const isEditor =
    user?.role === "CEO" ||
    user?.role === "MD" ||
    user?.role === "LEADER" ||
    user?.isOM ||
    user?.isSubOM;

  const isPrivileged = user?.role === "CEO" || user?.role === "MD" || user?.isOM;

  const { data: article, isLoading, isError } = useQuery({
    queryKey: ["wiki", "article", slug],
    queryFn: () => wikiApi.getPageBySlug(slug!).then((r) => r.data),
    retry: false,
  });

  const { data: history = [] } = useQuery({
    queryKey: ["wiki", "history", article?.id],
    queryFn: () => wikiApi.getHistory(article!.id).then((r) => r.data),
    enabled: !!article?.id && showHistory,
  });

  const { mutate: togglePin } = useMutation({
    mutationFn: () => wikiApi.togglePin(article!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wiki", "article", slug] });
      queryClient.invalidateQueries({ queryKey: ["wiki", "pages"] });
      toast.success(article?.isPinned ? "Unpinned article" : "Pinned article");
    },
  });

  const { mutate: deleteArticle, isPending: deleting } = useMutation({
    mutationFn: () => wikiApi.deletePage(article!.id),
    onSuccess: () => {
      toast.success("Article deleted");
      navigate("/wiki");
    },
    onError: () => toast.error("Failed to delete article"),
  });

  const { mutate: restoreVersion, isPending: restoring } = useMutation({
    mutationFn: (version: number) => wikiApi.restoreVersion(article!.id, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wiki", "article", slug] });
      toast.success("Version restored successfully");
      setShowHistory(false);
    },
    onError: () => toast.error("Failed to restore version"),
  });

  if (isLoading) {
    return (
      <PageShell title="Loading Article…">
        <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>Loading article…</div>
      </PageShell>
    );
  }

  if (isError || !article) {
    return (
      <PageShell title="Article Not Found">
        <div style={{ padding: 60, textAlign: "center" }}>
          <AlertTriangle size={36} color="var(--text-muted)" style={{ margin: "0 auto 12px" }} />
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>Article not found</h2>
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "8px 0 16px" }}>The requested article does not exist or has been removed.</p>
          <Link to="/wiki" style={{ color: "var(--accent)", fontSize: 13, textDecoration: "none", fontWeight: 600 }}>← Back to Knowledge Base</Link>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell title={article.title}>
      <div className="wiki-article">
        {/* Back navigation */}
        <Link to="/wiki" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", textDecoration: "none", marginBottom: 16 }}>
          <ArrowLeft size={14} /> Back to Knowledge Base
        </Link>

        {/* Article Header */}
        <div className="wiki-article__header">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            {article.category && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: 6,
                  background: `${article.category.color}18`,
                  color: article.category.color,
                }}
              >
                {article.category.icon ? `${article.category.icon} ` : ""}
                {article.category.name}
              </span>
            )}

            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {isPrivileged && (
                <button
                  onClick={() => togglePin()}
                  title={article.isPinned ? "Unpin" : "Pin to top"}
                  style={{ background: "none", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 10px", cursor: "pointer", color: article.isPinned ? "var(--accent)" : "var(--text-muted)", display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}
                >
                  <Pin size={13} /> {article.isPinned ? "Pinned" : "Pin"}
                </button>
              )}

              <button
                onClick={() => setShowHistory((h) => !h)}
                style={{ background: "none", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 10px", cursor: "pointer", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}
              >
                <History size={13} /> v{article.version}
              </button>

              {isEditor && (
                <Link
                  to={`/wiki/${article.id}/edit`}
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 12px", textDecoration: "none", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 500 }}
                >
                  <Edit size={13} /> Edit
                </Link>
              )}

              {isPrivileged && (
                <button
                  onClick={() => {
                    if (window.confirm("Are you sure you want to delete this article? This action cannot be undone.")) {
                      deleteArticle();
                    }
                  }}
                  disabled={deleting}
                  style={{ background: "none", border: "1px solid #fecaca", borderRadius: 6, padding: "6px 10px", cursor: "pointer", color: "#ef4444", display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>

          <h1 className="wiki-article__title">{article.title}</h1>

          <div className="wiki-article__meta">
            <span>By <strong>{article.author.name}</strong></span>
            <span>•</span>
            <span>Updated {new Date(article.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
            <span>•</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Eye size={13} /> {article.viewCount} views</span>
            {article.status === "DRAFT" && (
              <span style={{ background: "#fef3c7", color: "#b45309", padding: "1px 7px", borderRadius: 4, fontWeight: 600 }}>DRAFT</span>
            )}
          </div>
        </div>

        {/* Version History Drawer (conditionally shown) */}
        {showHistory && (
          <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 16, marginBottom: 24 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: "var(--text-primary)" }}>Revision History</h3>
            {history.length === 0 ? (
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No previous revisions available.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {history.map((h: WikiHistoryEntry) => (
                  <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--bg-elevated)", borderRadius: 6, fontSize: 12 }}>
                    <div>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>Version {h.version}</span>
                      <span style={{ color: "var(--text-muted)", marginLeft: 8 }}>edited by {h.editor.name} on {new Date(h.createdAt).toLocaleDateString()}</span>
                    </div>
                    {isEditor && (
                      <button
                        onClick={() => restoreVersion(h.version)}
                        disabled={restoring}
                        style={{ padding: "4px 10px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 11 }}
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Content Body */}
        <div
          className="wiki-article__content"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.content) }}
        />
      </div>
    </PageShell>
  );
}
