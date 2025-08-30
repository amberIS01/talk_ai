const GrokService = require('./grok');
const GeminiService = require('./gemini');
const { supabase } = require('./supabase');

class ConversationService {
  constructor() {
    this.grok = new GrokService();
    this.gemini = new GeminiService();
  }

  async processMessage(message, sessionId, channel = 'website') {
    try {
      console.log(`🚀 PROCESS: Starting processMessage - sessionId=${sessionId}, message="${message}"`);
      
      // Get or create conversation
      console.log(`🔄 PROCESS: Getting or creating conversation...`);
      let conversation = await this.getOrCreateConversation(sessionId, channel);
      console.log(`✅ PROCESS: Got conversation ID=${conversation.id}`);
      
      // Handle special 'start_conversation' message
      if (message.trim() === 'start_conversation') {
        console.log(`🚀 PROCESS: Handling start_conversation - returning initial greeting without saving message`);
        
        // Just return the initial greeting without saving the start_conversation message
        const initialGreeting = {
          message: "Hello! I'm Maria from Grupo Sineva. I help businesses expand to the USA and Canada through our immigration services. To get started, may I have your full name?",
          session_id: sessionId,
          metadata: { qualification_score: 0, next_action: 'collect_info' },
          ai_provider: 'system'
        };
        
        // Save only the assistant's greeting
        await this.saveMessage(conversation.id, 'assistant', initialGreeting.message, initialGreeting.metadata);
        
        return initialGreeting;
      }
    
      // Get conversation context from Supabase
      const context = await this.getConversationContext(conversation);
      console.log(`🔍 Loaded conversation context: ${context.messages.length} messages`, context.messages.map(m => `${m.role}: ${m.content.substring(0, 50)}`));
      
      // Save user message first
      await this.saveMessage(conversation.id, 'user', message);
      
      // Update context with new message
      context.messages.push({
        role: 'user',
        content: message,
        timestamp: new Date().toISOString()
      });
      // Generate AI response using Grok (primary) with Gemini fallback
      let rawResponse, parsedResponse, extractedInfo, aiProvider = 'grok';
      
      try {
        // Try Grok first
        const prompt = this.grok.buildChatPrompt(message, context);
        rawResponse = await this.grok.generateResponse(prompt);
        parsedResponse = this.grok.parseResponse(rawResponse);
        // Extract info AFTER adding the new message to context (so it includes the latest message)
        extractedInfo = this.grok.extractCollectedInfo(context.leadInfo, context.messages);
      } catch (grokError) {
        console.log('🚫 Grok failed, trying Gemini fallback:', grokError.message);
        console.log('🔧 Grok error details:', grokError.code || 'No error code');
        aiProvider = 'gemini';
        try {
          const prompt = this.gemini.buildChatPrompt(message, context);
          rawResponse = await this.gemini.generateResponse(prompt);
          parsedResponse = this.gemini.parseResponse(rawResponse);
          // Extract info AFTER adding the new message to context (so it includes the latest message)
          extractedInfo = this.gemini.extractCollectedInfo(context.leadInfo, context.messages);
          console.log('✅ Gemini fallback successful');
        } catch (geminiError) {
          console.log('🚫 Both AI services failed - Grok and Gemini are down');
          console.log('🔧 Gemini error details:', geminiError.message);
          console.log('🛟 Using intelligent fallback response system');
          aiProvider = 'fallback';
          parsedResponse = this.getFallbackResponse(message, context);
          extractedInfo = this.extractBasicInfo(context.leadInfo, context.messages);
        }
      }
      let lead = await this.createOrUpdateLead(extractedInfo, conversation);
    
      // Save AI response  
      await this.saveMessage(conversation.id, 'assistant', parsedResponse.message, parsedResponse.metadata);
    
      // Update conversation metadata and link to lead
      await this.updateConversation(conversation.id, parsedResponse.metadata, lead?.id);
      
      return {
        message: parsedResponse.message,
        session_id: sessionId,
        metadata: parsedResponse.metadata,
        lead_info: extractedInfo,
        ai_provider: aiProvider
      };
    
    } catch (error) {
      console.error('Error processing message:', error);
      return {
        message: "Sorry, I encountered a technical issue. Could you please try again?",
        session_id: sessionId,
        metadata: { qualification_score: 0, next_action: 'continue_chat' },
        error: true
      };
    }
  }

