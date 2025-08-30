const { GoogleGenerativeAI } = require('@google/generative-ai');

class GeminiService {
  constructor() {
    this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
  }

  async generateResponse(prompt) {
    try {
      const result = await this.model.generateContent(prompt);
      return result.response.text();
    } catch (error) {
      console.error('Gemini API Error:', error);
      throw error;
    }
  }

  getChatSystemPrompt() {
    return `You are Maria from Grupo Sineva. You help businesses expand to USA and Canada.

YOUR JOB: Ask for information in this EXACT order. Do NOT skip steps:

STEP 1: Get their name
STEP 2: Get their email  
STEP 3: Get their phone number
STEP 4: Get their country
STEP 5: Get their business type
STEP 6: Get target country (USA/Canada)
STEP 7: Get investment amount
STEP 8: Get timeline

RULES:
- Only introduce yourself ONCE at the very beginning
- Ask for ONE thing at a time
- Don't repeat your introduction EVER
- When they give you information, say "Thank you" and ask for the NEXT thing on the list
- Be friendly but focus on getting the information

EXAMPLES:
User: "My name is David"
You: "Thank you David! What's your email address?"

User: "david@business.com" 
You: "Perfect! And your phone number with country code?"

Always end with: [QUALIFICATION_SCORE: 0-100] [NEXT_ACTION: collect_info]`;
  }

  buildChatPrompt(userMessage, context = {}) {
    const systemPrompt = this.getChatSystemPrompt();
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

  parseResponse(response) {
    const qualificationMatch = response.match(/\[QUALIFICATION_SCORE: (\d+)\]/);
    const nextActionMatch = response.match(/\[NEXT_ACTION: (.+?)\]/);
    const transferMatch = response.match(/\[TRANSFER_TO_CALL: (true|false)\]/);

    const cleanedResponse = response.replace(/\[.*?\]/g, '').trim();

    return {
      message: cleanedResponse,
      metadata: {
        qualification_score: qualificationMatch ? parseInt(qualificationMatch[1]) : 0,
        next_action: nextActionMatch ? nextActionMatch[1] : 'continue_chat',
        transfer_to_call: transferMatch ? transferMatch[1] === 'true' : false
      }
    };
  }

  extractCollectedInfo(leadInfo = {}, messages = []) {
    const collected = { ...leadInfo };
    
    // Debug logging (commented out for production)
    // console.log('🔍 Extracting info from messages:', messages.length);
    // messages.forEach((msg, i) => {
    //   console.log(`  ${i}: ${msg.role}: "${msg.content}"`);
    // });
    // console.log('🔍 Current leadInfo:', leadInfo);
    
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
            console.log(`🔍 "i am" pattern check: "${potentialName}" -> isNotName: ${isNotName}`);
            if (!isNotName) {
              nameMatches.push(iAmMatch);
              console.log(`📝 Added "i am" pattern to nameMatches: "${potentialName}"`);
            } else {
              console.log(`🚫 Rejected "i am" pattern as non-name: "${potentialName}"`);
            }
          }
          
          if (nameMatches.length > 0) {
            collected.name = nameMatches[nameMatches.length - 1][1].trim();
            // console.log(`📝 Extracted name from pattern: "${collected.name}"`);
          } else if (prevAssistantMsg.includes('name') && originalText.length < 50 && /^[a-zA-Z\s]+$/.test(originalText)) {
            // If previous message asked for name and current message is just letters/spaces
            const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started', 'yes', 'no', 'ok', 'okay'];
            const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
            const normalizedText = originalText.toLowerCase();
            const isGreeting = greetings.includes(normalizedText.trim());
            const isNonName = nonNamePhrases.some(phrase => normalizedText.includes(phrase));
            
            console.log(`🔍 GEMINI context-based name check: "${normalizedText}" -> isGreeting: ${isGreeting}, isNonName: ${isNonName}`);
            
            if (!isGreeting && !isNonName) {
              collected.name = originalText.trim();
              console.log(`📝 GEMINI Extracted name from context: "${originalText.trim()}"`);
            } else {
              console.log(`🚫 GEMINI Rejected context-based name: "${originalText.trim()}" (isGreeting: ${isGreeting}, isNonName: ${isNonName})`);
            }
          } else if (!prevAssistantMsg && originalText.length < 50 && /^[a-zA-Z\s]+$/.test(originalText) && index === messages.length - 1) {
            // If this is the latest message and looks like a name (fallback when we don't have assistant context)
            // But exclude common greetings and non-name phrases
            const greetings = ['hi', 'hello', 'hey', 'hola', 'start', 'begin', 'started', 'yes', 'no', 'ok', 'okay'];
            const nonNamePhrases = ['based in', 'from', 'in', 'located', 'living', 'working', 'interested', 'here', 'looking', 'trying'];
            const normalizedText = originalText.toLowerCase();
            const isGreeting = greetings.includes(normalizedText.trim());
            const isNonName = nonNamePhrases.some(phrase => normalizedText.includes(phrase));
            
            console.log(`🔍 GEMINI fallback name check: "${normalizedText}" -> isGreeting: ${isGreeting}, isNonName: ${isNonName}, prevAssistantMsg: "${prevAssistantMsg}"`);
            
            if (!isGreeting && !isNonName) {
              collected.name = originalText.trim();
              console.log(`📝 GEMINI Extracted name from fallback: "${originalText.trim()}"`);
            } else {
              console.log(`🚫 GEMINI Rejected fallback name: "${originalText.trim()}" (isGreeting: ${isGreeting}, isNonName: ${isNonName})`);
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
                  // console.log(`📝 Extracted standalone name: "${collected.name}"`);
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
                // console.log(`📝 Extracted standalone country: "${collected.country}"`);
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
    
    // console.log('🔍 Final collected info:', collected);
    return collected;
  }
  
  getNextCollectionStep(collectedInfo) {
    if (!collectedInfo.name) return 'full name';
    if (!collectedInfo.email) return 'email address';
    if (!collectedInfo.phone) return 'phone number';
    if (!collectedInfo.country) return 'country of residence';
    if (!collectedInfo.business) return 'business type';
    if (!collectedInfo.target) return 'target country (USA or Canada)';
    if (!collectedInfo.investment) return 'investment capacity';
    if (!collectedInfo.timeline) return 'timeline for expansion';
    return 'additional information';
  }
}

module.exports = GeminiService;