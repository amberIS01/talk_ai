// src/services/call-simulator.js - INTELLIGENT CALL SIMULATION
const { supabase } = require('./supabase');

class CallSimulator {
  constructor() {
    this.scenarios = [
      {
        type: 'interested',
        probability: 0.4,
        duration: [180, 300],
        disposition: 'ANSWERED',
        outcome: 'Lead showed high interest, appointment scheduled',
        leadUpdates: {
          qualification_score: 75,
          status: 'qualified',
          next_follow_up_at: this.getDateInDays(3)
        }
      },
      {
        type: 'somewhat_interested',
        probability: 0.3,
        duration: [90, 180],
        disposition: 'ANSWERED',
        outcome: 'Lead needs more information, follow-up scheduled',
        leadUpdates: {
          qualification_score: 45,
          status: 'contacted',
          next_follow_up_at: this.getDateInDays(7)
        }
      },
      {
        type: 'not_available',
        probability: 0.2,
        duration: [10, 30],
        disposition: 'NO ANSWER',
        outcome: 'No answer, will retry later',
        leadUpdates: {
          qualification_score: 20,
          status: 'attempted',
          next_follow_up_at: this.getDateInDays(1)
        }
      },
      {
        type: 'not_interested',
        probability: 0.1,
        duration: [30, 60],
        disposition: 'ANSWERED',
        outcome: 'Lead not interested at this time',
        leadUpdates: {
          qualification_score: 10,
          status: 'unqualified',
          next_follow_up_at: this.getDateInDays(30)
        }
      }
    ];
  }

  getDateInDays(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toISOString();
  }

  selectScenario() {
    const random = Math.random();
    let cumulativeProbability = 0;
    
    for (const scenario of this.scenarios) {
      cumulativeProbability += scenario.probability;
      if (random <= cumulativeProbability) {
        return scenario;
      }
    }
    
    return this.scenarios[0]; // Fallback
  }

