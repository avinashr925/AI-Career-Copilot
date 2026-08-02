import { Router } from "express";
import { jobTrackerController } from "./jobTracker.controller";
import { requireAuth } from "@middleware/auth";
import { validate } from "@middleware/validate";
import { createJobSchema, updateJobSchema } from "./jobTracker.validation";

const router = Router();

router.use(requireAuth); // every job route requires authentication

router.post("/", validate(createJobSchema), jobTrackerController.create);
router.get("/", jobTrackerController.list);
router.get("/:id", jobTrackerController.getById);
router.patch("/:id", validate(updateJobSchema), jobTrackerController.update);
router.delete("/:id", jobTrackerController.delete);

export default router;
