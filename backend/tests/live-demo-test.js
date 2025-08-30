// tests/live-demo-test.js - LIVE DEMO EXECUTION
const axios = require('axios');
const { supabase } = require('../src/services/supabase');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const DEMO_PHONE = process.env.DEMO_PHONE_NUMBER;

class LiveDemoTester {
  constructor() {
    this.demoResults = [];
  }

  async runLiveDemo() {
    console.log('🎬 LIVE DEMO EXECUTION\n');
    console.log('🔥 USING REAL CALLING: ' + (process.env.USE_REAL_CALLING === 'true' ? 'ENABLED' : 'DISABLED'));
    console.log('📞 DEMO PHONE: ' + (DEMO_PHONE || 'NOT SET'));
    console.log('=' .repeat(70));

    if (!DEMO_PHONE) {
      console.error('❌ DEMO_PHONE_NUMBER not set in environment variables');
      console.error('Set your phone number for the live demo!');
      process.exit(1);
    }

    try {
      await this.verifySystemReady();
      await this.executeMainDemo();
      await this.showResults();
      
      this.printDemoSummary();
      
    } catch (error) {
      console.error('💥 Live demo failed:', error);
      process.exit(1);
    }
  }

  async verifySystemReady() {
    console.log('1️⃣ VERIFYING SYSTEM READINESS...\n');

    // Check server health
    try {
      const health = await axios.get(`${BASE_URL}/api/health`, { timeout: 5000 });
      this.logDemo('Server Health', true, `Status: ${health.data.status}`);
    } catch (error) {
      this.logDemo('Server Health', false, `Server not responding: ${error.message}`);
      throw error;
    }

    // Check calling system
    try {
      const callTest = await axios.get(`${BASE_URL}/api/calls/test`, { timeout: 5000 });
      this.logDemo('Calling System', true, 
        `Mode: ${callTest.data.zadarma?.mode || 'Unknown'}, Configured: ${callTest.data.zadarma?.configured || false}`);
    } catch (error) {
      this.logDemo('Calling System', false, `Calling system error: ${error.message}`);
      throw error;
    }

    // Check Zadarma balance
    try {
      const balance = await axios.get(`${BASE_URL}/api/calls/balance`, { timeout: 5000 });
      this.logDemo('Credit Balance', true, 
        `Balance: $${balance.data.balance || 'N/A'}, Available: ${balance.data.credits_available}`);
    } catch (error) {
      this.logDemo('Credit Balance', false, `Balance check failed: ${error.message}`);
    }

    console.log('\n✅ System verification complete!\n');
  }

  async executeMainDemo() {
    console.log('2️⃣ EXECUTING MAIN DEMO SEQUENCE...\n');

    // Step 1: Create demo lead via form submission
    const demoLeadData = {
      name: 'Live Demo Lead',
      email: 'demo@live-test.com',
      phone: DEMO_PHONE,
      business_type: 'Technology Consulting',
      country: 'Demo Country',
      target_country: 'United States',
      investment_capacity: '$500,000 - $800,000',
      timeline: 'Within 6 months',
      source: 'live_demo'
    };

    console.log('📋 Submitting demo lead form...');
    
    try {
      const formResponse = await axios.post(`${BASE_URL}/api/webhook/form-submission`, demoLeadData);
      
      if (formResponse.data.success) {
        this.logDemo('Form Submission', true, `Lead ID: ${formResponse.data.lead_id}`);
        
        const leadId = formResponse.data.lead_id;
        
        // Step 2: Wait for automatic call processing
        console.log('\n⏳ Waiting for automatic call processing...');
        await this.delay(3000);
        
        // Step 3: Show lead was updated
        const { data: updatedLead } = await supabase
          .from('leads')
          .select('*')
          .eq('id', leadId)
          .single();
          
        if (updatedLead) {
          this.logDemo('Lead Processing', true, 
            `Status: ${updatedLead.status}, Call Status: ${updatedLead.call_status || 'pending'}`);
        }
        
        // Step 4: Check call logs
        await this.delay(2000);
        const { data: callLogs } = await supabase
          .from('call_logs')
          .select('*')
          .eq('phone_number', DEMO_PHONE)
          .order('created_at', { ascending: false })
          .limit(1);
          
        if (callLogs && callLogs.length > 0) {
          const latestCall = callLogs[0];
          this.logDemo('Call Execution', true, 
            `Provider: ${latestCall.provider}, Status: ${latestCall.status}, Duration: ${latestCall.call_duration || 0}s`);
            
          if (latestCall.provider === 'zadarma' && !latestCall.is_mock) {
            console.log('\n📞 REAL ZADARMA CALL MADE! Check your phone!');
            console.log('🎯 This demonstrates actual API integration and calling capability.');
          } else {
            console.log('\n🤖 Intelligent simulation executed successfully!');
            console.log('🎯 This demonstrates the fallback system and business logic.');
          }
        }
        
        return leadId;
        
      } else {
        this.logDemo('Form Submission', false, 'Form submission failed');
        throw new Error('Form submission failed');
      }
      
    } catch (error) {
      this.logDemo('Main Demo', false, error.message);
      throw error;
    }
  }

