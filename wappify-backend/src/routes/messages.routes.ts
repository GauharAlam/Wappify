import { Router } from "express";
import { sendCheckoutLink, sendMessage } from "../controllers/messages.controller";

const router = Router();
router.post("/", (req, res, next) => void sendMessage(req, res).catch(next));
router.post("/checkout", (req, res, next) => void sendCheckoutLink(req, res).catch(next));
export default router;
