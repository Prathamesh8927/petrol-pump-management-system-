import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  createPaymentCollection,
  getPaymentMachines,
  updatePaymentCollection,
} from "../controllers/paymentCollectionController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/machines", getPaymentMachines);
router.post("/", createPaymentCollection);
router.put("/:id", updatePaymentCollection);

export default router;
