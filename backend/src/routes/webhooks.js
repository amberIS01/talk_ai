const express = require('express');
const { supabase } = require('../services/supabase');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Form submission webhook (Website + Meta)
router.post('/form-submission', async (req, res) => {
  try {
    console.log('Form submission received:', req.body);
  
    const {
      name,
      email,
      phone, 
      business_type,
      country,
      target_country,
      investment_capacity,
      timeline,
      source = 'website',
      utm_source,
      form_data = {}
    } = req.body;

    // Validate required fields
    if (!name || !phone) {
      return res.status(400).json({ 
        error: 'Name and phone are required' 
      });
    }

    // Create lead
    const leadData = {
      name: name.trim(),
      email: email?.trim(),
      phone: phone.trim(),
      business_type: business_type?.trim(),
      country: country?.trim(),
      target_country: target_country?.trim() || 'usa',
      investment_capacity: investment_capacity?.trim(),
      timeline: timeline?.trim(),
      source,
      status: 'new',
      qualification_score: 0,
      language: 'es'
    };

    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .insert(leadData)
      .select()
      .single();

    if (leadError) {
      console.error('Error creating lead:', leadError);
      return res.status(500).json({ error: 'Failed to create lead' });
    }

    console.log('Lead created:', lead.id);

    // Schedule call (if we have calling enabled)
    const callScheduled = await scheduleCall(lead);

    // Create initial conversation record
    const { data: conversation } = await supabase
      .from('conversations')
      .insert({
        lead_id: lead.id,
        type: 'form_submission',
        channel: source,
        direction: 'inbound',
        messages: [{
          role: 'system',
          content: `Lead created from ${source} form`,
          timestamp: new Date().toISOString(),
          metadata: form_data
        }],
        next_action: callScheduled ? 'initiate_call' : 'follow_up_email'
      })
      .select()
      .single();

    // Send immediate response
    res.json({
      success: true,
      lead_id: lead.id,
      message: callScheduled 
        ? 'Lead created, call will be initiated within 5 minutes'
        : 'Lead created, follow-up will be sent',
      estimated_call_time: callScheduled 
        ? new Date(Date.now() + 5 * 60 * 1000).toISOString()
        : null
    });

    // Trigger background processes (don't wait for these)
    setTimeout(() => {
      sendWelcomeEmail(lead);
      if (callScheduled) {
        initiateCall(lead);
      }
    }, 1000);

  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// WhatsApp webhook (for future)
router.post('/whatsapp', async (req, res) => {
  try {
    console.log('WhatsApp webhook:', req.body);
  
    // TODO: Implement WhatsApp message handling
    res.json({ success: true, message: 'WhatsApp webhook received' });
  } catch (error) {
    console.error('WhatsApp webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Helper functions
async function scheduleCall(lead) {
  // Check if we have calling configured
  if (!process.env.ZADARMA_API_KEY || process.env.ZADARMA_API_KEY === 'company_zadarma_key') {
    console.log('Zadarma not configured, skipping call scheduling');
    return false;
  }

  // Check business hours (optional)
  const hour = new Date().getHours();
  if (hour < 9 || hour > 18) {
    console.log('Outside business hours, skipping immediate call');
    return false;
  }

  // Check if phone number is valid
  if (!lead.phone || lead.phone.length < 10) {
    console.log('Invalid phone number, skipping call');
    return false;
  }

  return true;
}

async function initiateCall(lead) {
  try {
    console.log(`Initiating call to ${lead.name} at ${lead.phone}`);
  
    // TODO: Integrate with Zadarma API
    // For now, just log the action
  
    await supabase
      .from('leads')
      .update({ 
        status: 'call_scheduled',
        last_interaction_at: new Date().toISOString(),
        notes: `Call scheduled for ${new Date().toISOString()}`
      })
      .eq('id', lead.id);
    
  } catch (error) {
    console.error('Error initiating call:', error);
  }
}

async function sendWelcomeEmail(lead) {
  try {
    console.log(`Sending welcome email to ${lead.email}`);
  
    // TODO: Integrate with email service
    // For demo, just update the database
  
    if (lead.email) {
      await supabase
        .from('conversations')
        .insert({
          lead_id: lead.id,
          type: 'email',
          channel: 'email',
          direction: 'outbound',
          messages: [{
            role: 'assistant',
            content: `Welcome email sent to ${lead.email}`,
            timestamp: new Date().toISOString()
          }]
        });
    }
  
  } catch (error) {
    console.error('Error sending welcome email:', error);
  }
}

module.exports = router;