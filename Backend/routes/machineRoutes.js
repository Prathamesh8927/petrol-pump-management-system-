import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import {
  createMachine,
  deleteMachine,
  getMachines,
  updateMachine,
} from "../controllers/machineController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getMachines);
router.post("/", createMachine);
router.patch("/:id", updateMachine);
router.delete("/:id", deleteMachine);

export default router;
