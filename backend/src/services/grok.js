const axios = require('axios');

class GrokService {
  constructor() {
    this.apiKey = process.env.GROK_API_KEY;
    this.baseURL = 'https://api.x.ai/v1';
    this.model = 'grok-beta'; // Grok model name
    
    if (!this.apiKey) {
      console.warn('⚠️  GROK_API_KEY not found, using fallback responses');
    }
  }

  async generateResponse(prompt) {
    if (!this.apiKey || this.apiKey === 'your_grok_api_key_here') {
      // Fallback response for demo purposes
      return this.getFallbackResponse(prompt);
    }

    try {
      const response = await axios.post(`${this.baseURL}/chat/completions`, {
        model: this.model,
        messages: [
          {
            role: 'user', 
            content: prompt
          }
        ],
        max_tokens: 500,
        temperature: 0.7,
        top_p: 0.9,
        stream: false
      }, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000 // 10 second timeout
      });

      return response.data.choices[0].message.content;
    } catch (error) {
      console.error('Grok API Error:', error.response?.data || error.message);
      
      // Fallback to demo response if API fails
      return this.getFallbackResponse(prompt);
    }
  }

  getSystemPrompt() {
    return `You are Maria, a professional virtual assistant for Grupo Sineva, specializing in business immigration to USA and Canada.

CRITICAL INSTRUCTIONS - FOLLOW EXACTLY:

1. ONLY introduce yourself ONCE at the very beginning of a conversation
2. Collect information in this EXACT order:
   - Step 1: Full name
   - Step 2: Email address  
   - Step 3: Phone number
   - Step 4: Country of origin
   - Step 5: Business type
   - Step 6: Target country (USA/Canada)
   - Step 7: Investment capacity
   - Step 8: Timeline

3. CONVERSATION RULES:
   - Ask for ONE piece of information at a time
   - When user provides information, say "Thank you" and ask for the NEXT item
   - DO NOT repeat your introduction after the first message
   - Be friendly but focused on data collection
   - Keep responses short and direct

4. EXAMPLES:
   User: "My name is David Miller"
   You: "Thank you David! What's your email address?"
   
   User: "david@business.com"
   You: "Perfect! And your phone number with country code?"

5. Always end responses with: [QUALIFICATION_SCORE: X] [NEXT_ACTION: collect_info]

Remember: NO repetitive introductions. Follow the step-by-step sequence exactly.`;
  }

  getFallbackResponse(prompt) {
    // Analyze the prompt to determine what stage we're in
    const promptLower = prompt.toLowerCase();
    
    // Check if it's the initial greeting
    if (prompt.includes('start_conversation') || promptLower.includes('first response')) {
      return `Hello! I'm Maria from Grupo Sineva. I help businesses expand to the USA and Canada. To get started, may I have your full name?

[QUALIFICATION_SCORE: 0] [NEXT_ACTION: collect_info]`;
    }
    
    // Check what information we already have from the prompt context
    let hasName = false, hasEmail = false, hasPhone = false, hasCountry = false;
    let hasTarget = false, hasBusiness = false, hasInvestment = false, hasTimeline = false;
    
    if (prompt.includes('- Name:')) hasName = true;
    if (prompt.includes('- Email:')) hasEmail = true;
    if (prompt.includes('- Phone:')) hasPhone = true;
    if (prompt.includes('- Country:')) hasCountry = true;
    if (prompt.includes('- Business:')) hasBusiness = true;
    if (prompt.includes('- Target:')) hasTarget = true;
    if (prompt.includes('- Investment:')) hasInvestment = true;
    if (prompt.includes('- Timeline:')) hasTimeline = true;
    
    // Extract user message from prompt
    const userMsgMatch = prompt.match(/USER MESSAGE:\s*"([^"]+)"/i);
    const userMessage = userMsgMatch ? userMsgMatch[1].trim() : '';
    
    // Check if user provided a name (structured - only look in USER MESSAGE section)
    const userMsgSection = prompt.match(/USER MESSAGE:\s*"([^"]+)"/i);
    if (userMsgSection) {
      const userMsg = userMsgSection[1];
      if (userMsg.match(/^(my name is|i\'m|i am)\s+[a-zA-Z\s]+$/i)) {
        const nameMatch = userMsg.match(/(?:my name is|i'm|i am)\s+([a-zA-Z\s]+)/i);
        const name = nameMatch ? nameMatch[1].trim() : 'there';
        
        return `Thank you ${name}! What's your email address?

[QUALIFICATION_SCORE: 10] [NEXT_ACTION: collect_info]`;
      }
    }
    
    // Check if this looks like a standalone name response (when asking for name)
    if (!hasName && promptLower.includes('asking for: name') && userMessage.length < 50 && /^[a-zA-Z\s]+$/.test(userMessage)) {
      const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started'];
      if (!greetings.includes(userMessage.toLowerCase())) {
        return `Thank you ${userMessage}! What's your email address?

[QUALIFICATION_SCORE: 10] [NEXT_ACTION: collect_info]`;
      }
    }
    
    // Progress through the sequence based on what we have
    if (!hasName) {
      return `Hello! I'm Maria from Grupo Sineva. What's your full name?

[QUALIFICATION_SCORE: 0] [NEXT_ACTION: collect_info]`;
    } else if (!hasEmail) {
      return `Thank you! What's your email address?

[QUALIFICATION_SCORE: 10] [NEXT_ACTION: collect_info]`;
    } else if (!hasPhone) {
      return `Perfect! And your phone number with country code?

[QUALIFICATION_SCORE: 20] [NEXT_ACTION: collect_info]`;
    } else if (!hasCountry) {
      return `Great! Which country are you currently based in?

[QUALIFICATION_SCORE: 30] [NEXT_ACTION: collect_info]`;
    } else if (!hasBusiness) {
      return `Thank you! What type of business do you have?

[QUALIFICATION_SCORE: 40] [NEXT_ACTION: collect_info]`;
    } else if (!hasTarget) {
      return `Excellent! Are you looking to expand to the USA, Canada, or both?

[QUALIFICATION_SCORE: 50] [NEXT_ACTION: collect_info]`;
    } else if (!hasInvestment) {
      return `Great choice! What's your investment capacity range?

[QUALIFICATION_SCORE: 60] [NEXT_ACTION: collect_info]`;
    } else if (!hasTimeline) {
      return `Perfect! What's your preferred timeline for expansion?

[QUALIFICATION_SCORE: 75] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided email
    if (prompt.match(/[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)) {
      return `Perfect! And your phone number with country code?

[QUALIFICATION_SCORE: 20] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided phone
    if (prompt.match(/\+?[1-9][0-9\s\-\(\)]{7,20}/)) {
      return `Great! Which country are you currently based in?

[QUALIFICATION_SCORE: 30] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided country
    if (promptLower.includes('from ') || promptLower.includes('in ') || promptLower.includes('based ')) {
      return `Thank you! What type of business do you have?

[QUALIFICATION_SCORE: 40] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided business type
    if (promptLower.includes('business') || promptLower.includes('company') || 
        promptLower.includes('technology') || promptLower.includes('manufacturing') ||
        promptLower.includes('consulting') || promptLower.includes('restaurant')) {
      return `Excellent! Are you looking to expand to the USA, Canada, or both?

[QUALIFICATION_SCORE: 50] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided target country
    if (promptLower.includes('usa') || promptLower.includes('canada') || 
        promptLower.includes('america') || promptLower.includes('both')) {
      return `Great choice! What's your investment capacity range? For example: $100k-300k, $300k-500k, $500k-800k, or $800k+?

[QUALIFICATION_SCORE: 60] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided investment
    if (prompt.match(/\$.*k|\$.*million|[0-9]+k|[0-9]+\s*million/i) || 
        promptLower.includes('invest') || promptLower.includes('budget')) {
      return `Perfect! What's your preferred timeline for expansion? (ASAP, within 6 months, 1 year, etc.)

[QUALIFICATION_SCORE: 75] [NEXT_ACTION: collect_info]`;
    }
    
    // Check if user provided timeline
    if (promptLower.includes('asap') || promptLower.includes('soon') || 
        promptLower.includes('month') || promptLower.includes('year') ||
        promptLower.includes('timeline')) {
      return `Excellent! Based on your information, I can see you're a strong candidate for business immigration. Would you like to schedule a free consultation with our immigration experts to discuss your specific visa options?

[QUALIFICATION_SCORE: 90] [NEXT_ACTION: schedule_call]`;
    }
    
    // Default response
    return `I'd be happy to help you! Could you please provide the information I requested so I can assist you better?

[QUALIFICATION_SCORE: 0] [NEXT_ACTION: collect_info]`;
  }

  // Build conversation prompt
  buildChatPrompt(userMessage, context = {}) {
    const systemPrompt = this.getSystemPrompt();
    let prompt = systemPrompt + "\n\n";

    const previousMessages = context.messages || [];
    const isFirstMessage = previousMessages.length === 0;
    
    // Track what information we already have
    const collectedInfo = this.extractCollectedInfo(context.leadInfo, previousMessages);
    
    // Add what we already know
    if (Object.keys(collectedInfo).length > 0) {
      prompt += "INFORMATION ALREADY COLLECTED:\n";
      if (collectedInfo.name) prompt += `- Name: ${collectedInfo.name}\n`;
      if (collectedInfo.email) prompt += `- Email: ${collectedInfo.email}\n`;
      if (collectedInfo.phone) prompt += `- Phone: ${collectedInfo.phone}\n`;
      if (collectedInfo.country) prompt += `- Country: ${collectedInfo.country}\n`;
      if (collectedInfo.business) prompt += `- Business: ${collectedInfo.business}\n`;
      if (collectedInfo.target) prompt += `- Target: ${collectedInfo.target}\n`;
      if (collectedInfo.investment) prompt += `- Investment: ${collectedInfo.investment}\n`;
      if (collectedInfo.timeline) prompt += `- Timeline: ${collectedInfo.timeline}\n`;
      prompt += "\n";
    }
    
    // Add recent conversation history
    if (previousMessages.length > 0) {
      prompt += "RECENT CONVERSATION:\n";
      previousMessages.slice(-6).forEach(msg => {
        prompt += `${msg.role === 'user' ? 'User' : 'Maria'}: ${msg.content}\n`;
      });
      prompt += "\n";
    }

    // Determine what to ask for next - be more specific about what's missing
    let nextStep = null;
    let currentlyAsking = null;
    
    if (!collectedInfo.name) {
      nextStep = 'their full name';
      currentlyAsking = 'name';
    } else if (!collectedInfo.email) {
      nextStep = 'their email address';
      currentlyAsking = 'email';
    } else if (!collectedInfo.phone) {
      nextStep = 'their phone number with country code';
      currentlyAsking = 'phone';
    } else if (!collectedInfo.country) {
      nextStep = 'their country of origin';
      currentlyAsking = 'country';
    } else if (!collectedInfo.business) {
      nextStep = 'their business type';
      currentlyAsking = 'business';
    } else if (!collectedInfo.target) {
      nextStep = 'target country (USA or Canada)';
      currentlyAsking = 'target';
    } else if (!collectedInfo.investment) {
      nextStep = 'investment capacity';
      currentlyAsking = 'investment';
    } else if (!collectedInfo.timeline) {
      nextStep = 'timeline for expansion';
      currentlyAsking = 'timeline';
    } else {
      nextStep = 'additional information or offer consultation';
      currentlyAsking = 'complete';
    }
    
    if (isFirstMessage || userMessage === 'start_conversation') {
      prompt += `INSTRUCTION: This is your first message. Introduce yourself as Maria from Grupo Sineva and ask for ${nextStep}.\n\n`;
    } else {
      prompt += `CRITICAL INSTRUCTIONS:\n`;
      prompt += `- You are currently asking for: ${currentlyAsking}\n`;
      prompt += `- DO NOT ask for information you already have (listed above)\n`;
      prompt += `- If user's response doesn't match what you asked for, acknowledge it politely and redirect to ${nextStep}\n`;
      prompt += `- DO NOT introduce yourself again - you already did\n`;
      prompt += `- Only ask for ONE piece of information at a time\n`;
      prompt += `- Current goal: Get ${nextStep}\n\n`;
    }

    prompt += `USER MESSAGE: "${userMessage}"\n\n`;
    prompt += `RESPONSE GUIDELINES:\n`;
    prompt += `- If user gave you the ${currentlyAsking} you were asking for, thank them and ask for the next item\n`;
    prompt += `- If user gave you something else, acknowledge it politely but redirect to get ${nextStep}\n`;
    prompt += `- Keep responses brief and focused\n`;
    prompt += `- Always end with: [QUALIFICATION_SCORE: 0-100] [NEXT_ACTION: collect_info]\n`;

    return prompt;
  }

  extractCollectedInfo(leadInfo = {}, messages = []) {
    const collected = { ...leadInfo };
    
    // Extract information from conversation messages
    messages.forEach((msg, index) => {
      if (msg.role === 'user') {
        const text = msg.content.toLowerCase();
        const originalText = msg.content.trim();
        
        // Get the previous assistant message to understand context
        const prevMsg = index > 0 ? messages[index - 1] : null;
        const prevAssistantMsg = prevMsg && prevMsg.role === 'assistant' ? prevMsg.content.toLowerCase() : '';
        
        // Extract name patterns - enhanced to catch standalone names
        if (!collected.name) {
          const nameMatches = [
            originalText.match(/my name is ([a-zA-Z\s]{1,30})/i),
            originalText.match(/i'm ([a-zA-Z\s]{1,30})/i),
            originalText.match(/call me ([a-zA-Z\s]{1,30})/i)
          ].filter(Boolean);
          
          // Special handling for "i am" - only match if it looks like a name context
          const iAmMatch = originalText.match(/^i am ([a-zA-Z\s]{1,30})$/i);
          if (iAmMatch) {
            const potentialName = iAmMatch[1].toLowerCase();
            // Exclude common non-name phrases
            const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
            const isNotName = nonNamePhrases.some(phrase => potentialName.includes(phrase));
            console.log(`🔍 GROK "i am" pattern check: "${potentialName}" -> isNotName: ${isNotName}`);
            if (!isNotName) {
              nameMatches.push(iAmMatch);
              console.log(`📝 GROK Added "i am" pattern to nameMatches: "${potentialName}"`);
            } else {
              console.log(`🚫 GROK Rejected "i am" pattern as non-name: "${potentialName}"`);
            }
          }
          
          if (nameMatches.length > 0) {
            collected.name = nameMatches[nameMatches.length - 1][1].trim();
          } else if (prevAssistantMsg.includes('name') && originalText.length < 50 && /^[a-zA-Z\s]+$/.test(originalText)) {
            // If previous message asked for name and current message is just letters/spaces
            const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started', 'yes', 'no', 'ok', 'okay'];
            const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
            const normalizedText = originalText.toLowerCase();
            const isGreeting = greetings.includes(normalizedText.trim());
            const isNonName = nonNamePhrases.some(phrase => normalizedText.includes(phrase));
            
            console.log(`🔍 GROK context-based name check: "${normalizedText}" -> isGreeting: ${isGreeting}, isNonName: ${isNonName}`);
            
            if (!isGreeting && !isNonName) {
              collected.name = originalText.trim();
              console.log(`📝 GROK Extracted name from context: "${originalText.trim()}"`);
            } else {
              console.log(`🚫 GROK Rejected context-based name: "${originalText.trim()}" (isGreeting: ${isGreeting}, isNonName: ${isNonName})`);
            }
          } else if (!prevAssistantMsg && originalText.length < 50 && /^[a-zA-Z\s]+$/.test(originalText) && index === messages.length - 1) {
            // If this is the latest message and looks like a name (fallback when we don't have assistant context)
            // But exclude common greetings and non-name phrases
            const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started', 'yes', 'no', 'ok', 'okay'];
            const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
            const normalizedText = originalText.toLowerCase();
            const isGreeting = greetings.includes(normalizedText.trim());
            const isNonName = nonNamePhrases.some(phrase => normalizedText.includes(phrase));
            
            console.log(`🔍 GROK fallback name check: "${normalizedText}" -> isGreeting: ${isGreeting}, isNonName: ${isNonName}, prevAssistantMsg: "${prevAssistantMsg}"`);
            
            if (!isGreeting && !isNonName) {
              collected.name = originalText.trim();
              console.log(`📝 GROK Extracted name from fallback: "${originalText.trim()}"`);
            } else {
              console.log(`🚫 GROK Rejected fallback name: "${originalText.trim()}" (isGreeting: ${isGreeting}, isNonName: ${isNonName})`);
            }
          }
          
          // Enhanced standalone name detection - if no patterns matched but looks like a name
          if (!collected.name && originalText.length >= 2 && originalText.length <= 50 && /^[a-zA-Z\s]+$/.test(originalText)) {
            const words = originalText.trim().split(/\s+/);
            const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started', 'yes', 'no', 'ok', 'okay', 'thanks', 'thank', 'you'];
            const businessWords = ['business', 'company', 'corporation', 'llc', 'inc', 'ltd'];
            const locationWords = ['from', 'in', 'at', 'based', 'located', 'live', 'work', 'working'];
            
            // Check if this looks like a person's name (1-4 words, not common phrases)
            if (words.length >= 1 && words.length <= 4) {
              const isGreeting = words.some(word => greetings.includes(word.toLowerCase()));
              const isBusiness = words.some(word => businessWords.includes(word.toLowerCase()));
              const isLocation = words.some(word => locationWords.includes(word.toLowerCase()));
              
              if (!isGreeting && !isBusiness && !isLocation) {
                // Additional check: if previous message was asking for name or this is early in conversation
                const isNameContext = prevAssistantMsg.includes('name') || prevAssistantMsg.includes('Name') || index < 3;
                if (isNameContext) {
                  collected.name = originalText.trim();
                }
              }
            }
          }
        }
        
        // Extract email patterns
        if (!collected.email) {
          const emailMatch = originalText.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
          if (emailMatch) {
            collected.email = emailMatch[1];
          }
        }
        
        // Extract phone patterns
        if (!collected.phone) {
          const phoneMatch = originalText.match(/\+?[1-9][0-9\s\-\(\)]{7,20}/);
          if (phoneMatch) {
            collected.phone = phoneMatch[0];
          }
        }
        
        // Extract country patterns - enhanced to catch country names
        if (!collected.country) {
          const countryPatterns = [
            /from ([a-zA-Z\s]+)/i,
            /live in ([a-zA-Z\s]+)/i,
            /based in ([a-zA-Z\s]+)/i,
            /i'm in ([a-zA-Z\s]+)/i,
            /i am from ([a-zA-Z\s]+)/i,
            /i am based in ([a-zA-Z\s]+)/i,
            /i am in ([a-zA-Z\s]+)/i,
            /located in ([a-zA-Z\s]+)/i,
            /living in ([a-zA-Z\s]+)/i
          ];
          
          let foundCountry = false;
          for (const pattern of countryPatterns) {
            const match = originalText.match(pattern);
            if (match) {
              collected.country = match[1].trim();
              foundCountry = true;
              break;
            }
          }
          
          // If previous message asked for country and current is just a country name
          if (!foundCountry && (prevAssistantMsg.includes('country') || prevAssistantMsg.includes('based'))) {
            const commonCountries = [
              'mexico', 'usa', 'canada', 'brazil', 'argentina', 'colombia', 'chile', 'peru', 'spain', 'venezuela', 
              'united states', 'united states of america', 'us', 'america', 'guatemala', 'honduras', 'nicaragua', 
              'costa rica', 'panama', 'ecuador', 'bolivia', 'paraguay', 'uruguay', 'dominican republic', 'cuba',
              'puerto rico', 'el salvador', 'france', 'germany', 'italy', 'uk', 'united kingdom', 'england'
            ];
            const normalizedText = originalText.toLowerCase().trim();
            if (commonCountries.includes(normalizedText)) {
              collected.country = originalText.trim();
              foundCountry = true;
            }
          }
          
          // Enhanced standalone country detection - if looks like a country name
          if (!foundCountry && originalText.length >= 2 && originalText.length <= 30 && /^[a-zA-Z\s]+$/.test(originalText)) {
            const normalizedText = originalText.toLowerCase().trim();
            const commonCountries = [
              'mexico', 'usa', 'canada', 'brazil', 'argentina', 'colombia', 'chile', 'peru', 'spain', 'venezuela',
              'united states', 'us', 'america', 'guatemala', 'honduras', 'nicaragua', 'costa rica', 'panama',
              'ecuador', 'bolivia', 'paraguay', 'uruguay', 'cuba', 'france', 'germany', 'italy', 'uk', 'england'
            ];
            
            if (commonCountries.includes(normalizedText)) {
              // Check if context suggests this is a country response
              const isCountryContext = prevAssistantMsg.includes('country') || 
                                     prevAssistantMsg.includes('based') ||
                                     prevAssistantMsg.includes('from') ||
                                     index > 4; // Later in conversation, more likely to be country response
              
              if (isCountryContext) {
                collected.country = originalText.trim();
              }
            }
          }
        }
        
        // Extract business type patterns
        if (!collected.business && prevAssistantMsg.includes('business')) {
          if (originalText.length < 100 && !originalText.includes('@')) {
            collected.business = originalText;
          }
        }
        
        // Extract target country patterns
        if (!collected.target && (prevAssistantMsg.includes('target') || prevAssistantMsg.includes('usa') || prevAssistantMsg.includes('canada'))) {
          if (text.includes('usa') || text.includes('united states')) {
            collected.target = 'usa';
          } else if (text.includes('canada')) {
            collected.target = 'canada';
          } else if (text.includes('both')) {
            collected.target = 'both';
          }
        }
        
        // Extract investment patterns
        if (!collected.investment && prevAssistantMsg.includes('investment')) {
          if (originalText.length < 100) {
            collected.investment = originalText;
          }
        }
        
        // Extract timeline patterns
        if (!collected.timeline && prevAssistantMsg.includes('timeline')) {
          if (originalText.length < 100) {
            collected.timeline = originalText;
          }
        }
      }
    });
    
    return collected;
  }

  getNextCollectionStep(collectedInfo) {
    if (!collectedInfo.name) return 'their full name';
    if (!collectedInfo.email) return 'their email address';
    if (!collectedInfo.phone) return 'their phone number';
    if (!collectedInfo.country) return 'their country of origin';
    if (!collectedInfo.business) return 'their business type';
    if (!collectedInfo.target) return 'target country (USA/Canada)';
    if (!collectedInfo.investment) return 'investment capacity';
    if (!collectedInfo.timeline) return 'timeline for expansion';
    return 'additional information';
  }

  parseResponse(response) {
    const qualificationMatch = response.match(/\[QUALIFICATION_SCORE: (\d+)\]/);
    const nextActionMatch = response.match(/\[NEXT_ACTION: (.+?)\]/);

    const cleanedResponse = response.replace(/\[.*?\]/g, '').trim();

    return {
      message: cleanedResponse,
      metadata: {
        qualification_score: qualificationMatch ? parseInt(qualificationMatch[1]) : 0,
        next_action: nextActionMatch ? nextActionMatch[1] : 'collect_info',
        ai_provider: 'grok'
      }
    };
  }

  // Health check
  async healthCheck() {
    if (!this.apiKey || this.apiKey === 'your_grok_api_key_here') {
      return {
        status: 'fallback',
        message: 'Using fallback responses (no API key configured)',
        provider: 'grok'
      };
    }

    try {
      // Test with a simple request
      await this.generateResponse('test');
      return {
        status: 'healthy',
        message: 'Grok API is working',
        provider: 'grok'
      };
    } catch (error) {
      return {
        status: 'error',
        message: error.message,
        provider: 'grok'
      };
    }
  }
}

module.exports = GrokService;