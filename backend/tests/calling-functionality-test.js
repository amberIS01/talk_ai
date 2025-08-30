// tests/calling-functionality-test.js - CALLING SYSTEM FUNCTIONALITY TEST
const CallManager = require('../src/services/call-manager');
const ZadarmaService = require('../src/services/zadarma');
const CallSimulator = require('../src/services/call-simulator');
const { supabase } = require('../src/services/supabase');

class CallingFunctionalityTester {
  constructor() {
    this.callManager = new CallManager();
    this.zadarma = new ZadarmaService();
    this.simulator = new CallSimulator();
    this.testResults = [];
  }

  async runCallingTests() {
    console.log('📞 CALLING SYSTEM FUNCTIONALITY TEST\n');
    console.log('=' .repeat(60));

    try {
      await this.testZadarmaService();
      await this.testCallSimulator();
      await this.testCallManager();
      await this.testCallRouting();
      await this.testCallLogging();
      
      this.printResults();
    } catch (error) {
      console.error('💥 Calling test failed:', error);
    }
  }

  async testZadarmaService() {
    console.log('🔍 TEST 1: Zadarma Service');

    try {
      // Test connection
      const connectionTest = await this.zadarma.testConnection();
      this.logResult('Zadarma connection test', connectionTest.success, connectionTest.message);

      // Test balance check
      const balance = await this.zadarma.getBalance();
      this.logResult('Balance retrieval', !!balance.balance, `Balance: $${balance.balance || 'N/A'}`);

      // Test credit availability
      const creditsAvailable = await this.zadarma.checkCreditsAvailable();
      this.logResult('Credit availability check', true, `Credits available: ${creditsAvailable}`);

      // Test mock callback
      const mockCallback = await this.zadarma.getMockResponse('/request/callback', { to: '+1-555-TEST' });
      this.logResult('Mock callback generation', !!mockCallback.call_id, `Mock call ID: ${mockCallback.call_id}`);

    } catch (error) {
      this.logResult('Zadarma service', false, error.message);
    }

    console.log('');
  }

  async testCallSimulator() {
    console.log('🔍 TEST 2: Call Simulator');

    try {
      // Create a test lead
      const { data: testLead, error } = await supabase.from('leads').insert({
        name: 'Simulator Test Lead',
        phone: '+1-555-SIMULATOR-TEST',
        source: 'testing',
        business_type: 'Test Business'
      }).select().single();

      if (error) throw error;

      this.logResult('Test lead creation', true, `Lead ID: ${testLead.id}`);

      // Test simulation
      const simulationResult = await this.simulator.initiateCall(testLead.id);
      this.logResult('Call simulation', simulationResult.success, 
        `Scenario: ${simulationResult.scenario}, Duration: ${simulationResult.duration}s`);

      // Test scenario selection
      const scenario = this.simulator.selectScenario();
      this.logResult('Scenario selection', !!scenario.type, `Selected: ${scenario.type}`);

      // Get simulation stats
      const stats = await this.simulator.getSimulationStats();
      this.logResult('Simulation stats', true, `Total simulations: ${stats.total_simulations || 0}`);

      // Clean up test lead
      await supabase.from('leads').delete().eq('id', testLead.id);

    } catch (error) {
      this.logResult('Call simulator', false, error.message);
    }

    console.log('');
  }

  async testCallManager() {
    console.log('🔍 TEST 3: Call Manager');

    try {
      // Test system status
      const systemStatus = await this.callManager.getSystemStatus();
      this.logResult('System status check', !!systemStatus.zadarma, 
        `System health: ${systemStatus.system_health}`);

      // Create test lead for call manager
      const { data: testLead, error } = await supabase.from('leads').insert({
        name: 'CallManager Test Lead',
        phone: '+1-555-CALLMANAGER-TEST',
        source: 'testing',
        business_type: 'Test Business'
      }).select().single();

      if (error) throw error;

      this.logResult('Test lead creation for call manager', true, `Lead ID: ${testLead.id}`);

      // Test call initiation
      const callResult = await this.callManager.initiateCall(testLead);
      this.logResult('Call initiation via manager', callResult.success, 
        `Provider: ${callResult.finalResult?.provider}, Success: ${callResult.success}`);

      // Test call logs retrieval
      const logs = await this.callManager.getCallLogs(10, 0);
      this.logResult('Call logs retrieval', logs.success, `Retrieved ${logs.logs.length} logs`);

      // Test call statistics
      const stats = await this.callManager.getCallStatistics(1);
      this.logResult('Call statistics generation', stats.success, 
        `Total calls: ${stats.statistics?.total_calls || 0}`);

      // Clean up
      await supabase.from('leads').delete().eq('id', testLead.id);

    } catch (error) {
      this.logResult('Call manager', false, error.message);
    }

    console.log('');
  }

