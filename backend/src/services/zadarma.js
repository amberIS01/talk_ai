const crypto = require('crypto');
const axios = require('axios');
const { supabase } = require('./supabase');

class ZadarmaService {
  constructor() {
    this.apiKey = process.env.ZADARMA_API_KEY;
    this.apiSecret = process.env.ZADARMA_SECRET;
    this.baseURL = 'https://api.zadarma.com/v1';
    this.creditLimit = parseFloat(process.env.ZADARMA_CREDIT_LIMIT || '0.50');
    this.creditReserve = parseFloat(process.env.ZADARMA_CREDIT_RESERVE || '0.10');
    this.isConfigured = !!(this.apiKey && this.apiSecret);
  
    console.log('🔧 Zadarma Service initialized:', {
      configured: this.isConfigured,
      creditLimit: this.creditLimit,
      creditReserve: this.creditReserve
    });
  }

  generateSignature(method, path, params = '') {
    const data = method + path + params + this.apiKey;
    return crypto.createHmac('md5', this.apiSecret).update(data).digest('hex');
  }

  async makeRequest(method, endpoint, params = {}) {
    if (!this.isConfigured) {
      console.log('⚠️ Zadarma not configured - using mock response');
      return this.getMockResponse(endpoint, params);
    }

    // Check credits before making expensive calls
    if (endpoint.includes('/request/callback')) {
      const hasCredits = await this.checkCreditsAvailable();
      if (!hasCredits) {
        console.log('💰 Insufficient credits - using mock response');
        return this.getMockResponse(endpoint, params);
      }
    }

    try {
      const path = '/v1' + endpoint;
      const queryString = method === 'GET' ? new URLSearchParams(params).toString() : '';
      const signature = this.generateSignature(method, path, queryString);
    
      const config = {
        method,
        url: this.baseURL + endpoint,
        headers: {
          'Authorization': this.apiKey + ':' + signature,
          'Content-Type': method === 'POST' ? 'application/x-www-form-urlencoded' : 'application/json'
        },
        timeout: 10000
      };

      if (method === 'GET') {
        config.params = params;
      } else {
        config.data = new URLSearchParams(params);
      }

      console.log('📡 Zadarma API request: ' + method + ' ' + endpoint);
      const response = await axios(config);
    
      // Log successful API usage
      await this.logCreditUsage('api_call', 0.001, method + ' ' + endpoint);
    
      return response.data;
    
    } catch (error) {
      console.error('❌ Zadarma API Error:', error.response?.data || error.message);
    
      // Fallback to mock for reliability
      console.log('🔄 Falling back to mock response...');
      return this.getMockResponse(endpoint, params);
    }
  }

  getMockResponse(endpoint, params) {
    const responses = {
      '/request/callback': {
        status: 'success',
        call_id: `mock_${Date.now()}`,
        message: 'Callback initiated (MOCK MODE)',
        is_mock: true
      },
      '/info/balance': {
        status: 'success', 
        balance: (Math.random() * 0.45 + 0.05).toFixed(4),
        currency: 'USD',
        is_mock: true
      },
      '/statistics/pbx': {
        status: 'success',
        call_id: params.call_id || 'mock_123',
        duration: Math.floor(Math.random() * 300) + 30,
        disposition: 'ANSWERED',
        cost: (Math.random() * 0.10).toFixed(4),
        is_mock: true
      }
    };
  
    return responses[endpoint] || { 
      status: 'success', 
      message: 'Mock response', 
      is_mock: true 
    };
  }

  async checkCreditsAvailable() {
    try {
      const balance = await this.getBalance();
      const currentBalance = parseFloat(balance.balance || '0');
      const available = currentBalance > this.creditReserve;
    
      console.log(`💰 Credit check: ${currentBalance} available, reserve: ${this.creditReserve}, can_call: ${available}`);
    
      return available;
    } catch (error) {
      console.error('❌ Credit check failed:', error.message);
      return false;
    }
  }

  async initiateCallback(leadPhone, businessPhone = null) {
    console.log(`📞 Initiating callback to ${leadPhone}...`);
  
    // Security: Only call authorized numbers with real credits
    const authorizedNumbers = (process.env.AUTHORIZED_PHONE_NUMBERS || '').split(',');
    const useRealCalling = process.env.USE_REAL_CALLING === 'true' && 
                          authorizedNumbers.includes(leadPhone);
  
    if (!useRealCalling) {
      console.log(`🛡️ Phone ${leadPhone} not authorized for real calling - using simulation`);
      return this.getMockResponse('/request/callback', { to: leadPhone });
    }

    const params = {
      from: businessPhone || process.env.ZADARMA_FROM_NUMBER,
      to: leadPhone,
      predicted: 1
    };

    const result = await this.makeRequest('POST', '/request/callback', params);
  
    // Log the call attempt with cost estimation
    await this.logCallAttempt(leadPhone, result, !result.is_mock);
  
    return result;
  }

  async getBalance() {
    return await this.makeRequest('GET', '/info/balance');
  }

  async getCallInfo(callId) {
    return await this.makeRequest('GET', `/statistics/pbx/${callId}`);
  }

  async logCallAttempt(phoneNumber, result, isReal = false) {
    try {
      const estimatedCost = isReal ? 0.02 : 0; // Estimate $0.02 per call
    
      await supabase.from('call_logs').insert({
        call_id: result.call_id,
        phone_number: phoneNumber,
        provider: 'zadarma',
        status: result.status,
        estimated_cost: estimatedCost,
        is_mock: !!result.is_mock,
        request_payload: { phone: phoneNumber, real_call: isReal },
        response_data: result
      });

      if (isReal && estimatedCost > 0) {
        await this.logCreditUsage('call_attempt', estimatedCost, `Call to ${phoneNumber}`);
      }
    } catch (error) {
      console.error('❌ Error logging call attempt:', error);
    }
  }

  async logCreditUsage(actionType, cost, notes) {
    try {
      const balance = await this.getBalance();
      const currentBalance = parseFloat(balance.balance || '0');
    
      await supabase.from('credit_usage').insert({
        action_type: actionType,
        cost: cost,
        balance_after: currentBalance,
        notes: notes
      });
    } catch (error) {
      console.error('❌ Error logging credit usage:', error);
    }
  }

  async testConnection() {
    try {
      const balance = await this.getBalance();
      const isConfigured = this.isConfigured && !balance.is_mock;
    
      return {
        success: true,
        configured: isConfigured,
        balance: balance.balance,
        currency: balance.currency,
        credits_available: await this.checkCreditsAvailable(),
        mode: isConfigured ? 'LIVE' : 'MOCK',
        message: isConfigured ? 'Zadarma connection successful' : 'Running in mock mode'
      };
    } catch (error) {
      return {
        success: false,
        configured: false,
        error: error.message,
        mode: 'ERROR'
      };
    }
  }
}

module.exports = ZadarmaService;