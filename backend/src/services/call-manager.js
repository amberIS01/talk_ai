// src/services/call-manager.js - INTELLIGENT CALL ROUTING
const ZadarmaService = require('./zadarma');
const CallSimulator = require('./call-simulator');
const { supabase } = require('./supabase');

class CallManager {
  constructor() {
    this.zadarma = new ZadarmaService();
    this.simulator = new CallSimulator();
  }

  async initiateCall(lead) {
    console.log(`🎯 Call Manager: Processing call for ${lead.name} (${lead.phone})`);
  
    const callResult = {
      leadId: lead.id,
      leadName: lead.name,
      phone: lead.phone,
      attempts: [],
      finalResult: null,
      success: false
    };

    // Update lead status to "calling"
    await this.updateLeadCallStatus(lead.id, 'calling', 'Call initiation started');

    try {
      // Strategy 1: Try Zadarma if configured and authorized
      if (this.shouldUseRealCalling(lead.phone)) {
        console.log('🔥 Using REAL Zadarma calling...');
      
        const zadarmaResult = await this.zadarma.initiateCallback(lead.phone);
      
        callResult.attempts.push({
          provider: 'zadarma',
          success: zadarmaResult.status === 'success',
          callId: zadarmaResult.call_id,
          isReal: !zadarmaResult.is_mock,
          timestamp: new Date()
        });

        if (zadarmaResult.status === 'success') {
          callResult.finalResult = {
            provider: 'zadarma',
            callId: zadarmaResult.call_id,
            isReal: !zadarmaResult.is_mock
          };
          callResult.success = true;
        
          await this.updateLeadCallStatus(lead.id, 'in_progress', 
            `Call initiated via Zadarma (${zadarmaResult.is_mock ? 'MOCK' : 'LIVE'})`);
        
          return callResult;
        }
      }

      // Strategy 2: Use intelligent simulation
      console.log('🤖 Using intelligent simulation...');
    
      const simulationResult = await this.simulator.initiateCall(lead.id);
    
      callResult.attempts.push({
        provider: 'simulator',
        success: true,
        timestamp: new Date()
      });

      callResult.finalResult = {
        provider: 'simulator',
        isReal: false,
        result: simulationResult
      };
      callResult.success = true;

      await this.updateLeadCallStatus(lead.id, 'completed', 'Call completed via simulation');
    
      return callResult;

    } catch (error) {
      console.error('❌ All calling strategies failed:', error);
    
      await this.updateLeadCallStatus(lead.id, 'failed', `All calling strategies failed: ${error.message}`);
    
      callResult.finalResult = {
        provider: 'none',
        success: false,
        error: error.message
      };
    
      throw error;
    }
  }

  async initiateCallByPhone(phoneNumber, priority = 'normal') {
    console.log(`📞 Call Manager: Direct call to ${phoneNumber} (${priority} priority)`);

    try {
      // Try to find existing lead
      let { data: lead } = await supabase
        .from('leads')
        .select('*')
        .eq('phone', phoneNumber)
        .single();

      // If no lead exists, create a basic one
      if (!lead) {
        const { data: newLead, error } = await supabase
          .from('leads')
          .insert({
            name: 'Direct Call Lead',
            phone: phoneNumber,
            source: 'direct_call',
            status: 'new',
            qualification_score: 0
          })
          .select()
          .single();

        if (error) throw error;
        lead = newLead;
      }

      return await this.initiateCall(lead);

    } catch (error) {
      console.error('❌ Direct call failed:', error);
      throw error;
    }
  }

  shouldUseRealCalling(phoneNumber) {
    const useRealCalling = process.env.USE_REAL_CALLING === 'true';
    const authorizedNumbers = (process.env.AUTHORIZED_PHONE_NUMBERS || '').split(',');
    const isAuthorized = authorizedNumbers.includes(phoneNumber);
  
    const shouldUse = useRealCalling && isAuthorized && this.zadarma.isConfigured;
  
    console.log(`🤔 Should use real calling? ${shouldUse}`, {
      useRealCalling,
      isAuthorized,
      configured: this.zadarma.isConfigured,
      phone: phoneNumber
    });
  
    return shouldUse;
  }