  generateCallDuration(durationRange) {
    const [min, max] = durationRange;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  async initiateCall(leadId) {
    console.log(`🤖 Initiating simulated call for lead: ${leadId}`);
    
    // Get lead information
    const { data: lead } = await supabase
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .single();

    if (!lead) {
      throw new Error(`Lead ${leadId} not found`);
    }

    // Select scenario based on lead characteristics
    const scenario = this.selectScenario();
    const duration = this.generateCallDuration(scenario.duration);
    const callId = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    console.log(`📱 Simulating ${scenario.type} scenario: ${duration}s duration`);

    // Create call log
    const callLogData = {
      call_id: callId,
      lead_id: leadId,
      phone_number: lead.phone,
      provider: 'simulator',
      status: 'completed',
      call_duration: duration,
      call_disposition: scenario.disposition,
      estimated_cost: 0,
      is_mock: true,
      request_payload: {
        lead_id: leadId,
        scenario: scenario.type,
        simulated: true
      },
      response_data: {
        call_id: callId,
        status: 'success',
        disposition: scenario.disposition,
        duration: duration,
        outcome: scenario.outcome,
        is_simulation: true
      },
      call_started_at: new Date().toISOString(),
      call_ended_at: new Date(Date.now() + duration * 1000).toISOString()
    };

    await supabase.from('call_logs').insert(callLogData);

    // Update lead with scenario outcomes
    const leadUpdates = {
      ...scenario.leadUpdates,
      call_attempts: (lead.call_attempts || 0) + 1,
      last_call_at: new Date().toISOString(),
      call_status: 'completed',
      notes: `Simulated call: ${scenario.outcome}. Previous notes: ${lead.notes || ''}`
    };

    await supabase
      .from('leads')
      .update(leadUpdates)
      .eq('id', leadId);

    // Create conversation record for the simulated call
    const conversationData = {
      lead_id: leadId,
      type: 'call',
      channel: 'phone',
      direction: 'outbound',
      duration_seconds: duration,
      summary: scenario.outcome,
      messages: [
        {
          role: 'system',
          content: `Simulated phone call - ${scenario.type}`,
          timestamp: new Date().toISOString()
        },
        {
          role: 'assistant',
          content: 'Hola, soy María de Grupo Sineva. Te llamo porque llenaste nuestro formulario sobre inmigración empresarial...',
          timestamp: new Date().toISOString()
        },
        {
          role: 'user',
          content: this.generateUserResponse(scenario.type),
          timestamp: new Date(Date.now() + 30000).toISOString()
        },
        {
          role: 'assistant',
          content: this.generateAgentResponse(scenario.type),
          timestamp: new Date(Date.now() + 60000).toISOString()
        }
      ],
      information_collected: {
        interest_level: scenario.type,
        call_quality: scenario.disposition === 'ANSWERED' ? 'good' : 'poor',
        next_steps: this.getNextSteps(scenario.type)
      },
      next_action: this.getNextAction(scenario.type)
    };

    await supabase.from('conversations').insert(conversationData);

    // Schedule appointment if highly interested
    if (scenario.type === 'interested') {
      await this.scheduleAppointment(leadId, callLogData.call_id);
    }

    console.log(`✅ Simulated call completed: ${scenario.type} - ${duration}s`);

    return {
      success: true,
      call_id: callId,
      scenario: scenario.type,
      duration: duration,
      disposition: scenario.disposition,
      outcome: scenario.outcome,
      lead_updates: leadUpdates,
      is_simulation: true
    };
  }

  generateUserResponse(scenarioType) {
    const responses = {
      interested: '¡Sí! Estoy muy interesado. Tengo una empresa de software y quiero expandir a Estados Unidos. ¿Qué necesito para la visa EB-5?',
      somewhat_interested: 'Me interesa, pero necesito más información. ¿Cuánto cuesta todo el proceso?',
      not_available: '[No answer - call went to voicemail]',
      not_interested: 'Gracias, pero ahora no es un buen momento para nosotros.'
    };
    
    return responses[scenarioType] || responses.interested;
  }

  generateAgentResponse(scenarioType) {
    const responses = {
      interested: 'Perfecto. Para la visa EB-5 necesitas una inversión mínima de $800,000. Vamos a agendar una consulta para revisar tu caso específico.',
      somewhat_interested: 'Entiendo. El proceso completo incluye honorarios legales y costos gubernamentales. Te envío información detallada por email.',
      not_available: '[Left voicemail with callback information]',
      not_interested: 'Entiendo. Te mantengo en nuestra lista para futuras oportunidades. ¡Que tengas buen día!'
    };
    
    return responses[scenarioType] || responses.interested;
  }

  getNextSteps(scenarioType) {
    const nextSteps = {
      interested: 'Schedule consultation, send document checklist',
      somewhat_interested: 'Send detailed information packet, follow up in 1 week',
      not_available: 'Retry call in 24 hours, send SMS reminder',
      not_interested: 'Add to long-term nurture campaign'
    };
    
    return nextSteps[scenarioType] || nextSteps.interested;
  }

  getNextAction(scenarioType) {
    const actions = {
      interested: 'book_appointment',
      somewhat_interested: 'send_information',
      not_available: 'retry_call',
      not_interested: 'nurture_campaign'
    };
    
    return actions[scenarioType] || actions.interested;
  }

  async scheduleAppointment(leadId, conversationId) {
    try {
      // Schedule appointment for 3-5 days from now
      const appointmentDate = new Date();
      appointmentDate.setDate(appointmentDate.getDate() + Math.floor(Math.random() * 3) + 3);
      appointmentDate.setHours(14, 0, 0, 0); // 2 PM

      const appointmentData = {
        lead_id: leadId,
        conversation_id: conversationId,
        scheduled_at: appointmentDate.toISOString(),
        duration_minutes: 60,
        type: 'initial_consultation',
        status: 'scheduled',
        meeting_platform: 'zoom',
        meeting_link: 'https://zoom.us/j/simulated-meeting',
        agenda: 'Initial consultation - Business immigration assessment',
        consultant_assigned: 'María González'
      };

      await supabase.from('appointments').insert(appointmentData);
      
      // Update conversation to mark appointment as booked
      await supabase
        .from('conversations')
        .update({ appointment_booked: true })
        .eq('id', conversationId);

      console.log('📅 Appointment scheduled for interested lead');
      
    } catch (error) {
      console.error('❌ Error scheduling appointment:', error);
    }
  }

  async getSimulationStats() {
    try {
      const { data: logs } = await supabase
        .from('call_logs')
        .select('*')
        .eq('provider', 'simulator')
        .order('created_at', { ascending: false })
        .limit(100);

      const stats = {
        total_simulations: logs?.length || 0,
        answered_calls: logs?.filter(l => l.call_disposition === 'ANSWERED').length || 0,
        no_answer_calls: logs?.filter(l => l.call_disposition === 'NO ANSWER').length || 0,
        average_duration: logs?.reduce((sum, l) => sum + (l.call_duration || 0), 0) / (logs?.length || 1),
        success_rate: ((logs?.filter(l => l.call_disposition === 'ANSWERED').length || 0) / (logs?.length || 1) * 100).toFixed(1)
      };

      return stats;
    } catch (error) {
      console.error('❌ Error getting simulation stats:', error);
      return {};
    }
  }
}

module.exports = CallSimulator;