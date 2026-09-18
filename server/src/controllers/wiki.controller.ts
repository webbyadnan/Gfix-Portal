import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { WikiPageStatus } from "@prisma/client";

function slugify(title: string): string {
  return title.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

async function makeUniqueSlug(base: string, excludeId?: string): Promise<string> {
  let slug = base;
  let attempt = 0;
  while (true) {
    const existing = await prisma.wikiPage.findUnique({ where: { slug } });
    if (!existing || existing.id === excludeId) break;
    attempt++;
    slug = `${base}-${attempt}`;
  }
  return slug;
}

function isEditorRole(req: AuthRequest): boolean {
  const role = req.userRole!;
  return ["CEO", "MD"].includes(role) || !!req.isOM || !!req.isSubOM || role === "LEADER";
}

function isPrivilegedRole(req: AuthRequest): boolean {
  const role = req.userRole!;
  return ["CEO", "MD"].includes(role) || !!req.isOM;
}

// GET /api/wiki/categories
export async function getCategories(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const categories = await prisma.wikiCategory.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { pages: { where: { status: "PUBLISHED" } } } } } });
    res.json(categories);
  } catch (err) { console.error("[wiki/getCategories]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/wiki/categories
export async function createCategory(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isPrivilegedRole(req)) { res.status(403).json({ message: "Not authorized" }); return; }
    const { name, icon, color } = req.body as { name: string; icon?: string; color?: string };
    if (!name?.trim()) { res.status(400).json({ message: "Category name is required" }); return; }
    const category = await prisma.wikiCategory.create({ data: { name: name.trim(), icon, color } });
    res.status(201).json(category);
  } catch (err: any) {
    if (err?.code === "P2002") { res.status(409).json({ message: "A category with that name already exists" }); return; }
    console.error("[wiki/createCategory]", err); res.status(500).json({ message: "Internal server error" });
  }
}