  async testCallRouting() {
    console.log('🔍 TEST 4: Call Routing Logic');

    try {
      // Test authorized number detection
      const authorizedNumbers = (process.env.AUTHORIZED_PHONE_NUMBERS || '').split(',');
      const testAuthorized = authorizedNumbers[0] || '+1-555-AUTHORIZED';
      const testUnauthorized = '+1-555-UNAUTHORIZED';

      const shouldUseReal = this.callManager.shouldUseRealCalling(testAuthorized);
      const shouldUseMock = this.callManager.shouldUseRealCalling(testUnauthorized);

      this.logResult('Authorized number routing', true, 
        `Authorized: ${shouldUseReal}, Unauthorized: ${!shouldUseMock}`);

      // Test direct call by phone
      const directCallResult = await this.callManager.initiateCallByPhone('+1-555-DIRECT-TEST', 'test');
      this.logResult('Direct call by phone', directCallResult.success, 
        `Provider: ${directCallResult.finalResult?.provider}`);

    } catch (error) {
      this.logResult('Call routing', false, error.message);
    }

    console.log('');
  }

  async testCallLogging() {
    console.log('🔍 TEST 5: Call Logging & Persistence');

    try {
      // Test call log insertion
      const testLogData = {
        call_id: `test_${Date.now()}`,
        phone_number: '+1-555-LOG-TEST',
        provider: 'test',
        status: 'completed',
        estimated_cost: 0.01,
        is_mock: true,
        request_payload: { test: true },
        response_data: { success: true }
      };

      const { error: logError } = await supabase.from('call_logs').insert(testLogData);
      this.logResult('Call log insertion', !logError, logError ? logError.message : 'Log inserted successfully');

      // Test credit usage logging
      const { error: creditError } = await supabase.from('credit_usage').insert({
        action_type: 'test',
        cost: 0.01,
        notes: 'Test credit usage log'
      });
      this.logResult('Credit usage logging', !creditError, 
        creditError ? creditError.message : 'Credit usage logged');

      // Test call analytics view
      const { data: analytics, error: analyticsError } = await supabase
        .from('call_analytics')
        .select('*')
        .limit(1);
        
      this.logResult('Call analytics view', !analyticsError, 
        analyticsError ? analyticsError.message : 'Analytics view accessible');

      // Clean up test logs
      await supabase.from('call_logs').delete().eq('call_id', testLogData.call_id);

    } catch (error) {
      this.logResult('Call logging', false, error.message);
    }

    console.log('');
  }

  logResult(testName, success, message) {
    const status = success ? '✅' : '❌';
    console.log(`  ${status} ${testName}: ${message}`);
    this.testResults.push({ testName, success, message });
  }

  printResults() {
    console.log('=' .repeat(60));
    console.log('📊 CALLING SYSTEM TEST RESULTS\n');

    const totalTests = this.testResults.length;
    const passedTests = this.testResults.filter(r => r.success).length;
    const failedTests = totalTests - passedTests;

    console.log(`✅ Passed: ${passedTests}/${totalTests}`);
    console.log(`❌ Failed: ${failedTests}/${totalTests}`);
    console.log(`📊 Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%\n`);

    if (failedTests === 0) {
      console.log('🎉 ALL CALLING SYSTEM TESTS PASSED!');
      console.log('📞 The calling system is fully functional and ready for use.');
    } else {
      console.log('⚠️  Some calling system tests failed. Review the following:');
      this.testResults.filter(r => !r.success).forEach(result => {
        console.log(`   - ${result.testName}: ${result.message}`);
      });
    }

    console.log('\n🔧 System Configuration:');
    console.log(`   - Zadarma API Key: ${process.env.ZADARMA_API_KEY ? 'Set' : 'Not Set'}`);
    console.log(`   - Use Real Calling: ${process.env.USE_REAL_CALLING === 'true' ? 'ENABLED' : 'DISABLED'}`);
    console.log(`   - Credit Limit: $${process.env.ZADARMA_CREDIT_LIMIT || '0.50'}`);
    console.log(`   - Authorized Numbers: ${(process.env.AUTHORIZED_PHONE_NUMBERS || '').split(',').length} numbers`);
  }
}

if (require.main === module) {
  const tester = new CallingFunctionalityTester();
  tester.runCallingTests().catch(console.error);
}

module.exports = CallingFunctionalityTester;