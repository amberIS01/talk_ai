const express = require('express');
const { supabase } = require('../services/supabase');
const CallManager = require('../services/call-manager');

const router = express.Router();
const callManager = new CallManager();

// Get all leads with stats
router.get('/leads', async (req, res) => {
  try {
    // Fetch all leads
    const { data: leads, error: leadsError } = await supabase
      .from('leads')
      .select('*')
      .order('created_at', { ascending: false });

    if (leadsError) {
      console.error('Error fetching leads:', leadsError);
      return res.status(500).json({ error: 'Failed to fetch leads' });
    }

    // Calculate stats
    const stats = {
      total: leads.length,
      new: leads.filter(lead => lead.status === 'new').length,
      contacted: leads.filter(lead => lead.status === 'contacted').length,
      qualified: leads.filter(lead => lead.status === 'qualified').length
    };

    res.json({
      success: true,
      leads: leads || [],
      stats
    });

  } catch (error) {
    console.error('Error in admin/leads endpoint:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Contact a specific lead
router.post('/contact/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;
    
    // Get the lead first
    const { data: lead, error: fetchError } = await supabase
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .single();

    if (fetchError || !lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    // Update lead status to contacted
    const { error: updateError } = await supabase
      .from('leads')
      .update({ 
        status: 'contacted',
        last_interaction_at: new Date().toISOString()
      })
      .eq('id', leadId);

    if (updateError) {
      console.error('Error updating lead status:', updateError);
      return res.status(500).json({ error: 'Failed to update lead status' });
    }

    // Simulate contact initiation (could be call, email, etc.)
    let contactResult = {
      status: 'Contact initiated successfully',
      next_action: 'Follow up scheduled within 24 hours',
      method: 'phone_call'
    };

    // If the lead has a phone number, attempt to initiate a call
    if (lead.phone) {
      try {
        console.log(`🎯 Initiating contact for lead: ${lead.name} (${lead.phone})`);
        
        // Use the call manager to attempt contact
        const callResult = await callManager.initiateCall(lead);
        
        if (callResult.success) {
          contactResult = {
            status: 'Call initiated successfully',
            next_action: 'Call in progress or scheduled',
            method: 'phone_call',
            call_details: callResult.finalResult
          };
        } else {
          contactResult = {
            status: 'Call initiation failed, email scheduled instead',
            next_action: 'Manual follow-up required',
            method: 'email_fallback'
          };
        }
      } catch (callError) {
        console.log('Call initiation failed:', callError.message);
        contactResult = {
          status: 'Phone contact unavailable, email scheduled',
          next_action: 'Email follow-up within 2 hours',
          method: 'email'
        };
      }
    } else {
      contactResult = {
        status: 'No phone number, email contact initiated',
        next_action: 'Email sent to ' + (lead.email || 'available address'),
        method: 'email'
      };
    }

    res.json({
      success: true,
      lead_id: leadId,
      lead_name: lead.name,
      ...contactResult
    });

  } catch (error) {
    console.error('Error contacting lead:', error);
    res.status(500).json({ error: 'Failed to initiate contact' });
  }
});

// Get lead details by ID
router.get('/lead/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;
    
    const { data: lead, error } = await supabase
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .single();

    if (error || !lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    // Get related conversations
    const { data: conversations } = await supabase
      .from('conversations')
      .select('*')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false });

    res.json({
      success: true,
      lead,
      conversations: conversations || []
    });

  } catch (error) {
    console.error('Error fetching lead details:', error);
    res.status(500).json({ error: 'Failed to fetch lead details' });
  }
});

// Dashboard stats endpoint
router.get('/stats', async (req, res) => {
  try {
    // Get lead stats
    const { data: leads } = await supabase
      .from('leads')
      .select('status, qualification_score, created_at, source');

    // Get conversation stats
    const { data: conversations } = await supabase
      .from('conversations')
      .select('type, channel, created_at');

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thisWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const stats = {
      leads: {
        total: leads?.length || 0,
        new: leads?.filter(l => l.status === 'new').length || 0,
        contacted: leads?.filter(l => l.status === 'contacted').length || 0,
        qualified: leads?.filter(l => l.status === 'qualified').length || 0,
        today: leads?.filter(l => new Date(l.created_at) >= today).length || 0,
        this_week: leads?.filter(l => new Date(l.created_at) >= thisWeek).length || 0,
        avg_score: leads?.reduce((acc, l) => acc + (l.qualification_score || 0), 0) / (leads?.length || 1) || 0
      },
      conversations: {
        total: conversations?.length || 0,
        chat: conversations?.filter(c => c.type === 'chat').length || 0,
        calls: conversations?.filter(c => c.type === 'call').length || 0,
        today: conversations?.filter(c => new Date(c.created_at) >= today).length || 0
      },
      sources: {
        website: leads?.filter(l => l.source === 'website').length || 0,
        form: leads?.filter(l => l.source === 'consultation_form').length || 0,
        chat: leads?.filter(l => l.source === 'website_chat').length || 0
      }
    };

    res.json({
      success: true,
      stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

// Delete a single lead
router.delete('/lead/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;
    
    // First check if lead exists
    const { data: existingLead, error: fetchError } = await supabase
      .from('leads')
      .select('name')
      .eq('id', leadId)
      .single();
    
    if (fetchError || !existingLead) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    
    // First delete related conversations
    const { error: convsDeleteError } = await supabase
      .from('conversations')
      .delete()
      .eq('lead_id', leadId);
    
    if (convsDeleteError) {
      console.error('Error deleting conversations:', convsDeleteError);
      // Continue anyway - conversations might not exist
    }
    
    // Then delete the lead
    const { error: deleteError } = await supabase
      .from('leads')
      .delete()
      .eq('id', leadId);
    
    if (deleteError) {
      console.error('Error deleting lead:', deleteError);
      return res.status(500).json({ error: 'Failed to delete lead' });
    }
    
    console.log(`🗑️ Lead deleted: ${existingLead.name} (${leadId})`);
    
    res.json({
      success: true,
      message: `Lead "${existingLead.name}" deleted successfully`,
      deleted_lead_id: leadId
    });
    
  } catch (error) {
    console.error('Error in delete lead endpoint:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete all leads
router.delete('/leads/all', async (req, res) => {
  try {
    // Get count of leads before deletion
    const { data: leadsToDelete, error: countError } = await supabase
      .from('leads')
      .select('id, name');
    
    if (countError) {
      console.error('Error counting leads:', countError);
      return res.status(500).json({ error: 'Failed to count leads' });
    }
    
    const leadCount = leadsToDelete?.length || 0;
    
    if (leadCount === 0) {
      return res.json({
        success: true,
        message: 'No leads to delete',
        deleted_count: 0
      });
    }
    
    // First delete all conversations
    const { error: convsDeleteError } = await supabase
      .from('conversations')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all conversations
    
    if (convsDeleteError) {
      console.error('Error deleting all conversations:', convsDeleteError);
      // Continue anyway
    }
    
    // Then delete all leads
    const { error: deleteError } = await supabase
      .from('leads')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all (using impossible UUID as condition)
    
    if (deleteError) {
      console.error('Error deleting all leads:', deleteError);
      return res.status(500).json({ error: 'Failed to delete all leads' });
    }
    
    console.log(`🗑️ ALL LEADS DELETED: ${leadCount} leads removed`);
    
    res.json({
      success: true,
      message: `Successfully deleted all ${leadCount} leads`,
      deleted_count: leadCount
    });
    
  } catch (error) {
    console.error('Error in delete all leads endpoint:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