// DELETE /api/wiki/categories/:id
export async function deleteCategory(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isPrivilegedRole(req)) { res.status(403).json({ message: "Not authorized" }); return; }
    const id = req.params.id as string;
    await prisma.wikiCategory.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) { console.error("[wiki/deleteCategory]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/wiki/pages
export async function getPages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const q = req.query as Record<string, string | undefined>;
    const page = Math.max(1, parseInt(q.page || "1", 10));
    const pageSize = Math.min(50, parseInt(q.pageSize || "20", 10));
    const statusFilter: WikiPageStatus | undefined = isEditorRole(req) ? (q.status as WikiPageStatus | undefined) : "PUBLISHED";
    const where: any = {};
    if (statusFilter) where.status = statusFilter;
    if (q.categoryId && q.categoryId !== "all") where.categoryId = q.categoryId;
    if (q.tag) where.tags = { has: q.tag };
    if (q.pinned === "true") where.isPinned = true;
    if (q.search) { where.OR = [{ title: { contains: q.search, mode: "insensitive" } }, { excerpt: { contains: q.search, mode: "insensitive" } }]; }
    const [pages, total] = await Promise.all([
      prisma.wikiPage.findMany({ where, orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, title: true, slug: true, excerpt: true, status: true, isPinned: true, viewCount: true, version: true, tags: true, createdAt: true, updatedAt: true, categoryId: true, category: { select: { id: true, name: true, icon: true, color: true } }, author: { select: { id: true, name: true, avatarUrl: true } } } }),
      prisma.wikiPage.count({ where }),
    ]);
    res.json({ data: pages, total, page, pageSize });
  } catch (err) { console.error("[wiki/getPages]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/wiki/pages/:slug
export async function getPageBySlug(req: AuthRequest, res: Response): Promise<void> {
  try {
    const slug = req.params.slug as string;
    const page = await prisma.wikiPage.findUnique({ where: { slug }, include: { category: { select: { id: true, name: true, icon: true, color: true } }, author: { select: { id: true, name: true, avatarUrl: true, role: true } }, history: { orderBy: { version: "desc" }, take: 10, select: { id: true, version: true, createdAt: true, editor: { select: { id: true, name: true, avatarUrl: true } } } } } });
    if (!page) { res.status(404).json({ message: "Page not found" }); return; }
    if (page.status === "DRAFT" && !isEditorRole(req)) { res.status(403).json({ message: "This page is not yet published" }); return; }
    prisma.wikiPage.update({ where: { id: page.id }, data: { viewCount: { increment: 1 } } }).catch(() => {});
    res.json(page);
  } catch (err) { console.error("[wiki/getPageBySlug]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/wiki/pages
export async function createPage(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isEditorRole(req)) { res.status(403).json({ message: "Only Leaders and above can create wiki pages" }); return; }
    const userId = req.userId!;
    const { title, content, categoryId, status, isPinned, tags } = req.body as { title: string; content: string; categoryId?: string; status?: string; isPinned?: boolean; tags?: string[] };
    if (!title?.trim() || !content?.trim()) { res.status(400).json({ message: "Title and content are required" }); return; }
    const slug = await makeUniqueSlug(slugify(title.trim()));
    const excerpt = content.replace(/<[^>]+>/g, "").slice(0, 160).trim();
    const page = await prisma.wikiPage.create({ data: { title: title.trim(), slug, content, excerpt, categoryId: categoryId || null, authorId: userId, status: (status as WikiPageStatus) || "DRAFT", isPinned: isPinned ?? false, tags: tags || [], version: 1 }, include: { category: { select: { id: true, name: true, icon: true, color: true } }, author: { select: { id: true, name: true, avatarUrl: true } } } });
    res.status(201).json(page);
  } catch (err) { console.error("[wiki/createPage]", err); res.status(500).json({ message: "Internal server error" }); }
}

// PATCH /api/wiki/pages/:id
export async function updatePage(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isEditorRole(req)) { res.status(403).json({ message: "Not authorized" }); return; }
    const userId = req.userId!;
    const id = req.params.id as string;
    const existing = await prisma.wikiPage.findUnique({ where: { id } });
    if (!existing) { res.status(404).json({ message: "Page not found" }); return; }
    const { title, content, categoryId, status, isPinned, tags } = req.body as { title?: string; content?: string; categoryId?: string | null; status?: string; isPinned?: boolean; tags?: string[] };
    await prisma.wikiPageHistory.create({ data: { pageId: existing.id, content: existing.content, editedBy: userId, version: existing.version } });
    const newSlug = title && title.trim() !== existing.title ? await makeUniqueSlug(slugify(title.trim()), id) : existing.slug;
    const excerpt = content ? content.replace(/<[^>]+>/g, "").slice(0, 160).trim() : existing.excerpt;
    const updated = await prisma.wikiPage.update({ where: { id }, data: { ...(title ? { title: title.trim(), slug: newSlug } : {}), ...(content ? { content, excerpt } : {}), ...(categoryId !== undefined ? { categoryId: categoryId || null } : {}), ...(status ? { status: status as WikiPageStatus } : {}), ...(isPinned !== undefined ? { isPinned } : {}), ...(tags ? { tags } : {}), version: { increment: 1 } }, include: { category: { select: { id: true, name: true, icon: true, color: true } }, author: { select: { id: true, name: true, avatarUrl: true } } } });
    res.json(updated);
  } catch (err) { console.error("[wiki/updatePage]", err); res.status(500).json({ message: "Internal server error" }); }
}

// DELETE /api/wiki/pages/:id
export async function deletePage(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isPrivilegedRole(req)) { res.status(403).json({ message: "Only CEO, MD, or OM can delete wiki pages" }); return; }
    const id = req.params.id as string;
    const page = await prisma.wikiPage.findUnique({ where: { id } });
    if (!page) { res.status(404).json({ message: "Page not found" }); return; }
    await prisma.wikiPage.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) { console.error("[wiki/deletePage]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/wiki/pages/:id/history
export async function getPageHistory(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const history = await prisma.wikiPageHistory.findMany({ where: { pageId: id }, orderBy: { version: "desc" }, include: { editor: { select: { id: true, name: true, avatarUrl: true } } } });
    res.json(history);
  } catch (err) { console.error("[wiki/getPageHistory]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/wiki/pages/:id/restore/:version
export async function restorePageVersion(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isEditorRole(req)) { res.status(403).json({ message: "Not authorized" }); return; }
    const userId = req.userId!;
    const id = req.params.id as string;
    const versionNum = parseInt(req.params.version as string, 10);
    const historyEntry = await prisma.wikiPageHistory.findFirst({ where: { pageId: id, version: versionNum } });
    if (!historyEntry) { res.status(404).json({ message: "Version not found" }); return; }
    const existing = await prisma.wikiPage.findUnique({ where: { id } });
    if (!existing) { res.status(404).json({ message: "Page not found" }); return; }
    await prisma.wikiPageHistory.create({ data: { pageId: id, content: existing.content, editedBy: userId, version: existing.version } });
    const excerpt = historyEntry.content.replace(/<[^>]+>/g, "").slice(0, 160).trim();
    const restored = await prisma.wikiPage.update({ where: { id }, data: { content: historyEntry.content, excerpt, version: { increment: 1 } }, include: { category: { select: { id: true, name: true, icon: true, color: true } }, author: { select: { id: true, name: true, avatarUrl: true } } } });
    res.json(restored);
  } catch (err) { console.error("[wiki/restorePageVersion]", err); res.status(500).json({ message: "Internal server error" }); }
}

// PATCH /api/wiki/pages/:id/pin
export async function togglePin(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isPrivilegedRole(req)) { res.status(403).json({ message: "Not authorized" }); return; }
    const id = req.params.id as string;
    const page = await prisma.wikiPage.findUnique({ where: { id }, select: { isPinned: true } });
    if (!page) { res.status(404).json({ message: "Page not found" }); return; }
    const updated = await prisma.wikiPage.update({ where: { id }, data: { isPinned: !page.isPinned }, select: { id: true, isPinned: true } });
    res.json(updated);
  } catch (err) { console.error("[wiki/togglePin]", err); res.status(500).json({ message: "Internal server error" }); }
}