  async getOrCreateConversation(sessionId, channel) {
    // Check if conversation exists
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('session_id', sessionId)
      .single();

    if (existing) {
      return existing;
    }

    // Create new conversation
    const { data: newConv, error } = await supabase
      .from('conversations')
      .insert({
        session_id: sessionId,
        type: 'chat',
        channel: channel,
        direction: 'inbound',
        messages: []
      })
      .select()
      .single();

    if (error) throw error;
    return newConv;
  }

  async getConversationContext(conversation) {
    console.log(`🔍 CONTEXT: Loading context for conversation ${conversation.id}, messages array length: ${(conversation.messages || []).length}`);
    
    const messages = conversation.messages || [];
    let leadInfo = {};

    if (messages.length > 0) {
      console.log(`📜 CONTEXT: First few messages:`, messages.slice(0, 3).map(m => `${m.role}: ${m.content?.substring(0, 30)}...`));
    }

    // Try to get lead info if linked
    if (conversation.lead_id) {
      const { data: lead } = await supabase
        .from('leads')
        .select('*')
        .eq('id', conversation.lead_id)
        .single();
    
      if (lead) leadInfo = lead;
    }

    console.log(`🔍 CONTEXT: Returning ${messages.length} messages and lead info:`, Object.keys(leadInfo));
    return { messages, leadInfo };
  }

  async saveMessage(conversationId, role, content, metadata = {}) {
    try {
      console.log(`💾 SAVING MESSAGE: convId=${conversationId}, role=${role}, content="${content.substring(0, 50)}..."`);
      
      // Get current messages
      const { data: conv, error: selectError } = await supabase
        .from('conversations')
        .select('messages')
        .eq('id', conversationId)
        .single();

      if (selectError) {
        console.error('❌ Error fetching conversation for saveMessage:', selectError);
        return;
      }

      const messages = conv?.messages || [];
      console.log(`📝 Current messages count: ${messages.length}`);
      
      // Check for duplicate messages (same role and content within last 2 messages)
      const lastTwoMessages = messages.slice(-2);
      const isDuplicate = lastTwoMessages.some(msg => 
        msg.role === role && msg.content === content
      );
      
      if (isDuplicate) {
        console.log(`🚫 DUPLICATE MESSAGE DETECTED: Skipping save of "${content.substring(0, 50)}..."`);
        return; // Skip saving duplicate
      }
      
      messages.push({
        role,
        content,
        timestamp: new Date().toISOString(),
        metadata
      });

      console.log(`📝 New messages count: ${messages.length}`);

      // Update conversation
      const { error: updateError } = await supabase
        .from('conversations')
        .update({ 
          messages
        })
        .eq('id', conversationId);

      if (updateError) {
        console.error('❌ Error updating conversation in saveMessage:', updateError);
      } else {
        console.log(`✅ Successfully saved message to conversation ${conversationId}`);
      }
    } catch (error) {
      console.error('❌ Exception in saveMessage:', error);
    }
  }

  async updateConversation(conversationId, metadata, leadId = null) {
    const updateData = {
      information_collected: metadata,
      next_action: metadata.next_action
    };
    
    if (leadId) {
      updateData.lead_id = leadId;
    }
    
    await supabase
      .from('conversations')
      .update(updateData)
      .eq('id', conversationId);
  }
  
