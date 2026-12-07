// server/src/app/controllers/aiChat.controller.js
const AiChatService = require('../../services/aiChat.service');

const GENERIC_AI_ERROR_MESSAGE =
  'Trợ lý AI đang bận, vui lòng thử lại sau giây lát!';

function logServerError(context, req, error) {
  console.error(
    JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method,
      path: req?.originalUrl,
      code: error?.code || null,
      status: error?.status || error?.statusCode || 500,
      message: error?.message || String(error),
      stack: error?.stack || null,
    })
  );
}

const AiChatController = {
  // [POST] /api/ai-chat
  chatWithAi: async (req, res) => {
    try {
      const { message, history } = req.body || {};

      if (!message || !String(message).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập nội dung câu hỏi cần tư vấn!',
        });
      }

      const safeHistory = Array.isArray(history) ? history : [];
      const question = String(message).trim().slice(0, 500);
      const result = await AiChatService.consultWithRag(question, safeHistory);

      return res.status(200).json({
        success: true,
        data: {
          reply: result.reply,
          suggestedRooms: result.suggestedRooms || [],
          suggestedQuestions: result.suggestedQuestions || [],
        },
      });
    } catch (error) {
      logServerError('AiChatController.chatWithAi', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_AI_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = AiChatController;