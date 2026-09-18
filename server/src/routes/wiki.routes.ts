import { Router } from "express";
import { verifyToken } from "../middleware/auth";
import {
  getCategories, createCategory, deleteCategory,
  getPages, getPageBySlug, createPage, updatePage, deletePage,
  getPageHistory, restorePageVersion, togglePin
} from "../controllers/wiki.controller";

const router = Router();

// All routes require authentication
router.use(verifyToken);

// Categories
router.get("/categories", getCategories);
router.post("/categories", createCategory);
router.delete("/categories/:id", deleteCategory);

// Pages — list
router.get("/pages", getPages);

// Pages — single by slug (before :id routes so slug doesn't hit :id)
router.get("/pages/:slug", getPageBySlug);

// Pages — CRUD by id
router.post("/pages", createPage);
router.patch("/pages/:id", updatePage);
router.delete("/pages/:id", deletePage);

// Pages — pin toggle
router.patch("/pages/:id/pin", togglePin);

// Version history
router.get("/pages/:id/history", getPageHistory);
router.post("/pages/:id/restore/:version", restorePageVersion);

export default router;