  async createOrUpdateLead(extractedInfo, conversation) {
    // Only create/update lead if we have at least a name and email (avoid phone constraint)
    if (!extractedInfo.name || !extractedInfo.email) {
      return null;
    }
    
    // Check if lead already exists for this conversation
    let lead = null;
    if (conversation.lead_id) {
      const { data: existingLead } = await supabase
        .from('leads')
        .select('*')
        .eq('id', conversation.lead_id)
        .single();
      lead = existingLead;
    }
    
    // Merge new extracted info with existing lead data (preserve existing fields)
    const leadData = {
      name: extractedInfo.name || (lead ? lead.name : null),
      email: extractedInfo.email || (lead ? lead.email : null),
      phone: extractedInfo.phone || (lead ? lead.phone : ''),
      country: extractedInfo.country || (lead ? lead.country : null),
      business_type: extractedInfo.business || (lead ? lead.business_type : null),
      target_country: extractedInfo.target || (lead ? lead.target_country : 'usa'),
      investment_capacity: extractedInfo.investment || (lead ? lead.investment_capacity : null),
      timeline: extractedInfo.timeline || (lead ? lead.timeline : null),
      source: lead ? lead.source : 'website_chat',
      status: lead ? lead.status : 'new',
      qualification_score: this.calculateLeadScore({
        ...(lead || {}),
        ...extractedInfo
      })
    };
    
    if (lead) {
      // Update existing lead
      const { data: updatedLead, error } = await supabase
        .from('leads')
        .update(leadData)
        .eq('id', lead.id)
        .select()
        .single();
        
      if (error) {
        console.error('Error updating lead:', error);
        return lead;
      }
      return updatedLead;
    } else {
      // Create new lead
      const { data: newLead, error } = await supabase
        .from('leads')
        .insert(leadData)
        .select()
        .single();
        
      if (error) {
        console.error('Error creating lead:', error);
        return null;
      }
      return newLead;
    }
  }
  
  calculateLeadScore(info) {
    let score = 0;
    
    // Investment capacity scoring
    if (info.investment) {
      const investment = info.investment.toLowerCase();
      if (investment.includes('800k') || investment.includes('1m') || investment.includes('million')) {
        score += 90;
      } else if (investment.includes('500k') || investment.includes('300k')) {
        score += 60;
      } else if (investment.includes('100k')) {
        score += 30;
      }
    }
    
    // Business type scoring
    if (info.business) {
      const business = info.business.toLowerCase();
      if (business.includes('technology') || business.includes('finance')) {
        score += 10;
      } else if (business.includes('manufacturing') || business.includes('import')) {
        score += 5;
      } else {
        score += 2;
      }
    }
    
    // Contact completeness
    if (info.name && info.email && info.phone) {
      score += 10;
    }
    
    // Timeline urgency
    if (info.timeline) {
      const timeline = info.timeline.toLowerCase();
      if (timeline.includes('asap') || timeline.includes('soon')) {
        score += 15;
      } else if (timeline.includes('6 month')) {
        score += 10;
      } else if (timeline.includes('1 year')) {
        score += 5;
      }
    }
    
    return Math.min(score, 100);
  }

  getFallbackResponse(message, context) {
    const previousMessages = context.messages || [];
    const extractedInfo = this.extractBasicInfo(context.leadInfo, previousMessages);
    
    // Check if we've already introduced ourselves in this conversation
    const hasIntroduced = previousMessages.some(msg => 
      msg.role === 'assistant' && msg.content.includes("I'm Maria from Grupo Sineva")
    );
    
    console.log(`🔍 FALLBACK: hasIntroduced=${hasIntroduced}, extractedInfo:`, extractedInfo);
    console.log(`📝 FALLBACK: Previous messages count: ${previousMessages.length}`);
    
    // Determine next step based on what info we have
    if (!extractedInfo.name) {
      if (!hasIntroduced) {
        // First interaction - send introduction
        return {
          message: "Hello! I'm Maria from Grupo Sineva. I help businesses expand to the USA and Canada through our immigration services. To get started, may I have your full name?",
          metadata: { qualification_score: 0, next_action: 'collect_info' }
        };
      } else {
        // Already introduced, just ask for name
        return {
          message: "I'd be happy to help you! Could you please share your full name with me?",
          metadata: { qualification_score: 0, next_action: 'collect_info' }
        };
      }
    } else if (!extractedInfo.email) {
      return {
        message: `Thank you ${extractedInfo.name}! What's your email address?`,
        metadata: { qualification_score: 10, next_action: 'collect_info' }
      };
    } else if (!extractedInfo.phone) {
      return {
        message: "Perfect! And your phone number with country code?",
        metadata: { qualification_score: 20, next_action: 'collect_info' }
      };
    } else {
      return {
        message: "Thank you for that information! What type of business do you have?",
        metadata: { qualification_score: 30, next_action: 'collect_info' }
      };
    }
  }