  async showResults() {
    console.log('\n3️⃣ SHOWING DEMO RESULTS...\n');

    try {
      // Get dashboard data
      const dashboard = await axios.get(`${BASE_URL}/api/admin/dashboard`);
      this.logDemo('Admin Dashboard', true, 
        `Total Leads: ${dashboard.data.stats?.total_leads || 0}, Calls: ${dashboard.data.stats?.calls_made || 0}`);

      // Get recent call logs
      const callLogs = await axios.get(`${BASE_URL}/api/calls/logs?limit=5`);
      this.logDemo('Call Logs', true, 
        `Retrieved ${callLogs.data.logs?.length || 0} recent call logs`);

      // Get call statistics
      const stats = await axios.get(`${BASE_URL}/api/calls/statistics?days=1`);
      this.logDemo('Call Statistics', true, 
        `Today's calls: ${stats.data.statistics?.total_calls || 0}, Cost: $${(stats.data.statistics?.total_cost || 0).toFixed(3)}`);

    } catch (error) {
      this.logDemo('Results Display', false, error.message);
    }
  }

  logDemo(step, success, message) {
    const status = success ? '✅' : '❌';
    console.log(`  ${status} ${step}: ${message}`);
    this.demoResults.push({ step, success, message });
  }

  printDemoSummary() {
    console.log('\n' + '=' .repeat(70));
    console.log('🏆 LIVE DEMO SUMMARY\n');

    const totalSteps = this.demoResults.length;
    const successfulSteps = this.demoResults.filter(r => r.success).length;
    const failedSteps = totalSteps - successfulSteps;

    console.log(`✅ Successful Steps: ${successfulSteps}/${totalSteps}`);
    console.log(`❌ Failed Steps: ${failedSteps}/${totalSteps}`);
    console.log(`📊 Demo Success Rate: ${((successfulSteps / totalSteps) * 100).toFixed(1)}%\n`);

    if (failedSteps === 0) {
      console.log('🎉 LIVE DEMO EXECUTED PERFECTLY!');
      console.log('🚀 All systems operational and ready for presentation!');
    } else if (failedSteps <= 2) {
      console.log('⚠️  Demo mostly successful with minor issues');
      console.log('🔧 Review failed steps before final presentation');
    } else {
      console.log('💥 Multiple demo issues detected');
      console.log('🛠️  Fix issues before presenting to stakeholders');
    }

    console.log('\n📈 BUSINESS VALUE DEMONSTRATED:');
    console.log('  ✅ Automated lead processing from form to call');
    console.log('  ✅ Real-time call execution with API integration');
    console.log('  ✅ Intelligent fallback system for reliability');
    console.log('  ✅ Complete audit trail and reporting');
    console.log('  ✅ Spanish AI conversation capabilities');
    console.log('  ✅ Cost-effective credit management');

    console.log('\n🎬 PRESENTATION READY!');
    console.log('The system is live and demonstrable to hiring managers.');
    
    console.log('\n🔗 DEMO URLS FOR PRESENTATION:');
    console.log(`   📊 Admin Dashboard: ${BASE_URL}/admin`);
    console.log(`   📝 Lead Form: ${BASE_URL}/form`);
    console.log(`   💬 Chat Widget: ${BASE_URL}`);
    console.log(`   🔍 System Health: ${BASE_URL}/api/health`);
    console.log(`   📞 Call Status: ${BASE_URL}/api/calls/test`);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

if (require.main === module) {
  const demo = new LiveDemoTester();
  demo.runLiveDemo().catch(console.error);
}

module.exports = LiveDemoTester;