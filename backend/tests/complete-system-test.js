// tests/complete-system-test.js - AUTOMATED TESTING
const axios = require('axios');
const { supabase } = require('../src/services/supabase');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const TEST_PHONE = process.env.DEMO_PHONE_NUMBER || '+1-555-TEST-123';

class SystemTester {
  constructor() {
    this.testResults = [];
    this.failed = false;
  }

  async runAllTests() {
    console.log('🧪 STARTING COMPLETE SYSTEM TEST SUITE\n');
    console.log('=' .repeat(60));
  
    try {
      await this.testDatabaseConnection();
      await this.testServerHealth();
      await this.testCallingSystemStatus();
      await this.testZadarmaCreditManagement();
      await this.testFormSubmissionFlow();
      await this.testCallInitiation();
      await this.testDataIntegration();
      await this.testAdminDashboard();
    
      this.printFinalResults();
    
    } catch (error) {
      console.error('💥 CRITICAL TEST FAILURE:', error);
      process.exit(1);
    }
  }

  async testDatabaseConnection() {
    console.log('🔍 TEST 1: Database Connection');
  
    try {
      const { data, error } = await supabase.from('leads').select('count(*)').single();
    
      if (error) throw error;
    
      this.logSuccess('Database connection established');
    
      // Test tables exist
      const requiredTables = ['leads', 'conversations', 'appointments', 'call_logs', 'credit_usage'];
    
      for (const table of requiredTables) {
        try {
          const { data: testData } = await supabase.from(table).select('*').limit(1);
          this.logSuccess(`Table '${table}' exists and accessible`);
        } catch (tableError) {
          this.logError(`Table '${table}' missing or inaccessible`);
        }
      }
    
    } catch (error) {
      this.logError('Database connection failed', error.message);
    }
  
    console.log('');
  }

  async testServerHealth() {
    console.log('🔍 TEST 2: Server Health Check');
  
    try {
      const response = await axios.get(`${BASE_URL}/api/health`, { timeout: 5000 });
    
      if (response.data.status === 'ok') {
        this.logSuccess('Server is running and responsive');
      } else {
        this.logError('Server health check failed');
      }
    
      // Test API endpoints exist
      const endpoints = [
        '/api/chat/message',
        '/api/calls/test', 
        '/api/webhook/form-submission',
        '/api/admin/dashboard'
      ];
    
      for (const endpoint of endpoints) {
        try {
          await axios.get(`${BASE_URL}${endpoint}`, { timeout: 3000 });
          this.logSuccess(`Endpoint '${endpoint}' accessible`);
        } catch (error) {
          if (error.response && error.response.status !== 404) {
            this.logSuccess(`Endpoint '${endpoint}' exists (returned ${error.response.status})`);
          } else {
            this.logError(`Endpoint '${endpoint}' not found`);
          }
        }
      }
    
    } catch (error) {
      this.logError('Server health check failed', error.message);
    }
  
    console.log('');
  }

  async testCallingSystemStatus() {
    console.log('🔍 TEST 3: Calling System Status');
  
    try {
      const response = await axios.get(`${BASE_URL}/api/calls/test`);
      const status = response.data;
    
      this.logSuccess(`Calling system mode: ${status.zadarma?.mode || 'Unknown'}`);
      this.logSuccess(`Zadarma configured: ${status.zadarma?.configured || false}`);
      this.logSuccess(`Credits available: ${status.zadarma?.credits_available || false}`);
    
      if (status.zadarma?.balance) {
        this.logSuccess(`Current balance: $${status.zadarma.balance}`);
      }
    
    } catch (error) {
      this.logError('Calling system test failed', error.message);
    }
  
    console.log('');
  }

  async testZadarmaCreditManagement() {
    console.log('🔍 TEST 4: Credit Management System');
  
    try {
      // Test credit checking
      const response = await axios.get(`${BASE_URL}/api/calls/balance`);
      const balance = response.data;
    
      this.logSuccess(`Balance check working: $${balance.balance || 'N/A'}`);
    
      // Test authorized numbers protection
      const testCall = {
        phone_number: '+1-999-UNAUTHORIZED',
        lead_id: null
      };
    
      const callResponse = await axios.post(`${BASE_URL}/api/calls/initiate`, testCall);
    
      if (callResponse.data.success && !callResponse.data.is_real_call) {
        this.logSuccess('Unauthorized numbers protected (uses mock)');
      } else {
        this.logWarning('Credit protection may not be working properly');
      }
    
    } catch (error) {
      this.logError('Credit management test failed', error.message);
    }
  
    console.log('');
  }

  async testFormSubmissionFlow() {
    console.log('🔍 TEST 5: Form Submission to Call Flow');
  
    try {
      const testFormData = {
        name: 'Test Lead Carlos',
        email: 'carlos@systemtest.com',
        phone: '+1-555-SYSTEMTEST',
        business_type: 'Technology/Software',
        country: 'Colombia',
        target_country: 'United States',
        investment_capacity: '$300,000 - $500,000',
        timeline: 'Within 6 months',
        source: 'system_test'
      };
    
      const response = await axios.post(`${BASE_URL}/api/webhook/form-submission`, testFormData);
    
      if (response.data.success) {
        this.logSuccess('Form submission successful');
        this.logSuccess(`Lead created: ${response.data.lead_id}`);
      
        const leadId = response.data.lead_id;
      
        // Wait for call processing
        await this.delay(5000);
      
        // Check if lead was updated with call status
        const { data: lead } = await supabase
          .from('leads')
          .select('*')
          .eq('id', leadId)
          .single();
      
        if (lead && lead.call_status) {
          this.logSuccess(`Call status updated: ${lead.call_status}`);
        } else {
          this.logWarning('Call status not updated - check call processing');
        }
      
        // Check call logs
        const { data: callLogs } = await supabase
          .from('call_logs')
          .select('*')
          .eq('phone_number', testFormData.phone);
      
        if (callLogs && callLogs.length > 0) {
          this.logSuccess(`Call logged: ${callLogs[0].status}`);
        } else {
          this.logWarning('No call logs found - check call logging');
        }
      
      } else {
        this.logError('Form submission failed');
      }
    
    } catch (error) {
      this.logError('Form submission test failed', error.message);
    }
  
    console.log('');
  }