  extractBasicInfo(leadInfo = {}, messages = []) {
    const collected = { ...leadInfo };
    
    // Ensure phone is always a string to avoid database constraint violations
    if (collected.phone === null || collected.phone === undefined) {
      collected.phone = '';
    }
    
    // Extract information from conversation messages
    messages.forEach(msg => {
      if (msg.role === 'user') {
        // Extract name patterns
        if (!collected.name) {
          // Check for explicit name patterns first
          const explicitPatterns = [
            msg.content.match(/my name is\s+([a-zA-Z\s]{1,30})/i),
            msg.content.match(/i'm\s+([a-zA-Z\s]{1,30})/i),
            msg.content.match(/call me\s+([a-zA-Z\s]{1,30})/i)
          ].filter(Boolean);
          
          if (explicitPatterns.length > 0) {
            collected.name = explicitPatterns[0][1].trim();
            console.log(`📝 FALLBACK Extracted name from explicit pattern: "${collected.name}"`);
          } else {
            // Special handling for "i am" - only match if it looks like a name context
            const iAmMatch = msg.content.match(/^i am ([a-zA-Z\s]{1,30})$/i);
            if (iAmMatch) {
              const potentialName = iAmMatch[1].toLowerCase();
              // Exclude common non-name phrases
              const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
              const isNotName = nonNamePhrases.some(phrase => potentialName.includes(phrase));
              console.log(`🔍 FALLBACK "i am" pattern check: "${potentialName}" -> isNotName: ${isNotName}`);
              
              if (!isNotName) {
                collected.name = iAmMatch[1].trim();
                console.log(`📝 FALLBACK Extracted name from "i am": "${iAmMatch[1].trim()}"`);
              } else {
                console.log(`🚫 FALLBACK Rejected "i am" pattern: "${potentialName}"`);
              }
            } else {
              // Check if this might be a simple name response
              // Look for previous assistant message asking for name
              const lastAssistantMsg = messages.slice().reverse().find(m => m.role === 'assistant');
              const isAskingForName = lastAssistantMsg && (
                lastAssistantMsg.content.includes('full name') ||
                lastAssistantMsg.content.includes('your name') ||
                lastAssistantMsg.content.includes('share your full name')
              );
              
              // Simple name pattern: just letters/spaces, not too long, not common phrases
              const simpleNameMatch = msg.content.match(/^([a-zA-Z\s]{2,25})$/);
              if (simpleNameMatch && isAskingForName) {
                const potentialName = simpleNameMatch[1].trim().toLowerCase();
                
                // Exclude common non-name responses
                const nonNameResponses = [
                  'hello', 'hi', 'hey', 'yes', 'no', 'ok', 'okay', 'sure', 'thanks', 'thank you',
                  'start conversation', 'help me', 'i need help', 'information', 'business'
                ];
                const isNotName = nonNameResponses.includes(potentialName);
                
                console.log(`🔍 FALLBACK simple name check: "${potentialName}" -> isAskingForName: ${isAskingForName}, isNotName: ${isNotName}`);
                
                if (!isNotName) {
                  collected.name = simpleNameMatch[1].trim();
                  console.log(`📝 FALLBACK Extracted simple name: "${collected.name}"`);
                } else {
                  console.log(`🚫 FALLBACK Rejected simple name: "${potentialName}"`);
                }
              }
            }
          }
        }
        
        // Extract email patterns
        if (!collected.email) {
          const emailMatch = msg.content.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
          if (emailMatch) {
            collected.email = emailMatch[1];
          }
        }
        
        // Extract phone patterns
        if (!collected.phone) {
          const phoneMatch = msg.content.match(/\+?[1-9][0-9\s\-\(\)]{7,20}/);
          if (phoneMatch) {
            collected.phone = phoneMatch[0];
          }
        }
      }
    });
    
    return collected;
  }

}

module.exports = ConversationService;