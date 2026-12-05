import { Router } from "express";
import { jobTrackerController } from "./jobTracker.controller";
import { requireAuth } from "@middleware/auth";
import { validate } from "@middleware/validate";
import { validateObjectId } from "@middleware/objectId";
import { createJobSchema, updateJobSchema } from "./jobTracker.validation";

const router = Router();

router.use(requireAuth);

router.post("/", validate(createJobSchema), jobTrackerController.create);
router.get("/", jobTrackerController.list);
router.get("/:id", validateObjectId("id"), jobTrackerController.getById);
router.patch("/:id", validateObjectId("id"), validate(updateJobSchema), jobTrackerController.update);
router.delete("/:id", validateObjectId("id"), jobTrackerController.delete);

export default router;