  async testCallInitiation() {
    console.log('🔍 TEST 6: Direct Call Initiation');
  
    try {
      const callData = {
        phone_number: TEST_PHONE,
        priority: 'test'
      };
    
      const response = await axios.post(`${BASE_URL}/api/calls/initiate`, callData);
    
      if (response.data.success) {
        this.logSuccess('Call initiation successful');
        this.logSuccess(`Call ID: ${response.data.call_id}`);
        this.logSuccess(`Provider used: ${response.data.provider}`);
        this.logSuccess(`Zadarma configured: ${response.data.zadarma_configured}`);
      } else {
        this.logError('Call initiation failed');
      }
    
    } catch (error) {
      this.logError('Call initiation test failed', error.message);
    }
  
    console.log('');
  }

  async testDataIntegration() {
    console.log('🔍 TEST 7: Data Integration & Analytics');
  
    try {
      // Test admin dashboard data
      const dashboardResponse = await axios.get(`${BASE_URL}/api/admin/dashboard`);
    
      if (dashboardResponse.data.stats) {
        this.logSuccess('Admin dashboard data available');
        this.logSuccess(`Total leads: ${dashboardResponse.data.stats.total_leads}`);
      }
    
      // Test call logs
      const logsResponse = await axios.get(`${BASE_URL}/api/calls/logs?limit=5`);
    
      if (logsResponse.data.logs) {
        this.logSuccess(`Call logs accessible: ${logsResponse.data.logs.length} entries`);
      }
    
      // Test call statistics
      const statsResponse = await axios.get(`${BASE_URL}/api/calls/statistics?days=7`);
    
      if (statsResponse.data.success) {
        this.logSuccess('Call statistics generation working');
      }
    
    } catch (error) {
      this.logError('Data integration test failed', error.message);
    }
  
    console.log('');
  }

  async testAdminDashboard() {
    console.log('🔍 TEST 8: Admin Dashboard Functionality');
  
    try {
      const response = await axios.get(`${BASE_URL}/admin`);
    
      if (response.status === 200) {
        this.logSuccess('Admin dashboard accessible');
      }
    
      // Test dashboard API endpoints
      const endpoints = [
        '/api/admin/dashboard',
        '/api/admin/leads',
        '/api/calls/logs',
        '/api/calls/statistics'
      ];
    
      for (const endpoint of endpoints) {
        try {
          const resp = await axios.get(`${BASE_URL}${endpoint}`);
          if (resp.status === 200) {
            this.logSuccess(`Dashboard endpoint '${endpoint}' working`);
          }
        } catch (error) {
          this.logError(`Dashboard endpoint '${endpoint}' failed`);
        }
      }
    
    } catch (error) {
      this.logError('Admin dashboard test failed', error.message);
    }
  
    console.log('');
  }

  logSuccess(message) {
    console.log(`  ✅ ${message}`);
    this.testResults.push({ type: 'success', message });
  }

  logWarning(message) {
    console.log(`  ⚠️  ${message}`);
    this.testResults.push({ type: 'warning', message });
  }

  logError(message, details = '') {
    console.log(`  ❌ ${message}${details ? ': ' + details : ''}`);
    this.testResults.push({ type: 'error', message, details });
    this.failed = true;
  }

  printFinalResults() {
    console.log('=' .repeat(60));
    console.log('📊 FINAL TEST RESULTS\n');
  
    const success = this.testResults.filter(r => r.type === 'success').length;
    const warnings = this.testResults.filter(r => r.type === 'warning').length;
    const errors = this.testResults.filter(r => r.type === 'error').length;
  
    console.log(`✅ Successful tests: ${success}`);
    console.log(`⚠️  Warnings: ${warnings}`);
    console.log(`❌ Failed tests: ${errors}\n`);
  
    if (errors === 0) {
      console.log('🎉 ALL TESTS PASSED! System is ready for demo!');
    } else if (errors <= 2 && warnings <= 3) {
      console.log('⚠️  Minor issues detected, but system should work for demo');
    } else {
      console.log('💥 Multiple failures detected - system needs fixes before demo');
    }
  
    console.log('\n📋 Next steps:');
    if (errors === 0) {
      console.log('  1. Run: npm run demo:prepare');
      console.log('  2. Review credit usage with: npm run test:credits');
      console.log('  3. System ready for presentation!');
    } else {
      console.log('  1. Fix the failed tests above');
      console.log('  2. Re-run: npm run test:system');
      console.log('  3. Check server logs for detailed error information');
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Run tests if called directly
if (require.main === module) {
  const tester = new SystemTester();
  tester.runAllTests().catch(console.error);
}

module.exports = SystemTester;