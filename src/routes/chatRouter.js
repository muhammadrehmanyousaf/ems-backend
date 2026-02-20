const express = require("express");
const chatController = require("../controllers/chatController");
const auth = require("../middlewares/authMiddleware");
const chatRouter = express.Router();

chatRouter.get("/conversations", auth(), chatController.getConversations);
chatRouter.post("/conversations", auth(), chatController.createOrGetConversation);
chatRouter.get("/conversations/:id/messages", auth(), chatController.getMessages);
chatRouter.get("/unread-total", auth(), chatController.getTotalUnread);
chatRouter.get("/contacts", auth(), chatController.getChatContacts);

module.exports = chatRouter;
