const express = require('express');
const ConversationService = require('../services/conversation');
const { supabase } = require('../services/supabase');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const conversationService = new ConversationService();

// Process chat message
router.post('/message', async (req, res) => {
  try {
    const { message, session_id, channel = 'website' } = req.body;
  
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const sessionId = session_id || uuidv4();
  
    const response = await conversationService.processMessage(
      message, 
      sessionId, 
      channel
    );

    res.json(response);
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get conversation history
router.get('/session/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
  
    const { data: conversation, error } = await supabase
      .from('conversations')
      .select('*')
      .eq('session_id', sessionId)
      .single();

    if (error) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({
      session_id: sessionId,
      messages: conversation.messages,
      metadata: conversation.information_collected
    });
  } catch (error) {
    console.error('Session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Sync frontend messages with backend
router.post('/sync/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { messages } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required' });
    }
    
    // Get or create conversation
    const conversation = await conversationService.getOrCreateConversation(sessionId, 'website');
    
    // Get existing messages from backend
    const backendMessages = conversation.messages || [];
    
    // Only add messages that don't exist in backend
    const newMessages = messages.filter(frontendMsg => 
      !backendMessages.some(backendMsg => 
        backendMsg.content === frontendMsg.content && 
        backendMsg.role === frontendMsg.role &&
        Math.abs(new Date(backendMsg.timestamp) - new Date(frontendMsg.timestamp)) < 5000
      )
    );
    
    // Add new messages to backend
    for (const message of newMessages) {
      await conversationService.saveMessage(
        conversation.id, 
        message.role, 
        message.content, 
        message.metadata || {}
      );
    }
    
    // Return updated conversation
    const { data: updatedConv } = await supabase
      .from('conversations')
      .select('*')
      .eq('session_id', sessionId)
      .single();
    
    res.json({
      session_id: sessionId,
      messages: updatedConv.messages,
      synced: true
    });
    
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;