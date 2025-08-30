// src/routes/calls.js - Call Management API Routes
const express = require('express');
const CallManager = require('../services/call-manager');
const ZadarmaService = require('../services/zadarma');
const { supabase } = require('../services/supabase');

const router = express.Router();
const callManager = new CallManager();
const zadarmaService = new ZadarmaService();

// Test calling system status
router.get('/test', async (req, res) => {
  try {
    const status = await callManager.getSystemStatus();
    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      ...status
    });
  } catch (error) {
    console.error('L Call test failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Check Zadarma balance
router.get('/balance', async (req, res) => {
  try {
    const balance = await zadarmaService.getBalance();
    const creditsAvailable = await zadarmaService.checkCreditsAvailable();
    
    res.json({
      success: true,
      balance: balance.balance,
      currency: balance.currency,
      credits_available: creditsAvailable,
      is_mock: balance.is_mock,
      credit_limit: process.env.ZADARMA_CREDIT_LIMIT,
      credit_reserve: process.env.ZADARMA_CREDIT_RESERVE
    });
  } catch (error) {
    console.error('L Balance check failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Initiate call to a phone number
router.post('/initiate', async (req, res) => {
  try {
    const { phone_number, lead_id, priority = 'normal' } = req.body;

    if (!phone_number) {
      return res.status(400).json({
        success: false,
        error: 'Phone number is required'
      });
    }

    console.log(`=� API Call request: ${phone_number} (priority: ${priority})`);

    let result;
    
    if (lead_id) {
      // Call existing lead
      const { data: lead } = await supabase
        .from('leads')
        .select('*')
        .eq('id', lead_id)
        .single();
        
      if (!lead) {
        return res.status(404).json({
          success: false,
          error: 'Lead not found'
        });
      }
      
      result = await callManager.initiateCall(lead);
    } else {
      // Direct call to phone number
      result = await callManager.initiateCallByPhone(phone_number, priority);
    }

    res.json({
      success: true,
      message: 'Call initiated successfully',
      call_id: result.finalResult?.callId,
      provider: result.finalResult?.provider,
      is_real_call: result.finalResult?.isReal || false,
      zadarma_configured: zadarmaService.isConfigured,
      result: result
    });

  } catch (error) {
    console.error('L Call initiation failed:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      call_id: null
    });
  }
});

// Get call logs with pagination
router.get('/logs', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    
    const result = await callManager.getCallLogs(limit, offset);
    
    res.json({
      success: true,
      ...result,
      pagination: {
        limit,
        offset,
        has_more: result.logs.length === limit
      }
    });
  } catch (error) {
    console.error('L Error fetching call logs:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get call statistics
router.get('/statistics', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const stats = await callManager.getCallStatistics(days);
    
    res.json(stats);
  } catch (error) {
    console.error('L Error generating statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;