  async updateLeadCallStatus(leadId, status, notes) {
    try {
      await supabase
        .from('leads')
        .update({
          call_status: status,
          last_call_at: new Date().toISOString(),
          notes: notes
        })
        .eq('id', leadId);

      // Also increment call attempts if initiating
      if (status === 'calling') {
        await supabase.rpc('increment_call_attempts', { lead_id: leadId });
      }
    } catch (error) {
      console.error('❌ Error updating lead call status:', error);
    }
  }

  async processFormSubmissionCall(leadId, priority = 'high') {
    console.log(`📋 Processing form submission call for lead: ${leadId}`);

    try {
      // Get lead details
      const { data: lead } = await supabase
        .from('leads')
        .select('*')
        .eq('id', leadId)
        .single();

      if (!lead) {
        throw new Error(`Lead ${leadId} not found`);
      }

      // Wait a moment to simulate processing time
      await new Promise(resolve => setTimeout(resolve, 2000));

      const result = await this.initiateCall(lead);
      
      console.log(`✅ Form submission call processed for ${lead.name}`);
      return result;

    } catch (error) {
      console.error('❌ Form submission call failed:', error);
      throw error;
    }
  }

  async getSystemStatus() {
    try {
      const zadarmaStatus = await this.zadarma.testConnection();
    
      // Get recent call statistics
      const { data: recentCalls } = await supabase
        .from('call_logs')
        .select('provider, status, is_mock, estimated_cost')
        .gte('created_at', new Date(Date.now() - 24*60*60*1000).toISOString());

      const stats = {
        total_calls_24h: recentCalls?.length || 0,
        real_calls_24h: recentCalls?.filter(c => !c.is_mock).length || 0,
        mock_calls_24h: recentCalls?.filter(c => c.is_mock).length || 0,
        total_cost_24h: recentCalls?.reduce((sum, call) => sum + (parseFloat(call.estimated_cost) || 0), 0) || 0
      };

      const simulatorStats = await this.simulator.getSimulationStats();

      return {
        zadarma: zadarmaStatus,
        simulator: { 
          available: true, 
          message: 'Always ready',
          stats: simulatorStats
        },
        statistics: stats,
        system_health: 'operational'
      };
    } catch (error) {
      return {
        system_health: 'error',
        error: error.message
      };
    }
  }

  async getCallLogs(limit = 50, offset = 0) {
    try {
      const { data: logs } = await supabase
        .from('call_logs')
        .select(`
          *,
          leads(name, phone, business_type)
        `)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      return {
        success: true,
        logs: logs || [],
        total: logs?.length || 0
      };
    } catch (error) {
      console.error('❌ Error fetching call logs:', error);
      return {
        success: false,
        error: error.message,
        logs: []
      };
    }
  }

  async getCallStatistics(days = 7) {
    try {
      const { data: logs } = await supabase
        .from('call_logs')
        .select('*')
        .gte('created_at', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString());

      const stats = {
        total_calls: logs?.length || 0,
        successful_calls: logs?.filter(l => l.status === 'completed').length || 0,
        failed_calls: logs?.filter(l => l.status === 'failed').length || 0,
        real_calls: logs?.filter(l => !l.is_mock).length || 0,
        simulated_calls: logs?.filter(l => l.is_mock).length || 0,
        total_cost: logs?.reduce((sum, l) => sum + (parseFloat(l.estimated_cost) || 0), 0) || 0,
        average_duration: logs?.reduce((sum, l) => sum + (l.call_duration || 0), 0) / (logs?.length || 1) || 0,
        providers: {
          zadarma: logs?.filter(l => l.provider === 'zadarma').length || 0,
          simulator: logs?.filter(l => l.provider === 'simulator').length || 0
        }
      };

      return {
        success: true,
        period_days: days,
        statistics: stats
      };
    } catch (error) {
      console.error('❌ Error generating call statistics:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async retryFailedCall(callLogId) {
    try {
      const { data: callLog } = await supabase
        .from('call_logs')
        .select('*, leads(*)')
        .eq('id', callLogId)
        .single();

      if (!callLog || !callLog.leads) {
        throw new Error('Call log or lead not found');
      }

      console.log(`🔄 Retrying failed call for ${callLog.leads.name}`);
      
      return await this.initiateCall(callLog.leads);
    } catch (error) {
      console.error('❌ Call retry failed:', error);
      throw error;
    }
  }
}

module.exports = CallManager;