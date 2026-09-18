import { Router } from "express";
import { verifyToken } from "../middleware/auth";
import {
  getServiceRequests,
  getServiceRequestById,
  createServiceRequest,
  updateServiceRequest,
  deleteServiceRequest,
} from "../controllers/serviceRequests.controller";

const router = Router();
router.use(verifyToken);

router.get("/", getServiceRequests);
router.get("/:id", getServiceRequestById);
router.post("/", createServiceRequest);
router.patch("/:id", updateServiceRequest);
router.delete("/:id", deleteServiceRequest);

export default router;
